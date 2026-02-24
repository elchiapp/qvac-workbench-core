declare module "corestore" {
  import type { Duplex } from "node:stream";

  interface CorestoreOptions {
    primaryKey?: Buffer;
  }

  interface Hypercore {
    key: Buffer;
    discoveryKey: Buffer;
    length: number;
    writable: boolean;
    readable: boolean;
    get(index: number, opts?: Record<string, unknown>): Promise<Buffer>;
    append(
      data: Buffer | string | Record<string, unknown>,
    ): Promise<{ length: number; byteLength: number }>;
    ready(): Promise<void>;
    close(): Promise<void>;
    on(event: string, listener: (...args: Array<unknown>) => void): Hypercore;
  }

  class Corestore {
    constructor(storage: string, opts?: CorestoreOptions);
    get(opts: string | { name: string; valueEncoding?: string; key?: Buffer }): Hypercore;
    replicate(stream: Duplex | boolean): Duplex;
    close(): Promise<void>;
    ready(): Promise<void>;
  }

  export = Corestore;
}
