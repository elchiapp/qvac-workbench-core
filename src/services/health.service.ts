import type { JsonObject, ServiceResult } from "../shared/index.ts";
import { ok } from "../shared/index.ts";

export type HealthCheckInput = JsonObject;

export type HealthCheckOutput = {
  readonly status: "healthy" | "degraded" | "unhealthy";
  readonly version: string;
  readonly uptime: number;
  readonly timestamp: string;
};

const startTime = Date.now();

export async function healthCheck(
  _input: HealthCheckInput,
): Promise<ServiceResult<HealthCheckOutput>> {
  return ok({
    status: "healthy",
    version: "0.1.0",
    uptime: Date.now() - startTime,
    timestamp: new Date().toISOString(),
  });
}
