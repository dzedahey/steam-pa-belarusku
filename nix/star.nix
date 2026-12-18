# Upstream signed release: the translation packs are built from the author's private spreadsheet, so there is no source build.
# nix/latest.json is the release's own latest.json; .github/workflows/nix-star.yml refreshes it after checking its signature.
{
  fetchurl,
  lib,
}: let
  latest = lib.importJSON ./latest.json;
in
  fetchurl {
    name = "by.dzedahey.steam-be.star";
    inherit (latest.star) url sha256;
  }
