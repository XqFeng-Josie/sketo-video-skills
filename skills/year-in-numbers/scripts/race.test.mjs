// node --test skills/year-in-numbers/scripts/race.test.mjs  (needs Chrome and FFmpeg; skips without them)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findChrome } from "./chrome.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const skip = !findChrome() ? "Chrome not found" : !hasFfmpeg ? "FFmpeg not found" : false;
const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

// a fictional league: wide format, one column per club, a value per year
const CLUBS = { "Harbour Rovers": [3, 1.3], "Millbrook": [5, 0.9], "St Aldric": [2, 1.6], "Fenwick Town": [4, 1.1], "Larchmere": [1, 2.1], "Old Quay": [3.5, 0.6], "Brackley": [2.5, 1.2], "Ottery Vale": [1.5, 1.4], "Kestle": [2.2, 0.8], "Wyndham": [0.5, 1.9], "Pellow": [1.2, 1.0], "Stoke Abbas": [0.8, 1.5], "Hollins": [0.7, 1.1], "Merrow": [0.6, 0.9], "Tarn": [0.4, 1.3] };
function csv() {
  const names = Object.keys(CLUBS), rows = [["Season", ...names].join(",")];
  for (let y = 2010; y <= 2019; y++) rows.push([y, ...names.map((n) => (CLUBS[n][0] * 10 + CLUBS[n][1] * (y - 2010) * 6).toFixed(0))].join(","));
  return rows.join("\n");
}
function fixture(over = {}) {
  const d = mkdtempSync(join(tmpdir(), "yin-race-"));
  dirs.push(d);
  writeFileSync(join(d, "points.csv"), csv());
  writeFileSync(join(d, "race.json"), JSON.stringify({ data: "points.csv", columns: { date: "Season" }, title: "League points", source: "Fictional league", cumulative: true, notes: [{ date: "2014", text: "Larchmere promoted" }], ...over }));
  return d;
}
const run = (d, ...a) => spawnSync(process.execPath, [join(here, "race.mjs"), join(d, "race.json"), ...a], { encoding: "utf8", timeout: 900000 });
const probe = (f) => JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,codec_type,width,height:format=duration", "-of", "json", f], { encoding: "utf8" }).stdout);
const size = (f) => { const s = probe(f).streams[0]; return [s.width, s.height]; };

test("a draft run writes both videos, posters, check sheets and race-data.json; every sampled frame matched the data", { skip, timeout: 900000 }, () => {
  const d = fixture({ duration: 14, others: true, top: 8 });
  const r = run(d, "--draft");
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const out = join(d, "out");
  for (const [f, w, h] of [["16x9", 960, 540], ["9x16", 540, 960]]) {
    const v = probe(join(out, `race-${f}.mp4`));
    assert.equal(v.streams[0].codec_name, "h264");
    assert.deepEqual([v.streams[0].width, v.streams[0].height], [w, h]);
    assert.ok(Math.abs(Number(v.format.duration) - 14) < 0.15, v.format.duration);
  }
  assert.deepEqual(size(join(out, "poster-16x9.jpg")), [1920, 1080]);
  assert.deepEqual(size(join(out, "poster-9x16.jpg")), [1080, 1920]);
  assert.ok(existsSync(join(out, "check-16x9.jpg")) && existsSync(join(out, "check-9x16.jpg")));
  const data = JSON.parse(readFileSync(join(out, "race-data.json"), "utf8"));
  assert.equal(data.periods.length, 10);
  assert.equal(data.values[1][0], 30 + 38, "cumulative running totals from the file");
  assert.match(r.stdout, /running totals/);
});

test("a name too long for the label column fails with exit 3 and says how to fix it", { skip, timeout: 600000 }, () => {
  const d = fixture();
  const long = "Harbour Rovers Athletic and Community Football Club of the Northern Coast";
  writeFileSync(join(d, "points.csv"), csv().replace("Harbour Rovers", long));
  const r = run(d, "--stills");
  assert.equal(r.status, 3, r.stderr + r.stdout);
  assert.match(r.stderr, /too long for the label column/);
  assert.match(r.stderr, /"labels"/);
});

test("too many bars for a phone: labels too small at 9:16 fail with exit 3", { skip, timeout: 600000 }, () => {
  const d = fixture({ top: 15, formats: ["9:16"] });
  const r = run(d, "--stills");
  assert.equal(r.status, 3, r.stderr + r.stdout);
  assert.match(r.stderr, /9:16.*(name|value) labels.*phone/);
});

test("a line race renders its stills; colour-blind-unsafe line colours fail", { skip, timeout: 600000 }, () => {
  const d = fixture({ chart: "line", top: 5 });
  const r = run(d, "--stills");
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.deepEqual(size(join(d, "out", "poster-16x9.jpg")), [1920, 1080]);
  const bad = fixture({ chart: "line", top: 3, entityColors: { Millbrook: "#b5524a", "Fenwick Town": "#7a8a3a" } });
  const r2 = run(bad, "--stills");
  assert.equal(r2.status, 3, r2.stderr);
  assert.match(r2.stderr, /colour-blind/);
});

test("bad input exits 1 and lists every problem", { skip: false }, () => {
  const d = fixture({ palette: "neon", columns: { date: "Year" } });
  const r = run(d);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /neon/);
  assert.match(r.stderr, /no column "Year".*Season/);
});
