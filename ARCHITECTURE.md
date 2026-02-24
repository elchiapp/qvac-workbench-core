# qvac-workbench-core — Architecture & Build Log

## What This Is

A peer-to-peer key-value store with a terminal UI. Each node keeps its own copy of the database and syncs with peers using the Holepunch stack (Autobase for multi-writer consensus, Hyperswarm for peer discovery, Hyperbee for the KV view). No centralized server — every node is equal.

## Key Design Decisions

### 1. Bun + TypeScript with Ultra-Strict Config

The project uses Bun as the primary runtime and package manager. TypeScript is configured as strictly as possible — `strict: true`, `noUnusedLocals`, `noUnusedParameters`, `exactOptionalPropertyTypes`, `noImplicitReturns`, `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`. Biome enforces `noExplicitAny` as an error. The intent: if it compiles, it's probably correct.

### 2. Serializable Service Layer

Every backend function accepts and returns only JSON-serializable data. No `Date` objects, no `Map`/`Set`, no class instances, no functions in inputs or outputs. All service methods return `ServiceResult<T>` — a discriminated union:

```typescript
{ ok: true, data: T } | { ok: false, error: { code: string, message: string } }
```

Why: this guarantees the entire backend API can be exposed over HTTP, WebSocket, or IPC without any adaptation. The service contract is transport-agnostic by construction.

### 3. Client/Backend Separation

The codebase separates concerns:

- `src/services/` — the API. Defines what the system can do. Serializable inputs and outputs.
- `src/tui/` — one possible client. A terminal UI that calls services. Could be swapped for a GUI, a web interface, etc.
- `src/shared/` — types and utilities shared across boundaries.

The TUI never contains business logic. Services never import from the TUI. A new client (e.g., `src/gui/`) would only need to call the same service functions.

### 4. Two-Runtime Architecture (Bun + Bare)

This was the most significant architectural decision and came from a hard constraint.

**The problem:** The Holepunch P2P stack (corestore, autobase, hyperswarm) uses native modules that call `uv_get_osfhandle` — a libuv function that Bun does not yet support. Running the Holepunch stack directly in Bun crashes with a panic.

**The solution:** Split the process in two:

```
┌──────────────────────┐          ┌──────────────────────┐
│   Bun (main process) │   IPC    │ Bare (worker process) │
│                      │◄═══════►│                       │
│   TUI + Services     │  fd 3   │  Holepunch stack:     │
│   Bridge (RPC)       │  JSON   │    corestore          │
│                      │  lines  │    autobase           │
│                      │         │    hyperswarm          │
│                      │         │    hyperbee            │
└──────────────────────┘         └───────────────────────┘
```

- **Bun** runs the TUI and the service layer. It handles user interaction, command parsing, and the serializable API.
- **Bare** runs the P2P networking. It's a lightweight JavaScript runtime from Holepunch that has full libuv support and works perfectly with their native modules.

Communication happens over a duplex IPC pipe (file descriptor 3) using newline-delimited JSON.

### 5. `bare-sidecar` — No Global Installs

We evaluated several approaches to spawn the Bare worker:

| Approach | Problem |
|---|---|
| `pear-run` + `pear-pipe` | Requires the global Pear runtime (`Pear` global object). Cannot be called from Bun. |
| `pear-runtime` | Constructor creates `Corestore` + `Hyperdrive` which crash Bun. Also requires a `pear://` upgrade link. |
| Install `bare` globally | Violates project rule: never install `pear` or `bare` globally. |
| `bare-sidecar` directly | Ships prebuilt Bare binaries for all platforms (darwin-arm64, darwin-x64, linux-arm64, linux-x64, win32). Just `child_process.spawn`. No global install. |

`bare-sidecar` is what `pear-runtime` calls internally in its `run()` method. We use it directly, bypassing the OTA update and Hyperdrive initialization that would crash Bun.

### 6. Worker Build Strategy

The worker is written in TypeScript (`src/backend/worker.ts`) but Bare runs JavaScript. We compile it with:

```bash
bun build src/backend/worker.ts --outdir src/backend --target node --format esm --packages external
```

The `--packages external` flag is critical. Without it, Bun bundles all npm dependencies into one file (1.5MB), and the bundled output includes references to `node:module` which Bare doesn't have. With the flag, the output is just the transpiled TypeScript (5KB) with `import` statements intact, and Bare's own module system resolves `corestore`, `autobase`, etc. from `node_modules` at runtime.

## Project Structure

```
src/
  shared/
    json.types.ts          JSON-serializable type system
    service.types.ts        ServiceResult<T>, ok(), err() helpers
    rpc.types.ts            Zod schemas for RPC messages
    index.ts                Barrel exports

  services/
    health.service.ts       Health check (example service)
    node.service.ts         P2P node lifecycle (start/stop/invite/status)
    kv.service.ts           Key-value operations (get/set)
    index.ts                Service registry

  bridge/
    pipe-rpc.ts             Promise-based RPC over duplex streams (JSON lines)
    backend-client.ts       Spawns Bare worker via bare-sidecar, proxies calls

  backend/
    worker.ts               Bare worker source (compiled to worker.js)
                            Handles: startNode, stopNode, kvSet, kvGet,
                            inviteWriter, nodeStatus, shutdown

  tui/
    index.ts                Entry point (#!/usr/bin/env bun)
    app.ts                  CLI flag parsing, auto-start, REPL launch
    repl.ts                 Interactive command loop
    commands/
      start.command.ts      start [storage] [bootstrap-key]
      status.command.ts     status
      set.command.ts        set <key> <value>
      get.command.ts        get <key>
      invite.command.ts     invite <writer-key>
      health.command.ts     health

  types/
    autobase.d.ts           Type declarations for untyped JS deps
    corestore.d.ts
    hyperbee.d.ts
    hyperswarm.d.ts
    b4a.d.ts
    pear.d.ts               bare-sidecar types

tests/
  services/
    health.service.test.ts  Vitest tests

scripts/
  demo-cluster.sh           Tmux 3-node demo

.cursor/rules/
  project-architecture.mdc  Always-on architecture rules
  code-style.mdc            DHH-style: small modules, clarity, 200-line limit
  typescript-strict.mdc     No any, no assertions, no escape hatches
  serializable-services.mdc JSON-serializable service contract
  use-bun-instead-of-*.mdc  Bun runtime, Vitest for tests, no global pear/bare
```

## How the P2P Layer Works

### Multi-Writer Consensus (Autobase)

Autobase linearizes writes from multiple peers into an eventually consistent order. Each peer has a local writer core. The `apply` function processes operations and updates the shared view:

```
Writer A: set foo=bar  ──┐
Writer B: set baz=qux  ──┼──► Autobase linearizer ──► Hyperbee view
Writer C: set foo=new  ──┘    (causal ordering)        (key-value store)
```

The `open` handler creates a Hyperbee as the view. The `apply` handler processes three operation types:

- `{ op: "addWriter", key: "<hex>" }` — grants write access to a peer
- `{ op: "set", key: "<key>", value: "<value>" }` — puts a key-value pair
- `{ op: "del", key: "<key>" }` — deletes a key

### Peer Discovery (Hyperswarm)

Nodes find each other via the Hyperswarm DHT. They join a topic derived from the Autobase's `discoveryKey`. When a connection is established, the Corestore replicates over it — no manual stream wiring needed:

```javascript
swarm.on("connection", (conn) => store.replicate(conn));
swarm.join(base.discoveryKey);
```

### The Demo Flow

The `bun run demo` script:

1. Builds the worker (`worker.ts` → `worker.js`)
2. Starts a tmux session with 3 panes
3. Launches **Node 1** (bootstrap) — creates a new Autobase, joins the swarm
4. Captures Node 1's bootstrap key from the terminal output
5. Launches **Nodes 2 and 3** with that bootstrap key — they join the same Autobase
6. Captures writer keys from Nodes 2 and 3
7. Sends `invite` commands to Node 1, granting write access to Nodes 2 and 3
8. All three nodes can now `set` and `get` — writes propagate via Autobase replication

## Commands

| Command | Description |
|---|---|
| `bun run start` | Build worker + launch interactive TUI |
| `bun run demo` | 3-node tmux cluster demo |
| `bun run test` | Run Vitest tests |
| `bun run typecheck` | TypeScript strict check |
| `bun run check` | Biome lint + format check |
| `bun run build:worker` | Compile worker.ts → worker.js for Bare |

## Dependencies

| Package | Purpose | Runs in |
|---|---|---|
| `bare-sidecar` | Spawns Bare subprocess with prebuilt binary | Bun |
| `zod` | RPC message schema validation | Bun |
| `vitest` | Test runner | Bun |
| `@biomejs/biome` | Linter + formatter | Bun |
| `corestore` | Manages Hypercores (P2P append-only logs) | Bare |
| `autobase` | Multi-writer consensus over Hypercores | Bare |
| `hyperswarm` | DHT-based peer discovery | Bare |
| `hyperbee` | Sorted key-value store over Hypercore | Bare |
| `b4a` | Buffer utilities for the Holepunch stack | Bare |
| `compact-encoding` | Binary encoding (Autobase dependency) | Bare |

## What Failed Along the Way

1. **Running Holepunch directly in Bun** — crashed on `uv_get_osfhandle`. Bun's libuv support is incomplete for NAPI modules that need it.

2. **`pear-run` + `pear-pipe`** — these packages expect the global `Pear` object which only exists inside a running Pear app. Cannot be called from Bun.

3. **`pear-runtime`** — its constructor creates `Corestore` + `Hyperdrive` which trigger the same `uv_get_osfhandle` crash in Bun. Also requires a `pear://` upgrade link allocated via `pear touch` (which requires the Pear CLI globally installed).

4. **Bundling the worker with all deps** — `bun build` without `--packages external` produces a 1.5MB bundle that references `node:module`, which Bare doesn't have. The fix: `--packages external` keeps imports intact for Bare's module resolver.
