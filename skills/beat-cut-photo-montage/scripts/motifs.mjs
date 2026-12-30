// Load the motif scripts (motifs/*.js) in node, in a sandbox, the way stage.html loads them.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

export const MOTIF_DIR = join(import.meta.dirname, "motifs");

/** The motif scripts in load order: index.js (registry and kit) first, then the groups by name. */
export function motifFiles() {
  return ["index.js", ...readdirSync(MOTIF_DIR).filter((f) => f.endsWith(".js") && f !== "index.js").sort()];
}

/** window.MOTIFS with every motif registered. */
export function loadMotifs() {
  const window = {};
  const ctx = vm.createContext({ window, Math });
  for (const f of motifFiles()) vm.runInContext(readFileSync(join(MOTIF_DIR, f), "utf8"), ctx, { filename: `motifs/${f}` });
  return window.MOTIFS;
}
