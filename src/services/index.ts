import { healthCheck } from "./health.service.ts";
import { kvGet, kvSet } from "./kv.service.ts";
import { inviteWriter, nodeStatus, startNode, stopNode } from "./node.service.ts";

export const services = {
  "health.check": healthCheck,
  "node.start": startNode,
  "node.stop": stopNode,
  "node.status": nodeStatus,
  "node.invite": inviteWriter,
  "kv.set": kvSet,
  "kv.get": kvGet,
} as const;

export type ServiceRegistry = typeof services;
export type ServiceName = keyof ServiceRegistry;

export { healthCheck } from "./health.service.ts";
export { kvGet, kvSet } from "./kv.service.ts";
export { inviteWriter, nodeStatus, startNode, stopNode } from "./node.service.ts";
