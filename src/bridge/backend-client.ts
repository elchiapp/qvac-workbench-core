import Sidecar from "bare-sidecar";
import type { RpcResponse } from "../shared/rpc.types.ts";
import { PipeRpc } from "./pipe-rpc.ts";

let sidecar: Sidecar | null = null;
let rpc: PipeRpc | null = null;
let callCounter = 0;

function nextId(): string {
  callCounter++;
  return String(callCounter);
}

export function spawnWorker(): void {
  if (sidecar !== null) {
    return;
  }

  const workerPath = new URL("../../dist/backend/worker.js", import.meta.url).pathname;
  sidecar = new Sidecar(workerPath);
  rpc = new PipeRpc(sidecar);

  sidecar.stderr.on("data", (chunk: Buffer) => {
    process.stderr.write(`[worker] ${chunk.toString()}`);
  });

  sidecar.on("exit", (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[worker exited] code: ${code}`);
    }
    rpc?.destroy();
    rpc = null;
    sidecar = null;
  });
}

export async function destroyWorker(): Promise<void> {
  if (rpc !== null) {
    try {
      await rpc.call({ command: "shutdown", id: nextId() });
    } catch {
      // worker may already be gone
    }
  }

  rpc?.destroy();
  sidecar?.destroy();
  rpc = null;
  sidecar = null;
}

export async function rpcCall(
  command: string,
  params?: Record<string, unknown>,
): Promise<RpcResponse> {
  if (rpc === null) {
    return { id: "0", ok: false, error: { code: "NO_WORKER", message: "Worker not started" } };
  }

  const id = nextId();
  const request = params !== undefined ? { command, id, params } : { command, id };
  return rpc.call(request);
}
