// Craft checks the deck lint cannot see, measured in Chrome on the fixtures and the demos, in every
// pairing:
//   - the hard offset is art, never text: every copy is aria-hidden, marked as lettered art under the
//     text, and holds the same words as its headline;
//   - the offset clears the next line: the ink of each line, moved by the offset, stays above the ink
//     of the line under it (D11 judges the headline; this judges its offset);
//   - the offset stays inside the style's safe area;
//   - every display headline prints the number of lines its layout fitted (data-fit-lines), so no
//     layout reserves room for a line that never prints.
//   node --test tests/chrome-craft.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import style from "../scripts/style.mjs";
import { buildDeck } from "../scripts/deck/build.mjs";
import { ROOT, FIX, T, chrome } from "./helpers.mjs";

const PROBE = `(() => {
  const c = document.createElement("canvas").getContext("2d");
  const out = { copies: [], clash: [], unsafe: [], lines: [] };
  // every display element prints the lines its layout planned for (data-fit-lines)
  for (const el of document.querySelectorAll(".deck > .slide [data-fit-lines]")) {
    const lh = parseFloat(getComputedStyle(el).lineHeight);
    const n = Math.round(el.getBoundingClientRect().height / (lh * (el.closest(".slide").getBoundingClientRect().width / 1920)));
    out.lines.push([el.closest(".slide").dataset.index, el.textContent.slice(0, 30), +el.dataset.fitLines, n]);
  }
  const range = document.createRange();
  for (const hero of document.querySelectorAll(".deck > .slide .cp-hero")) {
    const slide = hero.closest(".slide"), i = slide.dataset.index, sr = slide.getBoundingClientRect();
    // the runtime scales the stage to the window: canvas measures are unscaled, rects are not
    const sc = sr.width / 1920;
    const copy = hero.querySelector(".cp-copy"), real = hero.querySelector(":scope > :not(.cp-copy)");
    out.copies.push({ i, hidden: copy.getAttribute("aria-hidden"), lint: copy.dataset.lint, under: copy.hasAttribute("data-under"), same: copy.textContent === real.textContent });
    const o = sc * parseFloat((getComputedStyle(copy).textShadow.match(/(-?[\\d.]+)px/) || [0, 0])[1]);
    const cs = getComputedStyle(real), size = parseFloat(cs.fontSize);
    c.font = cs.fontStyle + " " + cs.fontWeight + " " + size + "px " + cs.fontFamily;
    const fm = c.measureText("Hg");
    const chars = [];
    const walker = document.createTreeWalker(real, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) for (let k = 0; k < node.length; k++) {
      const ch = node.data[k];
      if (!ch.trim()) continue;
      range.setStart(node, k); range.setEnd(node, k + 1);
      const r = [...range.getClientRects()].find((q) => q.width > 0);
      if (!r) continue;
      const m = c.measureText(ch.toUpperCase());
      const base = r.top + fm.fontBoundingBoxAscent * sc;
      chars.push({ x0: r.left - m.actualBoundingBoxLeft * sc, x1: r.left + m.actualBoundingBoxRight * sc, base, top: base - m.actualBoundingBoxAscent * sc, bot: base + m.actualBoundingBoxDescent * sc });
    }
    const lines = [];
    for (const ch of chars.sort((a, b) => a.base - b.base)) { const l = lines.find((q) => Math.abs(q.base - ch.base) < 4); if (l) l.chars.push(ch); else lines.push({ base: ch.base, chars: [ch] }); }
    for (let a = 0; a + 1 < lines.length; a++) for (const u of lines[a].chars) for (const v of lines[a + 1].chars) {
      if (u.x1 + o <= v.x0 || v.x1 <= u.x0 + o) continue;
      const gap = v.top - (u.bot + o);
      if (gap / sc < -0.5) out.clash.push([i, real.textContent.slice(0, 30), Math.round(gap / sc * 10) / 10]);
    }
    const x1 = (Math.max(...chars.map((q) => q.x1)) + o - sr.left) / sc, y1 = (Math.max(...chars.map((q) => q.bot)) + o - sr.top) / sc;
    if (x1 > 1920 - 64 + 2 || y1 > 1080 - 32 + 2) out.unsafe.push([i, real.textContent.slice(0, 30), Math.round(x1), Math.round(y1)]);
  }
  return out;
})()`;

test("the offset is art under the text, clears the next line and stays in the safe area, in every pairing (Chrome)", T, async () => {
  const { launch, removeProfileSync } = await import("../scripts/chrome.mjs");
  const dir = mkdtempSync(join(tmpdir(), "cp-craft-"));
  const b = await launch({ chrome, profile: join(dir, "profile"), width: 1920, height: 1080, scale: 1 });
  try {
    const s = b.session;
    await s.send("Page.enable");
    const decks = [...["conformance-speaker.json", "conformance.json", "signatures-speaker.json", "signatures-reading.json", "craft-speaker.json", "soapbox-marks.json"].map((f) => join(FIX, f)),
      ...readdirSync(join(ROOT, "examples")).filter((x) => /^\d\d$/.test(x)).map((x) => join(ROOT, "examples", x, "deck.json"))];
    const problems = [];
    let copies = 0, lineChecks = 0;
    for (const fonts of Object.keys(style.fonts)) for (const deckPath of decks) {
      const { htmlPath } = await buildDeck({ deckPath, style, out: join(dir, `${fonts}-${copies}`), brand: false, fonts });
      await s.send("Page.navigate", { url: pathToFileURL(htmlPath).href });
      await s.evaluate(`new Promise((ok) => { const t0 = Date.now(); (function w() { if (document.body && document.body.dataset.ready) ok(true); else if (Date.now() - t0 > 15000) ok(false); else setTimeout(w, 30); })(); })`);
      const r = await s.evaluate(PROBE);
      copies += r.copies.length;
      for (const cp of r.copies) if (cp.hidden !== "true" || cp.lint !== "art" || !cp.under || !cp.same) problems.push(`${deckPath} (${fonts}) slide ${cp.i}: the offset copy is not hidden art under the text (${JSON.stringify(cp)})`);
      for (const [i, t, g] of r.clash) problems.push(`${deckPath} (${fonts}) slide ${i}: the offset of "${t}" meets the next line (${g} px)`);
      lineChecks += r.lines.length;
      for (const [i, t, want, got] of r.lines) if (want !== got) problems.push(`${deckPath} (${fonts}) slide ${i}: "${t}" was fitted as ${want} line(s) and prints ${got}`);
      for (const [i, t, x, y] of r.unsafe) problems.push(`${deckPath} (${fonts}) slide ${i}: the offset of "${t}" leaves the safe area (${x}, ${y})`);
    }
    assert.ok(copies > 20, `measured ${copies} offset copies`);
    assert.ok(lineChecks > 100, `compared ${lineChecks} display line counts`);
    assert.deepEqual(problems, []);
  } finally { b.session.close(); removeProfileSync(b.proc, dir); }
});
