{
  config,
  lib,
  pkgs,
  ...
}: let
  cfg = config.programs.steam.belarusian;
  id = "by.dzedahey.steam-be";
  star = pkgs.callPackage ./star.nix {};
  millennium = pkgs.callPackage ./millennium.nix {};
in {
  options.programs.steam.belarusian.enable = lib.mkEnableOption "Steam па-беларуску (Millennium plugin)";

  config = lib.mkIf cfg.enable {
    # Runs at every Steam launch inside the FHS env, as the user: hooks Millennium into the
    # 64-bit client (it dlopens libXtst.so.6 from steamrt64/), links the plugin and keeps it enabled.
    programs.steam.package = pkgs.steam.override {
      extraProfile = ''
        steamroot="$HOME/.local/share/Steam"
        mkdir -p "$steamroot/steamrt64"
        ln -sfn ${millennium}/lib/libmillennium_bootstrap_x64.so "$steamroot/steamrt64/libXtst.so.6"
        # drop links left by nixpkgs' steamWithMillennium (32-bit client hook); they dangle after GC
        for l in "$steamroot"/ubuntu12_{32,64}/libXtst.so.6; do
          case "$(readlink "$l")" in /nix/store/*-millennium-*) rm -f "$l" ;; esac
        done

        plugins="''${XDG_DATA_HOME:-$HOME/.local/share}/millennium/plugins"
        mkdir -p "$plugins" && ln -sfn ${star} "$plugins/${id}.star"
        conf="''${XDG_CONFIG_HOME:-$HOME/.config}/millennium/config.json"
        mkdir -p "$(dirname "$conf")"
        [ -s "$conf" ] || echo '{}' > "$conf"
        ${pkgs.jq}/bin/jq '.plugins.enabledPlugins = ((.plugins.enabledPlugins // []) + ["${id}"] | unique)' "$conf" > "$conf.tmp" \
          && mv "$conf.tmp" "$conf" || rm -f "$conf.tmp"
      '';
    };
  };
}
