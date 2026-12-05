import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'

const { InputSpec, Value } = sdk

/**
 * One action for the three ways to rebuild chain data, which the community
 * package spreads over two (reindex, reindex-chainstate) and does not offer
 * the third of. Each maps to something BCHN itself supports:
 *
 *   chainstate  -reindex-chainstate: rebuild the UTXO set from the blocks
 *               already on disk. Fastest; fixes a corrupted chainstate.
 *   reindex     -reindex: rebuild the block index and the UTXO set from the
 *               blk*.dat files on disk. Fixes a corrupted block index.
 *   redownload  delete blocks/, chainstate/ and indexes/ and sync from the
 *               network. For when the block files themselves are bad.
 *
 * Only while stopped, so the request cannot sit unnoticed until some later
 * routine restart. The store records it; main.ts consumes it once on the
 * next start. The wallet, settings and RPC users are never touched.
 */
export const rebuildChain = sdk.Action.withInput(
  'rebuild-chain',

  async ({ effects }) => ({
    name: i18n('Rebuild Chain Data'),
    description: i18n(
      'Rebuild or re-download the blockchain on the next start. Use this to resync. The wallet, settings and RPC users are kept.',
    ),
    warning: i18n(
      'This takes hours to days, and the node is unusable until it finishes.',
    ),
    allowedStatuses: 'only-stopped',
    group: i18n('Maintenance'),
    visibility: 'enabled',
  }),

  InputSpec.of({
    mode: Value.select({
      name: i18n('What to rebuild'),
      description: i18n(
        'Start with the lightest option that fixes the problem.',
      ),
      default: 'chainstate',
      values: {
        chainstate: i18n(
          'Chainstate only — rebuild the UTXO set from blocks on disk',
        ),
        reindex: i18n(
          'Full reindex — rebuild the block index and UTXO set from blocks on disk',
        ),
        redownload: i18n(
          'Re-download — delete all block data and sync from the network',
        ),
      },
    }),
  }),

  async ({ effects }) => {},

  async ({ effects, input }) => {
    await storeJson.merge(effects, { rebuild: input.mode })
    return {
      version: '1' as const,
      title: i18n('Rebuild scheduled'),
      message: i18n(
        'Start the service to begin. Progress shows in the Chain Sync health check and in the logs.',
      ),
      result: null,
    }
  },
)
