# The suraes compiler on Ubuntu, installed from a release archive that is checked
# against the release's SHA256SUMS. gcc is the linker suraes uses.
#
#     docker run --rm -v "$PWD":/work ghcr.io/ilhamelmujib/suraes run hello.sur
FROM ubuntu:26.04@sha256:a8417def3fc37c2d8cf513fe69ef871d415a45a27847779fae461c5047710edd

ARG VERSION
ARG TARGETARCH

LABEL org.opencontainers.image.title="suraes" \
      org.opencontainers.image.description="The suraes compiler" \
      org.opencontainers.image.source="https://github.com/ilhamelmujib/suraes" \
      org.opencontainers.image.url="https://ilhamelmujib.github.io/suraes/" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.licenses="Apache-2.0 AND LicenseRef-suraes-Binary"

RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl gcc libc6-dev \
 && rm -rf /var/lib/apt/lists/*

RUN set -eu; \
    case "$TARGETARCH" in \
      amd64) arch=x86_64 ;; \
      arm64) arch=aarch64 ;; \
      *) echo "no suraes release for $TARGETARCH" >&2; exit 1 ;; \
    esac; \
    name="suraes-$VERSION-$arch-linux"; \
    base="https://github.com/ilhamelmujib/suraes/releases/download/v$VERSION"; \
    cd /tmp; \
    curl -fsSL --retry 3 -O "$base/$name.tar.gz" -O "$base/SHA256SUMS"; \
    grep " $name.tar.gz\$" SHA256SUMS | sha256sum -c -; \
    tar -xzf "$name.tar.gz" -C /opt; \
    ln -s "/opt/$name" /opt/suraes; \
    ln -s /opt/suraes/bin/suraes /usr/local/bin/suraes; \
    rm -f "$name.tar.gz" SHA256SUMS; \
    suraes version

WORKDIR /work
ENTRYPOINT ["suraes"]
CMD ["version"]
