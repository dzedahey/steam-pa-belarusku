"""Offline verification for manual installs and local Nix release preparation."""
import argparse
import base64
import hashlib
import json
import re
import os
import sys
import tempfile
from pathlib import Path

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature

PLUGIN = "by.dzedahey.steam-be"
STAR = PLUGIN + ".star"
BASE = "https://github.com/dzedahey/steam-pa-belarusku/releases"
KEY_SHA256 = "22eab2118ac206a7879080b0944fc67e3d566cdc8805b45ac0c344e163e6e03c"


def read_limited(path, maximum):
    if path.is_symlink() or not path.is_file():
        raise ValueError(f"missing regular file {path.name}")
    with path.open("rb") as f:
        data = f.read(maximum + 1)
    if not 0 < len(data) <= maximum:
        raise ValueError(f"invalid size of {path.name}")
    return data


def version(value):
    if (not isinstance(value, str) or len(value) > 20
            or not re.fullmatch(r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}", value)):
        raise ValueError("expected X.Y.Z")
    return tuple(map(int, value.split(".")))


def unique_fields(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("duplicate manifest field")
    return result


def trusted_key():
    xy = base64.b64decode(read_limited(Path(__file__).with_name("public_key.txt"), 256).strip(),
                          validate=True)
    if hashlib.sha256(xy).hexdigest() != KEY_SHA256:
        raise ValueError("unexpected public key")
    return ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), b"\x04" + xy)


def verify_manifest(folder, expected, key):
    version(expected)
    data = read_limited(folder / "latest.json", 16384)
    sig = read_limited(folder / "latest.json.sig", 1024)
    raw = base64.b64decode(sig.strip(), validate=True)
    if len(raw) != 64:
        raise ValueError("invalid signature length")
    der = encode_dss_signature(int.from_bytes(raw[:32], "big"), int.from_bytes(raw[32:], "big"))
    key.verify(der, data, ec.ECDSA(hashes.SHA256()))
    obj = json.loads(data.decode("utf8"), object_pairs_hook=unique_fields)
    if not isinstance(obj, dict) or obj.get("id") != PLUGIN or obj.get("version") != expected:
        raise ValueError("unexpected plugin or version")
    star = obj.get("star")
    if not isinstance(star, dict) or star.get("url") != f"{BASE}/download/v{expected}/{STAR}":
        raise ValueError("unexpected release URL")
    size = star.get("size")
    if type(size) is not int or not 1 <= size <= 20 * 1024 * 1024:
        raise ValueError("invalid package size")
    if not isinstance(star.get("sha256"), str) or not re.fullmatch("[0-9a-f]{64}", star["sha256"]):
        raise ValueError("invalid SHA-256")
    return data, sig, star


def verified_bytes(folder, expected, key):
    data, sig, star = verify_manifest(folder, expected, key)
    size = star["size"]
    package = read_limited(folder / STAR, size)
    if len(package) != size or hashlib.sha256(package).hexdigest() != star.get("sha256"):
        raise ValueError("package mismatch")
    return data, sig, package


def verify(folder, expected, key):
    return verified_bytes(folder, expected, key)[:2]


def install_linux(folder, expected, data_home):
    # Use exactly the bytes verified in memory. Publish atomically without replacing any entry.
    package = verified_bytes(folder, expected, trusted_key())[2]
    parent = data_home / "millennium"
    plugins = parent / "plugins"
    if not data_home.is_absolute() or parent.is_symlink() or plugins.is_symlink():
        raise ValueError("expected an absolute data path and non-symlink plugin directories")
    plugins.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=plugins) as tmp:
        path = Path(tmp) / "package.tmp"
        path.write_bytes(package)
        path.chmod(0o600)
        os.link(path, plugins / STAR)


def prepare(folder, expected, previous, output):
    if version(expected) <= version(previous):
        raise ValueError("Nix update requires a newer version")
    data, sig = verify(folder, expected, trusted_key())
    # Independent staging only. Never check out, commit or overwrite a previous release.
    output.mkdir(parents=True, exist_ok=False)
    (output / "latest.json.sig").write_bytes(sig)
    (output / "latest.json").write_bytes(data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--version", required=True, help="expected stable X.Y.Z from a trusted source")
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--install-linux", action="store_true", help="install as the Steam user without overwriting")
    action.add_argument("--prepare-nix", type=Path, help="new local output directory")
    parser.add_argument("--previous", help="last published stable version")
    args = parser.parse_args()
    if (args.prepare_nix is None) != (args.previous is None):
        parser.error("--prepare-nix and --previous must be supplied together")
    try:
        if args.install_linux:
            if not sys.platform.startswith("linux") or os.geteuid() == 0:
                parser.error("install as the Steam user on Linux, without sudo")
            data_home = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share")
            install_linux(args.folder, args.version, data_home)
        elif args.prepare_nix is None:
            verify(args.folder, args.version, trusted_key())
        else:
            prepare(args.folder, args.version, args.previous, args.prepare_nix)
    except InvalidSignature:
        parser.error("invalid signature")
    except (ValueError, OSError) as exc:
        parser.error(str(exc))
    print("OK", args.version)


if __name__ == "__main__":
    main()
