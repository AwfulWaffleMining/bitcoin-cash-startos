import { sdk } from './sdk'
import { dataSubdir, mainVolumeId, rpcCookieSubdir } from './utils'

/**
 * Recipe: "Back Up and Restore Data".
 *
 * Kept: store.json (settings and RPC users, which hold only hashes) and the
 * datadir's wallets/ directory. The wallet matters even though it is off by
 * default: every install before 29.2.0:0 ran with the wallet on, and BCHN
 * creates wallets/wallet.dat automatically, so an existing install almost
 * certainly has one. It is never deleted and always backed up.
 *
 * Excluded: the chain (hundreds of GB, reproducible from the network, stale
 * the moment it is written) and derived or runtime state. Excluded BY NAME
 * rather than by allowlist, so a future BCHN release that adds a new file
 * lands in backups rather than silently out of them; if it is chain data,
 * add it here.
 *
 * A restore therefore brings back settings and wallet, and the node syncs
 * the chain again from scratch.
 */
export const { createBackup, restoreInit } = sdk.setupBackups(async () =>
  sdk.Backups.ofVolumes(mainVolumeId).setOptions({
    exclude: [
      `${dataSubdir}/blocks/`,
      `${dataSubdir}/chainstate/`,
      `${dataSubdir}/indexes/`,
      // BCHN's getblocktemplate cache.
      `${dataSubdir}/gbt/`,
      `${dataSubdir}/debug.log`,
      `${dataSubdir}/peers.dat`,
      `${dataSubdir}/banlist.dat`,
      `${dataSubdir}/mempool.dat`,
      `${dataSubdir}/dsproofs.dat`,
      `${dataSubdir}/fee_estimates.dat`,
      `${dataSubdir}/.lock`,
      `${dataSubdir}/bitcoind.pid`,
      // Derived state, rewritten from store.json on every start. It holds no
      // secret either: only rpcauth hashes, never a password.
      `${dataSubdir}/bitcoin.conf`,
      // bitcoind writes a new cookie on every start; a restored one is wrong.
      `${rpcCookieSubdir}/`,
    ],
  }),
)
