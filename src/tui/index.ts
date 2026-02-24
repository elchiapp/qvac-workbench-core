#!/usr/bin/env bun
import { run } from "./app.ts";

await run(process.argv.slice(2));
