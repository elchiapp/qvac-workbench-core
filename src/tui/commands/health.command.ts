import { healthCheck } from "../../services/index.ts";

export async function healthCommand(_args: ReadonlyArray<string>): Promise<void> {
  const result = await healthCheck({});

  if (!result.ok) {
    console.error(`Health check failed: ${result.error.message}`);
    process.exit(1);
  }

  console.log(`Status:    ${result.data.status}`);
  console.log(`Version:   ${result.data.version}`);
  console.log(`Uptime:    ${result.data.uptime}ms`);
  console.log(`Timestamp: ${result.data.timestamp}`);
}
