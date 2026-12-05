/* ── upstream release ──────────────────────────────────────────────────────
 *
 * Bitcoin Cash Node (BCHN). Pinned release, the commit its tag resolves to,
 * and the SHA256 of each linux-gnu release tarball. The Dockerfile verifies
 * the tarball it downloads against the entry for the architecture it is
 * building and fails if they disagree. These move together or not at all.
 *
 * How each hash was established for 29.2.0:
 *   - downloaded both tarballs from the GitHub release and recomputed SHA256;
 *   - compared with the digest GitHub reports for each release asset;
 *   - compared with SHA256SUMS.29.2.0.asc as signed by TWO release signers,
 *     published in gitlab.com/bitcoin-cash-node/announcements under
 *     release-sigs/29.2.0/. Both signatures verified good with gpg:
 *       D465135F97D0047E18E99DC321810A542031C02C  Calin Culianu
 *       BA578BC691D53253036D02C8A93E50646A20ED95  im_uname
 * All four agreed for both architectures.
 *
 * NOT independently established: the provenance of those two keys. Both are
 * listed in contrib/gitian-signing/keys.txt in the BCHN repository at the
 * v29.2.0 tag, and that is the only source they were checked against — so
 * the signatures prove the sums came from keys the BCHN repo names, which
 * rests on that repository not being compromised. The signatures are checked
 * by hand at pin time; the Docker build checks only the pinned hash.
 *
 * `bchnCommit` is what the (lightweight) v29.2.0 tag pointed at when pinned,
 * recorded so a moved tag is detectable.
 */
export const bchnVersion = '29.2.0'
export const bchnCommit = '07576013c91ff4a3a74acd85f189c69121cdad1b'

export const bchnSha256 = {
  x86_64: '23bbe9ff749136a9b832a2a59023ce76a5391322c1ea2f4f24b5b91f035081bc',
  aarch64: '27e177e5a07dc78c2c0d18798ea2e3925111955509ecdc476e828e7ce8f46383',
} as const

/* ── ports ─────────────────────────────────────────────────────────────────
 *
 * BCHN's own mainnet defaults (P2P 8333, RPC 8332), confirmed against the
 * 29.2.0 binary's `-help`, so documentation written for bitcoind applies
 * unchanged. ZeroMQ has no upstream default; 28332 is the conventional
 * Bitcoin-family choice and what the community BCHN package uses.
 *
 * Versions before 29.2.0:0 used RPC 9002 and ZMQ 7002. The migration in
 * versions/current.ts retires those bindings.
 */
export const p2pPort = 8333
export const rpcPort = 8332
export const zmqPort = 28332

export const mountpoint = '/data'
export const mainVolumeId = 'main'

/* Where bitcoind keeps its datadir inside the volume. Unchanged from the
 * first release, so an existing chain (and any wallet.dat) is picked up in
 * place on update. */
export const dataSubdir = 'bitcoin-cash'

/* ── ids ───────────────────────────────────────────────────────────────────
 *
 * These are an API. A dependent package (the BCH solo-mining dashboard)
 * imports them to find this node's RPC and ZeroMQ, to read its cookie, and to
 * depend on its health checks. Renaming one breaks that package.
 *
 * Host ids are kept from the first release so existing addresses survive.
 *
 * This package is a NODE. It binds no stratum port and reserves no mining
 * ids; those belong to whatever package mines against it.
 */
export const p2pHostId = 'p2p'
export const rpcHostId = 'rpc'
export const zmqHostId = 'zmq'

export const p2pInterfaceId = 'p2p'
export const rpcInterfaceId = 'rpc'

/* The directory (inside the `main` volume) where bitcoind writes its RPC auth
 * cookie, and the cookie's file name. Public API: a dependent mounts this
 * subdirectory read-only and authenticates with the cookie instead of needing
 * a credential issued to it. Kept out of the datadir so that mount exposes
 * nothing else. bitcoind writes a fresh cookie on every start, so a dependent
 * must read it per call, never cache it. The cookie's username is
 * `__cookie__`. */
export const rpcCookieSubdir = 'rpc'
export const rpcCookieFile = '.cookie'

// Health check ids, also part of the cross-package contract. Unchanged from
// the first release.
export const healthCheckIds = {
  node: 'bitcoind',
  sync: 'sync',
} as const

export const imageId = 'bitcoin-cash'

/* BCHN's minimum prune target in MiB (`-prune` refuses lower values). */
export const minPruneMiB = 550
