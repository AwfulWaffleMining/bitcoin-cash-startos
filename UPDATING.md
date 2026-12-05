# Updating

## What "upstream" means here

Bitcoin Cash Node, from <https://github.com/bitcoin-cash-node/bitcoin-cash-node>. This package does
**not** build it: it installs the official `bitcoin-cash-node-<version>-<arch>-linux-gnu.tar.gz`
release tarballs for `x86_64` and `aarch64`, verified against pinned checksums.

BCHN releases carry an expiry (`software_expiration_time` in `getblockchaininfo.upgrade_status`),
usually around the next May network upgrade. A package not bumped by then runs an expired node.

## Determining the upstream version

```sh
gh release list -R bitcoin-cash-node/bitcoin-cash-node --limit 5
```

Read the release notes' "Upgrade notes" and "Removed functionality" against
`docker_entrypoint.sh`: a removed conf option makes bitcoind refuse to start (29.2.0 removed
`excessiveblocksize`).

## Where the pin lives

All in `startos/utils.ts`, moving together:

```ts
export const bchnVersion = '29.2.0'
export const bchnCommit = '07576013…'
export const bchnSha256 = { x86_64: '23bbe9ff…', aarch64: '27e177e5…' }
```

`startos/manifest/index.ts` passes the version and both hashes to the Dockerfile.

## Applying the bump

1. **Commit.** The tag is lightweight:
   `gh api repos/bitcoin-cash-node/bitcoin-cash-node/git/ref/tags/vX.Y.Z --jq .object.sha`.
   If `.object.type` is `tag`, dereference it once more.
2. **Checksums**, for each architecture — all three must agree:
   - download the tarball and recompute `sha256sum`;
   - GitHub's digest:
     `gh api repos/bitcoin-cash-node/bitcoin-cash-node/releases/tags/vX.Y.Z --jq '.assets[] | "\(.name) \(.digest)"'`;
   - the signed sums in gitlab.com/bitcoin-cash-node/announcements, `release-sigs/X.Y.Z/`
     (`SHA256SUMS.X.Y.Z.asc.<signer>`). Import `contrib/gitian-signing/pubkeys.txt` from the BCHN
     repo at the tag into a scratch `GNUPGHOME` and `gpg --verify` each file; note which
     fingerprints signed in `utils.ts`.

   Never take a hash from a mirror or aggregator. The keys come from the BCHN repo itself; do not
   claim more provenance than that.

3. **Libraries.** `ldd bitcoind` on the new binary. If it links anything beyond glibc and
   `libatomic.so.1`, add the Debian package to the Dockerfile's runtime stage.
4. **Behaviour the package relies on.** Run the binary on regtest and confirm: `initialblockdownload`
   in `getblockchaininfo`; cookie written at `rpccookiefile`; an `rpcauth` entry from
   `startos/actions/rpcUser.ts`'s construction authenticates; `disablewallet` still hides wallet
   RPCs. Then start the entrypoint against it (see the PR that introduced 29.2.0:0 for the test
   script shape).
5. **Expiry.** Read `software_expiration_time` and update README.md and instructions.md.
6. **Version.** Bump `startos/versions/current.ts` to `X.Y.Z:0` with release notes. Move any
   migration that belongs to the previous version into its own file only if it must keep running for
   old installs.
