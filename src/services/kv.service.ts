import { rpcCall } from "../bridge/backend-client.ts";
import type { JsonObject, ServiceResult } from "../shared/index.ts";
import { err, ok } from "../shared/index.ts";

export type KvSetInput = {
  readonly key: string;
  readonly value: string;
} & JsonObject;

export type KvGetInput = {
  readonly key: string;
} & JsonObject;

export type KvGetOutput = {
  readonly key: string;
  readonly value: string | null;
};

export async function kvSet(input: KvSetInput): Promise<ServiceResult<null>> {
  const res = await rpcCall("kvSet", { key: input.key, value: input.value });

  if (!res.ok) {
    return err(res.error.code, res.error.message);
  }

  return ok(null);
}

export async function kvGet(input: KvGetInput): Promise<ServiceResult<KvGetOutput>> {
  const res = await rpcCall("kvGet", { key: input.key });

  if (!res.ok) {
    return err(res.error.code, res.error.message);
  }

  const data = res.data as KvGetOutput;
  return ok(data);
}
