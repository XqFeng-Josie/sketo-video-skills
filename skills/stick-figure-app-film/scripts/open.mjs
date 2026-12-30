// What look.mjs and film.mjs share: the kept page opened, masks put on, everything on it listed, private words found.
import { existsSync, readFileSync } from "node:fs"; import { join } from "node:path"; import { readPage } from "./survey.mjs"; import { findPrivate, masked, settle } from "./private.mjs";
export const readJson = (f) => JSON.parse(readFileSync(f, "utf8").replace(/^\uFEFF/, ""));
export const words = (L) => L.texts.filter((t) => !t.alt).map((t) => ({ t: t.text, x: t.x, y: t.y, w: t.w, h: t.h }));

/** Every place the words stand is replaced with as many dots; the page's own type and layout stay. */
const DOTS = (list) => { const esc = (q) => q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"), re = new RegExp(list.map(esc).join("|"), "gi"), dots = (q) => q.replace(re, (m) => m.replace(/\S/g, "•")); let n = 0; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let t; (t = w.nextNode()); ) { const v = dots(t.nodeValue); if (v !== t.nodeValue) { t.nodeValue = v; n++; } } for (const e of document.querySelectorAll("input,textarea")) { const v = dots(e.value ?? ""); if (v !== e.value) { e.value = v; n++; } } return n; };

const own = (L) => findPrivate(words(L)).filter((f) => !(f.level === "ask" && f.value.toLowerCase() === (L.name ?? "").toLowerCase()));
/** L: everything on the page, by name; found: private words that nobody has decided on yet. */
export async function readCopy(s, dir, spec) {
  if (existsSync(join(dir, "parts.json"))) { const L = readJson(join(dir, "parts.json")); return { L, found: own(L), hid: 0 }; }
  let L = await readPage(s), hid = 0; const list = masked(own(L), spec.mask); if (list.length) { hid = await s.evaluate(`(${DOTS.toString()})(${JSON.stringify(list)})`); L = await readPage(s); } return { L, found: own(L), hid, asked: list };
}
/** Findings inside the parts of the page that the film shows. */
export function shown(found, see, cards) { return found.filter((f) => { const [x, y, w, h] = f.box, b = { x, y, w, h }; return see.sees(b) || cards.some((c) => b.x + b.w / 2 > c.x && b.x + b.w / 2 < c.x + c.w && b.y + b.h / 2 > c.y && b.y + b.h / 2 < c.y + c.h); }); }
export { settle };
