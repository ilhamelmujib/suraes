# The Suraes release that the flake installs. Written by tools/nix.sh from the
# release's SHA256SUMS; do not edit by hand.
{
  version = "0.7.0";
  archives = {
    x86_64-linux = {
      url = "https://github.com/ilhamelmujib/suraes/releases/download/v0.7.0/suraes-0.7.0-x86_64-linux.tar.gz";
      sha256 = "f21dc3c14a48933f27e0f68343e950e7bf424f9f1d35fdde6e5b183c52294d8a";
    };
    aarch64-linux = {
      url = "https://github.com/ilhamelmujib/suraes/releases/download/v0.7.0/suraes-0.7.0-aarch64-linux.tar.gz";
      sha256 = "b61f64c981f39a4af06c9dc9d41cbb36c4fc664bcd03a6903b78dc3bb7c67e8d";
    };
    x86_64-darwin = {
      url = "https://github.com/ilhamelmujib/suraes/releases/download/v0.7.0/suraes-0.7.0-x86_64-macos.tar.gz";
      sha256 = "1a33ff6f63a4d957be14b01bfafbea60db84bc0e49cfe2fa26614a64c31b5fb4";
    };
    aarch64-darwin = {
      url = "https://github.com/ilhamelmujib/suraes/releases/download/v0.7.0/suraes-0.7.0-aarch64-macos.tar.gz";
      sha256 = "f0dc77db2cc5ca398d28bd772201b00acab64de5ac885235040fbb60dc1f6390";
    };
  };
}
