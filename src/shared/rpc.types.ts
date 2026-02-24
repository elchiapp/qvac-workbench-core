import { z } from "zod/v4";

export const RpcStartNode = z.object({
  command: z.literal("startNode"),
  id: z.string(),
  params: z.object({
    storagePath: z.string(),
    bootstrapKey: z.string().optional(),
  }),
});

export const RpcStopNode = z.object({
  command: z.literal("stopNode"),
  id: z.string(),
});

export const RpcKvSet = z.object({
  command: z.literal("kvSet"),
  id: z.string(),
  params: z.object({
    key: z.string(),
    value: z.string(),
  }),
});

export const RpcKvGet = z.object({
  command: z.literal("kvGet"),
  id: z.string(),
  params: z.object({
    key: z.string(),
  }),
});

export const RpcInviteWriter = z.object({
  command: z.literal("inviteWriter"),
  id: z.string(),
  params: z.object({
    writerKey: z.string(),
  }),
});

export const RpcNodeStatus = z.object({
  command: z.literal("nodeStatus"),
  id: z.string(),
});

export const RpcRequest = z.discriminatedUnion("command", [
  RpcStartNode,
  RpcStopNode,
  RpcKvSet,
  RpcKvGet,
  RpcInviteWriter,
  RpcNodeStatus,
]);

export type RpcRequest = z.infer<typeof RpcRequest>;

export const RpcSuccessResponse = z.object({
  id: z.string(),
  ok: z.literal(true),
  data: z.unknown(),
});

export const RpcErrorResponse = z.object({
  id: z.string(),
  ok: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

export const RpcResponse = z.union([RpcSuccessResponse, RpcErrorResponse]);

export type RpcResponse = z.infer<typeof RpcResponse>;
