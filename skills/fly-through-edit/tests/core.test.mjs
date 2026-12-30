import test from "node:test";
import assert from "node:assert/strict";
import { FULL, ease, flight, inverse, apply, cover, view, rate, opened } from "../assets/geometry.mjs";
import { flood, spread, solid, field, edge, outline, sample, deepest, reach, candidates, snap, rays, oval, quad, rounded, roundish } from "../assets/opening.mjs";
import { follow } from "../assets/track.mjs";

const W = 1920, H = 1080;
const near = (a, b, e = 1e-6, m = "") => assert.ok(Math.abs(a - b) <= e, `${m} ${a} is not ${b} (within ${e})`);
/** a picture: ground, and shapes painted on it by a test function */
const paint = (w, h, fn) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), o = (y * w + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; } return { d, w, h }; };
const disc = (cx, cy, r) => { const g = { x: cx - r * 1.5, y: cy - r * 1.5, s: (r * 3) / 200, w: 200, h: 200 }, m = new Uint8Array(40000); for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) m[y * 200 + x] = Math.hypot(g.x + (x + 0.5) * g.s - cx, g.y + (y + 0.5) * g.s - cy) < r ? 1 : 0; return { ...g, sd: field(m, 200, 200, g.s) }; };

test("the camera starts on the whole picture and lands with nothing of the opening's edge left", () => {
  const F = disc(1400, 400, 60), { p, r } = deepest(F), z1 = reach(F, p, 9, W, H); near(p[0], 1400, 3); near(p[1], 400, 3); near(r, 60, 2);
  const a0 = flight({ t: 0, z1, p, k: 0.15, roll: 9, W, H }), a1 = flight({ t: 1, z1, p, k: 0.15, roll: 9, W, H });
  for (const c of [[0, 0], [W, 0], [0, H], [W, H]]) { const q = apply(inverse(a0.out), c); near(q[0], c[0], 1e-6); near(q[1], c[1], 1e-6); const e = apply(inverse(a1.out), c); assert.ok(Math.hypot(e[0] - 1400, e[1] - 400) < 60, "a corner of the screen still sees the edge"); }
  for (const c of [[0, 0], [W, H]]) { const q = apply(inverse(a1.next), c); near(q[0], c[0], 14); near(q[1], c[1], 14); } // the next picture fills the screen, straight
});
test("the next picture comes to rest: no jump and almost no speed left when it lands", () => {
  const F = disc(700, 700, 40), { p } = deepest(F), z1 = reach(F, p, -8, W, H), s = (t) => flight({ t, z1, p, k: 0.1, roll: -8, W, H }).next.scale;
  near(s(1), 1, 1e-9); assert.ok(Math.abs(s(1) - s(0.98)) < 0.002); let last = 0; for (let t = 0; t <= 1; t += 0.02) { const v = s(t); assert.ok(v >= last - 1e-9, "it shrinks on the way"); last = v; }
});
test("the next picture always covers the opening it is seen through", () => {
  for (const r of [30, 90, 260]) { const F = disc(960, 540, r), { p } = deepest(F), z1 = reach(F, p, 0, W, H), k = FULL * Math.max((2 * r) / H, (2 * r) / W); for (let t = 0; t <= 1; t += 0.05) { const f = flight({ t, z1, p, k, roll: 0, W, H }), half = Math.min(r * f.out.scale, H / 2); assert.ok((f.next.scale * H) / 2 >= half * 0.96, `r ${r} t ${t.toFixed(2)}: ${(f.next.scale * H) / 2} < ${half}`); } }
});
test("ease goes from 0 to 1 and never back", () => { near(ease(0), 0); near(ease(1), 1); let l = 0; for (let x = 0; x <= 1; x += 0.01) { assert.ok(ease(x) >= l); l = ease(x); } });

test("cover crops to the format and keeps the point asked for in view", () => {
  const c = cover([1000, 2000], [1920, 1080], [0.5, 0.1, 1]); near(c.w / c.h, 1920 / 1080, 1e-9); near(c.w, 1000); assert.ok(c.y >= 0 && c.y <= 200 && c.y + c.h > 200);
  const z = cover([4000, 2250], [1920, 1080], [0.9, 0.9, 2]); near(z.w, 2000); near(z.x, 2000); near(z.y, 1125);
});
test("a view glides from one crop to the other", () => { const a = cover([3000, 3000], [1920, 1080], [0.5, 0.2, 1]), b = cover([3000, 3000], [1920, 1080], [0.5, 0.8, 1.5]), v = (u) => view(a, b, u); assert.deepEqual(v(0), a); near(v(1).w, b.w, 1e-6); assert.ok(v(0.5).w < a.w && v(0.5).w > b.w); });
test("a clip slows to a stop on the picture it is left through", () => {
  const f = rate({ from: 2, to: 6, start: 0, go: 3, stop: 0.44 }); near(f(0), 2); near(f(9), 6, 1e-9); near(f(3.44), 6, 1e-6); assert.ok(f(3.2) < 6); let v = 0; for (let t = 0; t < 4; t += 0.05) { assert.ok(f(t) >= v); v = f(t); } near(f.speed, 4 / 3.22, 1e-9);
  const g = rate({ from: 1, to: 3, start: 0, go: 2, stop: 0.4, wait: 0.5, wake: 0.3 }); near(g(0.5), 1); near(g(2.4), 3, 1e-9); // comes into view standing still, then starts
});

test("a point in the opening is enough: the color spreads to its edge and no further", () => {
  const im = paint(300, 200, (x, y) => (Math.hypot(x - 180, y - 90) < 40 ? [240 + ((x * 7) % 5), 236, 220] : [60 + ((x * y) % 9), 80, 70])), m = spread(im, 180, 90); const n = m.mask.reduce((a, b) => a + b, 0); near(n / (Math.PI * 1600), 1, 0.04); assert.equal(m.leaks, false);
});
test("something small inside the opening doesn't leave an island", () => {
  const im = paint(300, 200, (x, y) => (Math.abs(x - 150) < 50 && Math.abs(y - 100) < 40 ? (Math.hypot(x - 170, y - 110) < 9 ? [30, 30, 30] : [220, 230, 240]) : [90, 60, 40])), m = solid(flood(im, 120, 80, 20), 300, 200); near(m.reduce((a, b) => a + b, 0), 99 * 79, 200);
});
test("a color that runs off the picture is reported", () => { const im = paint(300, 200, (x) => [200, 200 + (x % 2), 200]); assert.equal(spread(im, 150, 100).leaks, true); });
test("openings are suggested, the clearest first", () => {
  const im = paint(320, 180, (x, y) => (Math.hypot(x - 230, y - 60) < 26 ? [250, 245, 230] : x > 60 && x < 110 && y > 70 && y < 160 ? [170, 200, 230] : [50 + ((x * 3 + y) % 7), 45, 60])), l = candidates(im); assert.ok(l.length >= 2, `${l.length} found`); const hit = (x, y) => l.slice(0, 3).some((c) => Math.hypot(c.at[0] * 320 - x, c.at[1] * 180 - y) < 14); assert.ok(hit(230, 60)); assert.ok(hit(85, 115));
});
test("the distance field is right inside and outside", () => { const F = disc(500, 500, 100), at = (x, y) => F.sd[Math.floor((y - F.y) / F.s) * F.w + Math.floor((x - F.x) / F.s)]; near(at(500, 500), 100, 2.5); near(at(560, 500), 40, 2.5); near(at(500, 380), -20, 2.5); });

test("a slanted edge comes out straight, without steps", () => { // a window a little out of level, drawn with soft edge pixels as a canvas does
  const w = 240, h = 160, t = 0.05, n = [-Math.sin(t), Math.cos(t)], off = (x, y) => (x - 120) * n[0] + (y - 80) * n[1] + 20, c = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c[y * w + x] = Math.min(1, Math.max(0, off(x + 0.5, y + 0.5) + 0.5));
  const sd = edge(c, w, h), miss = []; for (let y = 1; y < h - 1; y++) for (let x = 20; x < w - 20; x++) { const d = off(x + 0.5, y + 0.5); if (Math.abs(d) < 12) miss.push(Math.abs(sd[y * w + x] - d)); } assert.ok(Math.max(...miss) < 0.12, `off by ${Math.max(...miss)}`);
});
test("a round edge comes out round, and a found area too", () => {
  const w = 200, h = 200, c = new Float32Array(w * h), m = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = 60 - Math.hypot(x + 0.5 - 100, y + 0.5 - 100); c[y * w + x] = Math.min(1, Math.max(0, d + 0.5)); m[y * w + x] = d > 0 ? 1 : 0; }
  const sd = edge(c, w, h, 2); for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) near(sd[y * w + x], 2 * (60 - Math.hypot(x + 0.5 - 100, y + 0.5 - 100)), 0.3);
  const Q = outline(m, w, h, 1), r = []; for (let k = 0; k < 720; k++) { const a = (k / 360) * Math.PI; let q = 50; while (sample(Q, 100 + q * Math.cos(a), 100 + q * Math.sin(a)) > 0) q += 0.02; r.push(q); } const step = Math.max(...r.map((v, k) => Math.abs(v - r[(k + 1) % 720]))); assert.ok(step < 0.12, `a step of ${step}`);
});
test("nothing, or everything, has no edge", () => { assert.ok(edge(new Float32Array(100), 10, 10).every((v) => v < 0)); assert.ok(edge(new Float32Array(100).fill(1), 10, 10).every((v) => v > 0)); });

test("the opening is followed when the camera moved", () => {
  const w = 320, h = 180, tex = (x, y) => 128 + 50 * Math.sin(x * 0.23 + Math.cos(y * 0.11) * 2) + 40 * Math.sin(y * 0.31 + x * 0.07) + 20 * Math.sin(x * 0.9 + y * 0.4), a = 0.03, s = 1.04, tx = 4.2, ty = -2.6;
  const A = new Float32Array(w * h), B = new Float32Array(w * h), c = Math.cos(a) * s, d = Math.sin(a) * s; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { A[y * w + x] = tex(x, y); const u = x - 160 - tx, v = y - 90 - ty, k = s * s; B[y * w + x] = tex(160 + (c * u + d * v) / k, 90 + (-d * u + c * v) / k); } // B(p) = A(T^-1 p)
  const T = follow(A, B, w, h, [160, 90, 50]); assert.ok(T.ok); for (const q of [[130, 80], [200, 110]]) { const e = [160 + tx + c * (q[0] - 160) - d * (q[1] - 90), 90 + ty + d * (q[0] - 160) + c * (q[1] - 90)], g = [T.a * q[0] - T.b * q[1] + T.x, T.b * q[0] + T.a * q[1] + T.y]; near(g[0], e[0], 0.35); near(g[1], e[1], 0.35); }
});
test("a roughly placed shape snaps to the real edge, and stays put where there is none", () => {
  const im = paint(480, 270, (x, y) => (((x - 250) / 80) ** 2 + ((y - 130) / 60) ** 2 < 1 ? [200 + ((x * y) % 20), 210, 225] : [70 + ((x + y) % 15), 60, 50])), rough = Array.from({ length: 90 }, (_, i) => { const t = (i / 45) * Math.PI; return [246 + 86 * Math.cos(t), 134 + 55 * Math.sin(t)]; }), miss = (l) => Math.max(...l.map(([x, y]) => Math.abs(Math.hypot((x - 250) / 80, (y - 130) / 60) - 1)));
  const s = snap(im, rough); assert.ok(miss(rough) > 0.08); assert.ok(miss(s) < 0.035, `${miss(s)}`); const flat = paint(480, 270, () => [120, 120, 120]), f = snap(flat, rough); for (const [i, p] of f.entries()) { assert.ok(Math.hypot(p[0] - rays(rough)[i][0], p[1] - rays(rough)[i][1]) < 1.5); }
});
test("the corners of a window stay corners", () => {
  const im = paint(480, 270, (x, y) => (x > 150 && x < 320 && y > 60 && y < 200 ? [230, 235, 240] : [80, 70, 60])), s = snap(im, [[156, 55], [325, 55], [325, 206], [156, 206]]); const xs = s.map((p) => p[0]), ys = s.map((p) => p[1]); near(Math.min(...xs), 150, 3); near(Math.max(...xs), 320, 3); near(Math.min(...ys), 60, 3); near(Math.max(...ys), 200, 3); assert.ok(s.some(([x, y]) => Math.hypot(x - 320, y - 60) < 7));
});
test("an ellipse that was moved onto its edge is still an ellipse, whatever a few stray points say", () => {
  const T = 0.35, pts = Array.from({ length: 240 }, (_, i) => { const t = (i / 120) * Math.PI, u = 90 * Math.cos(t), v = 60 * Math.sin(t), k = i > 30 && i < 66 ? 1.14 : 1 + 0.01 * Math.sin(i * 7); return [300 + k * (u * Math.cos(T) - v * Math.sin(T)), 200 + k * (u * Math.sin(T) + v * Math.cos(T))]; }), e = oval(pts), off = e.map(([x, y]) => { const a = (x - 300) * Math.cos(T) + (y - 200) * Math.sin(T), b = -(x - 300) * Math.sin(T) + (y - 200) * Math.cos(T); return Math.abs(Math.hypot(a / 90, b / 60) - 1); }); assert.ok(Math.max(...off) < 0.02, `${Math.max(...off)}`);
});
test("a wide window is followed by its frame, not by the street rushing past behind it", () => {
  const w = 480, h = 270, wall = (x, y) => 60 + 25 * Math.sin(x * 0.31 + y * 0.05) + 25 * Math.sin(y * 0.37 + x * 0.09), street = (x, y) => 170 + 40 * Math.sin(x * 0.27) * Math.cos(y * 0.21), inside = (x, y) => x > 40 && x < 440 && y > 40 && y < 215, A = new Float32Array(w * h), B = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { A[y * w + x] = inside(x, y) ? street(x, y) : wall(x, y); B[y * w + x] = inside(x - 2, y - 1) ? street(x + 9, y) : wall(x - 2, y - 1); }
  const T = follow(A, B, w, h, [240, 128, 200], inside); assert.ok(T.ok, "lost"); near(T.a * 240 - T.b * 128 + T.x, 242, 0.4); near(T.b * 240 + T.a * 128 + T.y, 129, 0.4);
});
test("a sun cut off by the top of the picture is still an opening; a sky from side to side is not", () => {
  const sun = paint(320, 180, (x, y) => (Math.hypot(x - 200, y - 30) < 60 ? [240, 210, 130] : [226, 219, 200 - (y % 3)])), a = spread(sun, 210, 40); assert.equal(a.leaks, false); const n = a.mask.reduce((s, v) => s + v, 0); assert.ok(n > 8000 && n < 9600, `${n}`);
  const sky = paint(320, 180, (x, y) => (y < 90 + 10 * Math.sin(x / 20) ? [200, 215, 235] : [60, 80, 50])); assert.equal(spread(sky, 160, 30).leaks, true);
});
test("a plain wall that doesn't move counts as followed, and one that changes doesn't", () => {
  const w = 480, h = 270, A = new Float32Array(w * h).fill(180), B = new Float32Array(w * h).fill(180.4), C = Float32Array.from({ length: w * h }, (_, i) => 150 + ((i * 7919) % 97) * 0.6); const a = follow(A, B, w, h, [240, 135, 40]); assert.ok(a.ok); near(a.a, 1); near(a.x, 0); assert.equal(follow(A, C, w, h, [240, 135, 40]).ok, false);
});
test("a photo's four sides stay straight, even where its picture has edges of its own", () => {
  const C = [[100, 80], [300, 86], [296, 226], [97, 218]], im = paint(480, 270, (x, y) => { const in4 = C.every((a, i) => { const b = C[(i + 1) % 4]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) > 0; }); return !in4 ? [236, 234, 228] : x < 150 && y > 190 ? [225, 225, 220] : [90 + ((x * y) % 40), 90, 95]; }), near4 = [[104, 78], [303, 82], [292, 229], [94, 222]], q = quad(snap(im, near4), near4);
  for (const [i, c] of C.entries()) assert.ok(Math.hypot(q[i][0] - c[0], q[i][1] - c[1]) < 4, `corner ${i}: ${q[i]}`); const r = rounded(C, 20); assert.ok(r.every(([x, y]) => Math.hypot(x - 100, y - 80) > 7)); assert.ok(r.some(([x, y]) => Math.abs(y - 83) < 2 && x > 180 && x < 220) || r.length > 20);
});
test("the picture in the opening is there from the first moment of a flight in, and gone by the end of a flight out", () => {
  const a = { kind: "in", f0: 100, f1: 124 }, b = { kind: "back", f0: 100, f1: 124 };
  assert.equal(opened(a, 91, 9), 0); assert.ok(opened(a, 100, 9) > 0.5); assert.equal(opened(a, 105, 9), 1); assert.equal(opened(a, 124, 9), 1);
  assert.equal(opened(b, 100, 9), 1); assert.equal(opened(b, 112, 9), 1); assert.ok(opened(b, 123, 9) < 0.05); assert.equal(opened(b, 124, 9), 0);
});
test("a round thing found from a point is taken as round, even when its dim rim was missed; a square, an arch and a cut-off disc are not", () => {
  const w = 300, h = 200, mask = (fn) => Uint8Array.from({ length: w * h }, (_, i) => (fn((i % w) + 0.5, Math.floor(i / w) + 0.5) ? 1 : 0)), disc = (x, y) => Math.hypot(x - 150, (y - 100) / 0.8) < 80;
  const moon = roundish(mask((x, y) => disc(x, y) && !(x < 78 && y < 105)), w, h); assert.ok(moon); const xs = moon.map((p) => p[0]); near(Math.min(...xs), 70, 2.5); near(Math.max(...xs), 230, 2.5);
  assert.equal(roundish(mask((x, y) => x > 80 && x < 220 && y > 40 && y < 160), w, h), null); assert.equal(roundish(mask((x, y) => x > 90 && x < 210 && y < 190 && (y > 90 || Math.hypot(x - 150, y - 90) < 60)), w, h), null); assert.equal(roundish(mask((x, y) => Math.hypot(x - 30, y - 100) < 60), w, h), null);
});
test("no suggestion for a scrap with a frayed edge, or for an area on a corner of the picture", () => {
  const rag = (x, y) => x > 60 && x < 200 && y > 50 && y < 130 && (Math.floor(x / 4) % 3 > 0 || (y > 84 && y < 96)), im = paint(320, 180, (x, y) => (rag(x, y) ? [214, 170, 110] : x < 70 && y > 150 ? [90, 150, 200] : Math.hypot(x - 250, y - 90) < 30 ? [240, 240, 235] : [60, 45, 40])), l = candidates(im);
  assert.equal(l.length, 1); assert.ok(Math.hypot(l[0].at[0] * 320 - 250, l[0].at[1] * 180 - 90) < 8);
});
