import { Store, storeJson } from './fileModels/store.json'
import { i18n } from './i18n'
import { sdk } from './sdk'
import {
  dataSubdir,
  healthCheckIds,
  imageId,
  mainVolumeId,
  mountpoint,
  p2pPort,
  rpcCookieFile,
  rpcCookieSubdir,
  rpcPort,
  zmqPort,
} from './utils'

/* The fields of BCHN 29.2.0's getblockchaininfo this package reads.
 * `initialblockdownload` was confirmed present by running the release binary
 * and calling the RPC, not assumed from the Bitcoin Core lineage. The sync
 * check treats a missing field as "still syncing". */
type ChainInfo = {
  blocks: number
  headers: number
  initialblockdownload?: boolean
}

const datadir = `${mountpoint}/${dataSubdir}`
const cookiePath = `${mountpoint}/${rpcCookieSubdir}/${rpcCookieFile}`

/* Everything in the store that shapes the running daemon. `rebuild` is
 * deliberately NOT here: main consumes and resets it, and that reset must not
 * restart the service mid-rebuild. */
const daemonConfig = (s: Store | null) =>
  s && {
    rpcAuth: s.rpcAuth,
    shareRpc: s.shareRpc,
    enableWallet: s.enableWallet,
    pruneMiB: s.pruneMiB,
    txindex: s.txindex,
    dbCacheMiB: s.dbCacheMiB,
    maxConnections: s.maxConnections,
    listen: s.listen,
  }

export const main = sdk.setupMain(async ({ effects }) => {
  console.info(i18n('Starting Bitcoin Cash Node'))

  // Restarts the daemon whenever an action changes its configuration.
  const store = await storeJson.read(daemonConfig).const(effects)

  /* A rebuild requested by the Rebuild Chain Data action, consumed exactly
   * once. Reset before the daemon starts: BCHN records an interrupted
   * -reindex in its block index and resumes it on the next start by itself,
   * so the flag must not be passed twice. */
  const rebuild = (await storeJson.read((s) => s.rebuild).once()) ?? 'none'
  if (rebuild !== 'none') {
    console.info(`Rebuild requested: ${rebuild}`)
    await storeJson.merge(effects, { rebuild: 'none' })
  }

  const sub = await sdk.SubContainer.of(
    effects,
    { imageId },
    sdk.Mounts.of().mountVolume({
      volumeId: mainVolumeId,
      subpath: null,
      mountpoint,
      readonly: false,
    }),
    imageId,
  )

  /* Config goes to the entrypoint as environment, which writes bitcoin.conf
   * inside the datadir. Not as argv, where it would show in the host process
   * list. RPC_AUTH is newline-separated, one entry per consumer; each is
   * already a salted hash, so nothing secret travels here. */
  const env: Record<string, string> = {
    BCH_DATADIR: datadir,
    RPC_COOKIE_FILE: cookiePath,
    RPC_PORT: String(rpcPort),
    P2P_PORT: String(p2pPort),
    ZMQ_PORT: String(zmqPort),
    RPC_AUTH: (store?.rpcAuth ?? []).join('\n'),
    SHARE_RPC: store?.shareRpc ? '1' : '0',
    WALLET: store?.enableWallet ? '1' : '0',
    PRUNE_MIB: String(store?.pruneMiB ?? 0),
    TXINDEX: store?.txindex ? '1' : '0',
    DBCACHE_MIB: String(store?.dbCacheMiB ?? 450),
    MAXCONN: String(store?.maxConnections ?? 125),
    LISTEN: store?.listen === false ? '0' : '1',
    REBUILD: rebuild,
  }

  /* Highest `headers` seen so far, so the sync check can measure how fast the
   * header chain is GROWING between probes. See the check for why "did it
   * stop moving" does not work. */
  let maxHeaders = 0

  const readChainInfo = async (): Promise<ChainInfo | null> => {
    try {
      // bitcoin-cli finds the cookie through rpccookiefile in bitcoin.conf.
      const res = await sub.exec(
        ['bitcoin-cli', `-datadir=${datadir}`, 'getblockchaininfo'],
        { timeout: 20_000 },
      )
      const out = String(res.stdout ?? '')
      // Non-zero while the block index loads; the caller reports "starting".
      if (res.exitCode !== 0 || !out.trim()) return null
      return JSON.parse(out) as ChainInfo
    } catch {
      return null
    }
  }

  return sdk.Daemons.of(effects)
    .addDaemon(healthCheckIds.node, {
      subcontainer: sub,
      exec: {
        command: ['/usr/local/bin/docker_entrypoint.sh'],
        env,
        /* BCHN writes out its UTXO cache on shutdown. Cutting that short is
         * how a chainstate gets corrupted and a user loses days of syncing;
         * the SDK default is 60 s, which a large dbcache mid-sync can exceed.
         * Allow well past the worst case. Never shorten this. */
        sigtermTimeout: 600_000,
      },
      ready: {
        display: i18n('Node'),
        // Loading the block index on a large chain takes minutes before RPC
        // answers at all, and a reindex longer still.
        gracePeriod: 120_000,
        fn: () =>
          sdk.healthCheck.checkPortListening(effects, rpcPort, {
            successMessage: i18n('Bitcoin Cash Node is running'),
            errorMessage: i18n('Bitcoin Cash Node is starting'),
          }),
      },
      requires: [],
    })
    .addHealthCheck(healthCheckIds.sync, {
      ready: {
        display: i18n('Chain Sync'),
        trigger: sdk.trigger.statusTrigger(30_000, {
          starting: 10_000,
          failure: 15_000,
        }),
        fn: async () => {
          const info = await readChainInfo()

          if (!info) {
            return {
              result: 'starting' as const,
              message: i18n('Waiting for Bitcoin Cash Node to answer RPC'),
            }
          }

          const { blocks, headers } = info

          // The authoritative green signal, checked FIRST. Everything below
          // must still be correct while it reads true.
          if (info.initialblockdownload === false) {
            return {
              result: 'success' as const,
              message: i18n('Synced at block ${height}', {
                height: String(blocks),
              }),
            }
          }

          /* How fast the header chain is growing, NOT whether it held still.
           * (inherited, from dogecoin-startos and litecoin-startos)
           *
           * Headers arrive in batches of thousands during the header phase;
           * after that `headers` advances by one roughly every 10 minutes as
           * blocks are mined, and never stops. BCH's 10-minute target means
           * consecutive 30 s probes almost always see an unchanged `headers`,
           * so a check that waited for it to stop would look right for most of
           * a sync and misbehave only near the tip. The growth RATE separates
           * the phases; equality never could. */
          const grew = headers - maxHeaders
          if (headers > maxHeaders) maxHeaders = headers
          const bulkFetching = grew > 10

          if (!headers) {
            return {
              result: 'loading' as const,
              message: i18n(
                'Fetching the header chain: ${headers} headers so far',
                { headers: '0' },
              ),
            }
          }

          /* Blocks have reached every header this node knows of, yet it has
           * not left initial block download. This is the END of a sync, not
           * the start (where blocks is 0 and headers passes it within
           * seconds), so it gets its own branch. A percentage here would read
           * 100% while the service sat yellow. (inherited) */
          if (blocks >= headers) {
            return {
              result: 'loading' as const,
              message: i18n(
                'At block ${height}, waiting for Bitcoin Cash Node to report the sync finished',
                { height: String(blocks) },
              ),
            }
          }

          // Headers still arriving in bulk: no trustworthy denominator yet.
          if (bulkFetching) {
            return {
              result: 'loading' as const,
              message: i18n(
                'Fetching the header chain: ${headers} headers so far',
                { headers: String(headers) },
              ),
            }
          }

          /* Block height over header height. Deliberately NOT
           * verificationprogress, which is weighted by transaction volume and
           * reads far below the node's real position early in a sync.
           * (inherited) */
          const pct = ((blocks / headers) * 100).toFixed(2)
          return {
            result: 'loading' as const,
            message: i18n('Syncing: block ${height} of ${tip} (${pct}%)', {
              height: String(blocks),
              tip: String(headers),
              pct,
            }),
          }
        },
      },
      requires: [healthCheckIds.node],
    })
})
