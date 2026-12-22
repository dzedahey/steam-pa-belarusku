# Pin the public release, then verify the original signed bytes before exposing the package.
{ fetchurl, runCommand, python3 }:
let
  pin = builtins.fromJSON (builtins.readFile ./latest.json);
  version = pin.version;
  file = "by.dzedahey.steam-be.star";
  url = "https://github.com/dzedahey/steam-pa-belarusku/releases/download/v${version}/${file}";
  package = fetchurl {
    inherit url;
    name = file;
    sha256 = pin.star.sha256;
  };
  python = python3.withPackages (ps: [ ps.cryptography ]);
in
assert builtins.match "[0-9]+[.][0-9]+[.][0-9]+" version != null;
assert builtins.stringLength version <= 20;
assert builtins.compareVersions version "0.8.7" >= 0;
assert pin.id == "by.dzedahey.steam-be" && pin.star.url == url;
assert builtins.match "[0-9a-f]{64}" pin.star.sha256 != null;
assert builtins.isInt pin.star.size && pin.star.size > 0 && pin.star.size <= 20971520;
runCommand file { nativeBuildInputs = [ python ]; } ''
  cp ${../src/tools/release/verify_plugin.py} verify_plugin.py
  cp ${../src/tools/release/public_key.txt} public_key.txt
  cp ${./latest.json} latest.json
  cp ${./latest.json.sig} latest.json.sig
  cp ${package} ${file}
  python -I -B verify_plugin.py . --version ${version}
  cp ${file} "$out"
''
