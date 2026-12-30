// node --test skills/year-in-numbers/scripts/render.test.mjs  (needs Chrome and FFmpeg; skips without them)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findChrome } from "./chrome.mjs";
import { RUNNER } from "./fixtures.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const skip = !findChrome() ? "Chrome not found" : !hasFfmpeg ? "FFmpeg not found" : false;
const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

function fixture(over = {}) {
  const d = mkdtempSync(join(tmpdir(), "yin-render-"));
  dirs.push(d);
  writeFileSync(join(d, "recap.json"), JSON.stringify({ ...JSON.parse(JSON.stringify(RUNNER)), ...over }));
  return d;
}
const run = (d, ...a) => spawnSync(process.execPath, [join(here, "render.mjs"), join(d, "recap.json"), ...a], { encoding: "utf8", timeout: 900000 });
const probe = (f) => JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,codec_type,width,height,r_frame_rate:format=duration", "-of", "json", f], { encoding: "utf8" }).stdout);
const size = (f) => { const s = probe(f).streams[0]; return [s.width, s.height]; };

test("a draft run writes the story video, poster, both carousels, the square summary and a contact sheet", { skip, timeout: 900000 }, () => {
  const d = fixture();
  const r = run(d, "--draft");
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const out = join(d, "out");
  const v = probe(join(out, "story-9x16.mp4"));
  const vs = v.streams.find((s) => s.codec_type === "video");
  assert.equal(vs.codec_name, "h264");
  assert.deepEqual([vs.width, vs.height], [540, 960]);
  assert.ok(Math.abs(Number(v.format.duration) - 32.4) < 0.3, v.format.duration);
  assert.ok(!v.streams.some((s) => s.codec_type === "audio"), "silent by default");
  assert.deepEqual(size(join(out, "poster-9x16.jpg")), [1080, 1920]);
  assert.deepEqual(size(join(out, "summary-1x1.jpg")), [1080, 1080]);
  const c34 = readdirSync(join(out, "carousel-3x4")).sort();
  assert.equal(c34.length, RUNNER.cards.length + 2);
  assert.equal(c34[0], "01-cover.jpg");
  assert.deepEqual(size(join(out, "carousel-3x4", c34[2])), [1080, 1440]);
  assert.deepEqual(size(join(out, "carousel-4x5", c34[2])), [1080, 1350]);
  assert.ok(existsSync(join(out, "contact-sheet.jpg")));
  assert.ok(!readdirSync(out).some((f) => f.startsWith(".")), "no temp files left");
});

test("--stills makes the images without a video", { skip, timeout: 600000 }, () => {
  const d = fixture({ lang: "zh", title: "我的跑步年", palette: "mixtape", cards: [{ type: "stat", label: "跑步里程", value: 1204.5, unit: "公里" }, { type: "quote", text: "第一公里总是在骗你。" }] });
  const r = run(d, "--stills");
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.ok(existsSync(join(d, "out", "summary-1x1.jpg")));
  assert.ok(!existsSync(join(d, "out", "story-9x16.mp4")));
});

test("a user's music file is mixed in and trimmed to the video", { skip, timeout: 900000 }, () => {
  const d = fixture({ music: "song.wav", cards: [RUNNER.cards[0], RUNNER.cards[6]] });
  spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=frequency=220:duration=40", join(d, "song.wav")]);
  const r = run(d, "--draft");
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const v = probe(join(d, "out", "story-9x16.mp4"));
  assert.ok(v.streams.some((s) => s.codec_type === "audio"));
  assert.ok(Number(v.format.duration) < 15, v.format.duration);
});

test("a label too wide for any size fails with exit 3 and names the card and format", { skip, timeout: 600000 }, () => {
  const d = fixture({ cards: [{ ...RUNNER.cards[0], label: "Supercalifragilisticexpialidociousnessesxxxx" }] });
  const r = run(d, "--stills");
  assert.equal(r.status, 3, r.stderr + r.stdout);
  assert.match(r.stderr, /card 2 \(stat/);
  assert.match(r.stderr, /9:16|3:4|4:5/);
});

test("bad input exits 1 and lists the problems; a missing music file exits 1", { skip: false }, () => {
  const d = fixture({ palette: "neon" });
  const r = run(d);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /neon/);
  const m = fixture({ music: "nope.mp3" });
  const r2 = run(m);
  assert.equal(r2.status, 1, r2.stderr);
  assert.match(r2.stderr, /nope\.mp3/);
});
