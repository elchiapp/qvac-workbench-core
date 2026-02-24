import { inviteWriter } from "../../services/node.service.ts";

export async function inviteCommand(args: ReadonlyArray<string>): Promise<void> {
  const writerKey = args[0];

  if (writerKey === undefined) {
    console.log("Usage: invite <writer-key>");
    return;
  }

  const result = await inviteWriter({ writerKey });

  if (!result.ok) {
    console.error(`Error: ${result.error.message}`);
    return;
  }

  console.log(`Writer invited: ${writerKey.slice(0, 8)}...`);
}
