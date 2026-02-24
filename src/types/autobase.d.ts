declare module "autobase" {
  import type Corestore from "corestore";

  interface AutobaseOptions {
    open: (store: AutoStore) => unknown;
    apply: (nodes: ReadonlyArray<AutobaseNode>, view: unknown, host: AutobaseHost) => Promise<void>;
    valueEncoding?: string;
    ackInterval?: number;
    fastForward?: boolean;
  }

  interface AutobaseNode {
    value: Record<string, unknown>;
    from: { key: Buffer };
  }

  interface AutobaseHost {
    addWriter(key: Buffer, opts?: { indexer?: boolean }): Promise<void>;
    removeWriter(key: Buffer): Promise<void>;
  }

  interface AutoStore {
    get(name: string | { name: string; valueEncoding?: string }): unknown;
  }

  class Autobase {
    key: Buffer;
    discoveryKey: Buffer;
    local: { key: Buffer };
    view: unknown;
    writable: boolean;
    isIndexer: boolean;
    length: number;
    signedLength: number;

    constructor(store: Corestore, bootstrap: Buffer | null, opts: AutobaseOptions);
    constructor(store: Corestore, opts: AutobaseOptions);

    ready(): Promise<void>;
    close(): Promise<void>;
    append(value: unknown): Promise<void>;
    update(): Promise<void>;
    ack(bg?: boolean): Promise<void>;

    on(event: string, listener: (...args: Array<unknown>) => void): Autobase;
  }

  export = Autobase;
}
