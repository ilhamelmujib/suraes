{
  description = "suraes: a compiled programming language for AI and systems work";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs }:
    let
      sources = import ./nix/sources.nix;
      systems = builtins.attrNames sources.archives;
      forAll =
        f:
        nixpkgs.lib.genAttrs systems (
          system:
          f (
            import nixpkgs {
              inherit system;
              # the suraes binaries are free to use but not open source: allow
              # this one package, nothing else
              config.allowUnfreePredicate = pkg: nixpkgs.lib.getName pkg == "suraes";
            }
          )
        );
    in
    {
      packages = forAll (pkgs: rec {
        suraes = pkgs.callPackage ./nix/package.nix { inherit sources; };
        default = suraes;
      });

      apps = forAll (pkgs: rec {
        suraes = {
          type = "app";
          program = "${self.packages.${pkgs.stdenv.hostPlatform.system}.suraes}/bin/suraes";
        };
        default = suraes;
      });

      overlays.default = final: prev: {
        suraes = self.packages.${prev.stdenv.hostPlatform.system}.suraes;
      };
    };
}
