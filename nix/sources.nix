# The suraes release that the flake installs. Written by tools/nix.sh from the
# release's SHA256SUMS; do not edit by hand.
{
  version = "0.6.0";
  archives = {
    x86_64-linux = {
      url = "https://github.com/ilhamelmujib/suraes/releases/download/v0.6.0/suraes-0.6.0-x86_64-linux.tar.gz";
      sha256 = "302e10ca31326e91efa4bdf588718123acce6d8bb5509cbee222cf4423bc56d0";
    };
    aarch64-linux = {
      url = "https://github.com/ilhamelmujib/suraes/releases/download/v0.6.0/suraes-0.6.0-aarch64-linux.tar.gz";
      sha256 = "2608e75a496194f70014bc6aa2ed0c5ff9744c67ccd34b831844e9dcda96ec6f";
    };
    x86_64-darwin = {
      url = "https://github.com/ilhamelmujib/suraes/releases/download/v0.6.0/suraes-0.6.0-x86_64-macos.tar.gz";
      sha256 = "6ea4949ccad0b8751a69aa0c6fd3546687a9281e534a35764fb07c929e9a85b1";
    };
    aarch64-darwin = {
      url = "https://github.com/ilhamelmujib/suraes/releases/download/v0.6.0/suraes-0.6.0-aarch64-macos.tar.gz";
      sha256 = "fec84dae73ba5e63690579c891176601ca4b456d739e3ccea4f2b92e22a09dbb";
    };
  };
}
