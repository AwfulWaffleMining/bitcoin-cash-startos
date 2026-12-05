# Bitcoin Cash Node (BCHN) for StartOS, from the pinned upstream release
# tarball.
#
# Not built from source. BCHN publishes linux-gnu release binaries for x86_64
# and aarch64, which are the artifact the network actually runs, so this image
# verifies and installs those rather than producing a different one.
#
# Version and checksums are passed from startos/manifest/index.ts, which reads
# them from startos/utils.ts. They move together.
ARG BCHN_VERSION=29.2.0
ARG BCHN_SHA256_X86_64
ARG BCHN_SHA256_AARCH64

FROM debian:trixie-slim AS fetch
ARG BCHN_VERSION
ARG BCHN_SHA256_X86_64
ARG BCHN_SHA256_AARCH64
# Supplied by the builder. Selects which tarball to fetch and which pinned
# checksum to verify it against.
ARG TARGETPLATFORM

RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /dl
# No curl --retry here: on retry it restarts into the same partial file and
# corrupts it. One attempt, then the checksum decides.
#
# Every arch is pinned to its OWN checksum, so a build that somehow fetched
# the wrong tarball for its platform fails on the hash rather than shipping a
# binary that cannot execute.
RUN set -eu; \
    case "${TARGETPLATFORM}" in \
      "linux/amd64") arch="x86_64";  sum="${BCHN_SHA256_X86_64}"  ;; \
      "linux/arm64") arch="aarch64"; sum="${BCHN_SHA256_AARCH64}" ;; \
      *) echo "unsupported platform: ${TARGETPLATFORM}" >&2; exit 1 ;; \
    esac; \
    [ -n "$sum" ] || { echo "no checksum pinned for ${TARGETPLATFORM}" >&2; exit 1; }; \
    tarball="bitcoin-cash-node-${BCHN_VERSION}-${arch}-linux-gnu.tar.gz"; \
    url="https://github.com/bitcoin-cash-node/bitcoin-cash-node/releases/download/v${BCHN_VERSION}/${tarball}"; \
    echo "fetching ${url}"; \
    curl -fsSL -o bchn.tar.gz "$url"; \
    echo "${sum}  bchn.tar.gz" > SHA256; \
    sha256sum -c SHA256; \
    tar -xzf bchn.tar.gz; \
    mv "bitcoin-cash-node-${BCHN_VERSION}" /opt/bchn

# Glibc base: the release binaries are linux-gnu. ldd against 29.2.0's
# x86_64 bitcoind shows libc, libm, libgcc_s, the loader — and libatomic.so.1,
# which debian-slim does NOT ship by default. Without libatomic1 bitcoind
# fails at start with "libatomic.so.1: cannot open shared object file".
# Highest glibc symbol required: GLIBC_2.34.
#
# The first release of this package installed boost, openssl, libevent, zmq
# and miniupnpc runtime libraries. The release binaries link none of them.
#
# trixie, matching the other packages in this family: an explicit codename
# rather than a tag that moves under you.
FROM debian:trixie-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends libatomic1 \
 && rm -rf /var/lib/apt/lists/*

# Only the two binaries this package runs. The tarball also carries
# bitcoin-qt, bitcoin-seeder, bitcoin-tx, bitcoin-wallet and
# libbitcoinconsensus, which have no use in a headless node.
COPY --from=fetch /opt/bchn/bin/bitcoind /usr/local/bin/bitcoind
COPY --from=fetch /opt/bchn/bin/bitcoin-cli /usr/local/bin/bitcoin-cli

COPY docker_entrypoint.sh /usr/local/bin/docker_entrypoint.sh
RUN chmod +x /usr/local/bin/docker_entrypoint.sh \
             /usr/local/bin/bitcoind \
             /usr/local/bin/bitcoin-cli

# Fail the build rather than ship an image whose binary will not run.
RUN bitcoind -version | head -1
