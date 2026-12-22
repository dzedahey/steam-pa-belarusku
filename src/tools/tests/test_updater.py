"""Run in memory. No Steam, network requests, signing key or host file operations by the updater."""
import hashlib
import json
import sys
from pathlib import Path

from lupa.lua54 import LuaRuntime
from lupa.luajit21 import LuaRuntime as JIT

HERE = Path(__file__).resolve().parent
SRC = HERE.parents[1]
KEY = (HERE.parent / "release/public_key.txt").read_text("ascii").strip()
STAR = "by.dzedahey.steam-be.star"


def runtime(engine, real=False):
    lua = engine(encoding=None, register_eval=False, register_builtins=False)
    template = (SRC / "inject/main.lua.tpl").read_text("utf8")
    for name, value in {"PUBKEY": KEY, "TESTCHAN": "false", "VERSION": "0.8.7",
                        "CODEC": "", "INJECT": "window.LocalizationManager="}.items():
        template = template.replace(f"@@{name}@@", value)
    lua.globals().MAIN = template.encode()
    lua.globals().sha2 = lua.table_from({b"digest256": lambda b: hashlib.sha256(b).digest()})
    if real:
        lua.execute(b'REAL_FFI = require("ffi"); NOTEST = true')
    lua.execute((HERE / "updater_harness.lua").read_bytes())
    if real:
        lua.execute(b'package.loaded.ffi = REAL_FFI')
    return lua


def check_bcrypt():
    # Public, signed v0.8.7 manifest, canonical LF even on Windows. No private credentials.
    lua = runtime(JIT, real=True)
    url = "https://github.com/dzedahey/steam-pa-belarusku/releases"
    obj = dict(date="2026-12-17", id=STAR[:-5], notes=f"{url}/tag/v0.8.7", version="0.8.7",
               star=dict(sha256="4d268b9c555d90051156f1b5c0314543f80ff3a745eacb89739d0f0d5c2e709e",
                         size=8491078, url=f"{url}/download/v0.8.7/{STAR}"))
    lua.globals().manifest = (json.dumps(obj, sort_keys=True, indent=1) + "\n").encode()
    lua.globals().signature = b"3Z5qUMySI2Y5xaqqK5ObhSeDgWDmvbwrQmTfibidqXJEpVhK9UU8Zl9EWRNJ8ONNCyZ/la16uQhd+ScaVRYLbQ=="
    lua.execute(b'''
        SETSTAR("old")
        LOAD("0.8.6")
        WR("/remote/latest/latest.json", manifest)
        WR("/remote/latest/latest.json.sig", signature)
        WR("/remote/v0.8.7/by.dzedahey.steam-be.star", "broken")
        local r = be_update(true, "stable")
        assert(r == "ERR_HASH" and DOWNLOADS == 1 and STAR() == "old", r)
        WR("/remote/latest/latest.json", manifest .. " ")
        assert(be_update(true, "stable") == "ERR_SIG" and DOWNLOADS == 1 and STAR() == "old")
    ''')
    print("Windows BCrypt accepted public manifest, rejected incorrect package and changed bytes")


if __name__ == "__main__":
    for engine in (LuaRuntime, JIT):
        count = runtime(engine).execute((HERE / "updater_scenarios.lua").read_bytes())
        print(engine.__module__, count, "checks passed")
    if sys.platform == "win32":
        check_bcrypt()
