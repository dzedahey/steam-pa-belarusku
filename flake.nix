{
  description = "Steam па-беларуску: Belarusian Steam translation (Millennium plugin) for NixOS";

  inputs.nixpkgs.url = "github:nixos/nixpkgs/nixos-unstable";

  outputs = {nixpkgs, ...}: {
    packages.x86_64-linux.default = nixpkgs.legacyPackages.x86_64-linux.callPackage ./nix/star.nix {};
    nixosModules.default = ./nix/module.nix;
  };
}
