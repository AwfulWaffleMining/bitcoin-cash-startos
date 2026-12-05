# Bitcoin Cash Node

This service runs a full Bitcoin Cash node on your own server, using Bitcoin
Cash Node (BCHN). It downloads and verifies the whole Bitcoin Cash blockchain
itself and, unless you turn that off, serves blocks to other people's nodes.

It is a node only. Mining is a separate service that uses this node.

## Before you start: disk space

A full node keeps the whole chain, which is a few hundred gigabytes and grows.
**Check you have room before you start it**: running out part-way leaves a
half-synced node. If you are short on space, see **Prune to (MiB)** below.

## First start

Start the service and leave it. Two health checks show where it is:

- **Node**: green once Bitcoin Cash Node is running. On a large chain this
  takes a few minutes while it loads its block index.
- **Chain Sync**: first "Fetching the header chain", then
  `Syncing: block X of Y (Z%)`, and green when the node has caught up.

The first sync takes from a day to several days. Raising **Database cache**
in Settings while it runs speeds it up considerably.

The percentage moves unevenly: early blocks are nearly empty and fly by,
recent ones take longer. That is normal.

## Stopping it safely

When you stop the service, Bitcoin Cash Node writes its database to disk
before exiting. **Let it finish.** StartOS allows it up to ten minutes.
Forcing it off part-way can corrupt the chain database and mean a resync.

## Settings

**Share RPC with other packages**: off by default. Turn it on when another
service needs to talk to your node, such as a solo-mining pool. With it off,
nothing outside this service can reach the node's RPC at all. With it on,
every RPC request still needs a login: services on this server use the
node's own cookie, and anything else needs an RPC user (see below).

**Accept inbound peers**: on by default, and worth leaving on. It is what
lets other people sync from you.

**Enable the node wallet**: off by default. This service is a node, and
mining pays to an address you choose, not to this wallet. If you used an
earlier version of this package, a wallet file was created automatically.
Turning the wallet off does **not** delete it: it stays on disk and in your
backups. Turn this on only if you actually use the node's built-in wallet.

**Prune to (MiB)**: zero keeps the full chain (the default). A value of 550
or more deletes old blocks to save space. A pruned node still verifies
everything and can still feed a mining pool, but it cannot help others sync,
and going back to a full node means downloading everything again.

**Transaction index**: off by default. Only needed by software that looks up
old transactions by id. Cannot be combined with pruning.

**Database cache (MiB)**: the biggest lever on first-sync speed. Raise it
while syncing (keep it well under your free RAM), lower it afterwards.

**Maximum peer connections**: lower it if your bandwidth is limited.

Saving Settings restarts the node if it is running.

## RPC users

For software that is not a service on this server (a wallet on your laptop,
a script), create a login with **Generate RPC User**. You get a
`username:password` **once**: copy it then. The node keeps only a scrambled
form of the password and cannot show it again. If you lose it, use **Delete
RPC User** and make a new one. Share RPC must be on for these to reach the
node.

Earlier versions of this package used a fixed, publicly known password. It no
longer works.

## Resyncing: Rebuild Chain Data

If the node reports a corrupted database, or you simply want to resync, stop
the service and run **Rebuild Chain Data**. Pick the lightest option that
fixes the problem:

- **Chainstate only**: rebuilds the balance database from the blocks already
  on disk. Fastest.
- **Full reindex**: rebuilds everything from the block files on disk.
- **Re-download**: deletes all block data and syncs from the network from
  scratch.

Then start the service. Progress shows in **Chain Sync**. Your settings, RPC
users and wallet are kept in every case.

## Ports

| Port  | What                       | Reachable from                                          |
| ----- | -------------------------- | ------------------------------------------------------- |
| 8333  | Peer-to-peer               | the network                                             |
| 8332  | JSON-RPC                   | only when Share RPC is on                               |
| 28332 | ZeroMQ block notifications | only services on this server, only when Share RPC is on |

Earlier versions used 9002 for RPC and 7002 for ZeroMQ; those are gone.

## Backups

Backups contain your settings, RPC users and the wallet, not the
blockchain. After a restore, the node syncs the chain again.

## Keeping it updated

This version of Bitcoin Cash Node stops being supported around **15 May
2027**. Install package updates when they appear.
