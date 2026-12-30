import { test } from "node:test";
import assert from "node:assert/strict";
import { checkBarsFrame, checkLineFrame, collisions, readability, checkVideo, expectedAt, emptyBands } from "./race-check.mjs";
import { formatValue } from "./race-model.mjs";

const MODEL = {
  chart: "bars", labels: ["2000", "2001"], entities: [{ name: "A", label: "A", color: "#b8381f" }, { name: "B", label: "B", color: "#2f5f57" }, { name: "C", label: "C", color: "#d4a03c" }],
  values: [[10, 5, 1], [10, 20, 2]], top: 2, others: false, tau: 0.5, scale: "dynamic",
  timeline: { intro: 1, step: 2, outro: 3, holds: [] }, fmt: { locale: "en-US", decimals: 0 }, notes: [],
};
const G = { y0: 100, rowH: 50, barH: 36, full: 800 };
/** What a correct stage would draw at T (built from the oracle, not the model). */
function honest(T) {
  const x = expectedAt(MODEL, T);
  const bars = x.visible.map((e) => ({ e, x: 300, w: (x.values[e] / x.max) * G.full, y: G.y0 + x.settledRank[e] * G.rowH + (G.rowH - G.barH) / 2, h: G.barH, text: formatValue(x.values[e], MODEL.fmt), alpha: 1, color: MODEL.entities[e].color, pixel: MODEL.entities[e].color }));
  return { T, label: x.label, bars, others: null, ...G, grow: 1 };
}

test("oracle: values on a straight line, order, scale and the counter label", () => {
  const x = expectedAt(MODEL, 2); // s = 0.5
  assert.deepEqual(x.values, [10, 12.5, 1.5]);
  assert.deepEqual(x.order, [1, 0, 2]);
  assert.equal(x.max, 12.5);
  assert.equal(x.label, "2000");
});

test("a frame drawn from the data passes", () => {
  assert.deepEqual(checkBarsFrame(MODEL, honest(1)), []);
  assert.deepEqual(checkBarsFrame(MODEL, honest(5.5)), []);
});

test("failing fixtures: a bar too long, a wrong value label, the wrong order, a missing bar, a wrong counter, a wrong pixel", () => {
  const long = honest(5.5); long.bars[0].w += 6;
  assert.match(checkBarsFrame(MODEL, long).join("\n"), /length/);
  const label = honest(5.5); label.bars[1].text = "999";
  assert.match(checkBarsFrame(MODEL, label).join("\n"), /value label/);
  const swap = honest(5.5); [swap.bars[0].y, swap.bars[1].y] = [swap.bars[1].y, swap.bars[0].y];
  assert.match(checkBarsFrame(MODEL, swap).join("\n"), /position|order/);
  const missing = honest(5.5); missing.bars.pop();
  assert.match(checkBarsFrame(MODEL, missing).join("\n"), /missing/);
  const counter = honest(5.5); counter.label = "1999";
  assert.match(checkBarsFrame(MODEL, counter).join("\n"), /counter/);
  const px = honest(5.5); px.bars[0].pixel = "#ffffff";
  assert.match(checkBarsFrame(MODEL, px).join("\n"), /pixel|colour/);
});

test("line frames: tips sit on the data; a tip off by a few pixels fails", () => {
  const m = { ...MODEL, chart: "line", scale: "fixed", fixedMax: 20 };
  const geo = { px0: 100, px1: 900, py0: 100, py1: 700, yMax: 20, grow: 1 };
  const T = 2, x = expectedAt(m, T);
  const tips = [0, 1, 2].map((e) => ({ e, x: 100 + (x.s / 1) * 800, y: 700 - (x.values[e] / 20) * 600, text: formatValue(x.values[e], m.fmt) }));
  const good = { T, label: x.label, tips, ...geo };
  assert.deepEqual(checkLineFrame(m, good), []);
  const bad = { ...good, tips: tips.map((t, i) => (i === 1 ? { ...t, y: t.y + 4 } : t)) };
  assert.match(checkLineFrame(m, bad).join("\n"), /B.*height|height.*B/);
  const lying = { ...good, yMax: 10 };
  assert.match(checkLineFrame(m, lying).join("\n"), /axis|scale/);
});

test("collisions: overlapping labels fail; two rows passing each other mid-swap don't; off the safe area fails", () => {
  const safe = { top: 50, bottom: 1000, left: 40, right: 1880 };
  assert.deepEqual(collisions([{ id: "a", x: 100, y: 100, w: 50, h: 20 }, { id: "b", x: 160, y: 100, w: 50, h: 20 }], safe), []);
  assert.match(collisions([{ id: "the note", x: 100, y: 100, w: 50, h: 20 }, { id: "value A", x: 140, y: 110, w: 50, h: 20 }], safe)[0], /the note.*value A/);
  assert.deepEqual(collisions([{ id: "name A", x: 100, y: 100, w: 50, h: 20, moving: true }, { id: "name B", x: 100, y: 110, w: 50, h: 20, moving: true }], safe), []);
  assert.match(collisions([{ id: "value A", x: 1850, y: 100, w: 80, h: 20 }], safe)[0], /edge|safe/);
});

test("readability at phone size: small labels fail with the format", () => {
  assert.deepEqual(readability([{ what: "the value labels", px: 34 }], { w: 1080, phone: 390, label: "9:16 video" }), []);
  const p = readability([{ what: "the value labels", px: 22 }], { w: 1080, phone: 390, label: "9:16 video" });
  assert.match(p[0], /value labels.*9:16.*phone/);
});

test("video check: exact size, codec and duration within a frame", () => {
  const probe = (w, h, d, codec = "h264") => ({ streams: [{ codec_type: "video", codec_name: codec, width: w, height: h }], format: { duration: String(d) } });
  assert.deepEqual(checkVideo(probe(1920, 1080, 30.02), { w: 1920, h: 1080, seconds: 30, fps: 30, name: "race-16x9.mp4" }), []);
  assert.match(checkVideo(probe(1920, 1088, 30), { w: 1920, h: 1080, seconds: 30, fps: 30, name: "x" })[0], /1920×1088/);
  assert.match(checkVideo(probe(1920, 1080, 28.5), { w: 1920, h: 1080, seconds: 30, fps: 30, name: "x" })[0], /28\.5/);
});

test("axis labels and the source line may be smaller (9 pt) than names and values (11 pt)", () => {
  const fmt = { w: 1920, phone: 844, label: "16:9 video" };
  assert.deepEqual(readability([{ what: "the axis labels", px: 22, minor: true }], fmt), []);
  assert.equal(readability([{ what: "the value labels", px: 22 }], fmt).length, 1);
});

test("empty bands: a chart that stops far above the source line fails; a filled column passes", () => {
  const filled = [{ what: "the title", y0: 210, y1: 400 }, { what: "the chart", y0: 440, y1: 1500 }, { what: "the source line", y0: 1560, y1: 1600 }];
  assert.deepEqual(emptyBands(filled, 192), []);
  const gap = [{ what: "the title", y0: 210, y1: 400 }, { what: "the chart", y0: 440, y1: 1200 }, { what: "the source line", y0: 1560, y1: 1600 }];
  assert.match(emptyBands(gap, 192, "9:16")[0], /9:16: a 360 px empty band between the chart and the source line/);
});
