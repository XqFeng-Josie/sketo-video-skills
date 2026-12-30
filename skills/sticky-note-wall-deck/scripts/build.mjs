// Build a sticky-note wall deck: node build.mjs <deck.json> <output folder> [--no-export] [--palette name] [--fonts name] [--brand path|name|none]
import style from "./style.mjs";
import { runCli } from "./deck/build.mjs";
process.exitCode = await runCli(style);
