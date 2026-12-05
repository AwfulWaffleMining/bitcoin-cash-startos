# AGENTS.md

This is a StartOS service-package repository — it builds a `.s9pk` for StartOS.

Develop it inside a StartOS packaging workspace created by `start-cli s9pk init-workspace`,
which provides the packaging guide and agent context one level up. If you're reading this in a
bare clone with no workspace, the full guide is at <https://docs.start9.com/packaging>.

**Start every task at the recipe index** — `../start-technologies/projects/start-sdk/docs/src/recipes.md`
(or <https://docs.start9.com/packaging/recipes.html>). It maps an intent to the constructs, the
reference pages, and a named production package to copy. Find the recipe before you read this
package's neighbours: a package you reach by grepping may be non-conformant, and the recipe
outranks it. **(inherited)**

Keep `README.md` (technical reference for an AI support or administering agent), `instructions.md`
(end-user docs) and `UPDATING.md` in sync with your changes.

Don't record work in the repo: no `TODO.md`, no `NOTES.md`, no `PLAN.md`. What you verified, tried
and decided belongs in the commit message and the PR body; anything outstanding belongs in a GitHub
issue. **(inherited)**

## Where this package came from

The first release (29.0.0:0) was hand-written and shipped a fixed RPC password open to the network,
a Settings action that discarded every value, and a sync check driven by `verificationprogress`.
29.2.0:0 rebuilt it in the house style of `litecoin-startos` and `zcash-startos`. Rules marked
**(inherited)** were paid for in `litecoin-startos`, `dogecoin-startos`, `dogeltc-dashboard-startos`
or `go-quai-startos`. They are here because the same mistake is available in this code, not because
it has been made here. Do not drop one on the grounds that this package has never hit it.

`Start9-Community/bitcoin-cash-node-startos` (package id `bitcoincashd`) is a separate, unrelated
package for the same software. It was used for comparison only. Do not copy features from it
wholesale; judge each on whether BCHN supports it and whether it earns its maintenance cost.

## This repo

- **Verify BCHN behaviour against the pinned release binary, not documentation.** **(inherited,
  from go-quai-startos)** Everything README.md states about auth, the cookie, `disablewallet`,
  `rpcwhitelist`, `initialblockdownload` and the ports was observed against 29.2.0.
- **Keep `bchnVersion`, `bchnCommit` and `bchnSha256` in `startos/utils.ts` in lockstep.**
  **(inherited)** `UPDATING.md` has the procedure: recompute each hash from the download, compare
  with GitHub's asset digest, AND compare with the signed `SHA256SUMS.<ver>.asc` files in
  gitlab.com/bitcoin-cash-node/announcements `release-sigs/<ver>/`, verifying the signatures.
- **Never imply the signing keys' provenance is established.** **(inherited)** The release-sig
  signatures are verified by hand at pin time against keys listed in the BCHN repo's own
  `contrib/gitian-signing/keys.txt`; nothing independent vouches for those keys. `utils.ts` says
  this; keep it true. The Docker build checks only the pinned hash.
- **Install the release binaries; do not build BCHN from source.** **(inherited)** BCHN publishes
  linux-gnu tarballs for x86_64 and aarch64 only, so there is no riscv64 target.
- **The runtime image needs `libatomic1`.** BCHN 29.2.0's `bitcoind` links `libatomic.so.1`, which
  debian-slim does not ship; without it the container fails at start. Re-run `ldd` on every bump.
  The binaries link nothing else beyond glibc: do not reinstall boost/openssl/libevent/zmq.
- **Never add `curl --retry` to the tarball download.** **(inherited)** On retry it restarts into
  the same partial file and corrupts it. One attempt, then the checksum decides.
- **Never pass `-daemon`. Do not shorten `sigtermTimeout`.** **(inherited)** StartOS supervises
  bitcoind; the entrypoint runs it in the foreground and waits for it on SIGTERM. BCHN flushes its
  UTXO cache on shutdown, and the SDK default timeout is 60 s — the first release used that default.
  It is 600 s now.
- **Never report sync progress from `verificationprogress`.** **(inherited)** It is weighted by
  transaction volume and reads far below the node's real position early in a sync. Use block height
  against header height.
- **Never gate the sync check on `headers` holding still, and never let `blocks >= headers` mean
  "early".** **(inherited)** The start and end of a sync are not distinguishable by comparing the two
  numbers. `headers` never stops growing at the tip, so phases are separated by how fast it GROWS;
  and `blocks >= headers` is the terminal state, so it has its own branch. BCH's 10-minute block
  target would hide a "held still" bug for most of a sync. `initialblockdownload` (confirmed present
  in 29.2.0) is the authoritative green signal and is checked first.
- **No password is stored anywhere.** **(inherited)** Local callers authenticate with the cookie
  bitcoind writes itself, at `rpc/.cookie` on the volume (outside the datadir, so a dependent can
  mount just that directory). External consumers each get an `rpcauth` entry from Generate RPC User;
  the password is shown once. **Never add a "view credentials" action** — the community package
  has one; it is the pattern this rule exists to forbid.
- **`rpcauth` is computed in TypeScript**: HMAC-SHA256 keyed by the salt AS A UTF-8 STRING.
  **(inherited)** Verified against BCHN 29.2.0: a generated entry authenticates; a wrong password is
  refused.
- **RPC sharing is a separate opt-in, and dependents must handle it being off.** **(inherited, from
  dogeltc-dashboard-startos)** With Share RPC off, `rpcbind=127.0.0.1` and no RPC or ZMQ binding
  exists: the node is running, synced and unreachable. A listener on `0.0.0.0` is reachable by every
  service on the box even without a binding (service-to-service.md), so "off" must mean loopback.
- **Never export an interface for ZeroMQ.** It is unauthenticated. It is bound bridge-only while
  sharing is on; dependents use `sdk.host.getBridgeAddress`.
- **The wallet is off by default and is never deleted.** Every install of 29.0.0:0 ran with the
  wallet on and BCHN auto-creates `wallets/wallet.dat`, so existing installs have one. `wallets/`
  stays in backups; Rebuild Chain Data deletes only `blocks/`, `chainstate/` and `indexes/`. Do not
  add any feature that assumes a local wallet (payout to "the node's wallet", etc.).
- **This package is a NODE.** **(inherited)** No stratum port, no mining ids, no mining imagery.
  Mining is the dashboard package, which depends on this one.
- **The ids, ports and paths exported from `startos/utils.ts`, the health check ids, and the
  `config` action with its `shareRpc` field are a PUBLISHED API.** **(inherited)** The BCH dashboard
  imports them. The package id `bitcoin-cash`, host ids, image id and health check ids were kept
  from the first release on purpose.
- **A port change needs a `retirePort` in the migration.** 29.2.0:0 moved RPC 9002→8332 and ZMQ
  7002→28332 and retires the old bindings in `versions/current.ts` `up()`. A binding you stop
  declaring is only disabled, not removed (interfaces.md, "Retiring a Host or Binding").
- **`rebuild` is excluded from main's `.const()` read on purpose.** main consumes and resets it;
  if the reset restarted main, a rebuild would be interrupted by its own bookkeeping. BCHN resumes
  an interrupted `-reindex` by itself, so the flag must be passed exactly once.
- **`prune` and `txindex` are mutually exclusive, and prune is 0 or ≥ 550.** **(inherited)** Both
  the Settings action and the entrypoint reject bad values; keep both checks.
- **The generated `bitcoin.conf` is MAINNET-ONLY by construction.** **(inherited)** Ports and binds
  are top-level keys. Testnet/chipnet/regtest support would need sections and different ports; the
  community package's network selector was deliberately not adopted.
- **Test `docker_entrypoint.sh` under POSIX `sh` (dash)** and keep it ShellCheck-clean
  (`shellcheck -s sh`). Every check that can fail a start runs before the first write — including
  before a re-download deletes anything. **(inherited)**
- **`getDefaultString` charsets are COMMA-SEPARATED ranges (`'a-z,A-Z,0-9'`).** **(inherited)**
  Nothing here generates a string with it today (passwords come from `node:crypto`). If something
  does, call the generator once in a scratch script first: the wrong form typechecks and fails at
  INSTALL with an error naming neither field nor file.
- **`assets/README.md` must exist.** **(inherited)** Deleting the only file fails the build with
  `No rule to make target 'assets'`.
- **`icon.svg` is a flat mark that carries its own contrast.** **(inherited)** Simple Icons' Bitcoin
  Cash mark (CC0) in its brand green `#0AC18E`, over a white disc a hair smaller than the coin so the
  cut-out ₿ reads white on StartOS's dark UI without a fringe at the rim. No text — the first
  release used SVG `<text>`, which depends on the renderer's fonts. No mining imagery.
- **`startos/i18n/dictionaries/default.ts` is generated: `npm run i18n`.** **(inherited)** Ids are
  STABLE and only ever appended; never renumber. Run `npm run i18n:check` after any i18n change.

## Building: four things that fail a fresh repo (inherited)

1. **`package-lock.json` must be committed.** CI runs `npm ci`, which hard-fails without one.
2. **`assets/` must contain at least one file.** See above.
3. **The `DEV_KEY` secret must be byte-exact.** Set it from the file with input redirection
   (`gh secret set DEV_KEY --repo <repo> < key.pem`), never through a Windows clipboard, editor or
   PowerShell pipe, which can produce UTF-16 or CRLF.
4. **Workflows must name the branch the repo uses.** This repo uses `main`.

CI validates what no local check does: `npm run check`, the SDK lint and the bundle can all pass
while the Docker build or `start-cli s9pk pack` fails.
