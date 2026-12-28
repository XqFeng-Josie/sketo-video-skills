import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { findChrome } from "../scripts/chrome.mjs";
import { drift } from "../scripts/measure.mjs";

const here = dirname(fileURLToPath(import.meta.url)), S = join(here, "..", "scripts"), FX = join(here, "fixtures"), skip = !(findChrome() && spawnSync("ffmpeg", ["-version"]).status === 0) && "needs Chrome and FFmpeg";
const run = (spec, args = [], { dir = mkdtempSync(join(tmpdir(), "ota-")), tool = "render.mjs" } = {}) => { const f = join(dir, "teaser.json"); writeFileSync(f, typeof spec === "string" ? spec : JSON.stringify(spec)); const r = spawnSync(process.execPath, [join(S, tool), f, "--out", join(dir, "out"), ...args], { encoding: "utf8", timeout: 400000 }); return { ...r, dir, all: r.stdout + r.stderr, report: existsSync(join(dir, "out", "report.json")) ? JSON.parse(readFileSync(join(dir, "out", "report.json"))) : null }; };
const desk = (more = {}, first = {}) => ({ name: "Larkfield", brand: false, shots: [{ id: "orders", page: join(FX, "desk.html"), ...first }, { id: "map", page: join(FX, "desk.html#map") }], ...more });
const phone = (more) => ({ name: "书签", line: "今晚接着看。", brand: false, shots: ["shelf", "book", "days"].map((id) => ({ id, page: join(FX, "phone-zh.html#" + id), width: 390, height: 844 })), ...more });

test("bad input: every problem on one go, exit 1", { skip }, () => {
  const r = run({ shots: [{ image: "gone.png" }, { image: "x.png", colour: 1 }], look: "neon" }, ["--check"]); assert.equal(r.status, 1); assert.match(r.all, /"name" is required/); assert.match(r.all, /"look" is one of/); assert.match(r.all, /"colour" is not a field/);
  assert.match(run("{not json", ["--check"]).all, /isn't valid JSON/); const m = run({ name: "A", shots: [{ image: "gone.png" }, { image: "b.png" }] }, ["--check"]); assert.equal(m.status, 1); assert.match(m.all, /gone.png doesn't exist/);
});
test("no Chrome: exit 2 and what to do", { skip }, () => { const r = spawnSync(process.execPath, [join(S, "render.mjs"), "--tools"], { encoding: "utf8", env: { ...process.env, PATH: "/nowhere" } }); assert.equal(r.status, 2); assert.match(r.stderr, /FFmpeg/); });
test("an email stops the film; masking it or a yes from the user lets it through", { skip, timeout: 400000 }, () => {
  const a = run(desk({}, { show: [40, 30, 700, 460] }), ["--check"]); assert.equal(a.status, 3, a.all); assert.match(a.all, /email \(dispatch@larkfield.example\)/); assert.match(a.all, /mask/);
  const b = run(desk({}, { show: [40, 30, 700, 460], mask: ["text:@"] }), ["--check"], { dir: a.dir }); assert.ok(!b.report.errors.some((e) => e.check === "private"), b.all); assert.equal(b.report.shots[0].masked, 1);
  const c = run(desk({ allow: ["dispatch@larkfield.example"] }, { show: [40, 30, 700, 460] }), ["--check"], { dir: a.dir }); assert.ok(!c.report.errors.some((e) => e.check === "private"), c.all);
});
test("the cut is found by itself, and words said to be from the interface must be there", { skip, timeout: 400000 }, () => {
  const r = run(desk({ line: "Van 3 is on Mill Lane", wordsFrom: { line: "interface" }, allow: ["all"] }), ["--check"]); const c = r.report.cuts[0]; assert.equal(c.grade, "strong", r.all); assert.ok(Math.abs(c.to[2] / c.from[2] - 2.2) < 0.03, "size " + c.to[2] / c.from[2]); assert.ok(!r.report.errors.some((e) => e.check === "words"));
  const w = run(desk({ line: "The fastest vans in town", wordsFrom: { line: "interface" }, allow: ["all"] }), ["--check"], { dir: r.dir }); assert.equal(w.status, 3); assert.match(w.all, /isn't on any of the screens/);
});
for (const format of ["9:16", "1:1", "16:9"]) test(`Chinese phone screens in ${format}: words fit, checks pass`, { skip, timeout: 400000 }, () => {
  const r = run(phone({ format }), ["--preview"]); assert.equal(r.status, 0, r.all); assert.deepEqual(r.report.words.map((w) => w.text), ["书签", "今晚接着看。"]); assert.ok(existsSync(join(r.dir, "out", "书签-cover.png")) && existsSync(join(r.dir, "out", "cuts", "2-after.jpg")));
});
test("inspect: numbered screens, both sides of the cuts, private things", { skip, timeout: 400000 }, () => { const r = run(desk(), [], { tool: "inspect.mjs" }); assert.equal(r.status, 0, r.all); assert.match(r.all, /carries \d+% \(strong\)/); assert.match(r.all, /must be masked or allowed.*dispatch@/); for (const f of ["screens/orders.jpg", "pairs.jpg", "inspect.md"]) assert.ok(existsSync(join(r.dir, "out", f)), f); });
test("the film's own pictures are measured: a 3.5 px slip is found to a tenth of a pixel", () => {
  const w = 300, h = 200, f = (dx) => { const d = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = 120 + 60 * Math.sin((x - dx) / 9) * Math.cos(y / 7) + 30 * Math.sin((x - dx + y) / 13); return { w, h, d }; }, p = []; for (let y = 60; y < 140; y += 2) for (let x = 80; x < 220; x += 2) p.push([x, y]);
  const [dx, dy, same] = drift(f(0), f(3.5), p, p); assert.ok(Math.abs(dx - 3.5) < 0.1 && Math.abs(dy) < 0.1, `${dx} ${dy}`); assert.ok(same > 0.99);
});
test("brand.json beside the spec colours the band; false leaves it out", { skip, timeout: 400000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "ota-")); writeFileSync(join(dir, "brand.json"), JSON.stringify({ schema: "sketo.brand/1", name: "Larkfield", colours: [{ name: "Field", hex: "#1D5A45", role: "accent" }, { name: "Paper", hex: "#FFFFFF", role: "ground" }] }));
  const a = desk({ allow: ["all"] }); delete a.brand; const r = run(a, ["--check"], { dir }); assert.ok(r.report, r.all); assert.equal(r.report.band.ground.toLowerCase(), "#1d5a45"); assert.equal(r.report.brand, "Larkfield");
  assert.notEqual(run(desk({ allow: ["all"] }), ["--check"], { dir }).report.band.ground.toLowerCase(), "#1d5a45");
});
test("the user's track: cuts land on its beats, the film is measured, and the same spec gives the same bytes", { skip, timeout: 900000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "ota-")); const beep = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "aevalsrc='sin(2*PI*90*t)*exp(-18*mod(t,0.55))+0.3*sin(2*PI*2400*t)*exp(-70*mod(t,0.55))':d=24:s=44100", join(dir, "beat.wav")]); assert.equal(beep.status, 0);
  const s = desk({ allow: ["all"], music: "beat.wav", seconds: 7 }), r = run(s, [], { dir }); assert.equal(r.status, 0, r.all); const c = r.report.cuts[0], beats = c.t / 0.55; assert.ok(Math.abs(beats - Math.round(beats)) * 0.55 < 0.05, `the cut is at ${c.t} s`); assert.ok(c.measuredStepPx !== null && c.measuredStepPx < 1, `measured ${c.measuredStepPx}`);
  const film = join(dir, "out", "larkfield.mp4"), one = readFileSync(film); assert.equal(run(s, [], { dir }).status, 0); assert.ok(one.equals(readFileSync(film)), "the second film differs");
});
test("a page can be clicked and tidied before it is captured", { skip, timeout: 400000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "ota-")); writeFileSync(join(dir, "a.html"), `<body style="font:30px Arial;margin:60px"><div class="cookie">We use cookies</div><h1>Plan</h1><button onclick="document.querySelector('p').textContent='Opened by a click'">Open</button><p>Closed</p><img alt="" width="800" height="400" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 40'%3E%3Crect width='80' height='40' fill='%231d5a45'/%3E%3Ccircle cx='20' cy='20' r='9' fill='%23f0a51f'/%3E%3C/svg%3E">`);
  run({ name: "Plan", brand: false, shots: [{ id: "a", page: "a.html" }, { id: "b", page: "a.html", do: [{ click: "Open" }], hide: [".cookie"] }] }, ["--check"], { dir }); const t = JSON.parse(readFileSync(join(dir, "out", ".work", "b.json"))).texts.map((q) => q.t).join("|"); assert.match(t, /Opened by a click/); assert.doesNotMatch(t, /cookies/);
});
