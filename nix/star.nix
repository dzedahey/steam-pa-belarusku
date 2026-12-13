# Upstream signed release: the translation packs are built from the author's private spreadsheet, so there is no source build.
{fetchurl}:
fetchurl {
  name = "by.dzedahey.steam-be.star";
  url = "https://github.com/dzedahey/steam-pa-belarusku/releases/download/v0.8.4/by.dzedahey.steam-be.star";
  sha256 = "9ffd1fff9e1a4d7eb656c939492c5117ccc84918d2e039673070ef4d19d55883"; # from the release's signed latest.json
}
