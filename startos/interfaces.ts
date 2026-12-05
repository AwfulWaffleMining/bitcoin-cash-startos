import { storeJson } from './fileModels/store.json'
import { i18n } from './i18n'
import { sdk } from './sdk'
import {
  p2pHostId,
  p2pInterfaceId,
  p2pPort,
  rpcHostId,
  rpcInterfaceId,
  rpcPort,
  zmqHostId,
  zmqPort,
} from './utils'

/**
 * Recipe: "Expose Multiple Interfaces", plus "Exposing a bridge-only port"
 * from service-to-service.md.
 *
 *   p2p  Always bound and exported. Inbound peers are what make the node a
 *        participant rather than a spectator.
 *
 *   rpc  Bound and exported ONLY when "Share RPC" is on, which is also what
 *        moves bitcoind's rpcbind off loopback. With it off, nothing outside
 *        this container can reach the RPC: the state a dependent sees as
 *        "running, synced and unreachable".
 *
 *   zmq  Bound when "Share RPC" is on, and NEVER exported. ZeroMQ is
 *        unauthenticated; exporting it would put the stream on the LAN.
 *        Dependents resolve it with sdk.host.getBridgeAddress, which needs
 *        only the binding.
 */
export const setInterfaces = sdk.setupInterfaces(async ({ effects }) => {
  const receipts = []

  // Same external port as internal, so the address this node advertises to
  // the network is the one that actually works.
  const p2pHost = sdk.MultiHost.of(effects, p2pHostId)
  const p2pOrigin = await p2pHost.bindPort(p2pPort, {
    protocol: null,
    addSsl: null,
    preferredExternalPort: p2pPort,
    secure: { ssl: false },
  })
  const p2p = sdk.createInterface(effects, {
    name: i18n('Peer'),
    id: p2pInterfaceId,
    description: i18n(
      'Accepts inbound connections from other Bitcoin Cash nodes. Leave this reachable to help others sync.',
    ),
    type: 'p2p',
    masked: false,
    schemeOverride: { ssl: null, noSsl: null },
    username: null,
    path: '',
    query: {},
  })
  receipts.push(await p2pOrigin.export([p2p]))

  const shareRpc =
    (await storeJson.read((s) => s.shareRpc).const(effects)) ?? false

  if (shareRpc) {
    const rpcHost = sdk.MultiHost.of(effects, rpcHostId)
    const rpcOrigin = await rpcHost.bindPort(rpcPort, { protocol: 'http' })
    const rpc = sdk.createInterface(effects, {
      name: i18n('JSON-RPC'),
      id: rpcInterfaceId,
      description: i18n(
        'Bitcoin Cash Node JSON-RPC, for packages and clients that need a trusted Bitcoin Cash node. Every request needs a credential: the cookie, or an RPC user created with the Generate RPC User action.',
      ),
      type: 'api',
      masked: false,
      schemeOverride: null,
      username: null,
      path: '',
      query: {},
    })
    receipts.push(await rpcOrigin.export([rpc]))

    // Bridge-only: bound so dependents can reach it, never exported.
    await sdk.MultiHost.of(effects, zmqHostId).bindPort(zmqPort, {
      protocol: null,
      addSsl: null,
      preferredExternalPort: zmqPort,
      secure: { ssl: false },
    })
  }

  return receipts
})
