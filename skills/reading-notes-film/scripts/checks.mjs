// Layout checks on the measured pages and the planned camera. Each returns problems naming the item.
// Exit 3 for layout problems (quote off its page, widows, note collisions, framing, type size),
// exit 1 for input problems found late (credit missing, characters the hand can't write).
import { view, inside } from "./plan.mjs";

const PW = 1100, PH = 1700;
const hit = (a, b, padding = 0) => a && b && a.x0 < b.x1 - padding && b.x0 < a.x1 - padding && a.y0 < b.y1 - padding && b.y0 < a.y1 - padding;
const label = (m) => `${m.id}${m.text ? ` (“${String(m.text).slice(0, 28)}”)` : ""}`;

export function checkPages(report) {
  const layout = [], input = [];
  for (const pg of report.pages) {
    const where = `spread ${pg.spread + 1}, ${pg.side} page`;
    const notes = pg.marks.filter((m) => m.note && m.box);
    for (const m of pg.marks) {
      if (m.found === false) layout.push(`${where}: the quote for ${m.id} is not on its page (the page's text does not contain it word for word)`);
      if (m.off) layout.push(`${where}: the quote for ${m.id} runs off the page (part of it falls outside the visible text block). Shorten the passage or use a smaller typeSize`);
      if (m.missing?.length) input.push(`${where}: ${label(m)} uses characters the hand can't write: ${m.missing.join(" ")}. Reword it`);
      // widows: the passage must not end on a line holding a single word (two characters in Chinese)
      if (m.id?.endsWith("-mark") && m.segs?.length > 1) {
        const last = m.segs.filter((s) => !s.off).at(-1), cjk = pg.kind === "cjk";
        if (last && (cjk ? last.words <= 2 : last.words === 1)) layout.push(`${where}: ${m.id} ends on a widow (its last line holds ${cjk ? `${last.words} character${last.words > 1 ? "s" : ""}` : "one word"})`);
      }
      if (m.id?.endsWith("-mark") && pg.kind === "vertical" && m.lastCol === 1 && m.cells > 3) layout.push(`${where}: ${m.id} ends on a column holding one character`);
    }
    // margin notes: inside the page, clear of the type, the tabs, the card, the bracket and each other
    for (const [i, n] of notes.entries()) {
      const b = n.box;
      const edge = pg.kind === "title" || pg.kind === "colophon" ? 0 : 12;
      if (b.x0 < edge || b.x1 > PW - edge || b.y0 < edge || b.y1 > PH - edge) layout.push(`${where}: note ${label(n)} runs off the page (box ${Math.round(b.x0)},${Math.round(b.y0)}–${Math.round(b.x1)},${Math.round(b.y1)})`);
      const line = pg.lines.find((l) => hit(l, b, 2));
      if (line) layout.push(`${where}: note ${label(n)} collides with the ${line.filler ? "filler" : "text"} line at y ${Math.round(line.y0)}`);
      for (const o of notes.slice(i + 1)) if (hit(o.box, b, 2)) layout.push(`${where}: notes ${n.id} and ${o.id} collide`);
      for (const o of pg.marks.filter((x) => (x.type === "card" && x.box) || x.markBox)) if (hit(o.box ?? o.markBox, b, 2)) layout.push(`${where}: note ${label(n)} collides with the ${o.type} ${o.id}`);
      for (const tb of pg.tabs ?? []) {
        const tbox = pg.side === "left" ? { x0: -50, x1: 70, ...tb } : { x0: PW - 70, x1: PW + 50, ...tb };
        if (hit(tbox, b, 2)) layout.push(`${where}: note ${label(n)} collides with a paper flag at y ${tb.y0}`);
      }
    }
    if (pg.focus && (pg.filler?.glyphs || (pg.filler?.alpha ?? 0) > 0.2)) layout.push(`${where}: focus mode filler must be soft shapes with no letters (alpha ≤ 0.2)`);
  }
  return { layout, input };
}

/** Credits: every quoted book's title and author appear on the colophon (or the in-frame credit). */
export function checkCredit({ books, spreads, credit }) {
  const text = [
    ...spreads.flatMap((sp) => ["left", "right"].flatMap((s) => (sp[s]?.kind === "colophon" ? sp[s].lines.map((l) => l.text) : []))),
    credit?.text ?? "", credit?.sub ?? "",
  ].join("\n");
  const out = [];
  for (const b of books.filter((x) => x.passages?.length)) {
    if (!b.title || !text.includes(b.title)) out.push(`the credit is missing the title “${b.title ?? "?"}”`);
    if (!b.author || !text.includes(b.author)) out.push(`the credit is missing the author of “${b.title ?? "?"}” (${b.author || "no author given"})`);
  }
  if (!text.trim()) out.push("the film has no colophon or credit");
  return out;
}

/** The camera keeps each passage in frame on its hero shot, with type at a readable size. */
export function checkFraming(planned, { minShare = 0.026 } = {}) {
  const { W, H } = planned, out = [];
  const minPx = minShare * Math.min(W, H);
  for (const f of planned.framing) {
    if (!f.box) continue;
    const v = view(f.cam, W, H);
    if (!inside(f.box, v, 14)) out.push(`${f.passage}: the ${f.note ? "note" : "passage"} is not wholly in frame on its shot at ${f.t.toFixed(1)} s`);
    if (f.size && f.size * f.cam.z < minPx) out.push(`${f.passage}: the passage's type is ${(f.size * f.cam.z).toFixed(0)} px on its hero shot; it needs at least ${minPx.toFixed(0)} px. Shorten the passage`);
  }
  if (planned.untimed?.length) out.push(`marks never drawn: ${planned.untimed.join(", ")}`);
  return out;
}
