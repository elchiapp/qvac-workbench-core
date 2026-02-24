import { destroyWorker, rpcCall, spawnWorker } from "../bridge/backend-client.ts";
import type { JsonObject, ServiceResult } from "../shared/index.ts";
import { err, ok } from "../shared/index.ts";

export type StartNodeInput = {
  readonly storagePath: string;
  readonly bootstrapKey?: string;
} & JsonObject;

export type StartNodeOutput = {
  readonly bootstrapKey: string;
  readonly writerKey: string;
};

export type InviteWriterInput = {
  readonly writerKey: string;
} & JsonObject;

export type NodeStatusOutput = {
  readonly bootstrapKey: string;
  readonly writerKey: string;
  readonly isIndexer: boolean;
  readonly writable: boolean;
  readonly peers: number;
};

export async function startNode(input: StartNodeInput): Promise<ServiceResult<StartNodeOutput>> {
  spawnWorker();

  const params: Record<string, unknown> = { storagePath: input.storagePath };
  if (input.bootstrapKey !== undefined) {
    params["bootstrapKey"] = input.bootstrapKey;
  }

  const res = await rpcCall("startNode", params);

  if (!res.ok) {
    return err(res.error.code, res.error.message);
  }

  const data = res.data as StartNodeOutput;
  return ok(data);
}

export async function stopNode(_input: JsonObject): Promise<ServiceResult<null>> {
  const res = await rpcCall("stopNode");

  if (!res.ok) {
    return err(res.error.code, res.error.message);
  }

  await destroyWorker();
  return ok(null);
}

export async function inviteWriter(input: InviteWriterInput): Promise<ServiceResult<null>> {
  const res = await rpcCall("inviteWriter", { writerKey: input.writerKey });

  if (!res.ok) {
    return err(res.error.code, res.error.message);
  }

  return ok(null);
}

export async function nodeStatus(_input: JsonObject): Promise<ServiceResult<NodeStatusOutput>> {
  const res = await rpcCall("nodeStatus");

  if (!res.ok) {
    return err(res.error.code, res.error.message);
  }

  const data = res.data as NodeStatusOutput;
  return ok(data);
}
