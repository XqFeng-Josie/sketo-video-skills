// Shared helpers for the graph-paper-report-deck tests: fixture paths, runCli with the export and every
// check (asserting exit 0), and edited copies of a fixture.
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import style from "../scripts/style.mjs";
import { runCli } from "../scripts/deck/build.mjs";
import { findChrome } from "../scripts/chrome.mjs";

export const ROOT = resolve(import.meta.dirname, "..");
export const FIX = join(ROOT, "tests/fixtures");
export const chrome = findChrome();
// background jobs here are killed after ~10 minutes, so every Chrome file stays well under that
export const T = { skip: !chrome && "Chrome not found", timeout: 540000 };
export const PALETTE_NAMES = process.env.GP_FAST ? [style.defaults.palette] : Object.keys(style.palettes);
export { style };

/** runCli with the export and every check; asserts exit 0 and a PDF. */
export async function cli(deckPath, args = []) {
  const out = mkdtempSync(join(tmpdir(), "gp-cli-"));
  const logs = [];
  const io = { log: (m) => logs.push(m), error: (m) => logs.push(m) };
  try {
    const code = await runCli(style, [deckPath, out, ...args], io);
    assert.equal(code, 0, logs.join("\n"));
    assert.ok(existsSync(join(out, "deck.pdf")));
    return logs;
  } finally { rmSync(out, { recursive: true, force: true, maxRetries: 3 }); }
}

/** A copy of a fixture with `edit` applied (next to its photo), run through cli. */
export async function cliWith(fixture, edit, args = []) {
  const dir = mkdtempSync(join(tmpdir(), "gp-fx-"));
  try {
    const d = JSON.parse(readFileSync(join(FIX, fixture), "utf8"));
    edit(d);
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(d));
    copyFileSync(join(FIX, "photo.jpg"), join(dir, "photo.jpg"));
    return await cli(p, args);
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); }
}
