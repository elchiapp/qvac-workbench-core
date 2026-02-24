declare module "hyperbee" {
  interface HyperbeeOptions {
    keyEncoding?: string;
    valueEncoding?: string;
    extension?: boolean;
  }

  interface HyperbeeEntry {
    key: string;
    value: string;
    seq: number;
  }

  class Hyperbee {
    version: number;
    key: Buffer;

    constructor(core: unknown, opts?: HyperbeeOptions);

    ready(): Promise<void>;
    close(): Promise<void>;
    put(key: string, value: string): Promise<void>;
    get(key: string): Promise<HyperbeeEntry | null>;
    del(key: string): Promise<void>;
    peek(opts?: { reverse?: boolean }): Promise<HyperbeeEntry | null>;
  }

  export = Hyperbee;
}
