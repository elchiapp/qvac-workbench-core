# Autobase

Multi-writer, peer-to-peer, eventually consistent database engine.

```
npm i autobase
```

---

## Why

You have multiple devices — or multiple users — and they all need to write to the same dataset. There is no server. The devices may be online at different times. When two of them are online simultaneously, their changes should sync. When one goes offline and comes back, it should catch up.

Traditional databases solve this with a central server. Autobase solves it with append-only logs and deterministic linearization. Every writer gets their own log. Autobase merges all the logs into one consistent ordering that every peer agrees on, then replays them to build a shared view.

No server. No coordination. No conflict resolution protocol you have to design yourself.

---

## What

Autobase has three concepts:

### Writers

Each participant has a local Hypercore — an append-only, signed log. You call `base.append(data)` and Autobase writes it to your local log. The data can be anything: JSON objects, buffers, strings. Autobase does not interpret it.

### The Linearizer

Writers append concurrently, creating forks in a causal DAG. The linearizer merges all forks into a single deterministic order. Two properties are guaranteed:

1. A node never comes before a node it references.
2. The ordering is eventually consistent — every peer converges to the same sequence.

When new causal information arrives, the linearizer may reorder previously applied entries. Autobase handles this automatically by undoing and reapplying.

### The View

The view is the materialized state you build from the linearized entries. It can be anything — a key-value store, a document, a ledger. You define two functions:

- **`open(store)`** — creates the view data structure.
- **`apply(nodes, view, host)`** — processes linearized entries and updates the view.

The `apply` function receives three arguments:

| Argument | What it is |
|---|---|
| `nodes` | Array of linearized entries to process. Each has `.value` (the data) and `.from.key` (which writer appended it). |
| `view` | Whatever `open` returned. This is the state you're building — read from it, write to it. |
| `host` | Autobase's admin interface. Used to add/remove writers from inside `apply`. Only way to change the writer set. |

**The rule:** `apply` must be deterministic. Same nodes in, same view state out. No external state, no randomness, no timestamps. That's how every peer independently builds the same view.

---

## How

### Minimal example — in-process, two writers

This runs two Autobase instances in the same process with in-memory storage. Copy, paste, run.

```js
const Corestore = require('corestore')
const Autobase = require('autobase')
const Hyperbee = require('hyperbee')
const RAM = require('random-access-memory')

async function main() {
  // -- Shared handlers (same on every node) --

  function open(store) {
    return new Hyperbee(store.get('view'), {
      keyEncoding: 'utf-8',
      valueEncoding: 'utf-8',
      extension: false
    })
  }

  async function apply(nodes, view, host) {
    for (const node of nodes) {
      const { value } = node

      if (value.op === 'addWriter') {
        await host.addWriter(Buffer.from(value.key, 'hex'), { indexer: true })
        continue
      }

      if (value.op === 'set') {
        await view.put(value.key, value.value)
      }

      if (value.op === 'del') {
        await view.del(value.key)
      }
    }
  }

  // -- Create two nodes with separate storage --

  const storeA = new Corestore(RAM)
  const storeB = new Corestore(RAM)

  // Node A creates a new Autobase (no bootstrap key)
  const baseA = new Autobase(storeA, {
    valueEncoding: 'json',
    open,
    apply
  })
  await baseA.ready()

  // Node B joins with A's key
  const baseB = new Autobase(storeB, baseA.key, {
    valueEncoding: 'json',
    open,
    apply
  })
  await baseB.ready()

  // -- Replicate (in-process, both directions) --

  const s1 = storeA.replicate(true)
  const s2 = storeB.replicate(false)
  s1.pipe(s2).pipe(s1)

  // -- A adds B as a writer --

  await baseA.append({
    op: 'addWriter',
    key: baseB.local.key.toString('hex')
  })

  // Wait for sync
  await baseB.update()

  // -- Both nodes write --

  await baseA.append({ op: 'set', key: 'color', value: 'blue' })
  await baseB.append({ op: 'set', key: 'city', value: 'berlin' })

  // Sync again
  await baseA.update()
  await baseB.update()

  // -- Read from both views --

  const colorA = await baseA.view.get('color')
  const colorB = await baseB.view.get('color')
  const cityA = await baseA.view.get('city')
  const cityB = await baseB.view.get('city')

  console.log('Node A sees:', {
    color: colorA?.value,
    city: cityA?.value
  })
  console.log('Node B sees:', {
    color: colorB?.value,
    city: cityB?.value
  })
  // Both print: { color: 'blue', city: 'berlin' }

  // -- Clean up --

  s1.destroy()
  s2.destroy()
  await baseA.close()
  await baseB.close()
  await storeA.close()
  await storeB.close()
}

main()
```

### Adding writers

Writers can only be added inside the `apply` function via `host.addWriter()`. This is intentional — it ensures every peer processes the addition at the same point in the linearized sequence, so they all agree on who has write access.

The pattern:

1. Someone appends a message requesting the addition: `base.append({ op: 'addWriter', key: '<hex>' })`
2. Autobase linearizes it and calls `apply`
3. Your `apply` sees the request and calls `host.addWriter(key, { indexer: true })`
4. Every peer that processes this entry makes the same call — consensus.

You control the policy. Allow anyone to invite? Only the creator? Require a vote? That's your `apply` logic.

### Replication over the network

For real P2P across devices, add Hyperswarm:

```js
const Hyperswarm = require('hyperswarm')

const swarm = new Hyperswarm()
swarm.on('connection', conn => store.replicate(conn))
swarm.join(base.discoveryKey)
```

Every node joins the same topic (derived from the Autobase key). Hyperswarm finds peers on the DHT, connects them, and `store.replicate()` syncs all the Hypercores. Autobase sees the new data and calls `apply`.

No bootstrap node needs to stay online. Once two peers have replicated and both are writers, they can sync directly.

### N writers, not just two

Autobase has no limit on writers. The linearizer handles arbitrary numbers of concurrent writers by analyzing the causal DAG. With 10 writers, each maintains their own Hypercore. Autobase merges all 10 into one deterministic order.

**Indexers** participate in signing checkpoints. Once a majority of indexers agree on an ordering prefix, it becomes permanent (`signedLength`). With 5 indexers, 3 must agree. This provides finality — late-arriving peers can fast-forward to the checkpoint instead of replaying everything.

---

## API Reference

### Constructor

#### `const base = new Autobase(store, [bootstrap], opts)`

Create an Autobase instance.

- `store` — a [Corestore](https://github.com/holepunchto/corestore) instance.
- `bootstrap` — the key of an existing Autobase to join. Omit or pass `null` to create a new one.
- `opts`:

| Option | Default | Description |
|---|---|---|
| `open` | required | `(store) => view` — create the view data structure |
| `apply` | required | `(nodes, view, host) => Promise` — process entries, update the view |
| `valueEncoding` | `null` | Encoding for appended values (`'json'`, `'utf-8'`, `'binary'`) |
| `ackInterval` | `null` | Milliseconds between auto-acks. Helps the linearizer converge. |
| `encryptionKey` | `null` | Buffer or `Promise<Buffer>` to encrypt the base |
| `fastForward` | `true` | Allow fast-forwarding to signed checkpoints |
| `optimistic` | `false` | Allow appends from non-writers (must be acked in `apply`) |

### Properties

| Property | Description |
|---|---|
| `base.key` | Primary key of the Autobase |
| `base.discoveryKey` | Discovery key for Hyperswarm topic |
| `base.local.key` | This node's writer core key |
| `base.view` | The view created by `open` |
| `base.writable` | Whether this node can write |
| `base.isIndexer` | Whether this node is an indexer |
| `base.length` | Length of the system core |
| `base.signedLength` | Finalized length (agreed by indexer quorum) |

### Methods

#### `await base.append(value, [opts])`

Append an entry to your local writer core. The value is arbitrary — Autobase passes it to `apply` after linearization.

#### `await base.update()`

Fetch available data from connected peers and update the linearizer.

#### `await base.ready()`

Wait for the Autobase to fully initialize.

#### `await base.close()`

Close the Autobase and its underlying cores.

#### `await base.ack([bg])`

Manually acknowledge the current state. Appends a `null` node that references known heads, helping the linearizer converge. Only indexers can ack. If `bg` is `true`, defers to the next ack interval.

#### `base.heads()`

Returns current writer heads — entries with no causal dependents. Multiple heads means a fork exists (normal during concurrent writes).

#### `base.replicate(isInitiator || stream, [opts])`

Create a replication stream. Same API as [Corestore.replicate()](https://github.com/holepunchto/corestore).

### Host (inside `apply` only)

#### `await host.addWriter(key, { indexer })`

Add a writer by their Hypercore public key. If `indexer: true`, they participate in the signing quorum.

#### `await host.removeWriter(key)`

Remove a writer. The last indexer cannot be removed.

#### `host.removeable(key)`

Returns whether the writer can be removed.

#### `await host.ackWriter(key)`

Acknowledge an optimistic writer (only relevant when `optimistic: true`).

#### `host.interrupt(reason)`

Emergency stop. Halts `apply` and emits an `'interrupt'` event. Use when encountering unknown block types from newer peers.

### Events

| Event | Payload | When |
|---|---|---|
| `'update'` | — | View has been updated after `apply` |
| `'writable'` | — | This node is now a writer |
| `'unwritable'` | — | This node is no longer a writer |
| `'is-indexer'` | — | This node is now an indexer |
| `'is-non-indexer'` | — | This node is no longer an indexer |
| `'fast-forward'` | `(to, from)` | Skipped ahead to a signed checkpoint |
| `'interrupt'` | `(reason)` | `host.interrupt()` was called in `apply` |
| `'warning'` | `(warning)` | Non-fatal issue |
| `'error'` | `(err)` | Fatal error during update |
