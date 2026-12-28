// The command line end to end (needs Chrome and FFmpeg; skipped without them).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { findChrome } from "../scripts/chrome.mjs";
import { KINDS } from "../scripts/spec.mjs";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "../scripts/build.mjs"), skip = !findChrome() || spawnSync("ffmpeg", ["-version"]).status !== 0;
const lines = (say, n = 26) => Array.from({ length: n }, (_, i) => ({ as: KINDS[i % KINDS.length], text: say(i) }));
const run = (spec, args = [], prep) => { const d = mkdtempSync(join(tmpdir(), "nmc-test-")), f = join(d, "cut.json"); prep?.(d); writeFileSync(f, typeof spec === "string" ? spec : JSON.stringify(spec)); const r = spawnSync("node", [CLI, f, "--out", join(d, "out"), ...args], { encoding: "utf8", timeout: 300000 }); return { ...r, all: r.stdout + r.stderr, out: join(d, "out"), done: () => rmSync(d, { recursive: true, force: true }) }; };
const probe = (f) => JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", f], { encoding: "utf8" }).stdout).streams;
const photo = (d) => spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=900x1200", "-frames:v", "1", join(d, "p.jpg")]);

test("exit 1: broken JSON, and every problem in one go", { skip }, () => {
  let r = run("{ nope"); assert.equal(r.status, 1, r.all); r.done(); r = run({ phrase: "she said yes", lines: [], look: "neon" }); assert.equal(r.status, 1); for (const w of ["lines: 0 given", 'look "neon"', "last is missing"]) assert.ok(r.stderr.includes(w), r.stderr); r.done();
});
test("exit 1: letters the typefaces don't have are named", { skip }, () => { const r = run({ phrase: "she said yes", ending: "loop", lines: lines((i) => (i === 4 ? "Party 🎉 and {} too" : `Number ${i} heard {} twice`)) }); assert.equal(r.status, 1, r.all); assert.ok(r.stderr.includes("🎉"), r.stderr); r.done(); });
for (const [format, phrase, look, ending] of [["16:9", "it works on my machine", "newsprint", "front"], ["9:16", "she said yes", "pencil", "clipping"], ["4:5", "print is dead", "archive", "stop"], ["1:1", "明年一定", "salmon", "front"]]) {
  test(`${format}, ${ending}: "${phrase}" stays put on every page and the last page reads whole`, { skip }, () => {
    const zh = phrase === "明年一定", r = run({ phrase, format, look, ending, lines: lines((i) => (zh ? `第${i}位居民也说{}，然后回家了` : `Neighbor ${i} says {} at once`)), last: { headline: zh ? "“{}”|全城都说" : "‘{}’|says everyone", photo: ending === "stop" ? undefined : "p.jpg" } }, ["--preview"], photo);
    assert.equal(r.status, 0, r.all); assert.match(r.stdout, /ok {3}phrase-lock/); assert.match(r.stdout, /(ok {3}|warn )readable/); assert.ok(existsSync(join(r.out, "quality-report.md"))); r.done();
  });
}
test("long small print: the type grows until the sentence fits, and the phrase is never cut off by its own column", { skip }, () => {
  const small = KINDS.filter((k) => !["banner", "head", "deck", "quote"].includes(k)), l = lines((i) => `The clerk at window ${i} looked at the form, turned it round twice, called a colleague over and agreed that {} after all`);
  for (const [format, ending] of [["9:16", "loop"], ["16:9", "loop"]]) { const r = run({ phrase: "print is dead", format, ending, lines: l.map((x, i) => ({ ...x, as: small[i % small.length] })) }, ["--preview"]); assert.match(r.stdout, /ok {3}phrase-lock/, r.all); r.done(); }
});
test("exit 3: a held line too long for the picture is named", { skip }, () => { const l = lines((i) => `Neighbor ${i} says {} at once`, 28); l[13] = { as: "banner", text: "Rindfleischetikettierungsüberwachungsaufgaben|{}", hold: true }; const r = run({ phrase: "she said yes", format: "9:16", lines: l, last: { headline: "‘{}’" } }, ["--preview"]); assert.equal(r.status, 3, r.all); assert.match(r.stdout, /FAIL readable.*lines\[13\]/); r.done(); });
test("a loop builds: right size, length and sound, calm enough, and its ends meet", { skip }, () => {
  const r = run({ name: "t", phrase: "print is dead", format: "1:1", ending: "loop", lines: lines((i) => `Reader ${i} says {} again`) }); assert.equal(r.status, 0, r.all);
  const f = join(r.out, "t-1x1.mp4"), [v, a] = probe(f); assert.deepEqual([v.width, v.height, v.nb_frames, v.r_frame_rate], [1080, 1080, "108", "30/1"]); assert.equal(a.codec_type, "audio"); assert.match(r.stdout, /ok {3}flashing/); assert.match(r.stdout, /ok {3}sound/);
  const res = JSON.parse(readFileSync(join(r.out, "cut.resolved.json"), "utf8")); assert.ok(res.segments.every((s) => s.frames === 2)); r.done();
});
test("a song: the turns fall on its beats, and a song that is too short is refused", { skip }, () => {
  const click = (s) => (d) => spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `aevalsrc='0.8*sin(2*PI*60*t)*exp(-18*mod(t\\,0.5))+0.3*sin(2*PI*(1800+900*random(0))*t)*exp(-60*mod(t+0.25\\,0.5))':s=44100:d=${s}`, join(d, "song.wav")]), spec = { name: "t", phrase: "print is dead", format: "1:1", ending: "loop", music: { file: "song.wav" }, lines: lines((i) => `Reader ${i} says {} again`) };
  let r = run(spec, [], click(24)); assert.equal(r.status, 0, r.all); assert.match(r.stdout, /ok {3}beats/); r.done(); r = run({ ...spec, ending: "stop", last: { headline: "‘{}’" } }, ["--preview"], click(6)); assert.notEqual(r.status, 0); assert.match(r.all, /too short|steady/); r.done();
});
