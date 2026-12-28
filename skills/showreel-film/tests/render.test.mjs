// The command line end to end (needs Chrome and FFmpeg; skipped without them).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { findChrome } from "../scripts/chrome.mjs";
import { LOOKS } from "../scripts/looks.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), BUILD = join(HERE, "../scripts/build.mjs"), LOOK = join(HERE, "../scripts/look.mjs"), skip = !findChrome() || spawnSync("ffmpeg", ["-version"]).status !== 0;
const ff = (...a) => { const r = spawnSync("ffmpeg", ["-y", "-v", "error", ...a], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); }, probe = (f) => JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", f], { encoding: "utf8" }).stdout).streams;
let d; const COLORS = ["0x2F5D62", "0xE0B15A", "0x9C4A3C", "0xC9D3CF", "0x3B3F6B", "0xE8E2D2"];
before(() => {
  if (skip) return; d = mkdtempSync(join(tmpdir(), "showreel-test-")); mkdirSync(join(d, "work")); const w = (n) => join(d, "work", n);
  for (let i = 0; i < 12; i++) ff("-f", "lavfi", "-i", `color=c=${COLORS[i % 6]}:s=${i % 2 ? "1200x1600" : "1600x1000"}`, "-vf", `drawbox=x=100:y=100:w=${300 + i * 40}:h=300:color=${COLORS[(i + 2) % 6]}:t=fill`, "-frames:v", "1", w(`p${i}.jpg`));
  ff("-f", "lavfi", "-i", "color=c=black@0:s=900x900,format=rgba", "-vf", "drawbox=x=250:y=250:w=400:h=300:color=0xE0B15A@1:t=fill:replace=1", "-frames:v", "1", w("cut.png")); ff("-f", "lavfi", "-i", "testsrc2=s=1280x720:r=25:d=2", "-pix_fmt", "yuv420p", w("film.mp4")); ff("-f", "lavfi", "-i", "gradients=s=1200x5200:c0=0x2F5D62:c1=0xE8E2D2:x0=0:y0=0:x1=0:y1=5200", "-frames:v", "1", w("page.png"));
});
after(() => d && rmSync(d, { recursive: true, force: true }));
const P = (n, from = 0) => Array.from({ length: n }, (_, i) => `p${i + from}`), R = Object.fromEntries(P(3).map((id, i) => [id, { at: [0.3 + i * 0.1, 0.4], r: 0.08, title: `Piece ${i}` }]));
const SHORT = [{ scene: "match", pieces: P(3), step: 0.5 }, { scene: "statement", text: "Made by hand" }, { scene: "ring", pieces: P(4, 3) }, { scene: "end", text: "Say hello", link: "kiln.example" }];
const EVERY = [{ scene: "match", pieces: P(3) }, { scene: "statement", text: "Made by hand", small: ["kiln", "2026"] }, { scene: "ask", text: "make a poster", who: "the brief" }, { scene: "ring", text: "One brief,|six posters", pieces: P(6) }, { scene: "window", pieces: P(3) }, { scene: "full", pieces: [{ id: "film", start: 0.5 }], word: "Films" }, { scene: "pile", pieces: P(6), word: "Books" }, { scene: "columns", pieces: "all", word: "Posters" }, { scene: "list", text: "Identity|Print|Web", pieces: P(3) }, { scene: "contact", pieces: P(10), picks: ["p2", "p5"] }, { scene: "compare", pieces: ["p0", "p2"] }, { scene: "scroll", pieces: ["page"], word: "Sites" }, { scene: "collage", sets: [{ text: "from paper", pieces: ["cut", "p1", "p3"] }, { text: "and glue", pieces: ["cut", "p5"] }] }, { scene: "wall", pieces: "all", text: "Fifteen pieces" }, { scene: "name", pieces: P(6) }, { scene: "end", text: "Say hello", link: "kiln.example", logo: "cut" }];
let n = 0; const run = (over, args = []) => { const f = join(d, `r${++n}.json`), out = join(d, `out${n}`); writeFileSync(f, typeof over === "string" ? over : JSON.stringify({ name: "Studio Kiln", tag: "2026", folder: "work", pieces: R, scenes: SHORT, ...over })); const r = spawnSync("node", [BUILD, f, "--out", out, ...args], { encoding: "utf8", timeout: 600000 }); return { ...r, all: r.stdout + r.stderr, out }; };

test("exit 1: broken JSON, and every problem in one go", { skip }, () => { assert.equal(run("{ nope").status, 1); const r = run({ look: "neon", track: "polka", scenes: [{ scene: "full", pieces: ["p99"] }, ...SHORT] }); assert.equal(r.status, 1); for (const w of ['look "neon"', 'no piece "p99"']) assert.ok(r.stderr.includes(w), r.stderr); });
test("look: sheets with every piece, one piece large, and the marks of a reel", { skip }, () => {
  const o = join(d, "look"), a = spawnSync("node", [LOOK, join(d, "work"), "--out", o], { encoding: "utf8" }); assert.equal(a.status, 0, a.stderr); assert.match(a.stdout, /15 pieces: 6 upright, 0 square, 7 wide, 1 cut-outs, 1 long pages; 1 are clips/); for (const f of ["sheet-1.jpg", "clips-1.jpg"]) assert.ok(existsSync(join(o, f)), f);
  assert.equal(spawnSync("node", [LOOK, join(d, "work"), "--out", o, "--piece", "p1"]).status, 0); assert.ok(existsSync(join(o, "p1.jpg"))); writeFileSync(join(d, "m.json"), JSON.stringify({ name: "Kiln", folder: "work", pieces: R, scenes: SHORT })); const m = spawnSync("node", [LOOK, join(d, "m.json"), "--out", o, "--marks"], { encoding: "utf8" }); assert.equal(m.status, 0, m.stderr); assert.ok(existsSync(join(o, "marks.jpg")));
});
for (const [i, look] of Object.keys(LOOKS).entries()) { const format = ["16:9", "9:16", "1:1", "4:5"][i % 4]; test(`${look}, ${format}: every scene draws and its type fits`, { skip }, () => { const r = run({ look, format, scenes: EVERY, name: i % 2 ? "kiln" : "Studio Kiln" }, ["--preview"]); assert.equal(r.status, 0, r.all); assert.match(r.stdout, /(ok {3}|warn )type/); assert.ok(existsSync(join(r.out, "quality-report.md"))); }); }
test("a short reel builds: right size, length and sound, cuts on the beat, calm enough", { skip }, () => {
  const r = run({ format: "1:1", track: "march" }); assert.equal(r.status, 0, r.all); const f = join(r.out, "studio-kiln-1x1.mp4"), [v, a] = probe(f), res = JSON.parse(readFileSync(join(r.out, "reel.resolved.json"), "utf8")); assert.deepEqual([v.width, v.height, v.r_frame_rate], [1080, 1080, "30/1"]); assert.equal(+v.nb_frames, Math.round(res.seconds * 30)); assert.equal(a.codec_type, "audio");
  for (const c of ["film", "cuts", "flashing", "sound"]) assert.match(r.stdout, new RegExp(`ok {3}${c}`)); for (const x of ["poster.jpg", "sheet.jpg"]) assert.ok(existsSync(join(r.out, `studio-kiln-1x1-${x}`)));
});
test("a word stands on the picture when it's dark and on a flat band when it's light", { skip }, () => {
  const corner = (piece, format = "16:9") => { const r = run({ look: "signal", format, scenes: [{ scene: "full", pieces: [piece], word: "Books" }, ...SHORT] }, ["--at", "1"]), png = join(r.out, "still.raw"); assert.equal(r.status, 0, r.all); const shot = r.stdout.match(/\S+\.(png|jpg)/)?.[0]; assert.ok(shot, r.stdout); ff("-i", shot, "-vf", "crop=8:8:iw-60:ih-60,scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", png); return [...readFileSync(png)]; };
  const near = (a, hex) => a.every((v, i) => Math.abs(v - parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)) < 12), band = LOOKS.signal.grounds.b; assert.ok(near(corner("p5"), band), "light picture: band"); assert.ok(!near(corner("p4"), band), "dark picture: no band"); assert.ok(near(corner("p1", "9:16"), band), "an upright poster on an upright film keeps its own words: band"); 
});
const pixels = (r, w, h) => { const raw = join(r.out, "px.raw"); assert.equal(r.status, 0, r.all); ff("-i", r.stdout.match(/\S+\.jpg/)[0], "-vf", `scale=${w}:${h}:flags=neighbor`, "-pix_fmt", "rgb24", "-f", "rawvideo", raw); return readFileSync(raw); };
/** The box around every pixel near a color, inside the rows y0 to y1. */
const boxOf = (px, w, hex, y0, y1, off = 40, x0 = 0, x1 = w) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), b = { x0: 1e9, y0: 1e9, x1: -1, y1: -1, n: 0 }; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (c.every((v, i) => Math.abs(v - px[(y * w + x) * 3 + i]) < off)) { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); b.n++; } return b; };
test("a name in two rows: the short one is set larger, and the mark is whole", { skip }, () => {
  const L = LOOKS.sorbet, r = run({ look: "sorbet", format: "9:16", name: "Mika Sørensen", scenes: [...SHORT.slice(0, 2), { scene: "name" }, SHORT.at(-1)] }, ["--at", "8"]), px = pixels(r, 540, 960), top = boxOf(px, 540, L.ink, 60, 480), low = boxOf(px, 540, L.ink, 480, 900), m = boxOf(px, 540, L.accent, 0, 960);
  assert.ok(top.y1 - top.y0 > (low.y1 - low.y0) * 1.4, `Mika is ${top.y1 - top.y0} high, Sørensen ${low.y1 - low.y0}`); assert.ok(m.n > 20 && m.x1 < 534 && Math.abs((m.x1 - m.x0) / (m.y1 - m.y0) - 1) < 0.25, JSON.stringify(m));
});
test("the mark sits in the o, not in the b after it", { skip }, () => {
  const L = LOOKS.whitecube, r = run({ look: "whitecube", name: "Rob", scenes: [...SHORT.slice(0, 2), { scene: "name" }, SHORT.at(-1)] }, ["--at", "8"]), m = boxOf(pixels(r, 960, 540), 960, L.accent, 0, 540); assert.ok(m.n > 20 && m.x0 > 320 && m.x1 < 640, JSON.stringify(m));
});
test("a tiny hole is no place for the mark: it rests under the last letter", { skip }, () => {
  const L = LOOKS.sorbet, r = run({ look: "sorbet", name: "Whiskers", scenes: [...SHORT.slice(0, 2), { scene: "name" }, SHORT.at(-1)] }, ["--at", "8"]), m = boxOf(pixels(r, 960, 540), 960, L.accent, 0, 540); assert.ok(m.n > 60 && m.x0 > 840 && m.x1 < 960, JSON.stringify(m));
});
test("in a narrow letter the mark stands in the middle of the hole", { skip }, () => { // tall capitals: the hole of the O is a slot
  const L = LOOKS.billboard, r = run({ look: "billboard", name: "Oto", scenes: [...SHORT.slice(0, 2), { scene: "name" }, SHORT.at(-1)] }, ["--at", "8"]), px = pixels(r, 960, 540), m = boxOf(px, 960, L.accent, 0, 540, 40, 700, 940), o = boxOf(px, 960, L.ink, 0, 540, 40, 700, 940);
  assert.ok(m.n > 20 && Math.abs((m.y0 + m.y1) / 2 - (o.y0 + o.y1) / 2) < (o.y1 - o.y0) * 0.08, `mark ${m.y0} to ${m.y1}, letter ${o.y0} to ${o.y1}`);
});
test("five cut-outs fill an upright picture", { skip }, () => {
  const r = run({ look: "sorbet", format: "9:16", scenes: [{ scene: "collage", sets: [{ text: "One", pieces: ["cut", "cut"] }, { text: "Two", pieces: ["cut", "cut", "cut", "cut", "cut"] }] }, ...SHORT.slice(1)] }, ["--at", "3.9"]), px = pixels(r, 540, 960), [a, b] = [[0, 270], [270, 540]].map(([x0, x1]) => boxOf(px, 540, "#E0B15A", 0, 960, 30, x0, x1)); assert.ok(a.n > 5000 && Math.abs(a.y1 - b.y1) < 70, `the left side ends at ${a.y1}, the right at ${b.y1}`);
});
test("a clip plays wherever it is shown, also as the first of a pair", { skip }, () => {
  const still = (b) => { const r = run({ scenes: [{ scene: "compare", pieces: ["film", "p0"], beats: 4 }, ...SHORT.slice(1)] }, ["--at", String(b)]), raw = join(r.out, "s.raw"); assert.equal(r.status, 0, r.all); ff("-i", r.stdout.match(/\S+\.jpg/)[0], "-vf", "crop=900:500,scale=90:50,format=gray", "-f", "rawvideo", raw); return readFileSync(raw); };
  const a = still(0.05), b = still(0.45); let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); assert.ok(d / a.length > 4, `the picture changed by ${(d / a.length).toFixed(2)} of 255`);
});
test("their song: scenes change on its beats", { skip }, () => { ff("-f", "lavfi", "-i", "aevalsrc='0.8*sin(2*PI*60*t)*exp(-18*mod(t\\,0.5))+0.3*sin(2*PI*(1800+900*random(0))*t)*exp(-60*mod(t+0.25\\,0.5))':s=44100:d=40", join(d, "song.wav")); const r = run({ format: "1:1", music: { file: "song.wav" } }); assert.equal(r.status, 0, r.all); const res = JSON.parse(readFileSync(join(r.out, "reel.resolved.json"), "utf8")); assert.ok(Math.abs(res.bpm - 120) < 1, String(res.bpm)); for (const s of res.scenes) { assert.equal(s.from % 1, 0); assert.ok(Math.abs(s.at - s.from * 0.5) < 0.04, `${s.scene} at ${s.at}`); } });
