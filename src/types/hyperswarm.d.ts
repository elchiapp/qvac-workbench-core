declare module "hyperswarm" {
  import type { Duplex } from "node:stream";

  interface HyperswarmOptions {
    keyPair?: { publicKey: Buffer; secretKey: Buffer };
    seed?: Buffer;
    maxPeers?: number;
    firewall?: (remotePublicKey: Buffer) => boolean;
  }

  interface PeerInfo {
    publicKey: Buffer;
    topics: Array<Buffer>;
    prioritized: boolean;
    ban(status?: boolean): void;
  }

  interface PeerDiscovery {
    flushed(): Promise<void>;
    destroy(): Promise<void>;
  }

  class Hyperswarm {
    connecting: number;
    connections: Set<Duplex>;
    peers: Map<string, PeerInfo>;
    keyPair: { publicKey: Buffer; secretKey: Buffer };

    constructor(opts?: HyperswarmOptions);

    join(topic: Buffer, opts?: { server?: boolean; client?: boolean }): PeerDiscovery;
    leave(topic: Buffer): Promise<void>;
    flush(): Promise<void>;
    destroy(): Promise<void>;

    on(event: "connection", listener: (socket: Duplex, peerInfo: PeerInfo) => void): Hyperswarm;
    on(event: "update", listener: () => void): Hyperswarm;
    on(event: string, listener: (...args: Array<unknown>) => void): Hyperswarm;
  }

  export = Hyperswarm;
}
