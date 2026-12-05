import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import { minPruneMiB } from '../utils'

const { InputSpec, Value } = sdk

/* The action id 'config' and the `shareRpc` field name are a PUBLISHED API:
 * a dependent package raises a task against this action
 * (sdk.action.createTask) to ask the operator to turn RPC sharing on, with
 * the field prefilled. Renaming either breaks that package. */
export const inputSpec = InputSpec.of({
  shareRpc: Value.toggle({
    name: i18n('Share RPC with other packages'),
    description: i18n(
      'Let other packages on this server, and clients you give an RPC user to, reach this node over JSON-RPC and ZeroMQ. Every RPC request still needs a credential. Leave this off unless something needs it.',
    ),
    default: false,
  }),
  listen: Value.toggle({
    name: i18n('Accept inbound peers'),
    description: i18n(
      'Let other Bitcoin Cash nodes connect to yours. Outbound peering works either way; this is what lets others sync from you.',
    ),
    default: true,
  }),
  enableWallet: Value.toggle({
    name: i18n('Enable the node wallet'),
    description: i18n(
      "Load Bitcoin Cash Node's built-in wallet and its RPC methods. Off by default: this package is a node, and mining pays to an address, not to this wallet. Turning it off deletes nothing; an existing wallet stays on disk and in backups.",
    ),
    default: false,
  }),
  pruneMiB: Value.number({
    name: i18n('Prune to (MiB)'),
    description: i18n(
      'Zero keeps the full chain, which is required to serve blocks to other nodes. Otherwise at least 550. A pruned node still validates everything and can still supply block templates for mining.',
    ),
    default: 0,
    min: 0,
    max: 10_000_000,
    step: 1,
    integer: true,
    units: 'MiB',
    required: true,
    placeholder: null,
    warning: i18n(
      'Enabling pruning deletes block data permanently. Going back to a full node afterwards means downloading the whole chain again.',
    ),
    immutable: false,
  }),
  txindex: Value.toggle({
    name: i18n('Transaction index'),
    description: i18n(
      'Builds an index of every transaction, which lengthens the initial sync. Needed only to look up arbitrary historical transactions by id. Cannot be combined with pruning.',
    ),
    default: false,
  }),
  dbCacheMiB: Value.number({
    name: i18n('Database cache (MiB)'),
    description: i18n(
      'The single biggest lever on initial sync time, and largely wasted memory afterwards. Raise it while syncing, lower it once synced. Keep it well under the RAM this server has free.',
    ),
    default: 450,
    min: 4,
    max: 16_384,
    step: 1,
    integer: true,
    units: 'MiB',
    required: true,
    placeholder: null,
    warning: null,
    immutable: false,
  }),
  maxConnections: Value.number({
    name: i18n('Maximum peer connections'),
    description: i18n(
      'Upper limit on peer connections, inbound and outbound together. Lower it if bandwidth is limited.',
    ),
    default: 125,
    min: 1,
    max: 1000,
    step: 1,
    integer: true,
    units: null,
    required: true,
    placeholder: null,
    warning: null,
    immutable: false,
  }),
})

export const config = sdk.Action.withInput(
  'config',

  async ({ effects }) => ({
    name: i18n('Settings'),
    description: i18n(
      'RPC sharing, peering, wallet, pruning and sync performance',
    ),
    warning: i18n('Saving restarts the node if it is running.'),
    // Must stay 'any': a dependent's task asks the operator to run this, and
    // it has to be runnable whether or not the node is up.
    allowedStatuses: 'any',
    group: null,
    visibility: 'enabled',
  }),

  inputSpec,

  async ({ effects }) => {
    const s = await storeJson.read().once()
    return {
      shareRpc: s?.shareRpc ?? false,
      listen: s?.listen ?? true,
      enableWallet: s?.enableWallet ?? false,
      pruneMiB: s?.pruneMiB ?? 0,
      txindex: s?.txindex ?? false,
      dbCacheMiB: s?.dbCacheMiB ?? 450,
      maxConnections: s?.maxConnections ?? 125,
    }
  },

  async ({ effects, input }) => {
    /* Reject impossible combinations here, where the operator is looking at
     * the form. The entrypoint checks both again before writing anything —
     * this is a convenience, not the guarantee. */
    if (input.pruneMiB > 0 && input.pruneMiB < minPruneMiB) {
      throw new Error(
        `Prune target must be 0 (keep the full chain) or at least ${minPruneMiB} MiB.`,
      )
    }
    if (input.pruneMiB > 0 && input.txindex) {
      throw new Error(
        'Pruning and the transaction index cannot both be enabled. The transaction index needs the full chain.',
      )
    }

    await storeJson.merge(effects, {
      shareRpc: input.shareRpc,
      listen: input.listen,
      enableWallet: input.enableWallet,
      pruneMiB: input.pruneMiB,
      txindex: input.txindex,
      dbCacheMiB: input.dbCacheMiB,
      maxConnections: input.maxConnections,
    })
  },
)
