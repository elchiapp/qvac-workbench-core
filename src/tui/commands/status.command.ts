import { nodeStatus } from "../../services/node.service.ts";

export async function statusCommand(_args: ReadonlyArray<string>): Promise<void> {
  const result = await nodeStatus({});

  if (!result.ok) {
    console.error(`Error: ${result.error.message}`);
    return;
  }

  const d = result.data;
  console.log(`Bootstrap: ${d.bootstrapKey}`);
  console.log(`Writer:    ${d.writerKey}`);
  console.log(`Indexer:   ${d.isIndexer}`);
  console.log(`Writable:  ${d.writable}`);
  console.log(`Peers:     ${d.peers}`);
}
