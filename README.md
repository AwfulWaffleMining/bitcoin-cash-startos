# bitcoin-cash-startos

A StartOS service package for [Bitcoin Cash Node](https://github.com/bitcoin-cash-node/bitcoin-cash-node)
(BCHN).

This file is the technical reference for an agent or administrator working on the package.
End-user documentation lives in `instructions.md`; conventions and hard-won constraints live in
`AGENTS.md`; the version-bump procedure is in `UPDATING.md`; outstanding work is tracked in this
repository's GitHub issues.

## What it runs

BCHN **29.2.0**, installed from the official `linux-gnu` release tarballs for **x86_64 and
aarch64**, verified against SHA256 values pinned in `startos/utils.ts`. The Dockerfile selects the
tarball and its checksum from `TARGETPLATFORM` and fails if no hash is pinned for the platform.

Each pinned hash was recomputed from the download, matched GitHub's asset digest, and matched the
`SHA256SUMS.29.2.0.asc` files signed by two BCHN release signers (signatures verified with gpg).
Those signers' keys were checked only against the BCHN repository's own `keys.txt`; see
`utils.ts`.

The runtime image is `debian:trixie-slim` plus `libatomic1`, which `bitcoind` links.

**BCHN 29.x expires.** `getblockchaininfo.upgrade_status.software_expiration_time` is 1810382400
(about 15 May 2027). The package must move to BCHN 30 before then.

## Scope: a node

This package runs a node. It binds no stratum port and carries no mining settings; the BCH
solo-mining dashboard is a separate package that depends on this one. The node wallet exists but
is **disabled by default** (`disablewallet=1`); see "Wallet" below.

## Layout

| path                               | role                                                                 |
| ---------------------------------- | -------------------------------------------------------------------- |
| `startos/utils.ts`                 | version, commit, checksums, ports, ids, paths. **Cross-package API** |
| `startos/manifest/`                | package metadata and descriptions                                    |
| `startos/main.ts`                  | daemon definition, the two health checks, rebuild consumption        |
| `startos/interfaces.ts`            | P2P (always), RPC and ZMQ (only when sharing)                        |
| `startos/actions/config.ts`        | Settings                                                             |
| `startos/actions/rpcUser.ts`       | create and revoke per-consumer RPC users                             |
| `startos/actions/rebuild.ts`       | Rebuild Chain Data                                                   |
| `startos/fileModels/store.json.ts` | the package's state and defaults                                     |
| `startos/init/seedFiles.ts`        | fills in store defaults; generates no credential                     |
| `startos/backups.ts`               | what is and is not backed up                                         |
| `startos/versions/current.ts`      | 29.2.0:0, and the migration from 29.0.0:0                            |
| `docker_entrypoint.sh`             | validates, writes `bitcoin.conf`, supervises bitcoind                |
| `Dockerfile`                       | fetch, verify, install the release binaries                          |

## Ports and interfaces

| port  | host id | purpose                         | exposure                                                           |
| ----- | ------- | ------------------------------- | ------------------------------------------------------------------ |
| 8333  | `p2p`   | P2P                             | always bound and exported (`p2p` interface)                        |
| 8332  | `rpc`   | JSON-RPC                        | bound and exported (`rpc` interface) only when **Share RPC** is on |
| 28332 | `zmq`   | ZeroMQ `hashblock` + `rawblock` | bound **bridge-only, never exported**, only when Share RPC is on   |

8333 and 8332 are BCHN's mainnet defaults, confirmed against the 29.2.0 binary's `-help`.

With Share RPC **off**, `bitcoin.conf` has `rpcbind=127.0.0.1` and no `zmqpub*` lines, and no RPC
or ZMQ binding exists. That is deliberate: a listener on `0.0.0.0` is reachable by every other
service on the box even without a StartOS binding. Verified: with sharing off the real binary
listens on `127.0.0.1:8332` only.

With Share RPC **on**, RPC binds `0.0.0.0` with `rpcallowip` for loopback and the RFC1918 ranges.
StartOS decides LAN/Tor exposure of the exported `rpc` interface. ZeroMQ binds `0.0.0.0:28332`
inside the container; its StartOS binding has no interface, so it is reachable on the bridge only.
Dependents resolve both with `sdk.host.getBridgeAddress` using the host ids and internal ports
from `utils.ts`. The `rpcallowip` ranges are carried over from litecoin-startos and were **not**
observed on StartOS hardware; if a dependent's calls are refused with HTTP 403, the bridge source
address is the first thing to check.

The first release used RPC 9002 and ZMQ 7002 (exported to the LAN). The 29.2.0:0 migration retires
both bindings.

## Health checks

**`bitcoind`** — port-listening on 8332, 120-second grace period.

**`sync`** — `bitcoin-cli getblockchaininfo` inside the container (cookie auth via
`rpccookiefile` in the conf), reporting in this order:

- `initialblockdownload === false` → success, with the height
- no headers yet → loading, "fetching the header chain"
- `blocks >= headers` → loading, naming the height and what is being waited on
- headers grew by more than 10 since the last probe → loading, reporting the header count
- otherwise → loading, block height over header height as a percentage

Never `verificationprogress`; the phases are separated by how fast `headers` grows, never by
whether it stopped; `blocks >= headers` is its own branch because it is the terminal state. All
three are inherited fixes; `AGENTS.md` says why.

## Configuration

State lives in `store.json` on the `main` volume and is rendered into
`bitcoin-cash/bitcoin.conf` by the entrypoint on every start. The conf is **regenerated each
time** and excluded from backups. It is mode 600 and contains no password.

| Settings field           | conf                        | default                    |
| ------------------------ | --------------------------- | -------------------------- |
| Share RPC (`shareRpc`)   | rpcbind/rpcallowip/zmqpub\* | off                        |
| Accept inbound peers     | `listen`                    | on                         |
| Enable the node wallet   | `disablewallet`             | off (`disablewallet=1`)    |
| Prune to (MiB)           | `prune`                     | 0 (0 or ≥ 550)             |
| Transaction index        | `txindex`                   | off (exclusive with prune) |
| Database cache (MiB)     | `dbcache`                   | 450 (BCHN default)         |
| Maximum peer connections | `maxconnections`            | 125 (BCHN default)         |

Always written: `server=1`, `port`, `rpcport`, `rpccookiefile=/data/rpc/.cookie`,
`listenonion=0` (no Tor control port in the container), one `rpcauth=` per RPC user.

Saving Settings or changing RPC users restarts the daemon (main reads the store with `.const()`).
The entrypoint validates everything before its first write; ShellCheck-clean and tested under
dash.

## RPC credentials

**No password is stored anywhere.**

- **Local callers and dependents on this server** use the cookie bitcoind writes at
  `rpc/.cookie` in the `main` volume (`rpcCookieSubdir`/`rpcCookieFile` in `utils.ts`), user
  `__cookie__`. It is rewritten every start; read it per call. A dependent mounts the `rpc`
  subdirectory read-only, which exposes nothing else of this volume.
- **External consumers** each get an `rpcauth=<user>:<salt>$<hmac>` entry from **Generate RPC
  User**. The password is shown once and is unrecoverable. Revoke with **Delete RPC User**.

Verified against BCHN 29.2.0: a generated `rpcauth` entry authenticates; a wrong password gets
`Authorization failed`; the cookie is written alongside `rpcauth` users.

BCHN 29.2.0 also supports `rpcwhitelist` (per-user method allowlists; a disallowed call returns
HTTP 403, verified). It is not used yet; restricting a dashboard's user to mining methods is a
GitHub issue.

## Wallet

`disablewallet=1` unless **Enable the node wallet** is on. Verified: with it set, wallet RPCs return
`Method not found` and no `wallets/` directory is created on a fresh datadir. An existing
`wallets/` (every 29.0.0:0 install has one, since BCHN creates `wallet.dat` automatically) is left
on disk, kept in backups, and never touched by Rebuild Chain Data.

## Rebuild Chain Data

One action, allowed only while stopped, with three modes recorded in `store.json` as `rebuild`:

| mode         | effect on next start                                                         |
| ------------ | ---------------------------------------------------------------------------- |
| `chainstate` | `-reindex-chainstate`                                                        |
| `reindex`    | `-reindex`                                                                   |
| `redownload` | entrypoint deletes `blocks/`, `chainstate/`, `indexes/`, then a normal start |

main reads `rebuild` once, resets it to `none` before starting the daemon, and passes `REBUILD` to
the entrypoint. `rebuild` is excluded from main's `.const()` read so that reset does not restart
the service. BCHN resumes an interrupted `-reindex` on its own.

## Backups

Kept: `store.json` and `bitcoin-cash/wallets/`. Excluded by name: `blocks/`, `chainstate/`,
`indexes/`, `gbt/`, `debug.log`, `peers.dat`, `banlist.dat`, `mempool.dat`, `dsproofs.dat`,
`fee_estimates.dat`, `.lock`, `bitcoind.pid`, `bitcoin.conf`, and the `rpc/` cookie directory. The
names were checked against a real 29.2.0 mainnet datadir. A restore brings back settings, RPC users
and wallet; the chain syncs again.

## Migration from 29.0.0:0

- Same package id, volume, datadir path, host ids, image id and health-check ids.
- `store.json` did not exist; `seedFiles` writes defaults (sharing off, wallet off).
- The old `bitcoin.conf` (with the fixed password) is overwritten on first start.
- Bindings for RPC 9002 and ZMQ 7002 are retired; the old `sync-confirm` task is cleared.
- **Breaking for anything that used the old RPC**: the password `bchpass123` no longer works and
  the RPC is closed until Share RPC is turned on.

## Building

```bash
npm ci
npm run check         # tsc --noEmit
npm run i18n:check    # dictionary current, every language complete
shellcheck -s sh docker_entrypoint.sh
make                  # needs Docker usable by your user and docker buildx
```

## Status

Verified locally against the real BCHN 29.2.0 x86_64 binary: the checksums (download, GitHub
digest, two signed sums), library dependencies, `initialblockdownload`, cookie and `rpcauth` auth,
`rpcwhitelist`, `disablewallet`, the entrypoint's generated conf under dash (brief mainnet start,
RPC answered through the cookie, clean exit on SIGTERM), and the backup file names. `tsc`,
`prettier --check`, `i18n:check` and `shellcheck -s sh` pass.

Not verified locally: the Docker build and `s9pk pack` (CI is the check; the WSL user here cannot
use the Docker socket), the aarch64 binary (never executed), the 29.0.0:0 → 29.2.0:0 migration on
a real StartOS install, and RPC/ZMQ reachability across the StartOS bridge.
