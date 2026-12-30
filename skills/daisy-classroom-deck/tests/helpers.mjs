// Shared helpers for the daisy-classroom-deck tests.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import style from "../scripts/style.mjs";
import { runCli } from "../scripts/deck/build.mjs";
import { findChrome } from "../scripts/chrome.mjs";

export const ROOT = resolve(import.meta.dirname, "..");
export const FIX = join(ROOT, "tests/fixtures");
export const PALETTES = Object.keys(style.palettes);
export const FONTS = Object.keys(style.fonts);
export const chrome = findChrome();
export const T = { skip: !chrome && "Chrome not found", timeout: 600000 };
export const palettesUnderTest = process.env.DC_FAST ? [style.defaults.palette] : PALETTES;

/** Build, export and check a deck through runCli; every check must pass (exit 0). */
export async function cli(args) {
  const out = mkdtempSync(join(tmpdir(), "dc-cli-"));
  const logs = [];
  const io = { log: (m) => logs.push(m), error: (m) => logs.push(m) };
  try {
    const code = await runCli(style, [args[0], out, ...args.slice(1)], io);
    assert.equal(code, 0, logs.join("\n"));
    assert.ok(existsSync(join(out, "deck.pdf")));
  } finally { rmSync(out, { recursive: true, force: true }); }
}

/** Write a changed copy of a fixture (with the photo beside it) and hand its path to fn. */
export async function withDeck(fixture, mutate, fn) {
  const dir = mkdtempSync(join(tmpdir(), "dc-deck-"));
  try {
    const deck = JSON.parse(readFileSync(join(FIX, fixture), "utf8"));
    mutate(deck);
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(deck));
    copyFileSync(join(FIX, "photo.jpg"), join(dir, "photo.jpg"));
    return await fn(p);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
