# Upstream signed release: the translation packs are built from the author's private spreadsheet, so there is no source build.
{fetchurl}:
fetchurl {
  name = "by.dzedahey.steam-be.star";
  url = "https://github.com/dzedahey/steam-pa-belarusku/releases/download/v0.8.7/by.dzedahey.steam-be.star";
  sha256 = "4d268b9c555d90051156f1b5c0314543f80ff3a745eacb89739d0f0d5c2e709e"; # from the release's signed latest.json
}
