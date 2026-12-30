import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { LAYOUTS, chooseLayouts, layoutBox } from "../scripts/layouts.mjs";
import { LAYOUTS as STYLE_LAYOUTS } from "../scripts/styles.mjs";
import { FORMATS, stageFor } from "../scripts/geometry.mjs";
import { anchorSection, clearOfSlot, fitSizes, fitStack, placeTexts, plateBox, stackHeight, stackOptions } from "../scripts/frameplan.mjs";
import { STYLES } from "../scripts/styles.mjs";

// Four sections over 12 shots: title 0, body 1-6, flash 7-10, end 11.
const SECTIONS = [
  { name: "title", startFrame: 0, endFrame: 30, shotIdx: [0] },
  { name: "body", startFrame: 30, endFrame: 200, shotIdx: [1, 2, 3, 4, 5, 6] },
  { name: "flash", startFrame: 200, endFrame: 240, shotIdx: [7, 8, 9, 10] },
  { name: "end", startFrame: 240, endFrame: 300, shotIdx: [11] },
];
const photos = (n) => Array.from({ length: n }, (_, i) => ({ ref: { photo: `p${i}.jpg` }, repeat: false }));
// sources for 12 shots cycling through `n` distinct photos
const cycle = (n) => Array.from({ length: 12 }, (_, i) => ({ ref: { photo: `p${i % n}.jpg` }, repeat: i >= n }));

test("LAYOUTS is the styles list", () => {
  assert.equal(LAYOUTS, STYLE_LAYOUTS);
});

test("editorial defaults: word/full/full/line", () => {
  const r = chooseLayouts({ sections: SECTIONS, sources: photos(12), style: "editorial", layouts: "auto", frame: "arc" });
  assert.deepEqual(r.bySection, { title: "word", body: "full", flash: "full", end: "line" });
  assert.deepEqual(r.notes, []);
});

test("poster with 3 photos: split falls back to full with a note", () => {
  const r = chooseLayouts({ sections: SECTIONS, sources: cycle(3), style: "poster", layouts: "auto", frame: "arc" });
  assert.equal(r.bySection.body, "full");
  assert.equal(r.bySection.title, "word");
  assert.equal(r.notes.length, 1);
  assert.match(r.notes[0], /body.*split.*3.*full/);
  // with 4 distinct pictures in the body it stays split
  const ok = chooseLayouts({ sections: SECTIONS, sources: cycle(12), style: "poster", frame: "arc" });
  assert.equal(ok.bySection.body, "split");
});

test("a motif in the body forces line, or porthole when frame is porthole", () => {
  const src = photos(12);
  src[3] = { ref: { motif: "wave-01" }, repeat: false };
  const a = chooseLayouts({ sections: SECTIONS, sources: src, style: "editorial", layouts: "auto", frame: "arc" });
  assert.equal(a.bySection.body, "line");
  assert.equal(a.notes.length, 1);
  assert.match(a.notes[0], /body.*motif.*line/);
  const p = chooseLayouts({ sections: SECTIONS, sources: src, style: "editorial", layouts: "auto", frame: "porthole" });
  assert.equal(p.bySection.body, "porthole");
  // a motif under a word title follows the same rule
  const t = photos(12);
  t[0] = { ref: { motif: "sun-02" }, repeat: false };
  const w = chooseLayouts({ sections: SECTIONS, sources: t, style: "editorial", frame: "porthole" });
  assert.equal(w.bySection.title, "porthole");
  assert.match(w.notes[0], /title.*word.*motif.*porthole/);
  const wa = chooseLayouts({ sections: SECTIONS, sources: t, style: "editorial", frame: "arc" });
  assert.equal(wa.bySection.title, "line");
  assert.match(wa.notes[0], /title.*word.*motif.*line/);
  // split on motifs follows the motif rule, not the picture count
  const sp = chooseLayouts({ sections: SECTIONS, sources: src, style: "poster", frame: "arc" });
  assert.equal(sp.bySection.body, "line");
});

test("a clip counts as a user picture for split", () => {
  const src = cycle(3);
  src[4] = { ref: { clip: "c0.mp4" }, repeat: false };
  const r = chooseLayouts({ sections: SECTIONS, sources: src, style: "poster", frame: "arc" });
  assert.equal(r.bySection.body, "split");
  assert.deepEqual(r.notes, []);
});

test("unknown explicit layouts throw, naming the layouts", () => {
  assert.throws(() => chooseLayouts({ sections: SECTIONS, sources: photos(12), layouts: { body: "collage" } }), /layouts\.body "collage" is not one of full, line, porthole, word, split/);
  assert.throws(() => chooseLayouts({ sections: SECTIONS, sources: photos(12), layouts: { middle: "full" } }), /layouts\.middle is not a section/);
});

test("explicit layouts win over frame", () => {
  const src = photos(12);
  src[2] = { ref: { motif: "wave-01" }, repeat: false };
  const r = chooseLayouts({ sections: SECTIONS, sources: src, style: "editorial", layouts: { body: "line", end: "porthole" }, frame: "porthole" });
  assert.equal(r.bySection.body, "line");
  assert.equal(r.bySection.end, "porthole");
  assert.equal(r.bySection.title, "word");
  assert.deepEqual(r.notes, []);
  // a partial object keeps the style default for the rest
  const m = chooseLayouts({ sections: SECTIONS, sources: photos(12), style: "minimal", layouts: { flash: "split" }, frame: "arc" });
  assert.deepEqual(m.bySection, { title: "full", body: "full", flash: "split", end: "full" });
  // and the line shape follows frame, falling back to arc under a porthole film
  assert.equal(layoutBox("16:9", "line", "horizon").line.shape, "horizon");
  assert.equal(layoutBox("16:9", "line", "porthole").line.shape, "arc");
  assert.equal(layoutBox("16:9", "porthole", "arc").line.shape, "porthole");
});

const inside = (b, s) => b.x >= s.x0 && b.y >= s.y0 && b.x + b.w <= s.x1 && b.y + b.h <= s.y1;
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
// Slots that can be on screen in the same section: captions show on body shots, with the anchor.
// Title, anchor and end each belong to their own sections (title hold / body + flash / end hold), so they may share space.
const TOGETHER = [["anchor", "caption"]];

test("every layout × format keeps every text slot inside safe and slots don't overlap", () => {
  for (const format of Object.keys(FORMATS)) {
    for (const layout of LAYOUTS) {
      for (const frame of ["arc", "horizon", "porthole"]) {
        const b = layoutBox(format, layout, frame);
        const tag = `${format} ${layout} ${frame}`;
        assert.deepEqual(JSON.parse(JSON.stringify(b)), b, `${tag}: JSON-safe`);
        assert.deepEqual([b.W, b.H], FORMATS[format]);
        assert.deepEqual(Object.keys(b.text).sort(), ["anchor", "caption", "end", "title"]);
        for (const [k, s] of Object.entries(b.text)) {
          assert.ok(s.w > 0 && s.h > 0, `${tag} ${k}: size`);
          assert.ok(["left", "center", "right"].includes(s.align), `${tag} ${k}: align`);
          assert.ok(inside(s, b.safe), `${tag} ${k} ${JSON.stringify(s)} outside safe ${JSON.stringify(b.safe)}`);
        }
        for (const [p, q] of TOGETHER) assert.ok(!overlap(b.text[p], b.text[q]), `${tag}: ${p} overlaps ${q}`);
        if (layout === "full" || layout === "split" || layout === "word") {
          // where it costs nothing the caption is clear of every slot
          // (a stacked split keeps its captions on the seam, inside the end block's band: the end hold never shows captions)
          const stacked = layout === "split" && b.W < b.H + 1 && b.pictures[0].w === b.W;
          for (const k of stacked ? ["title"] : ["title", "end"]) assert.ok(!overlap(b.text[k], b.text.caption), `${tag}: ${k} overlaps caption`);
        }
        if (layout === "line" || layout === "porthole") {
          const st = stageFor(format, b.line.shape);
          // title and anchor sit above the line, clear of the picture
          for (const k of ["title", "anchor", "end"]) assert.ok(b.text[k].y + b.text[k].h <= st.crestY, `${tag} ${k}: above the line`);
          assert.ok(b.text.anchor.y + b.text.anchor.h > st.baselineY, `${tag}: anchor box holds the baseline`);
          assert.equal(b.pictures.length, 1);
          assert.equal(b.pictures[0].clip, st.belowPath);
          if (layout === "porthole") {
            // the caption keeps clear of the circle
            const c = b.text.caption;
            const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
            // distance from the circle's centre to the nearest point of the caption box
            const near = Math.hypot(clamp(st.cx, c.x, c.x + c.w) - st.cx, clamp(st.cy, c.y, c.y + c.h) - st.cy);
            assert.ok(near >= st.R, `${tag}: caption inside the circle`);
          }
        }
      }
    }
  }
});

test("split regions tile the frame without gaps", () => {
  for (const [format, [W, H]] of Object.entries(FORMATS)) {
    const { pictures } = layoutBox(format, "split", "arc");
    assert.equal(pictures.length, 2);
    const [a, b] = pictures;
    assert.equal(a.w * a.h + b.w * b.h, W * H, format);
    assert.ok(!overlap(a, b), format);
    for (const p of pictures) assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= W && p.y + p.h <= H, format);
    if (format === "16:9") assert.deepEqual([a.y, a.h, b.y, b.h, a.x + a.w, b.x], [0, H, 0, H, b.x, W / 2]);
    else assert.deepEqual([a.x, a.w, b.x, b.w, a.y + a.h, b.y], [0, W, 0, W, b.y, b.y]);
  }
});

test("full and word fill the frame; word asks the stage for the glyph clip", () => {
  for (const [format, [W, H]] of Object.entries(FORMATS)) {
    assert.deepEqual(layoutBox(format, "full", "arc").pictures, [{ x: 0, y: 0, w: W, h: H }]);
    const w = layoutBox(format, "word", "arc");
    assert.deepEqual(w.pictures, [{ x: 0, y: 0, w: W, h: H, clip: "glyphs" }]);
    assert.ok(Math.abs(w.text.title.w - 0.85 * W) <= 1, format); // the knockout word spans ~85% of W
    assert.ok(w.text.caption.y >= w.text.title.y + w.text.title.h, `${format}: caption under the title`);
  }
  assert.throws(() => layoutBox("16:9", "collage", "arc"), /unknown layout/);
  assert.throws(() => layoutBox("1:1", "full", "arc"), /unknown format/);
});

test("word is refused for the body and the flash run: it is for the title and the end", () => {
  for (const slot of ["body", "flash"]) {
    assert.throws(() => chooseLayouts({ sections: SECTIONS, sources: photos(12), layouts: { [slot]: "word" } }), new RegExp(`layouts\\.${slot} "word" is for the title and the end only`));
  }
  assert.equal(chooseLayouts({ sections: SECTIONS, sources: photos(12), layouts: { end: "word" } }).bySection.end, "word");
});

test("split gives each half its own caption box, inside the half and the safe area, clear of the anchor", () => {
  for (const format of Object.keys(FORMATS)) {
    const b = layoutBox(format, "split", "arc");
    assert.equal(b.captions.length, 2, format);
    b.captions.forEach((c, k) => {
      const p = b.pictures[k];
      assert.ok(inside(c, b.safe), `${format} caption ${k} outside safe`);
      assert.ok(c.x >= p.x && c.y >= p.y && c.x + c.w <= p.x + p.w && c.y + c.h <= p.y + p.h, `${format} caption ${k} outside its half`);
      assert.ok(!overlap(c, b.text.anchor), `${format} caption ${k} overlaps the anchor`);
      assert.ok(!overlap(c, b.text.title), `${format} caption ${k} overlaps the title`);
      if (b.pictures[0].w < b.W) assert.ok(!overlap(c, b.text.end), `${format} caption ${k} overlaps the end`);
      else if (format === "9:16") {
        // stacked 9:16: on the seam, clear of the top 14% and the bottom 35% that Reels and Stories keep free of text
        assert.ok(c.y >= 0.14 * b.H && c.y + c.h <= 0.65 * b.H, `${format} caption ${k} in a platform band: ${JSON.stringify(c)}`);
      }
      // the caption rule is fitted to text.caption, so both boxes are its size
      assert.deepEqual([c.w, c.h], [b.text.caption.w, b.text.caption.h], format);
    });
  }
});

test("a split caption sits on the half that shows its shot", () => {
  const sections = [
    { name: "title", shotIdx: [0] },
    { name: "body", shotIdx: [1, 2, 3, 4] },
    { name: "end", shotIdx: [5] },
  ];
  const texts = [1, 2].map((i) => ({ role: "caption", text: `c${i}`, shown: `c${i}`, section: "body", shotIdx: [i], startFrame: 0, endFrame: 1 }));
  const layouts = { title: "full", body: "split", flash: "full", end: "full" };
  for (const format of Object.keys(FORMATS)) {
    const lbs = { title: layoutBox(format, "full"), body: layoutBox(format, "split"), end: layoutBox(format, "full") };
    const placed = placeTexts({ style: STYLES.poster, texts, layouts, lbs, sizes: { caption: { size: 40, face: "captionPlain" } }, width: () => 300, sections });
    placed.forEach((p, k) => {
      const half = lbs.body.pictures[k]; // shot 1 is the section's place 0 (A), shot 2 place 1 (B)
      assert.ok(p.rect.x0 >= half.x && p.rect.x1 <= half.x + half.w && p.rect.y0 >= half.y && p.rect.y1 <= half.y + half.h, `${format}: caption ${k} not on half ${k}: ${JSON.stringify(p.rect)}`);
    });
  }
});

test("body phrases that run on into a line or porthole flash run sit above that line for their whole span", () => {
  const texts = ["Bring your", "party shoes"].map((p, k) => ({ role: "anchor", text: p, shown: p, section: "body", shotIdx: [k + 1], startFrame: k * 30, endFrame: k * 30 + 30 }));
  for (const flash of ["porthole", "line"]) {
    for (const format of Object.keys(FORMATS)) {
      const [W, H] = FORMATS[format];
      const layouts = { title: "full", body: "full", flash, end: "porthole" };
      const lbs = { body: layoutBox(format, "full", "porthole"), flash: layoutBox(format, flash, "porthole"), end: layoutBox(format, "porthole", "porthole") };
      const anchorAt = anchorSection(layouts, ["title", "body", "flash", "end"]);
      assert.equal(anchorAt, "flash");
      const f = fitSizes({ format, W, H, style: STYLES.warm, texts, layouts, lbs, width: () => 250, anchorAt });
      assert.deepEqual(f.errors, [], format);
      const placed = placeTexts({ style: STYLES.warm, texts, layouts, lbs, sizes: f.sizes, width: () => 250, anchorAt });
      for (const p of placed) {
        assert.equal(p.lines[0].y, lbs.flash.line.baselineY, `${format} ${flash}: on the flash line's baseline`);
        assert.ok(p.rect.y1 <= lbs.flash.line.crestY + 0.3 * p.size, `${format} ${flash}: above the line`);
      }
    }
  }
  // a film with no flash run, or a body already under the line, keeps the body's own place
  assert.equal(anchorSection({ body: "full", flash: "porthole" }, ["title", "body", "end"]), "body");
  assert.equal(anchorSection({ body: "porthole", flash: "porthole" }, ["title", "body", "flash", "end"]), "body");
  assert.equal(anchorSection({ body: "full", flash: "full" }, ["title", "body", "flash", "end"]), "body");
});

test("every text slot of every layout sits inside the format's platform insets (16:9 default, 9:16 Reels, 4:5 feed)", () => {
  const P = JSON.parse(readFileSync(new URL("../scripts/sketo-lint/platforms.json", import.meta.url), "utf8"));
  const NAME = { "16:9": "default", "9:16": "instagram-reels", "4:5": "instagram-feed" };
  for (const [format, [W, H]] of Object.entries(FORMATS)) {
    const ins = P.profiles[P.aliases[NAME[format]] ?? NAME[format]].insets;
    const zone = { x0: ins.left * W, y0: ins.top * H, x1: (1 - ins.right) * W, y1: (1 - ins.bottom) * H };
    for (const layout of LAYOUTS) {
      for (const frame of ["arc", "horizon", "porthole"]) {
        const b = layoutBox(format, layout, frame);
        const tag = `${format} ${layout} ${frame}`;
        // the safe area the text checks use is the platform zone (never laxer than 5%)
        assert.ok(b.safe.x0 >= zone.x0 - 1 && b.safe.y0 >= zone.y0 - 1 && b.safe.x1 <= zone.x1 + 1 && b.safe.y1 <= zone.y1 + 1, `${tag}: safe ${JSON.stringify(b.safe)} vs ${JSON.stringify(zone)}`);
        const slots = { ...b.text, ...Object.fromEntries((b.captions ?? []).map((c, k) => [`caption${k}`, c])) };
        for (const [k, s] of Object.entries(slots)) assert.ok(inside(s, b.safe), `${tag} ${k} ${JSON.stringify(s)} outside ${JSON.stringify(b.safe)}`);
      }
    }
  }
});

test("a plate stops at the line it sits above, so it never lays a band over the picture under the line", () => {
  const rect = { x0: 500, y0: 300, x1: 1400, y1: 470 };
  const free = plateBox(rect, 200, "label");
  assert.ok(free.y + free.h > 470, "unclipped, the plate pads below the letters");
  const clipped = plateBox(rect, 200, "label", 460);
  assert.equal(clipped.y + clipped.h, 460);
  assert.equal(clipped.y, free.y);
  assert.ok(clipped.rx <= clipped.h / 2);
});

test("a porthole end holds the last phrase, an endLine and a cta in every format", () => {
  const texts = [
    { role: "anchor", text: "Opening Saturday", shown: "Opening Saturday", section: "end" },
    { role: "endLine", text: "Sat 13 March 2027 · 8 am · 14 Fern St.", shown: "Sat 13 March 2027 · 8 am · 14 Fern St.", section: "end" },
    { role: "cta", text: "Your first flat white is on us", shown: "Your first flat white is on us", section: "end" },
  ];
  const width = (face, s) => 40 * s.length; // ~0.40 em a letter, measured at 100 px
  for (const [format, [W, H]] of Object.entries(FORMATS)) {
    const layouts = { title: "word", body: "full", flash: "full", end: "porthole" };
    const lbs = { end: layoutBox(format, "porthole", "porthole") };
    const f = fitSizes({ format, W, H, style: STYLES.warm, texts, layouts, lbs, width });
    assert.deepEqual(f.errors, [], format);
  }
});

test("with body phrases above a line or porthole flash run, no body caption overlaps them (every format, frame, body and flash)", () => {
  const anchors = ["Bring your", "party shoes"].map((p, k) => ({ role: "anchor", text: p, shown: p, section: "body", shotIdx: [k + 1], startFrame: k * 30, endFrame: k * 30 + 30 }));
  const caps = [1, 2, 3, 4].map((i) => ({ role: "caption", text: `Caption ${i}`, shown: `Caption ${i}`, section: "body", shotIdx: [i], startFrame: 0, endFrame: 1 }));
  const texts = [...anchors, ...caps];
  const sections = [{ name: "title", shotIdx: [0] }, { name: "body", shotIdx: [1, 2, 3, 4] }, { name: "flash", shotIdx: [5, 6] }, { name: "end", shotIdx: [7] }];
  const width = () => 300;
  const ov = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  for (const [format, [W, H]] of Object.entries(FORMATS)) {
    for (const frame of ["arc", "horizon", "porthole"]) {
      for (const body of ["full", "split"]) {
        for (const flash of ["line", "porthole"]) {
          const tag = `${format} ${frame} ${body}+${flash}`;
          const layouts = { title: "full", body, flash, end: "full" };
          const lbs = Object.fromEntries(Object.entries(layouts).map(([k, l]) => [k, layoutBox(format, l, frame, { slot: k })]));
          const anchorAt = anchorSection(layouts, sections.map((s) => s.name));
          assert.equal(anchorAt, "flash", tag);
          const f = fitSizes({ format, W, H, style: STYLES.warm, texts, layouts, lbs, width, anchorAt });
          assert.deepEqual(f.errors, [], tag);
          const placed = placeTexts({ style: STYLES.warm, texts, layouts, lbs, sizes: f.sizes, width, sections, anchorAt });
          const a = placed.filter((p) => p.role === "anchor"), c = placed.filter((p) => p.role === "caption");
          for (const cp of c) {
            for (const ap of a) assert.ok(!ov(cp.rect, ap.rect), `${tag}: caption ${JSON.stringify(cp.rect)} overlaps anchor ${JSON.stringify(ap.rect)}`);
            // and clear of the whole anchor slot, whatever size the phrases end up
            const ab = lbs.flash.text.anchor;
            assert.ok(!ov(cp.rect, { x0: ab.x, y0: ab.y, x1: ab.x + ab.w, y1: ab.y + ab.h }), `${tag}: caption ${JSON.stringify(cp.rect)} in the anchor slot ${JSON.stringify(ab)}`);
            const s = lbs.body.safe;
            assert.ok(cp.rect.x0 >= s.x0 && cp.rect.y0 >= s.y0 && cp.rect.x1 <= s.x1 && cp.rect.y1 <= s.y1, `${tag}: caption outside safe`);
          }
        }
      }
    }
  }
});

test("a landscape porthole end puts the circle on the right half and the end block left-aligned beside it", () => {
  const b = layoutBox("16:9", "porthole", "porthole", { slot: "end" });
  const [W, H] = FORMATS["16:9"];
  assert.equal(b.line.side, true);
  const p = b.pictures[0];
  assert.ok(p.x >= W / 2 && p.x + p.w <= b.safe.x1 && p.y >= b.safe.y0 && p.y + p.h <= b.safe.y1, JSON.stringify(p));
  assert.ok(Math.abs(b.line.cy - H / 2) <= 1 && b.line.R >= 0.37 * H && b.line.R <= 0.4 * H, `R ${b.line.R}`);
  for (const [k, s] of Object.entries(b.text)) {
    assert.ok(inside(s, b.safe), `${k} outside safe`);
    assert.ok(s.x + s.w <= p.x, `${k} reaches the circle`);
    assert.equal(s.align, "left", k);
  }
  // fitted and placed: the end block sits left of the circle, left-aligned
  const texts = [
    { role: "anchor", text: "Opening Saturday", shown: "Opening Saturday", section: "end" },
    { role: "endLine", text: "Sat 13 March 2027 · 8 am", shown: "Sat 13 March 2027 · 8 am", section: "end" },
    { role: "cta", text: "Your first flat white is on us", shown: "Your first flat white is on us", section: "end" },
  ];
  const layouts = { title: "word", body: "full", flash: "full", end: "porthole" };
  const f = fitSizes({ format: "16:9", W, H, style: STYLES.warm, texts, layouts, lbs: { end: b }, width: (face, s) => 45 * s.length });
  assert.deepEqual(f.errors, []);
  const placed = placeTexts({ style: STYLES.warm, texts, layouts, lbs: { end: b }, sizes: f.sizes, width: (face, s) => 45 * s.length });
  for (const t of placed) {
    assert.equal(t.anchor, "start");
    assert.ok(t.rect.x1 <= p.x && t.rect.y0 >= b.safe.y0 && t.rect.y1 <= b.safe.y1, JSON.stringify(t.rect));
  }
  // 9:16 and 4:5 keep the stacked porthole
  for (const format of ["9:16", "4:5"]) assert.ok(!layoutBox(format, "porthole", "porthole", { slot: "end" }).line.side, format);
  assert.ok(!layoutBox("16:9", "porthole", "porthole", { slot: "body" }).line.side, "only the end");
});

// A `word` end cuts the last phrase out of the picture; its endLine and cta stack under it. The word box gives
// up the room the stack needs, so the stack stays inside the safe area in every format.
const wordWidth = (face, s) => (face === "word" ? 60 : 45) * s.length; // heavy knockout letters ~0.6 em, the rest ~0.45 em
const wordEndTexts = (phrase) => [
  { role: "anchor", text: phrase, shown: phrase, section: "end" },
  { role: "endLine", text: "Tue 6 April 2027 · 6:30 am", shown: "Tue 6 April 2027 · 6:30 am", section: "end" },
  { role: "cta", text: "Free to join · link in bio", shown: "Free to join · link in bio", section: "end" },
];
const WORD_END = { title: "full", body: "full", flash: "full", end: "word" };
for (const [format, [W, H]] of Object.entries(FORMATS)) {
  test(`${format}: a word end with an endLine and a cta keeps the stack inside the safe area, under the word; a phrase too long for what is left is refused`, () => {
    const lbs = { end: layoutBox(format, "word", "arc", { slot: "end" }) };
    const safe = lbs.end.safe;
    const texts = wordEndTexts("Run with us");
    const f = fitSizes({ format, W, H, style: STYLES.poster, texts, layouts: WORD_END, lbs, width: wordWidth });
    assert.deepEqual(f.errors, [], format);
    assert.ok(f.sizes.endWordBox && f.sizes.endWordBox.h < lbs.end.text.title.h, "the word box gives up room for the stack");
    const placed = placeTexts({ style: STYLES.poster, texts, layouts: WORD_END, lbs, sizes: f.sizes, width: wordWidth });
    const [word, endLine, cta] = placed;
    assert.ok(word.glyph);
    for (const p of placed) assert.ok(p.rect.x0 >= safe.x0 && p.rect.x1 <= safe.x1 && p.rect.y0 >= safe.y0 && p.rect.y1 <= safe.y1, `${format} ${p.role} ${JSON.stringify(p.rect)} outside ${JSON.stringify(safe)}`);
    assert.ok(endLine.rect.y0 >= word.rect.y1, `${format}: the endLine sits under the word`);
    assert.ok(cta.rect.y0 >= endLine.rect.y1, `${format}: the cta sits under the endLine`);
    // A last phrase that cannot fit what is left, even at 60% of its rule, is refused naming it.
    const long = "Every single Tuesday morning down by the riverside boathouse all season long";
    const bad = fitSizes({ format, W, H, style: STYLES.poster, texts: wordEndTexts(long), layouts: WORD_END, lbs, width: wordWidth });
    assert.equal(bad.errors.length, 1, bad.errors.join("; "));
    assert.match(bad.errors[0], new RegExp(`The last phrase "${long}" is too long for ${format}: .* above the endLine and cta`));
    // A stack that cannot fit its share of the end even at its floor is refused naming the text.
    const tight = { end: { ...lbs.end, text: { ...lbs.end.text, title: { ...lbs.end.text.title, y: safe.y1 - 200, h: 150 }, caption: { ...lbs.end.text.caption, y: safe.y1 - 40 } } } };
    const cramped = fitSizes({ format, W, H, style: STYLES.poster, texts, layouts: WORD_END, lbs: tight, width: wordWidth });
    assert.ok(cramped.errors.some((e) => new RegExp(`The (endLine|cta) ".+" does not fit under the last phrase of the ${format} film`).test(e)), cramped.errors.join("; "));
  });
}

test("in portrait formats a knockout title is a stack: each line at its own size, spanning the word box or capped to fit its height", () => {
  const title = "48 hours in Lisbon";
  const texts = [{ role: "title", text: title, shown: title, section: "title" }];
  const layouts = { title: "word", body: "full", flash: "full", end: "full" };
  for (const format of ["9:16", "4:5"]) {
    const [W, H] = FORMATS[format];
    const lbs = { title: layoutBox(format, "word", "arc", { slot: "title" }) };
    const box = lbs.title.text.title;
    const f = fitSizes({ format, W, H, style: STYLES.editorial, texts, layouts, lbs, width: wordWidth });
    assert.deepEqual(f.errors, [], format);
    const { lines, lineSizes } = f.sizes.title;
    assert.ok(lines.length >= 2 && lines.length <= 4 && lineSizes.length === lines.length, `${format}: ${lines}`);
    assert.ok(new Set(lineSizes).size > 1, `${format}: the lines have their own sizes (${lineSizes})`);
    const cap = Math.max(...lineSizes);
    for (const [k, l] of lines.entries()) {
      const w = (wordWidth("word", l) * lineSizes[k]) / 100;
      assert.ok(w <= box.w + 1, `${format} "${l}" within the box`);
      // a line under the cap spans the box (~85% of W)
      if (lineSizes[k] < cap) assert.ok(w >= box.w - 0.02 * W, `${format} "${l}" spans ${Math.round(w)} of ${box.w} px`);
    }
    assert.ok(stackHeight(lineSizes) <= box.h, `${format}: the stack fits the box's height`);
    const [p] = placeTexts({ style: STYLES.editorial, texts, layouts, lbs, sizes: f.sizes, width: wordWidth });
    assert.ok(p.glyph && p.lineRects.length === lines.length);
    assert.deepEqual(p.lines.map((l) => l.size), lineSizes);
    for (const r of [p.rect, ...p.lineRects]) assert.ok(r.x0 >= box.x - 1 && r.x1 <= box.x + box.w + 1 && r.y0 >= box.y - 1 && r.y1 <= box.y + box.h + 1, `${format}: ${JSON.stringify(r)} inside the word box`);
    for (let k = 1; k < p.lineRects.length; k++) assert.ok(p.lines[k].y > p.lines[k - 1].y, "lines run down the box");
  }
  // 16:9 keeps one size and at most two lines.
  const lbs = { title: layoutBox("16:9", "word", "arc", { slot: "title" }) };
  const f = fitSizes({ format: "16:9", W: 1920, H: 1080, style: STYLES.editorial, texts, layouts, lbs, width: wordWidth });
  assert.ok(f.sizes.title.lines.length <= 2 && !f.sizes.title.lineSizes);
});

test("a stacked knockout breaks sensibly: no lone 1-2 character word (a number may stand alone), a lead word goes with the next", () => {
  const all = (t) => stackOptions(t).map((o) => o.lines.join(" / "));
  // "in" and "a" never stand alone; "48" may
  for (const o of all("48 hours in Lisbon")) assert.ok(!o.split(" / ").includes("in"), o);
  assert.ok(all("48 hours in Lisbon").includes("48 / hours / in Lisbon"));
  for (const o of all("A day at the sea")) assert.ok(!o.split(" / ").some((l) => ["A", "at"].includes(l)), o);
  assert.deepEqual(all("Go"), ["Go"], "a one-word title stands alone");
  assert.ok(!all("Go far").includes("Go / far"), "a two-letter word is not left alone");
  // ending a line on a lead word weighs less than carrying it to the next line
  const w = Object.fromEntries(stackOptions("Coffee in Fern Street").map((o) => [o.lines.join(" / "), o.weight]));
  assert.ok(w["Coffee / in Fern Street"] > w["Coffee in / Fern Street"]);
  // with equal widths, the split that keeps "in" with "Fern" wins
  const even = () => 100;
  const f = fitStack("Coffee in Fern Street", even, { box: { x: 0, y: 0, w: 900, h: 2000 }, floor: 10, maxLines: 2 });
  assert.deepEqual(f.lines, ["Coffee", "in Fern Street"]);
});

test("a stacked knockout that cannot keep every line at its floor is refused naming the title", () => {
  const title = "Every single Tuesday morning down by the riverside boathouse all season long";
  const texts = [{ role: "title", text: title, shown: title, section: "title" }];
  const layouts = { title: "word", body: "full", flash: "full", end: "full" };
  for (const format of ["9:16", "4:5"]) {
    const [W, H] = FORMATS[format];
    const lbs = { title: layoutBox(format, "word", "arc", { slot: "title" }) };
    const f = fitSizes({ format, W, H, style: STYLES.poster, texts, layouts, lbs, width: wordWidth });
    assert.equal(f.errors.length, 1, f.errors.join("; "));
    assert.match(f.errors[0], new RegExp(`The title "${title}" is too long for ${format}: even on 4 lines`));
  }
});

test("a portrait word title shows its picture in a band below the word box; a word end and 16:9 do not", () => {
  for (const format of ["9:16", "4:5"]) {
    const [W, H] = FORMATS[format];
    const lb = layoutBox(format, "word", "arc", { slot: "title" });
    const t = lb.text.title;
    assert.deepEqual(lb.photoBand, { x: 0, y: t.y + t.h + Math.round(0.03 * H), w: W, h: H - (t.y + t.h + Math.round(0.03 * H)) }, format);
    assert.equal(layoutBox(format, "word", "arc", { slot: "end" }).photoBand, undefined, `${format}: the end keeps its stack`);
  }
  assert.equal(layoutBox("16:9", "word", "arc", { slot: "title" }).photoBand, undefined);
});

test("clearOfSlot moves a box below the slot when that fits the safe area, else above it, and leaves a clear box alone", () => {
  const safe = { x0: 54, y0: 54, x1: 1866, y1: 1026 };
  const box = { x: 96, y: 500, w: 800, h: 70 };
  assert.deepEqual(clearOfSlot(box, { x: 0, y: 900, w: 1920, h: 100 }, safe), box, "clear of the slot: unchanged");
  const below = clearOfSlot(box, { x: 0, y: 460, w: 1920, h: 200 }, safe);
  assert.deepEqual(below, { ...box, y: 668 }, "below the slot (660 + 8)");
  // The slot reaches so low that the box cannot fit under it: it goes above, a gap clear of the slot.
  const above = clearOfSlot(box, { x: 0, y: 400, w: 1920, h: 580 }, safe);
  assert.deepEqual(above, { ...box, y: 400 - 8 - 70 });
  assert.ok(above.y + above.h <= 400 && above.y >= safe.y0);
  // and never above the safe area's top
  assert.equal(clearOfSlot(box, { x: 0, y: 80, w: 1920, h: 920 }, safe).y, safe.y0);
});

test("when every section falls back for motifs, the notes collapse into one line", () => {
  const motifs = Array.from({ length: 12 }, (_, i) => ({ ref: { motif: `m${i}` }, repeat: false }));
  const a = chooseLayouts({ sections: SECTIONS, sources: motifs, style: "poster", frame: "arc" });
  assert.deepEqual(Object.values(a.bySection), ["line", "line", "line", "line"]);
  assert.equal(a.notes.length, 1, a.notes.join("\n"));
  assert.match(a.notes[0], /^every section has a motif shot, so the film uses line throughout \(title word, body split, flash full and end full need user pictures\)$/);
  // one section of photos: each fallback keeps its own note
  const mixed = motifs.map((m, i) => (i === 0 ? { ref: { photo: "p.jpg" }, repeat: false } : m));
  assert.equal(chooseLayouts({ sections: SECTIONS, sources: mixed, style: "poster", frame: "arc" }).notes.length, 3);
});
