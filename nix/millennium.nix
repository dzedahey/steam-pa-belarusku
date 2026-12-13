# Millennium for Steam's 64-bit SteamRT3 client (steamrt64/steam), the Linux default since late 2026.
# shortcut: nixpkgs' millennium (3.6.2) only hooks the 32-bit client; drop this once nixpkgs ships >= 3.7.0.
# Adapted from nixpkgs pkgs/by-name/mi/millennium/package.nix, built 64-bit only.
{
  lib,
  stdenv,
  stdenvNoCC,
  fetchFromGitHub,
  cmake,
  ninja,
  pkg-config,
  bun,
  nodejs,
  rustPlatform,
  writableTmpDirAsHomeHook,
  libx11,
  libxi,
  libxtst,
  re2,
  openssl,
  curl,
  minizip-ng,
  bzip2,
  xz,
  zstd,
  nlohmann_json,
  zlib,
  luajit,
}:
stdenv.mkDerivation (finalAttrs: {
  pname = "millennium";
  version = "3.7.0";

  __structuredAttrs = true;
  strictDeps = true;

  src = fetchFromGitHub {
    owner = "SteamClientHomebrew";
    repo = "Millennium";
    tag = "v${finalAttrs.version}";
    hash = "sha256-W7QYDRVxsAAxHIDlwDmDrpIiS3jAGiDT52vkL9Ji1pY=";
  };

  typescript-deps = stdenvNoCC.mkDerivation {
    pname = "millennium-typescript-deps";
    inherit (finalAttrs) src version;
    sourceRoot = "${finalAttrs.src.name}/src/typescript";
    nativeBuildInputs = [writableTmpDirAsHomeHook bun];
    buildPhase = ''
      bun install --frozen-lockfile --ignore-scripts --no-progress --os="*" --cpu="*"
      (cd ttc && bun node_modules/.bin/rollup -c)
    '';
    installPhase = ''
      mkdir -p $out
      for dir in "./." "ttc" "sdk" "frontend"; do
        mkdir -p "$out/src/typescript/$dir"
        cp -r "$dir/node_modules" "$out/src/typescript/$dir/node_modules"
      done
      cp -r "ttc/dist" "$out/src/typescript/ttc/dist"
    '';
    outputHashMode = "recursive";
    outputHashAlgo = "sha256";
    outputHash = "sha256-HrgEEmrBjirAkOv6v2qe3XWsNlNuCUOTbOkUfUuCRP4=";
  };

  cargoRoot = "src/instrumentation/loopback";
  cargoDeps = rustPlatform.fetchCargoVendor {
    inherit (finalAttrs) src cargoRoot;
    hash = "sha256-S3ScLyZQiCFE6oOG83x8HH/OShhOby3z29e9xgvVcdw=";
  };

  nativeBuildInputs = [
    cmake
    ninja
    pkg-config
    bun
    nodejs
    rustPlatform.cargoSetupHook
    rustPlatform.rust.cargo
    rustPlatform.rust.rustc
  ];

  buildInputs = [
    libx11
    libxi
    libxtst
    re2
    openssl
    curl
    minizip-ng
    bzip2
    xz
    zstd
    nlohmann_json
    zlib
    luajit
  ];

  cmakeFlags = [
    (lib.cmakeBool "DISTRO_NIX" true)
    (lib.cmakeBool "MILLENNIUM_LINUX_X64" true)
    (lib.cmakeBool "MILLENNIUM_BUILD_TESTS" false)
  ];

  postPatch = ''
    substituteInPlace src/system/environment.cc \
      --replace-fail "/usr/lib/millennium/libmillennium_x64.so" "${placeholder "out"}/lib/libmillennium_x64.so"
    substituteInPlace src/bootstrap/linux/libmillennium_bootstrap_x64.c \
      --replace-fail '"/usr/lib/millennium"' '"${placeholder "out"}/lib"'

    cp -r ${finalAttrs.typescript-deps}/src .
    chmod -R u+w src/typescript/ttc/dist
    patchShebangs src/typescript/node_modules
    for dir in "ttc/" "sdk/" "frontend/"; do
      (cd "src/typescript/$dir" && bun run build)
    done
  '';

  installPhase = ''
    runHook preInstall
    mkdir -p $out/lib
    for f in libmillennium_x64.so libmillennium_luavm_x64 libmillennium_bootstrap_x64.so \
             libmillennium_hhx64.so libmillennium_bootstrap_hhx64.so libmillennium_pvs64; do
      install -Dm555 $(find . -name "$f" -type f | head -1) $out/lib/$f
    done
    runHook postInstall
  '';

  meta = {
    homepage = "https://github.com/SteamClientHomebrew/Millennium";
    license = lib.licenses.mit;
    description = "Modding framework for the Steam client (64-bit SteamRT3 build)";
    platforms = ["x86_64-linux"];
  };
})
