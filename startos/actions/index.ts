import { sdk } from '../sdk'
import { config } from './config'
import { rebuildChain } from './rebuild'
import { deleteRpcUser, generateRpcUser } from './rpcUser'

export const actions = sdk.Actions.of()
  .addAction(config)
  .addAction(generateRpcUser)
  .addAction(deleteRpcUser)
  .addAction(rebuildChain)
