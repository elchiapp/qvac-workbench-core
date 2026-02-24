import { kvSet } from "../../services/kv.service.ts";

export async function setCommand(args: ReadonlyArray<string>): Promise<void> {
  const key = args[0];
  const value = args.slice(1).join(" ");

  if (key === undefined || value === "") {
    console.log("Usage: set <key> <value>");
    return;
  }

  const result = await kvSet({ key, value });

  if (!result.ok) {
    console.error(`Error: ${result.error.message}`);
    return;
  }

  console.log(`OK`);
}
