{ config, lib, pkgs, ... }:
let
  cfg = config.programs.steam.belarusian;
  star = pkgs.callPackage ./star.nix {};
in {
  options.programs.steam.belarusian.enable = lib.mkEnableOption "Steam па-беларуску (Millennium plugin)";

  config = lib.mkIf cfg.enable {
    assertions = [
      {
        assertion = lib.versionAtLeast pkgs.millennium.version "3.7";
        message = "programs.steam.belarusian needs Millennium >= 3.7 in nixpkgs (found ${pkgs.millennium.version}); update nixpkgs.";
      }
    ];

    # steamWithMillennium handles SteamRT. Never edit config.json or block Steam on a conflict.
    programs.steam.package = pkgs.steamWithMillennium.override {
      extraProfile = ''
        PATH=${pkgs.coreutils}/bin "${pkgs.bash}/bin/bash" ${./manage.sh} ${star} || echo "steam-pa-belarusku: skipped plugin setup" >&2
      '';
    };
  };
}
