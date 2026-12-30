// Build a graph-paper-report-deck deck: node scripts/build.mjs <deck.json> <out> [--no-export] [--palette x] [--fonts y] [--brand path|name|none]
import style from "./style.mjs";
import { runCli } from "./deck/build.mjs";
process.exitCode = await runCli(style);
