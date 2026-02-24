declare module "bare-sidecar" {
  import { Duplex } from "node:stream";

  class Sidecar extends Duplex {
    stdin: Duplex;
    stdout: Duplex;
    stderr: Duplex;

    constructor(entry: string, args?: ReadonlyArray<string>, opts?: Record<string, unknown>);

    on(event: "exit", listener: (code: number | null, signal: string | null) => void): this;
    on(event: "data", listener: (chunk: Buffer) => void): this;
    on(event: "end", listener: () => void): this;
    on(event: "error", listener: (err: Error) => void): this;
    on(event: string, listener: (...args: Array<unknown>) => void): this;
  }

  export = Sidecar;
}
