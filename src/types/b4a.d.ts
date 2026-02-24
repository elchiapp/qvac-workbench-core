declare module "b4a" {
  function toStr(buf: Buffer, encoding?: string): string;
  function from(input: string, encoding?: string): Buffer;
  function alloc(size: number, fill?: number | string): Buffer;
  function isBuffer(value: unknown): value is Buffer;
  function equals(a: Buffer, b: Buffer): boolean;
  function concat(buffers: ReadonlyArray<Buffer>): Buffer;

  export { toStr as toString, from, alloc, isBuffer, equals, concat };
}
