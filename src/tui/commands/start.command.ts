import { startNode } from "../../services/node.service.ts";

export async function startCommand(args: ReadonlyArray<string>): Promise<void> {
  const storagePath = args[0] ?? "./data/default";
  const bootstrapKey = args[1];

  const input = bootstrapKey !== undefined ? { storagePath, bootstrapKey } : { storagePath };
  const result = await startNode(input);

  if (!result.ok) {
    console.error(`Failed to start: ${result.error.message}`);
    return;
  }

  console.log(`Node started.`);
  console.log(`  Bootstrap: ${result.data.bootstrapKey}`);
  console.log(`  Writer:    ${result.data.writerKey}`);

  if (bootstrapKey === undefined) {
    console.log(`\nThis is the bootstrap node. Share the bootstrap key with peers.`);
  } else {
    console.log(`\nConnected to bootstrap. Share your writer key with the bootstrap node.`);
    console.log(`On the bootstrap node, run: invite ${result.data.writerKey}`);
  }
}
