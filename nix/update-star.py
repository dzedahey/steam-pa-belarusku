#!/usr/bin/env python3
"""Updates nix/latest.json from the latest GitHub release, only if its signature checks out.

Usage: update-star.py <latest.json> <latest.json.sig> <public_key.txt> <out: nix/latest.json>
Same checks as the plugin's own updater (src/inject/main.lua.tpl): ECDSA P-256 + SHA-256
signature by the author's key, plugin id, x.y.z version, release URL of this repository.
Needs only the standard library and the openssl CLI.
"""
import base64, json, os, re, subprocess, sys, tempfile

REPO = "https://github.com/dzedahey/steam-pa-belarusku"
PLUGIN_ID = "by.dzedahey.steam-be"


def der_len(n):
    return bytes([n]) if n < 0x80 else bytes([0x81, n])


def der_int(b):
    b = b.lstrip(b"\0") or b"\0"
    if b[0] & 0x80:
        b = b"\0" + b
    return b"\x02" + der_len(len(b)) + b


def verify(data, sig_b64, pub_b64):
    xy = base64.b64decode(pub_b64.strip())
    raw = base64.b64decode(sig_b64.strip())
    if len(xy) != 64 or len(raw) != 64:
        sys.exit("bad key or signature length")
    # SubjectPublicKeyInfo for an uncompressed P-256 point, signature as DER SEQUENCE(r, s)
    spki = bytes.fromhex("3059301306072a8648ce3d020106082a8648ce3d030107034200") + b"\x04" + xy
    body = der_int(raw[:32]) + der_int(raw[32:])
    sig = b"\x30" + der_len(len(body)) + body
    with tempfile.TemporaryDirectory() as d:
        paths = {}
        for name, content in (("pub.der", spki), ("sig.der", sig), ("data", data)):
            paths[name] = os.path.join(d, name)
            with open(paths[name], "wb") as f:
                f.write(content)
        r = subprocess.run(["openssl", "dgst", "-sha256", "-keyform", "DER", "-verify", paths["pub.der"],
                            "-signature", paths["sig.der"], paths["data"]], capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit("signature check FAILED: " + (r.stdout + r.stderr).strip())


def main(latest, sig, pub, out):
    data = open(latest, "rb").read()
    verify(data, open(sig).read(), open(pub).read())
    m = json.loads(data)
    v = m.get("version", "")
    star = m.get("star", {})
    if m.get("id") != PLUGIN_ID:
        sys.exit("wrong plugin id")
    if not re.fullmatch(r"\d+\.\d+\.\d+", v):
        sys.exit("bad version")
    if star.get("url") != "%s/releases/download/v%s/%s.star" % (REPO, v, PLUGIN_ID):
        sys.exit("bad star url")
    if not re.fullmatch(r"[0-9a-f]{64}", star.get("sha256", "")):
        sys.exit("bad sha256")
    with open(out, "wb") as f:
        f.write(data)
    print("OK", v)


if __name__ == "__main__":
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    main(*sys.argv[1:])
