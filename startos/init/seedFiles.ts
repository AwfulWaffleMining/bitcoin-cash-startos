import { storeJson } from '../fileModels/store.json'
import { sdk } from '../sdk'

/**
 * Fills in store defaults on install, update and restore, so main.ts always
 * reads a complete config. `merge` fills any field the schema has a default
 * for without disturbing ones the operator has set.
 *
 * Deliberately generates NO credential. Local RPC callers use the cookie
 * bitcoind writes itself; external consumers get a per-consumer rpcauth entry
 * from the Generate RPC User action, whose password is shown once and never
 * stored.
 */
export const seedFiles = sdk.setupOnInit(async (effects) => {
  await storeJson.merge(effects, {})
})
