{
  config,
  lib,
  pkgs,
  ...
}: let
  cfg = config.programs.steam.belarusian;
  id = "by.dzedahey.steam-be";
  star = pkgs.callPackage ./star.nix {};
in {
  options.programs.steam.belarusian.enable = lib.mkEnableOption "Steam па-беларуску (Millennium plugin)";

  config = lib.mkIf cfg.enable {
    assertions = [
      {
        # older Millennium hooks only the 32-bit client, while Steam now starts the 64-bit one (steamrt64)
        assertion = lib.versionAtLeast pkgs.millennium.version "3.7";
        message = "programs.steam.belarusian needs Millennium >= 3.7 in nixpkgs (found ${pkgs.millennium.version}); update nixpkgs.";
      }
    ];

    # steamWithMillennium hooks Millennium into the 64-bit client. extraProfile runs at every Steam
    # launch, as the user: it installs the plugin file only. The user enables it in Millennium → Plugins.
    programs.steam.package = pkgs.steamWithMillennium.override {
      extraProfile = ''
        star="''${XDG_DATA_HOME:-$HOME/.local/share}/millennium/plugins/${id}.star"
        case "$(readlink "$star")" in
          /nix/store/*-${id}.star) ln -sfn ${star} "$star" ;; # ours: update
          *)
            if [ -e "$star" ] || [ -L "$star" ]; then
              echo "steam-pa-belarusku: $star was not installed by the NixOS module, leaving it as is; delete it to let the module manage the plugin" >&2
            else
              mkdir -p "$(dirname "$star")" && ln -s ${star} "$star"
            fi
            ;;
        esac
      '';
    };
  };
}
