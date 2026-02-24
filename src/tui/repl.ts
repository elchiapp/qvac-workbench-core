import * as readline from "node:readline";
import { commands } from "./commands/index.ts";

const BANNER = `
┌─────────────────────────────────┐
│  qvac-workbench  v0.1.0        │
│  Type "help" for commands       │
│  Type "exit" to quit            │
└─────────────────────────────────┘
`.trimStart();

type ParsedInput = { name: string; args: ReadonlyArray<string> };

function printHelp(): void {
  const names = Object.keys(commands);
  console.log("\nAvailable commands:\n");
  for (const name of names) {
    console.log(`  ${name}`);
  }
  console.log("  help");
  console.log("  exit");
  console.log();
}

function parse(line: string): ParsedInput | null {
  const parts = line.trim().split(/\s+/);
  const name = parts[0];
  if (name === undefined || name === "") {
    return null;
  }
  return { name, args: parts.slice(1) };
}

function isQuitCommand(name: string): boolean {
  return name === "exit" || name === "quit";
}

async function dispatch(parsed: ParsedInput): Promise<void> {
  if (parsed.name === "help") {
    printHelp();
    return;
  }

  const command = commands[parsed.name];
  if (command === undefined) {
    console.log(`Unknown command: ${parsed.name}. Type "help" for available commands.`);
    return;
  }

  try {
    await command(parsed.args);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`Error: ${msg}`);
  }
}

function drainQueue(
  queue: Array<string>,
  rl: readline.Interface,
): { done: boolean; pending: ReadonlyArray<ParsedInput> } {
  const pending: Array<ParsedInput> = [];

  while (queue.length > 0) {
    const line = queue.shift() ?? "";
    const parsed = parse(line);

    if (parsed === null) {
      continue;
    }

    if (isQuitCommand(parsed.name)) {
      rl.close();
      return { done: true, pending };
    }

    pending.push(parsed);
  }

  return { done: false, pending };
}

export function startRepl(): Promise<void> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: process.stdin.isTTY === true,
      prompt: "qvac> ",
    });

    const queue: Array<string> = [];
    let processing = false;

    async function processQueue(): Promise<void> {
      if (processing) {
        return;
      }
      processing = true;

      const { done, pending } = drainQueue(queue, rl);

      for (const parsed of pending) {
        await dispatch(parsed);
      }

      if (!done) {
        rl.prompt();
      }

      processing = false;
    }

    process.stdout.write(BANNER);
    rl.prompt();

    rl.on("line", (line: string) => {
      queue.push(line);
      void processQueue();
    });

    rl.on("close", () => {
      console.log("Goodbye.");
      resolve();
    });
  });
}
