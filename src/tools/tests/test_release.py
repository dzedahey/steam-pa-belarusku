"""No network or author credentials. Use a throwaway key for signed test cases."""
import base64
import hashlib
import io
import json
import os
import sys
import tempfile
import tomllib
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature

TOOLS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLS / "release"))
import verify_plugin as vp
sys.path.insert(0, str(TOOLS))
import build_plugin as builder


class TranslationTests(unittest.TestCase):
    def test_originals_survive_retranslation(self):
        def coverage(uk="Так", target="Так", extra=False):
            book = {"shared": [[], [None, "Yes", "Yes", "Да", uk, "Tak", target]]}
            if extra:
                book["shared"].append([None, "Yes", "Yes!", "Да!", "Так!", "Tak!", "Так!"])
            return builder.translation_coverage(book, {})
        builder.check_coverage(coverage(), coverage(target="Згодны", extra=True))
        with self.assertRaisesRegex(ValueError, "shared/uk"):
            builder.check_coverage(coverage(), coverage(uk="Іншае"))
        with self.assertRaisesRegex(ValueError, "shared/pl"):
            builder.check_coverage(coverage(extra=True), coverage())

    def test_language_is_not_an_interface_label(self):
        rows = [[], *[[None, key, "english", "russian", "ukrainian", "polish", "russian"]
                     for key in ("language", "#language", "LanguageMenu")]]
        for sheet in ("web_store_new", "shared", "steamui"):
            self.assertEqual([key for key, *_ in builder.be_rows({sheet: rows}, sheet)], ["LanguageMenu"])

    def test_publisher_input(self):
        rules = json.loads((TOOLS.parent / "webview/scoped.json").read_text("utf-8-sig"))
        # Stand in for private scopes without storing their source strings in Git.
        with self.assertRaisesRegex(ValueError, "8962"):
            builder.validate_scoped({"test": [["div", "text", ["old"], ""]]})
        rules.update({"fixture-" + str(i): [["div", "text", [str(x) for x in range(90)], "ok"]]
                      for i in range(100)})
        builder.validate_scoped(rules)
        row = next(r for r in rules["home"] if "премии Steam" in r[2])
        row[2].remove("премии Steam")
        with self.assertRaisesRegex(ValueError, "Steam Awards"):
            builder.validate_scoped(rules)
        rules["fixture-0"].append(["div", "text", ["0"], "other"])
        with self.assertRaisesRegex(ValueError, "fixture-0"):
            builder.validate_scoped(rules)


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.out = self.folder / "nix"
        self.signer = ec.generate_private_key(ec.SECP256R1())
        self.package = self.folder / vp.STAR
        self.package.write_bytes(b"temporary test package")
        self.version = "0.8.12"
        self.manifest = dict(id=vp.PLUGIN, version=self.version, star=dict(
            size=self.package.stat().st_size, sha256=hashlib.sha256(self.package.read_bytes()).hexdigest(),
            url=f"{vp.BASE}/download/v{self.version}/{vp.STAR}"))
        self.sign()

    def sign(self):
        data = (json.dumps(self.manifest) + "\n").encode()
        r, s = decode_dss_signature(self.signer.sign(data, ec.ECDSA(hashes.SHA256())))
        (self.folder / "latest.json").write_bytes(data)
        (self.folder / "latest.json.sig").write_bytes(base64.b64encode(
            r.to_bytes(32, "big") + s.to_bytes(32, "big")) + b"\n")

    def verify(self):
        return vp.verify(self.folder, self.version, self.signer.public_key())

    def test_local_staging(self):
        with patch.object(vp, "trusted_key", return_value=self.signer.public_key()):
            vp.prepare(self.folder, self.version, "0.8.9", self.out)
            self.assertEqual({p.name for p in self.out.iterdir()}, {"latest.json", "latest.json.sig"})
            for p in self.out.iterdir():
                self.assertEqual(p.read_bytes(), (self.folder / p.name).read_bytes())
            with self.assertRaises(FileExistsError):
                vp.prepare(self.folder, self.version, "0.8.9", self.out)

    def test_trust(self):
        with self.assertRaises(InvalidSignature):
            vp.prepare(self.folder, self.version, "0.8.9", self.out)
        self.assertFalse(self.out.exists())
        (self.folder / "latest.json").write_bytes(self.verify()[0] + b" ")
        with self.assertRaises(InvalidSignature):
            self.verify()

    def test_version(self):
        for previous in (self.version, "0.9.0", "bad"):
            with self.assertRaises(ValueError):
                vp.prepare(self.folder, self.version, previous, self.out)
        self.assertFalse(self.out.exists())
        with self.assertRaises(ValueError):
            vp.verify(self.folder, "0.8.13", self.signer.public_key())

    def test_target(self):
        for url in ("https://example.invalid/" + vp.STAR, f"{vp.BASE}/download/test/{vp.STAR}",
                    f"{vp.BASE}/download/v0.8.9/{vp.STAR}"):
            self.manifest["star"]["url"] = url
            self.sign()
            with self.assertRaises(ValueError):
                self.verify()

    def test_size_and_hash(self):
        data = self.package.read_bytes()
        for altered in (data[:-1], data + b"x", data[:-1] + b"X"):
            self.package.write_bytes(altered)
            with self.assertRaises(ValueError):
                self.verify()

    def test_install_file(self):
        data = self.folder / "custom folder"
        target = data / "millennium/plugins" / vp.STAR
        with patch.object(vp, "trusted_key", return_value=self.signer.public_key()):
            content = self.package.read_bytes()
            vp.install_linux(self.folder, self.version, data)
            self.assertEqual(target.read_bytes(), content)
            target.write_bytes(b"manual copy")
            with self.assertRaises(FileExistsError):
                vp.install_linux(self.folder, self.version, data)
            self.assertEqual(target.read_bytes(), b"manual copy")
            self.assertEqual(list(target.parent.iterdir()), [target])
            self.package.write_bytes(b"changed")
            with self.assertRaises(ValueError):
                vp.install_linux(self.folder, self.version, self.out)
            self.assertFalse(self.out.exists())

    @unittest.skipUnless(os.name == "posix", "Linux symlinks")
    def test_install_symlink(self):
        target = self.out / "millennium/plugins" / vp.STAR
        target.parent.mkdir(parents=True)
        target.symlink_to(self.folder / "absent")
        with patch.object(vp, "trusted_key", return_value=self.signer.public_key()):
            with self.assertRaises(FileExistsError):
                vp.install_linux(self.folder, self.version, self.out)
            self.assertTrue(target.is_symlink())
            other = self.folder / "other"
            other.mkdir()
            (other / "millennium").symlink_to(self.out, target_is_directory=True)
            with self.assertRaises(ValueError):
                vp.install_linux(self.folder, self.version, other)

    def test_manifest_types(self):
        for field, value in [("size", True), ("size", 0), ("size", 20971521), ("sha256", 10 ** 63)]:
            with self.subTest(field=field, value=value):
                with patch.dict(self.manifest["star"], {field: value}):
                    self.sign()
                    with self.assertRaises(ValueError):
                        vp.verify_manifest(self.folder, self.version, self.signer.public_key())

    def test_nix_pin(self):
        folder = TOOLS.parents[1] / "nix"
        pin = json.loads(vp.read_limited(folder / "latest.json", 16384))
        vp.verify_manifest(folder, pin["version"], vp.trusted_key())
        self.assertGreaterEqual(vp.version(pin["version"]), vp.version("0.8.7"))

    def test_package_allowlist(self):
        folder = self.folder / "manual"
        folder.mkdir()
        for name in (*builder.DOC_NAMES, "private-note.txt"):
            (folder / name).write_text("{VERSION}", encoding="utf8")
        archive = self.folder / "sample.zip"
        with patch.object(builder, "DOCS_DIR", self.folder):
            with zipfile.ZipFile(archive, "w") as zf:
                builder.zput(zf, vp.STAR, self.package.read_bytes())
                builder.add_docs(zf, "manual")
            builder.check_archive(archive, vp.STAR, self.manifest["star"]["sha256"])
            with self.assertRaises(ValueError):
                builder.check_archive(archive, vp.STAR, "f" * 64)
            with zipfile.ZipFile(archive, "a") as zf:
                zf.writestr("extra.txt", "not for release")
            with self.assertRaises(ValueError):
                builder.check_archive(archive, vp.STAR, self.manifest["star"]["sha256"])
            with self.assertRaises(ValueError):
                builder.doc_path("installer", builder.DOC_NAMES[0])

    def test_sources(self):
        src = TOOLS.parent
        meta = tomllib.loads((src / "millennium.toml").read_text("utf8"))["plugin"]
        self.assertEqual(meta["id"], vp.PLUGIN)
        v = meta["version"]
        vp.version(v)
        info = (src / "frontend/build_info.ts").read_text("utf8")
        self.assertIn(f'VERSION = "{v}"', info)
        self.assertIn("TEST_CHANNEL = false", info)
        self.assertIn(f"v: '{v}'", (src / "webview/preload.ts").read_text("utf8"))
        build = (TOOLS / "build_plugin.py").read_text("utf8")
        compile(build, "build_plugin.py", "exec")
        self.assertIn(f'VERSION = "{v}"', build)
        self.assertIn('LANGS = ["english", "russian", "ukrainian", "polish"]', build)
        pin = json.loads((TOOLS / "installer/millennium_pin.json").read_text("utf8"))
        self.assertEqual(pin["url"], "https://github.com/SteamClientHomebrew/Installer/releases/"
                         f"download/{pin['version']}/MillenniumInstaller-Windows.exe")
        self.assertRegex(pin["sha256"], r"^[0-9a-f]{64}$")
        self.assertTrue(builder.pin_ok(pin))
        self.assertFalse(builder.pin_ok(dict(pin, version="v0.0.0")))
        self.assertFalse(builder.pin_ok(dict(pin, signature="Valid|other")))
        self.assertFalse(builder.pin_ok(dict(pin, url="https://example.invalid/installer.exe")))
        for key, bad in (("signature", pin["signature"].replace("CN=", "CN=Fake ")),
                         ("signature", pin["signature"] + "\n"), ("size", 0), ("size", True),
                         ("size", builder.MILL_LIMIT + 1), ("checked", " "), ("sha256", int("1"*64))):
            with self.subTest(key=key, bad=bad):
                self.assertFalse(builder.pin_ok(dict(pin, **{key: bad})))

    def test_millennium_signature_failure_is_final(self):
        pin = json.loads((TOOLS / "installer/millennium_pin.json").read_text("utf8"))
        result = builder.subprocess.CompletedProcess([], 1, pin["signature"].encode())
        with patch.object(builder.platform, "system", return_value="Windows"), \
             patch.dict(os.environ, {"SystemRoot": str(self.folder)}), \
             patch.object(builder.subprocess, "run", return_value=result) as run:
            self.assertFalse(builder.check_authenticode(self.package)[0])
            self.assertNotIn(str(self.package), " ".join(run.call_args.args[0]))
            result.returncode = 0
            self.assertTrue(builder.check_authenticode(self.package)[0])
            result.stdout = b"unexpected output\n" + result.stdout
            self.assertFalse(builder.check_authenticode(self.package)[0])

    def test_windows_archive_instructions(self):
        with patch.object(builder, "DOCS_DIR", TOOLS / "release"):
            for kind in ("installer", "manual"):
                archive = self.folder / (kind + ".zip")
                with zipfile.ZipFile(archive, "w") as zf:
                    builder.add_docs(zf, kind)
                with zipfile.ZipFile(archive) as zf:
                    self.assertCountEqual(zf.namelist(), builder.DOC_NAMES)
                    for name in builder.DOC_NAMES:
                        text = zf.read(name).decode("utf-8-sig")
                        self.assertIn("v" + builder.VERSION, text)
                        self.assertIn("SHA-256", text)
                        self.assertNotIn("{VERSION}", text)
                        if kind == "installer":
                            self.assertIn("Authenticode", text)
                            self.assertIn(builder.BASE_NAME + ".exe", text)
                        else:
                            self.assertIn(builder.STAR_NAME, text)

    def test_millennium_pin_confirmation_and_replace(self):
        pin = json.loads((TOOLS / "installer/millennium_pin.json").read_text("utf8"))
        dest = self.folder / "pin.json"
        dest.write_bytes(b"{}")
        payload = self.package.read_bytes()
        asset = dict(name=builder.MILL_EXE, browser_download_url=pin["url"], size=len(payload),
                     digest="sha256:" + hashlib.sha256(payload).hexdigest())
        def run_update(answer, signed=True):
            release = json.dumps(dict(tag_name=pin["version"], assets=[asset])).encode()
            with patch.object(builder.platform, "system", return_value="Windows"), \
                 patch.object(builder, "MILL_PIN", str(dest)), patch.object(builder, "say"), \
                 patch("urllib.request.urlopen", side_effect=[io.BytesIO(release), io.BytesIO(payload)]), \
                 patch.object(builder, "check_authenticode", return_value=(signed, pin["signature"])), \
                 patch("builtins.input", return_value=answer):
                return builder.update_millennium_pin()
        self.assertEqual(run_update("y", signed=False), 2)
        self.assertEqual(run_update("no"), 1)
        with patch.dict(asset, size=1):
            self.assertEqual(run_update("y"), 2)
        with patch.dict(asset, digest="sha256:" + "0"*64):
            self.assertEqual(run_update("y"), 2)
        with patch.object(builder.os, "replace", side_effect=PermissionError):
            with self.assertRaises(PermissionError):
                run_update("y")
        self.assertEqual(dest.read_bytes(), b"{}")
        self.assertEqual(run_update("y"), 0)
        self.assertTrue(builder.pin_ok(json.loads(dest.read_text("utf8"))))


if __name__ == "__main__":
    unittest.main()
