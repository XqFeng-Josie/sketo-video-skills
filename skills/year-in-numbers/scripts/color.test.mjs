import test from "node:test";
import assert from "node:assert/strict";
import {
  parseHex, toHex, hexToOklab, oklabToHex, hexToOklch, oklchToHex, inGamut, gamutMap,
  contrast, apca, deltaEok, deltaE2000, hexToLab, mixOk, luminance,
} from "./color.mjs";

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ""} ${a} vs ${b}`);

test("hex parsing and formatting", () => {
  assert.deepEqual(parseHex("#ff8000"), [255, 128, 0]);
  assert.deepEqual(parseHex("F80"), [255, 136, 0]);
  assert.deepEqual(parseHex(" #AbCdEf "), [171, 205, 239]);
  assert.equal(parseHex("#12345"), null);
  assert.equal(parseHex("red"), null);
  assert.equal(toHex([255, 128, 0]), "#FF8000");
  assert.equal(toHex([300, -4, 12.6]), "#FF000D");
});

test("OKLab of known colours (Ottosson's reference values)", () => {
  const w = hexToOklab("#ffffff");
  near(w[0], 1, 1e-4); near(w[1], 0, 1e-4); near(w[2], 0, 1e-4);
  const r = hexToOklab("#ff0000");
  near(r[0], 0.62796, 1e-4); near(r[1], 0.22486, 1e-4); near(r[2], 0.12585, 1e-4);
  const b = hexToOklab("#0000ff");
  near(b[0], 0.45201, 1e-4); near(b[1], -0.03246, 1e-4); near(b[2], -0.31153, 1e-4);
  const lch = hexToOklch("#ff0000");
  near(lch[1], 0.25768, 1e-4); near(lch[2], 29.23, 0.05);
});

test("hex → OKLab/OKLCH → hex round-trips for every 17th colour of the cube", () => {
  for (let r = 0; r < 256; r += 17) for (let g = 0; g < 256; g += 17) for (let b = 0; b < 256; b += 17) {
    const h = toHex([r, g, b]);
    assert.equal(oklabToHex(hexToOklab(h)), h);
    assert.equal(oklchToHex(hexToOklch(h)), h);
  }
});

test("gamut mapping keeps lightness and hue, lands in sRGB", () => {
  const wild = [0.7, 0.4, 150]; // far outside sRGB
  assert.equal(inGamut(wild), false);
  const m = gamutMap(wild);
  assert.equal(inGamut(m, 1e-4), true);
  near(m[0], 0.7, 0.02, "L kept");
  near(m[2], 150, 4, "hue kept");
  assert.ok(m[1] < 0.4 && m[1] > 0.1, "chroma reduced but not to grey");
  const ok = [0.6, 0.1, 40];
  assert.deepEqual(gamutMap(ok), ok, "in-gamut colours untouched");
});

test("WCAG 2 contrast matches known values", () => {
  near(contrast("#000000", "#ffffff"), 21, 1e-9);
  near(contrast("#ffffff", "#ffffff"), 1, 1e-9);
  near(contrast("#767676", "#ffffff"), 4.54, 0.01);
  near(contrast("#777777", "#ffffff"), 4.48, 0.01);
  near(contrast("#ff0000", "#ffffff"), 4.0, 0.01);
  near(luminance("#808080"), 0.2159, 1e-3);
});

test("APCA Lc matches the APCA-W3 0.0.98G reference values", () => {
  near(apca("#000000", "#ffffff"), 106.04, 0.1);
  near(apca("#ffffff", "#000000"), -107.88, 0.1);
  near(apca("#888888", "#ffffff"), 63.06, 0.1);
  near(apca("#ffffff", "#888888"), -68.54, 0.1);
  near(apca("#112233", "#ddeeff"), 91.67, 0.1);
  near(apca("#000000", "#aaaaaa"), 58.15, 0.1);
  assert.equal(apca("#777777", "#777777"), 0);
});

test("colour differences", () => {
  near(deltaEok("#ff0000", "#ff0000"), 0, 1e-9);
  assert.ok(deltaEok("#000000", "#ffffff") > 99);
  // Sharma et al. CIEDE2000 test pair 1: Lab (50, 2.6772, -79.7751) vs (50, 0, -82.7485) → 2.0425
  near(deltaE2000([50, 2.6772, -79.7751], [50, 0, -82.7485]), 2.0425, 1e-3);
  near(deltaE2000([50, -1.3802, -84.2814], [50, 0, -82.7485]), 1.0, 1e-3);
  const lab = hexToLab("#ffffff");
  near(lab[0], 100, 0.01); near(lab[1], 0, 0.01);
});

test("mixing in OKLab", () => {
  assert.equal(mixOk("#000000", "#ffffff", 0), "#000000");
  assert.equal(mixOk("#000000", "#ffffff", 1), "#FFFFFF");
  const mid = hexToOklab(mixOk("#000000", "#ffffff", 0.5));
  near(mid[0], 0.5, 0.01);
});
