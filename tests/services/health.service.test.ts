import { describe, expect, it } from "vitest";
import { healthCheck } from "../../src/services/health.service.ts";

describe("healthCheck", () => {
  it("returns a healthy status with correct shape", async () => {
    const result = await healthCheck({});

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.data.status).toBe("healthy");
    expect(result.data.version).toBe("0.1.0");
    expect(typeof result.data.uptime).toBe("number");
    expect(typeof result.data.timestamp).toBe("string");
  });

  it("returns data that survives JSON round-trip", async () => {
    const result = await healthCheck({});
    const roundTripped = JSON.parse(JSON.stringify(result));

    expect(roundTripped).toStrictEqual(result);
  });
});
