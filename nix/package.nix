# The Suraes release archive for this system, as a Nix package. The archive is
# checked against the sum in sources.nix (from the release's signed SHA256SUMS).
{
  lib,
  stdenv,
  fetchurl,
  autoPatchelfHook,
  makeWrapper,
  git,
  sources,
}:

let
  system = stdenv.hostPlatform.system;
  archive = sources.archives.${system} or (throw "Suraes has no release for ${system}");
in
stdenv.mkDerivation {
  pname = "suraes";
  version = sources.version;

  src = fetchurl { inherit (archive) url sha256; };

  nativeBuildInputs = [ makeWrapper ] ++ lib.optionals stdenv.hostPlatform.isLinux [ autoPatchelfHook ];

  dontConfigure = true;
  dontBuild = true;
  dontStrip = true;

  installPhase = ''
    runHook preInstall
    install -Dm755 bin/suraes $out/bin/suraes
    mkdir -p $out/share/suraes $out/share/doc/suraes $out/share/licenses/suraes
    cp -r examples wasm $out/share/suraes/
    cp README.md CHANGELOG.md $out/share/doc/suraes/
    cp LICENSE LICENSE-APACHE LICENSE-BINARY.md $out/share/licenses/suraes/
    runHook postInstall
  '';

  # Suraes links programs with the C toolchain (`cc`) and runs `git` for packages
  # and `suraes new`. On Linux they come from Nix; on macOS the Xcode Command Line
  # Tools provide them, as for the Homebrew formula.
  postFixup =
    if stdenv.hostPlatform.isLinux then
      ''
        wrapProgram $out/bin/suraes \
          --prefix PATH : ${lib.makeBinPath [ stdenv.cc ]} \
          --suffix PATH : ${lib.makeBinPath [ git ]}
      ''
    else
      "";

  doInstallCheck = true;
  installCheckPhase = ''
    $out/bin/suraes version | grep -q "[Ss]uraes ${sources.version}"
  '';

  meta = {
    description = "Compiled programming language for AI and systems work";
    homepage = "https://ilhamelmujib.github.io/suraes/";
    changelog = "https://github.com/ilhamelmujib/suraes/blob/main/releases/${sources.version}.md";
    # the binaries are under the Suraes Binary License (free to use and
    # redistribute, not open source); the standard library, examples and
    # documentation in the archive under Apache-2.0
    license = [
      lib.licenses.unfreeRedistributable
      lib.licenses.asl20
    ];
    sourceProvenance = [ lib.sourceTypes.binaryNativeCode ];
    platforms = builtins.attrNames sources.archives;
    mainProgram = "suraes";
  };
}
