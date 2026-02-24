import type { Duplex } from "node:stream";
import type { RpcResponse } from "../shared/rpc.types.ts";

type PendingCall = {
  resolve: (response: RpcResponse) => void;
  timer: ReturnType<typeof setTimeout>;
};

const DEFAULT_TIMEOUT_MS = 30_000;

export class PipeRpc {
  private readonly pipe: Duplex;
  private readonly pending = new Map<string, PendingCall>();
  private buffer = "";

  constructor(pipe: Duplex) {
    this.pipe = pipe;
    this.pipe.on("data", (chunk: Buffer) => this.onData(chunk));
  }

  async call(request: {
    id: string;
    command: string;
    params?: Record<string, unknown>;
  }): Promise<RpcResponse> {
    return new Promise<RpcResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(request.id);
        reject(new Error(`RPC timeout for ${request.command} (id: ${request.id})`));
      }, DEFAULT_TIMEOUT_MS);

      this.pending.set(request.id, { resolve, timer });

      const line = `${JSON.stringify(request)}\n`;
      this.pipe.write(Buffer.from(line));
    });
  }

  destroy(): void {
    for (const [id, entry] of this.pending) {
      clearTimeout(entry.timer);
      this.pending.delete(id);
    }
  }

  private onData(chunk: Buffer): void {
    this.buffer += chunk.toString();

    let newlineIndex = this.buffer.indexOf("\n");
    while (newlineIndex !== -1) {
      const line = this.buffer.slice(0, newlineIndex);
      this.buffer = this.buffer.slice(newlineIndex + 1);

      if (line.length > 0) {
        this.handleLine(line);
      }

      newlineIndex = this.buffer.indexOf("\n");
    }
  }

  private handleLine(line: string): void {
    let parsed: RpcResponse;
    try {
      parsed = JSON.parse(line) as RpcResponse;
    } catch {
      return;
    }

    const id = parsed.id;
    if (typeof id !== "string") {
      return;
    }

    const entry = this.pending.get(id);
    if (entry === undefined) {
      return;
    }

    clearTimeout(entry.timer);
    this.pending.delete(id);
    entry.resolve(parsed);
  }
}
