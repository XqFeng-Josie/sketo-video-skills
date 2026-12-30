import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { PALETTES } from "../scripts/palettes.mjs";
import { contrast, hexToOklch } from "../scripts/sketo-lint/color.mjs";
import { DIM_LEVELS, DIM_LEVELS_LARGE, MIN_RATIO, boxSamples, pushAmount, darkerOf, dimColour, decideTone, resolveTones, toneRatio } from "../scripts/contrast.mjs";

const ffmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
const flat = (w, h, rgb) => { const d = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) d.set([...rgb, 255], i * 4); return { rgba: d, w, h }; };
const checker = (w, h, cell) => { const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = ((x / cell | 0) + (y / cell | 0)) & 1 ? 255 : 0; d.set([v, v, v, 255], (y * w + x) * 4); } return { rgba: d, w, h }; };
const region = { x: 0, y: 0, w: 400, h: 300 };
const box = { x: 100, y: 100, w: 200, h: 80 };
const placed = { x: 0, y: 0, scale: 1, w: 400, h: 300 };
const chalk = PALETTES.chalk;

test("white sky behind a light-ground palette's anchor -> ink", async () => {
  const s = await boxSamples({ picture: flat(400, 300, [250, 250, 250]), placed, box, region });
  assert.equal(s.length, 2);
  const d = decideTone({ role: "anchor", samples: s, pal: chalk });
  assert.deepEqual([d.fill, d.plate], ["ink", false]);
  assert.ok(d.ratio >= MIN_RATIO.anchor);
});

test("a checkerboard box needs a plate for a caption, and the plate text meets the threshold", async () => {
  const s = await boxSamples({ picture: checker(400, 300, 8), placed, box, region });
  const d = decideTone({ role: "caption", samples: s, pal: chalk });
  assert.equal(d.plate, true);
  assert.ok(d.ratio >= MIN_RATIO.caption, `ratio ${d.ratio}`);
  assert.equal(d.fill, "ink");
  assert.ok(contrast(chalk.ink, chalk.ground) >= 4.5);
});

test("the 1.04 push-in samples a different window", async () => {
  const d = new Uint8Array(400 * 300 * 4); for (let i = 0; i < 400 * 300; i++) { const x = i % 400; d.set([x < 200 ? 0 : 255, x < 200 ? 0 : 255, x < 200 ? 0 : 255, 255], i * 4); }
  const s = await boxSamples({ picture: { rgba: d, w: 400, h: 300 }, placed, box: { x: 150, y: 100, w: 100, h: 50 }, pad: 0, region: { x: 0, y: 0, w: 400, h: 300 } });
  assert.notDeepEqual(s[0], s[1]);
});

test("a still's push-in is sampled at the zoom the stage ends on: 1 + min(0.04, 0.02 x seconds)", async () => {
  assert.equal(pushAmount(30, 30), 0.02, "a 1 s shot ends at 1.02");
  assert.equal(pushAmount(45, 30), 0.03);
  assert.equal(pushAmount(120, 30), 0.04, "never past 1.04");
  // A horizontal ramp: every column a different grey, so the window's zoom shows in the pixels.
  const d = new Uint8Array(400 * 300 * 4); for (let i = 0; i < 400 * 300; i++) { const v = Math.round(((i % 400) * 255) / 399); d.set([v, v, v, 255], i * 4); }
  const pic = { rgba: d, w: 400, h: 300 }, b = { x: 20, y: 100, w: 100, h: 50 };
  const [, end] = await boxSamples({ picture: pic, placed, box: b, pad: 0, region, push: 0.02 });
  // the same window through the picture scaled 1.02 about the region's centre
  const k = 1.02, cx = 200, cy = 150;
  const [want] = await boxSamples({ picture: pic, placed: { ...placed, scale: k, x: cx - cx * k, y: cy - cy * k }, box: b, pad: 0, region, times: [0] });
  assert.deepEqual(Array.from(end), Array.from(want));
  const [, at4] = await boxSamples({ picture: pic, placed, box: b, pad: 0, region });
  assert.notDeepEqual(Array.from(end), Array.from(at4), "1.02 is not the old fixed 1.04");
});

test("a clip whose end frame is white while its start is dark -> decision covers the white end", { skip: !ffmpeg }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "contrast-"));
  const frames = [];
  for (const [n, c] of [["a", "0x101010"], ["b", "0x808080"], ["c", "0xffffff"]]) {
    const f = join(dir, `${n}.png`);
    assert.equal(spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `color=c=${c}:s=400x300`, "-frames:v", "1", f]).status, 0);
    frames.push(f);
  }
  const s = await boxSamples({ picture: frames, placed, box });
  assert.equal(s.length, 3);
  const withEnd = decideTone({ role: "anchor", samples: s, pal: chalk });
  const startOnly = decideTone({ role: "anchor", samples: s.slice(0, 1), pal: chalk });
  assert.equal(startOnly.fill, "ground"); // light text on the dark start
  // the white end rules out light text as it is: only a deep dim (55-65%, large roles) or a plate carries it
  assert.ok(withEnd.plate || withEnd.dim >= 0.55, JSON.stringify(withEnd));
  assert.ok(withEnd.ok);
});

test("a still without a region throws", async () => {
  await assert.rejects(boxSamples({ picture: flat(400, 300, [9, 9, 9]), placed, box }), /region/);
});

test("close ink and ground cannot reach the threshold: ok is false, with or without a plate", () => {
  const pal = { ink: "#777777", ground: "#888888" };
  const s = [flat(40, 40, [128, 128, 128]).rgba];
  for (const plate of [true, false]) {
    const d = decideTone({ role: "caption", samples: s, pal, plate });
    assert.equal(d.ok, false);
    assert.ok(d.ratio < MIN_RATIO.caption);
  }
  assert.equal(decideTone({ role: "anchor", samples: [new Uint8Array(0)], pal: chalk }).ok, false);
  assert.equal(decideTone({ role: "anchor", samples: [], pal: chalk }).ratio, 0);
});

test("sampling maps the frame box back to the right source pixels at t=0 and t=1", async () => {
  // red = x/4, green = y/4 (400x300 source), so each sampled pixel names its source coordinate
  const d = new Uint8Array(400 * 300 * 4);
  for (let y = 0; y < 300; y++) for (let x = 0; x < 400; x++) d.set([x >> 1, y >> 1, 0, 255], (y * 400 + x) * 4);
  const pic = { rgba: d, w: 400, h: 300 };
  const p = { x: 20, y: 10, scale: 2, w: 400, h: 300 };
  const rg = { x: 0, y: 0, w: 800, h: 600 };
  const fb = { x: 100, y: 100, w: 80, h: 40 };
  const [s0, s1] = await boxSamples({ picture: pic, placed: p, box: fb, pad: 0, region: rg });
  const first = (s) => [s[0], s[1]], n0 = 40; // 80/2 wide
  // t=0: frame (100,100) -> source ((100-20)/2, (100-10)/2) = (40, 45)
  assert.deepEqual(first(s0), [40 >> 1, 45 >> 1].map((v) => v)); // first sample pixel centre ~ (40.5, 45.5)
  // t=1: scale 2.08 about (400,300): offset x = 400 - 380*1.04 = 4.8, y = 300 - 290*1.04 = -1.6
  const sx = (100 - 4.8) / 2.08, sy = (100 + 1.6) / 2.08;
  assert.ok(Math.abs(s1[0] - Math.floor(sx) / 2) <= 1 && Math.abs(s1[1] - Math.floor(sy) / 2) <= 1, `${s1[0]},${s1[1]} vs ${sx / 2},${sy / 2}`);
  assert.ok(n0 > 0);
});

// A busy mid-tone photo: grey noise from 90 to 200. The light ground fails on its median as it is, but a
// flat ink layer over the picture lets it read: light text + dim, no plate (preferred even where ink would pass).
const noise = (w, h, lo, hi) => {
  const d = new Uint8Array(w * h * 4);
  let s = 7;
  for (let i = 0; i < w * h; i++) { s = (s * 1664525 + 1013904223) >>> 0; const v = lo + ((s >>> 24) * (hi - lo)) / 255; d.set([v, v, v, 255], i * 4); }
  return { rgba: d, w, h };
};

test("a busy mid-tone photo gets light text over a flat dim layer, not a plate", async () => {
  const s = await boxSamples({ picture: noise(400, 300, 90, 200), placed, box, region });
  const d = decideTone({ role: "anchor", samples: s, pal: chalk });
  assert.equal(d.plate, false);
  assert.ok(DIM_LEVELS_LARGE.includes(d.dim), `dim ${d.dim}`);
  assert.deepEqual([d.fill, d.layer], ["ground", "ink"]);
  assert.ok(d.ok && d.ratio >= MIN_RATIO.anchor);
});

test("a white sky keeps dark ink with no dim (light text would need over 45%); a checkerboard plates a caption, and an anchor only past 65%", async () => {
  const sky = decideTone({ role: "anchor", samples: await boxSamples({ picture: flat(400, 300, [250, 250, 250]), placed, box, region }), pal: chalk });
  assert.deepEqual([sky.fill, sky.dim, sky.plate], ["ink", 0, false]);
  const cs = await boxSamples({ picture: checker(400, 300, 8), placed, box, region });
  const ch = decideTone({ role: "caption", samples: cs, pal: chalk });
  assert.deepEqual([ch.dim, ch.plate, ch.ok], [0, true, true]);
  const ca = decideTone({ role: "anchor", samples: cs, pal: chalk });
  assert.deepEqual([ca.fill, ca.plate], ["ground", false]);
  assert.ok(ca.dim > 0.45 && ca.dim <= 0.65, `an anchor may dim a shot past 45% (up to 65%) before a plate: ${ca.dim}`);
});

test("paper samples are not dimmed", () => {
  const paper = Object.assign(new Uint8Array(64).fill(255), { paper: true });
  const d = decideTone({ role: "caption", samples: [paper], pal: { ...chalk, ground: "#ffffff" } });
  assert.deepEqual([d.fill, d.dim], ["ink", 0]);
});

test("every role is judged at the 10th percentile, as lint C1 measures", () => {
  // 70% white, 30% black: neither colour reads at the 10th percentile as it is.
  const px = new Uint8Array(100 * 4);
  for (let i = 0; i < 100; i++) px.set(i < 30 ? [0, 0, 0, 255] : [255, 255, 255, 255], i * 4);
  const a = decideTone({ role: "anchor", samples: [px], pal: chalk });
  assert.ok(a.plate || a.dim >= 0.55, JSON.stringify(a));
  assert.equal(decideTone({ role: "caption", samples: [px], pal: chalk }).plate, true);
});

test("a span over one bright shot and several mid-tone shots keeps light text with a dim per shot, no plate", async () => {
  const bright = await boxSamples({ picture: flat(400, 300, [200, 200, 200]), placed, box, region });
  const mids = await Promise.all([[60, 120], [70, 130], [50, 110]].map(([lo, hi]) => boxSamples({ picture: noise(400, 300, lo, hi), placed, box, region })));
  const shots = [{ shot: 3, samples: bright }, ...mids.map((samples, k) => ({ shot: 4 + k, samples }))];
  const d = decideTone({ role: "anchor", shots, pal: chalk });
  assert.deepEqual([d.fill, d.plate, d.ok], ["ground", false, true]);
  assert.equal(d.dims[3], 0.45, "the bright shot gets the strongest dim");
  for (const k of [4, 5, 6]) assert.ok((d.dims[k] ?? 0) < 0.45, `shot ${k}: dim ${d.dims[k] ?? 0}`);
  // A brighter shot takes a deeper dim on that shot only (large roles: up to 65%); captions stop at 45% and plate.
  const white = await boxSamples({ picture: flat(400, 300, [235, 235, 235]), placed, box, region });
  const deep = decideTone({ role: "anchor", shots: [...shots, { shot: 9, samples: white }], pal: chalk });
  assert.equal(deep.fill, "ground");
  assert.ok(deep.dims[9] > 0.45 && deep.dims[3] === 0.45, JSON.stringify(deep.dims));
  assert.equal(decideTone({ role: "caption", shots: [...shots, { shot: 9, samples: white }], pal: chalk }).plate, true);
});

// B1: the stage lays one dim over the whole picture of a shot, so a span decided undimmed (dark ink) must
// be judged again under the dim another span on screen asked for.
test("one dim per shot: a light anchor needing a deep dim and a caption on the same shot both pass at the shot's dim", async () => {
  const anchorOn = await boxSamples({ picture: checker(400, 300, 8), placed, box, region }); // busy: dark ink fails on its dark squares, light needs a deep dim
  for (const [grey, expect] of [[175, "switch"], [215, "plate"]]) {
    const captionOn = await boxSamples({ picture: flat(400, 300, [grey, grey, grey]), placed, box: { x: 100, y: 220, w: 200, h: 40 }, region });
    const alone = decideTone({ role: "caption", shots: [{ shot: 0, samples: captionOn }], pal: chalk });
    assert.deepEqual([alone.fill, alone.plate, alone.dim], ["ink", false, 0], "alone, the caption is dark ink with no dim");
    const spans = [{ role: "anchor", shots: [{ shot: 0, samples: anchorOn }] }, { role: "caption", shots: [{ shot: 0, samples: captionOn }] }];
    const { tones, shotDims } = resolveTones({ spans, pal: chalk, nShots: 1 });
    assert.ok(shotDims[0] > 0.45, `the anchor needs a deep dim: ${shotDims[0]}`);
    const [anchor, caption] = tones;
    assert.equal(anchor.fill, "ground");
    assert.ok(anchor.ok && anchor.ratio >= MIN_RATIO.anchor);
    assert.ok(caption.ok && caption.ratio >= MIN_RATIO.caption, `caption over ${grey}: ${JSON.stringify(caption)}`);
    if (expect === "switch") assert.deepEqual([caption.fill, caption.plate], ["ground", false], "the caption switches to light text under the dim");
    else assert.equal(caption.plate, true, "the caption gets a plate over the dim");
    assert.equal(caption.dims[0], shotDims[0], "a span records the shot's dim");
    // measured independently, as the stage draws it: the shot's dim, then the plate
    for (const [k, sp] of spans.entries()) assert.ok(toneRatio({ shots: sp.shots, tone: tones[k], shotDims, pal: chalk }) >= MIN_RATIO[sp.role]);
    // ink as it was decided alone would fail under that dim
    assert.ok(toneRatio({ shots: spans[1].shots, tone: { fill: "ink", plate: false }, shotDims, pal: chalk }) < MIN_RATIO.caption);
  }
});

test("a shot's dim is the strongest any span on it needs; shots without a dimmed span stay at 0", async () => {
  const mid = await boxSamples({ picture: noise(400, 300, 90, 200), placed, box, region });
  const dark = await boxSamples({ picture: flat(400, 300, [20, 20, 20]), placed, box, region });
  const { tones, shotDims } = resolveTones({ spans: [{ role: "anchor", shots: [{ shot: 0, samples: mid }, { shot: 1, samples: dark }] }, null], pal: chalk, nShots: 3 });
  assert.ok(shotDims[0] > 0 && shotDims[1] === 0 && shotDims[2] === 0, JSON.stringify(shotDims));
  assert.equal(tones[1], null, "a span not judged stays null");
  assert.deepEqual(Object.keys(tones[0].dims), ["0"]);
});

test("the dim layer and the shade use the darker palette colour by relative luminance", () => {
  assert.equal(darkerOf(PALETTES.chalk), "ink");
  assert.equal(darkerOf(PALETTES.night), "ground");
  assert.equal(darkerOf({ ink: "#808080", ground: "#7f8f7f" }), "ink", "green weighs more in relative luminance");
});

test("the dim and shade colour is the darker palette colour made near-neutral: OKLCH chroma <= 0.02, lightness <= 0.2, its hue kept", () => {
  for (const [name, pal] of Object.entries(PALETTES)) {
    const src = hexToOklch(pal[darkerOf(pal)]), [L, C, h] = hexToOklch(dimColour(pal));
    assert.ok(C <= 0.0205, `${name}: chroma ${C}`);
    assert.ok(L <= 0.2005, `${name}: lightness ${L}`);
    if (C > 0.005) assert.ok(Math.abs(((h - src[2] + 540) % 360) - 180) < 15, `${name}: hue ${h} vs ${src[2]}`);
  }
  // sage's green ink no longer tints the photo green: the dim is much less chromatic than the ink
  assert.ok(hexToOklch(dimColour(PALETTES.sage))[1] < 0.6 * hexToOklch(PALETTES.sage.ink)[1]);
});

test("the contrast maths blends the dim colour, not the raw ink", async () => {
  // a mid-grey box under a 45% dim: the ratio for ground text must match the blend with dimColour
  const s = await boxSamples({ picture: flat(400, 300, [128, 128, 128]), placed, box, region });
  const r = toneRatio({ shots: [{ shot: 0, samples: s }], tone: { fill: "ground", plate: false }, shotDims: [0.45], pal: PALETTES.sage });
  const d = dimColour(PALETTES.sage).match(/[0-9a-f]{2}/gi).map((x) => parseInt(x, 16));
  const mixed = "#" + [0, 1, 2].map((k) => Math.round(0.45 * d[k] + 0.55 * 128).toString(16).padStart(2, "0")).join("");
  assert.ok(Math.abs(r - contrast(PALETTES.sage.ground, mixed)) < 0.03, `${r} vs ${contrast(PALETTES.sage.ground, mixed)}`);
});
