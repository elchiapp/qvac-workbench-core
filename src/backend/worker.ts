import Autobase from "autobase";
import b4a from "b4a";
import Corestore from "corestore";
import Hyperbee from "hyperbee";
import Hyperswarm from "hyperswarm";

declare const Bare: { IPC: import("node:stream").Duplex };

const p = Bare.IPC;

interface NodeState {
  store: Corestore;
  base: Autobase;
  swarm: Hyperswarm;
}

let node: NodeState | null = null;

function reply(id: string, data: unknown): void {
  p.write(Buffer.from(`${JSON.stringify({ id, ok: true, data })}\n`));
}

function replyError(id: string, code: string, message: string): void {
  p.write(Buffer.from(`${JSON.stringify({ id, ok: false, error: { code, message } })}\n`));
}

function openView(store: { get: (name: string) => unknown }): Hyperbee {
  const core = store.get("view");
  return new Hyperbee(core, { keyEncoding: "utf-8", valueEncoding: "utf-8", extension: false });
}

type NodeOp =
  | { op: "addWriter"; key: string }
  | { op: "set"; key: string; value: string }
  | { op: "del"; key: string };

function parseOp(raw: Record<string, unknown>): NodeOp | null {
  if (raw["op"] === "addWriter" && typeof raw["key"] === "string") {
    return { op: "addWriter", key: raw["key"] };
  }
  if (raw["op"] === "set" && typeof raw["key"] === "string") {
    return { op: "set", key: raw["key"], value: String(raw["value"]) };
  }
  if (raw["op"] === "del" && typeof raw["key"] === "string") {
    return { op: "del", key: raw["key"] };
  }
  return null;
}

async function applyNodes(
  nodes: ReadonlyArray<{ value: Record<string, unknown> }>,
  view: unknown,
  host: { addWriter: (key: Buffer, opts?: { indexer?: boolean }) => Promise<void> },
): Promise<void> {
  const bee = view as Hyperbee;
  for (const n of nodes) {
    const parsed = parseOp(n.value);
    if (parsed === null) {
      continue;
    }
    switch (parsed.op) {
      case "addWriter":
        await host.addWriter(b4a.from(parsed.key, "hex"), { indexer: true });
        break;
      case "set":
        await bee.put(parsed.key, parsed.value);
        break;
      case "del":
        await bee.del(parsed.key);
        break;
    }
  }
}

async function handleStartNode(id: string, params: Record<string, unknown>): Promise<void> {
  if (node !== null) {
    replyError(id, "ALREADY_STARTED", "Node is already running");
    return;
  }

  const storagePath = String(params["storagePath"]);
  const bootstrapHex = params["bootstrapKey"];
  const store = new Corestore(storagePath);
  const bootstrap = typeof bootstrapHex === "string" ? b4a.from(bootstrapHex, "hex") : null;

  const opts = { open: openView, apply: applyNodes, valueEncoding: "json" as const };
  const base = bootstrap ? new Autobase(store, bootstrap, opts) : new Autobase(store, opts);
  await base.ready();

  const swarm = new Hyperswarm();
  swarm.on("connection", (conn: unknown) => store.replicate(conn as import("node:stream").Duplex));
  swarm.join(base.discoveryKey);
  await swarm.flush();

  node = { store, base, swarm };

  reply(id, {
    bootstrapKey: b4a.toString(base.key, "hex"),
    writerKey: b4a.toString(base.local.key, "hex"),
  });
}

async function handleStopNode(id: string): Promise<void> {
  if (node === null) {
    replyError(id, "NOT_STARTED", "No node is running");
    return;
  }
  await node.swarm.destroy();
  await node.base.close();
  await node.store.close();
  node = null;
  reply(id, null);
}

async function handleKvSet(id: string, params: Record<string, unknown>): Promise<void> {
  if (node === null) {
    replyError(id, "NOT_STARTED", "No node is running");
    return;
  }
  await node.base.append({ op: "set", key: params["key"], value: params["value"] });
  reply(id, null);
}

async function handleKvGet(id: string, params: Record<string, unknown>): Promise<void> {
  if (node === null) {
    replyError(id, "NOT_STARTED", "No node is running");
    return;
  }
  const bee = node.base.view as Hyperbee;
  const entry = await bee.get(String(params["key"]));
  reply(id, { key: params["key"], value: entry?.value ?? null });
}

async function handleInvite(id: string, params: Record<string, unknown>): Promise<void> {
  if (node === null) {
    replyError(id, "NOT_STARTED", "No node is running");
    return;
  }
  await node.base.append({ op: "addWriter", key: params["writerKey"] });
  reply(id, null);
}

async function handleStatus(id: string): Promise<void> {
  if (node === null) {
    replyError(id, "NOT_STARTED", "No node is running");
    return;
  }
  reply(id, {
    bootstrapKey: b4a.toString(node.base.key, "hex"),
    writerKey: b4a.toString(node.base.local.key, "hex"),
    isIndexer: node.base.isIndexer,
    writable: node.base.writable,
    peers: node.swarm.connections.size,
  });
}

async function dispatch(msg: Record<string, unknown>): Promise<void> {
  const id = String(msg["id"]);
  const params = (msg["params"] ?? {}) as Record<string, unknown>;

  switch (msg["command"]) {
    case "startNode":
      return handleStartNode(id, params);
    case "stopNode":
      return handleStopNode(id);
    case "kvSet":
      return handleKvSet(id, params);
    case "kvGet":
      return handleKvGet(id, params);
    case "inviteWriter":
      return handleInvite(id, params);
    case "nodeStatus":
      return handleStatus(id);
    case "shutdown":
      if (node !== null) {
        await node.swarm.destroy();
        await node.base.close();
        await node.store.close();
      }
      process.exit(0);
      break;
    default:
      replyError(id, "UNKNOWN_COMMAND", `Unknown command: ${String(msg["command"])}`);
  }
}

let buffer = "";
p.on("data", (chunk: Buffer) => {
  buffer += chunk.toString();
  let idx = buffer.indexOf("\n");
  while (idx !== -1) {
    const line = buffer.slice(0, idx);
    buffer = buffer.slice(idx + 1);
    if (line.length > 0) {
      try {
        const msg = JSON.parse(line) as Record<string, unknown>;
        dispatch(msg).catch((e: unknown) => {
          const id = String(msg["id"] ?? "0");
          const message = e instanceof Error ? e.message : String(e);
          replyError(id, "INTERNAL", message);
        });
      } catch {
        // malformed JSON, skip
      }
    }
    idx = buffer.indexOf("\n");
  }
});
