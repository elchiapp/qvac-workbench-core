import { getCommand } from "./get.command.ts";
import { healthCommand } from "./health.command.ts";
import { inviteCommand } from "./invite.command.ts";
import { setCommand } from "./set.command.ts";
import { startCommand } from "./start.command.ts";
import { statusCommand } from "./status.command.ts";

export type CommandHandler = (args: ReadonlyArray<string>) => Promise<void>;

export const commands: Readonly<Record<string, CommandHandler>> = {
  start: startCommand,
  status: statusCommand,
  set: setCommand,
  get: getCommand,
  invite: inviteCommand,
  health: healthCommand,
};

export function showHelp(): void {
  console.log(
    `
qvac-workbench v0.1.0

Usage: qvac [options]

Commands:
  start [path] [key]    Start a P2P node (path=storage dir, key=bootstrap key)
  status                Show node status and peer count
  set <key> <value>     Set a key-value pair
  get <key>             Get a value by key
  invite <writer-key>   Invite a peer as a writer
  health                Check service health
  help                  Show this message
  exit                  Quit

Options:
  --storage <path>      Auto-start node with this storage path
  --bootstrap <key>     Bootstrap key to join an existing cluster
`.trim(),
  );
}
