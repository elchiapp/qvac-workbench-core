import { kvGet } from "../../services/kv.service.ts";

export async function getCommand(args: ReadonlyArray<string>): Promise<void> {
  const key = args[0];

  if (key === undefined) {
    console.log("Usage: get <key>");
    return;
  }

  const result = await kvGet({ key });

  if (!result.ok) {
    console.error(`Error: ${result.error.message}`);
    return;
  }

  if (result.data.value === null) {
    console.log(`(nil)`);
  } else {
    console.log(result.data.value);
  }
}
