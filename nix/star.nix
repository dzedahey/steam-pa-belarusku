# Upstream signed release: the translation packs are built from the author's private spreadsheet, so there is no source build.
# nix/latest.json is the release's own latest.json (signed by the author); it is updated by a PR with each release.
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
