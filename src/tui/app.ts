import { commands, showHelp } from "./commands/index.ts";
import { startRepl } from "./repl.ts";

function parseFlags(args: ReadonlyArray<string>): {
  storage: string | null;
  bootstrap: string | null;
} {
  let storage: string | null = null;
  let bootstrap: string | null = null;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const next = args[i + 1];
    if (arg === "--storage" && next !== undefined) {
      storage = next;
      i++;
    }
    if (arg === "--bootstrap" && next !== undefined) {
      bootstrap = next;
      i++;
    }
  }

  return { storage, bootstrap };
}

export async function run(args: ReadonlyArray<string>): Promise<void> {
  const commandName = args[0];

  if (commandName === "--help" || commandName === "-h") {
    showHelp();
    return;
  }

  const flags = parseFlags(args);

  if (flags.storage !== null) {
    const startArgs = flags.bootstrap !== null ? [flags.storage, flags.bootstrap] : [flags.storage];
    await commands["start"]?.(startArgs);
  }

  await startRepl();
}
