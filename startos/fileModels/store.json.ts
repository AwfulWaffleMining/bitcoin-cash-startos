import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

/* What a rebuild does on the next start. `none` is the resting state; main.ts
 * consumes any other value once and resets it. */
export const rebuildModes = [
  'none',
  'chainstate',
  'reindex',
  'redownload',
] as const
export type RebuildMode = (typeof rebuildModes)[number]

export const shape = z
  .object({
    /* RPC authorisation entries, one per consumer, in bitcoind's own
     * `<user>:<salt>$<hmac>` form.
     *
     * NO PASSWORD IS STORED ANYWHERE. Each entry holds a salted HMAC-SHA256
     * of a password shown to the operator exactly once, when they create the
     * user, and unrecoverable afterwards. Local callers (the health check,
     * bitcoin-cli in the container, a dependent that mounts the cookie
     * directory) use the cookie bitcoind writes itself. */
    rpcAuth: z.array(z.string()).catch([]),

    /* Bind and export the RPC (and bind ZeroMQ, bridge-only). Off by default:
     * with it off, RPC listens on loopback only and nothing outside this
     * container can reach it. */
    shareRpc: z.boolean().catch(false),

    /* The node wallet. Off by default — this package is a node, and a mining
     * dashboard pays to an address, not to this wallet. Turning it off does
     * NOT delete anything: an existing wallets/ directory stays on disk and in
     * backups, it is just not loaded. */
    enableWallet: z.boolean().catch(false),

    /* 0 keeps the full chain, which is what lets this node serve blocks to
     * peers. Otherwise at least 550 MiB (BCHN's floor). */
    pruneMiB: z.number().int().min(0).catch(0),

    /* Transaction index. Off by default; it lengthens the sync and is only
     * needed to look up arbitrary historical transactions by id. */
    txindex: z.boolean().catch(false),

    /* Database cache in MiB. The biggest lever on initial sync time, and
     * wasted memory afterwards. BCHN's own default is 450. */
    dbCacheMiB: z.number().int().min(4).max(16384).catch(450),

    /* Peer connection cap. BCHN's own default is 125. */
    maxConnections: z.number().int().min(1).max(1000).catch(125),

    /* Accept inbound peers. */
    listen: z.boolean().catch(true),

    /* A one-shot rebuild request, set by the Rebuild Chain Data action and
     * consumed (reset to `none`) by main.ts on the next start. */
    rebuild: z.enum(rebuildModes).catch('none'),
  })
  .strip()

export type Store = z.infer<typeof shape>

export const storeJson = FileHelper.json(
  {
    base: sdk.volumes.main,
    subpath: '/store.json',
  },
  shape,
)
