import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findChrome } from "../scripts/chrome.mjs";
import { checkPlannedCuts, checkEncodedCuts, checkArc, checkWords, detectCuts, checkFilm, checkTextTiming, checkTextContrast, checkTextSafe, checkLogoContrast, lineShots } from "../scripts/checks.mjs";
import { boxSamples, resolveTones, toneRatio } from "../scripts/contrast.mjs";
import { stageFor } from "../scripts/geometry.mjs";
import { regionBox } from "../scripts/pictures.mjs";
import { render, openStage, prepare, toneMeter } from "../scripts/render.mjs";
import { darkerOf, dimColour } from "../scripts/contrast.mjs";
import { PALETTES } from "../scripts/palettes.mjs";
import { STYLES } from "../scripts/styles.mjs";
import { layoutBox } from "../scripts/layouts.mjs";

const BUILD = join(import.meta.dirname, "..", "scripts", "build.mjs");

const has = (cmd) => spawnSync(cmd, ["-version"], { stdio: "ignore" }).status === 0;
const skip = !findChrome() ? "Chrome not found" : !has("ffmpeg") || !has("ffprobe") ? "ffmpeg/ffprobe not found" : false;
const noFfmpeg = !has("ffmpeg") ? "ffmpeg not found" : false;

test("cuts within 1 frame of a beat pass; a cut 2 frames off the beat fails", () => {
  const beats = [1, 1.5, 2];
  assert.deepEqual(checkPlannedCuts([30, 46, 60], beats, 30), []); // 46 is 1 off 45
  const e = checkPlannedCuts([30, 47], beats, 30);
  assert.equal(e.length, 1);
  assert.match(e[0], /frame 47/);
  // Inside the flash run a cut may sit on a half beat.
  assert.equal(checkPlannedCuts([38], beats, 30).length, 1);
  assert.deepEqual(checkPlannedCuts([38], beats, 30, { flashCuts: [38] }), []);
});

test("a detected cut that was not planned fails; a planned cut not detected passes", () => {
  assert.deepEqual(checkEncodedCuts([30, 61], [30, 60, 90], 30), []);
  assert.deepEqual(checkEncodedCuts([30], [30, 60, 90], 30), []);
  const e = checkEncodedCuts([30, 75], [30, 60, 90], 30);
  assert.equal(e.length, 1);
  assert.match(e[0], /frame 75/);
});

test("a jump strictly inside a clip shot is not judged; at the clip's ends and elsewhere it is", () => {
  const inside = [[60, 120]]; // shot 60-120 is a clip
  assert.deepEqual(checkEncodedCuts([30, 60, 75, 90], [30, 60, 120], 30, { inside }), [], "a flash or edit inside the clip");
  assert.equal(checkEncodedCuts([30, 75], [30, 60, 120], 30).length, 1, "without the clip ranges it fails");
  assert.equal(checkEncodedCuts([61, 119], [60, 120], 30, { inside }).length, 0, "the clip's own cuts within 1 frame pass");
  assert.equal(checkEncodedCuts([45], [60, 120], 30, { inside }).length, 1, "outside the clip still judged");
  assert.equal(checkEncodedCuts([62], [60, 63, 120], 30, { inside: [[60, 63]] }).length, 0);
  assert.equal(checkEncodedCuts([95], [60, 90, 120], 30, { inside: [[60, 90]] }).length, 1, "the next shot is not a clip");
});

function paper(stage, ground, spill = 0, over = null) {
  const { W, H } = stage;
  const data = new Uint8Array(W * H * 4);
  const [gr, gg, gb] = [parseInt(ground.slice(1, 3), 16), parseInt(ground.slice(3, 5), 16), parseInt(ground.slice(5, 7), 16)];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const edge = stage.edgeAt(x);
    const below = edge != null && y >= edge - spill;
    const i = (y * W + x) * 4;
    const c = below && (spill || y >= edge) ? [60, 80, 90] : [gr, gg, gb];
    data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
  }
  return { width: W, height: H, data };
}

test("a photo spilling 20 px over the arc fails checkArc; a clean arc passes", () => {
  const stage = stageFor("16:9", "arc");
  const g = PALETTES.chalk.ground;
  assert.deepEqual(checkArc(paper(stage, g), stage.W, stage.H, stage, g), []);
  const bad = checkArc(paper(stage, g, 20), stage.W, stage.H, stage, g);
  assert.equal(bad.length, 9);
  assert.match(bad[0], /crosses the line/);
  // Columns under the words' box are not judged.
  // Samples are skipped only where the point itself is inside a box (x and y), not by column.
  const left = (y0, y1) => [{ x0: 0, x1: 960, y0, y1 }];
  assert.equal(checkArc(paper(stage, g, 20), stage.W, stage.H, stage, g, left(0, stage.H)).length, 4);
  assert.equal(checkArc(paper(stage, g, 20), stage.W, stage.H, stage, g, left(0, 100)).length, 9, "a box far above the line skips nothing");
});

test("a porthole is sampled on its top half", () => {
  const stage = stageFor("9:16", "porthole");
  const g = PALETTES.harbour.ground;
  assert.deepEqual(checkArc(paper(stage, g), stage.W, stage.H, stage, g), []);
  assert.equal(checkArc(paper(stage, g, 20), stage.W, stage.H, stage, g).length, 9);
});

// A saturated picture whose edge is softened over 2.5 px either side, as the H.264 encode blurs colour.
// Where the porthole slopes, 3 px straight up is only ~1.3 px from the edge; along the normal it is 3 px.
function blurredPorthole(stage, ground, pic = [220, 40, 40], soft = 2.5) {
  const { W, H } = stage;
  const data = new Uint8Array(W * H * 4);
  const g = [1, 3, 5].map((k) => parseInt(ground.slice(k, k + 2), 16));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const inside = stage.R - Math.hypot(x - stage.cx, y - stage.cy); // > 0 inside the circle
    const a = Math.min(1, Math.max(0, (inside + soft) / (2 * soft)));
    const i = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) data[i + c] = Math.round(g[c] + a * (pic[c] - g[c]));
    data[i + 3] = 255;
  }
  return { width: W, height: H, data };
}

test("a porthole is sampled along the edge's normal, so the encoder's colour blur does not fail it", () => {
  for (const f of ["16:9", "9:16", "4:5"]) {
    const stage = stageFor(f, "porthole");
    const g = PALETTES.chalk.ground;
    assert.deepEqual(checkArc(blurredPorthole(stage, g), stage.W, stage.H, stage, g), [], f);
    assert.equal(checkArc(paper(stage, g, 20), stage.W, stage.H, stage, g).length, 9, `${f}: a 20 px spill still fails`);
  }
});

test("checkWords: width over 0.70 W and low contrast on the paper each fail", () => {
  const stage = stageFor("16:9", "arc");
  const item = { kind: "text", text: "More here", x0: 400, x1: 1500, y0: 100, y1: 300, fg: "rgb(43, 41, 38)" };
  assert.deepEqual(checkWords([item], stage, PALETTES.chalk.ground), []);
  assert.match(checkWords([{ ...item, x0: 100 }], stage, PALETTES.chalk.ground)[0], /wide/);
  assert.match(checkWords([{ ...item, x0: 600, x1: 1000, fg: "rgb(230, 224, 210)" }], stage, PALETTES.chalk.ground)[0], /contrast/);
});

test("checkTextSafe: a text outside its section's safe area fails, naming the frame, the text and the side", () => {
  const lbs = { body: layoutBox("16:9", "full"), end: layoutBox("16:9", "line") };
  const sections = [{ name: "body", shotIdx: [0, 1] }, { name: "end", shotIdx: [2] }];
  const item = { kind: "text", text: "Tram 28", x0: 400, x1: 900, y0: 900, y1: 1000 };
  assert.deepEqual(checkTextSafe([{ t: 1, shot: 0, items: [item] }], lbs, { sections }), []);
  const e = checkTextSafe([{ t: 2, shot: 1, items: [{ ...item, y1: 1040 }] }, { t: 9, shot: 2, items: [{ ...item, x0: 40 }] }], lbs, { sections });
  assert.equal(e.length, 2);
  assert.match(e[0], /frame 60 \(2\.00 s\): "Tram 28" leaves the body section's safe area \(bottom by 14 px\)/);
  assert.match(e[1], /frame 270 .*"Tram 28" leaves the end section's safe area \(left by 56 px\)/);
});

test("checkTextSafe also judges a word title's glyph box (the letters cut out of the picture)", () => {
  const lbs = { title: layoutBox("16:9", "word") };
  const sections = [{ name: "title", shotIdx: [0] }];
  const glyph = { text: "RIVERSIDE RUNNERS", x0: 150, x1: 1770, y0: 200, y1: 800 };
  assert.deepEqual(checkTextSafe([{ t: 0.1, shot: 0, items: [], glyphs: [glyph] }], lbs, { sections }), []);
  const e = checkTextSafe([{ t: 0.1, shot: 0, items: [], glyphs: [{ ...glyph, x0: 20 }] }], lbs, { sections });
  assert.equal(e.length, 1);
  assert.match(e[0], /"RIVERSIDE RUNNERS" leaves the title section's safe area \(left by 76 px\)/);
});

test("checkTextSafe judges each line of a stacked knockout and the logo's plate (a probe box named logo-plate)", () => {
  const lbs = { title: layoutBox("9:16", "word"), end: layoutBox("9:16", "full") };
  const sections = [{ name: "title", shotIdx: [0] }, { name: "end", shotIdx: [1] }];
  const lines = [{ text: "48", x0: 340, x1: 740, y0: 280, y1: 560 }, { text: "in Lisbon", x0: 81, x1: 999, y0: 900, y1: 1140 }];
  assert.deepEqual(checkTextSafe([{ t: 0.1, shot: 0, items: [], glyphs: lines }], lbs, { sections }), []);
  const e = checkTextSafe([{ t: 0.1, shot: 0, items: [], glyphs: [lines[0], { ...lines[1], y1: 1300 }] }], lbs, { sections });
  assert.equal(e.length, 1);
  assert.match(e[0], /"in Lisbon" leaves the title section's safe area \(bottom by \d+ px\)/);
  const plate = { kind: "box", name: "logo-plate", x0: 400, x1: 680, y0: 250, y1: 400 };
  const p = checkTextSafe([{ t: 19, shot: 1, items: [plate] }], lbs, { sections });
  assert.equal(p.length, 1);
  assert.match(p[0], /the logo plate leaves the end section's safe area \(top by 19 px\)/);
  assert.deepEqual(checkTextSafe([{ t: 19, shot: 1, items: [{ ...plate, y0: 280 }] }], lbs, { sections }), []);
});

// 120 BPM at 30 fps: a beat every 15 frames, a bar (4 beats) every 60.
const beats120 = Array.from({ length: 24 }, (_, k) => k * 0.5);

test("an anchor starting 2 frames off a downbeat fails; within 1 frame passes", () => {
  const anchor = (startFrame) => ({ role: "anchor", text: "more to", startFrame, endFrame: startFrame + 60 });
  assert.deepEqual(checkTextTiming([anchor(60), anchor(121), anchor(179)], beats120, 30), []);
  const e = checkTextTiming([anchor(122)], beats120, 30);
  assert.equal(e.length, 1);
  assert.match(e[0], /frame 122 \(4\.07 s\): anchor "more to" starts 2 frames from the nearest downbeat \(frame 120\)/);
  // on a beat but not a downbeat
  assert.equal(checkTextTiming([anchor(75)], beats120, 30).length, 1);
  // the downbeats given win over the default grid: bars start on beat 1
  assert.deepEqual(checkTextTiming([anchor(75)], beats120, 30, { downbeats: [0.5], beatsPerBar: 4 }), []);
});

test("a caption on a 1-beat shot fails; on 2 beats it passes", () => {
  const caption = (startFrame, endFrame) => ({ role: "caption", text: "Alfama", startFrame, endFrame });
  assert.deepEqual(checkTextTiming([caption(60, 90)], beats120, 30), []);
  const e = checkTextTiming([caption(60, 75)], beats120, 30);
  assert.equal(e.length, 1);
  assert.match(e[0], /frame 60 \(2\.00 s\): caption "Alfama" sits on a shot of 1 beat \(frames 60-75\); captions need 2 or more/);
});

test("a forced tone of ink on a white sky (ratio < 3) fails; the decided tone passes", async () => {
  const pal = PALETTES.night; // light ink
  const sky = { rgba: new Uint8Array(400 * 300 * 4).fill(250), w: 400, h: 300 };
  const samples = await boxSamples({ picture: sky, placed: { x: 0, y: 0, scale: 1, w: 400, h: 300 }, box: { x: 100, y: 100, w: 200, h: 80 }, region: { x: 0, y: 0, w: 400, h: 300 } });
  const spans = [{ role: "anchor", shots: [{ shot: 0, samples }] }];
  const res = resolveTones({ spans, pal, nShots: 1 });
  const tones = res.tones.map((t) => ({ ...t, judged: true }));
  const ratioOf = (i, tone, dims, shot) => toneRatio({ shots: spans[i].shots.filter((x) => shot == null || x.shot === shot), tone, shotDims: dims, pal });
  const texts = [{ role: "anchor", text: "Lisbon", startFrame: 90, endFrame: 150 }];
  const rgb = (hex) => `rgb(${hex.match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16)).join(", ")})`;
  const page = (fill, plate, dim) => [{ t: 3, shot: 0, drawn: { dim: { opacity: dim, fill: dim ? rgb(pal.ground) : null }, texts: [{ i: 0, fill: rgb(fill), plate }] } }];
  const base = { texts, tones, shotDims: res.shotDims, pal, layer: "ground", ratioOf };
  assert.notEqual(tones[0].fill, "ink", "light ink on a white sky is never chosen as it is");
  assert.deepEqual(checkTextContrast({ ...base, probes: page(pal[tones[0].fill], tones[0].plate, res.shotDims[0]) }), []);
  // the page drew light ink with no dim or plate
  const e = checkTextContrast({ ...base, probes: page(pal.ink, false, 0) });
  assert.ok(e.some((m) => /frame 90 \(3\.00 s\): anchor "Lisbon" is drawn in rgb\(239, 230, 210\) but the contrast decision is/.test(m)), e.join("\n"));
  const low = e.find((m) => /as drawn reads at/.test(m));
  assert.ok(low && Number(/reads at ([\d.]+):1/.exec(low)[1]) < 3, e.join("\n"));
  if (res.shotDims[0] > 0) assert.ok(e.some((m) => /shot 0's picture is dimmed 0% but the contrast decision is/.test(m)), e.join("\n"));
  // the dim must be drawn in the near-neutral dim colour, not the raw palette colour
  if (res.shotDims[0] > 0) {
    const raw = checkTextContrast({ ...base, dimFill: dimColour(pal), probes: page(pal[tones[0].fill], tones[0].plate, res.shotDims[0]) });
    assert.ok(raw.some((m) => /dim is drawn in rgb\(.*\), not the dim colour #/.test(m)), raw.join("\n"));
  }
});

test("checkArc is not run on a full-layout film: the full-frame photo crosses the would-be line and passes", { skip: noFfmpeg, timeout: 60_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-full-arc-test-"));
  try {
    const mp4 = join(dir, "full.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30:duration=2", "-c:v", "libx264", "-pix_fmt", "yuv420p", mp4]);
    const shots = [{ i: 0, startFrame: 0, endFrame: 60, kind: "hold" }];
    const r = (layout) => ({
      mp4, cutFrames: [], plan: { shots }, probes: [], clipShots: [], texts: [], tones: [], shotDims: [0],
      sections: [{ name: "title", startFrame: 0, endFrame: 60, shotIdx: [0], layout }], layoutBoxes: { title: layoutBox("16:9", layout) },
    });
    const stage = stageFor("16:9", "arc");
    const run = (layout) => checkFilm({ r: r(layout), stage, groundHex: PALETTES.chalk.ground, beats: [0, 0.5, 1, 1.5, 2], format: "16:9" });
    assert.deepEqual(lineShots(r("full"), "16:9"), []);
    assert.deepEqual((await run("full")).filter((e) => e.check === "line"), []);
    // the same picture in a line section does cross the line, so the check would have failed it
    assert.equal(lineShots(r("line"), "16:9").length, 1);
    assert.ok((await run("line")).some((e) => e.check === "line"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A real editorial film of Lisbon photos: full body, word title, line end, captions, a flash run.
const LISBON = join(import.meta.dirname, "..", "..", "..", "docs", "reference", "beat-cut-photo-montage", "demo-01-photos");
test("a real editorial 16:9 film passes all checks", { skip: skip || (!existsSync(LISBON) && "Lisbon photos not found"), timeout: 400_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-real-checks-test-"));
  try {
    const files = ["01-tram-28.jpg", "04-alfama-portas-do-sol.jpg", "06-pastel-de-nata.jpg", "09-rua-augusta-arch.jpg", "03-tiled-belem.jpg", "07-belem-tower.jpg", "08-bridge-25-abril.jpg", "05-alfama-rooftops.jpg"];
    const captions = ["Tram 28", "Portas do Sol", "Pastéis de nata", "Rua Augusta", "Azulejos", "Belém", "25 de Abril", "Alfama"];
    writeFileSync(join(dir, "montage.json"), JSON.stringify({
      topic: "48 hours in Lisbon", style: "editorial", formats: ["16:9"], palette: "harbour", length: 14,
      words: ["There's", "more to", "Lisbon"], endLine: "Five days in May", shots: files.map((f, k) => ({ photo: join(LISBON, f), caption: captions[k] })),
    }));
    const r = spawnSync(process.execPath, [BUILD, join(dir, "montage.json")], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /checks: passed/);
    const q = JSON.parse(readFileSync(join(dir, "out", "quality-report.json"), "utf8"));
    assert.deepEqual(q.montageChecks, []);
    assert.match(readFileSync(join(dir, "out", "quality-report.md"), "utf8"), /text timing, text contrast, text safe area\)\nAll passed\./);
    const res = JSON.parse(readFileSync(join(dir, "out", "montage.resolved.json"), "utf8"));
    assert.equal(res.shotDims["16:9"].length, res.plan.shots.length, "one dim per shot is recorded");
    assert.ok(res.texts.some((t) => t.role === "caption"), "the film has captions to check");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("detectCuts finds hard cuts in a synthetic film", { skip: noFfmpeg, timeout: 60_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-cuts-test-"));
  try {
    const f = join(dir, "c.mp4");
    // 3 s of colour: red 0-1 s, green 1-2 s, blue 2-3 s -> cuts at frames 30 and 60.
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0xd02020:s=320x180:r=30:d=1", "-f", "lavfi", "-i", "color=c=0x20d020:s=320x180:r=30:d=1", "-f", "lavfi", "-i", "color=c=0x2020d0:s=320x180:r=30:d=1", "-filter_complex", "[0][1][2]concat=n=3:v=1[v]", "-map", "[v]", "-c:v", "libx264", "-pix_fmt", "yuv420p", f]);
    assert.deepEqual(await detectCuts(f), [30, 60]);
    // A cut 3 frames off its plan fails checkEncodedCuts.
    assert.equal(checkEncodedCuts(await detectCuts(f), [30, 63], 30).length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a rendered film passes every check", { skip, timeout: 240_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-checks-test-"));
  try {
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1600x1000", "-frames:v", "1", join(dir, "photo.png")]);
    const spec = {
      topic: "Checks test", formats: ["16:9"], frame: "arc", palette: "chalk", rhythm: "auto", fill: "library", sfx: "auto",
      length: 10, audio: { bed: "pulse" }, words: ["More", "here."], endLine: "Spring", shots: [{ photo: "photo.png" }, { motif: "moon" }],
    };
    const r = await render(spec, dir, { format: "16:9", out: join(dir, "out") });
    const stage = stageFor("16:9", "arc");
    const { bedBeats } = await import("../scripts/sound.mjs");
    const errs = await checkFilm({ r, stage, groundHex: PALETTES.chalk.ground, beats: bedBeats("pulse", 10).beats, format: "16:9" });
    assert.deepEqual(errs, []);
    // The encoded cuts are found: at least 80% of the non-flash planned cuts, and none unplanned.
    const detected = await detectCuts(r.mp4, regionBox(stage));
    const plain = r.plan.shots.slice(1).filter((s) => s.kind !== "flash").map((s) => s.startFrame);
    const found = plain.filter((f) => detected.some((d) => Math.abs(d - f) <= 1));
    assert.ok(found.length >= 0.8 * plain.length, `detected ${found.length} of ${plain.length} planned cuts`);
    assert.deepEqual(detected.filter((d) => !r.cutFrames.some((f) => Math.abs(f - d) <= 1)), []);
    // The endLine sits clear of the phrase, under it: ink gap at least 0.25 of the endLine size.
    const end = r.probes.at(-1).items;
    const phrase = end.find((i) => i.role === "headline"), endLine = end.find((i) => i.role === "body");
    assert.ok(endLine && phrase, "end shot probes the endLine and the phrase");
    assert.ok(endLine.y0 - phrase.y1 >= 0.25 * endLine.size, `gap ${endLine.y0 - phrase.y1} px vs ${0.25 * endLine.size}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the probe's ink box of a rendered phrase lies within its SVG bounding box", { skip, timeout: 60_000 }, async () => {
  const work = mkdtempSync(join(tmpdir(), "bcpm-ink-test-"));
  const page = await openStage(join(work, "chrome"), 1920, 1080);
  try {
    const pal = PALETTES.chalk;
    const lb = layoutBox("16:9", "line", "arc");
    const face = { family: STYLES.editorial.display.family, weight: 400, stretch: 100 };
    const caption = { family: "Inter Tight", weight: 500, stretch: 100 };
    const text = (t, f, size, y, role) => ({ role, text: t, section: "end", startFrame: 0, endFrame: 30, face: f, size, anchor: "middle", lines: [{ text: t, x: 960, y }], glyph: false, lint: role === "anchor" ? "headline" : "body" });
    await page.session.evaluate(`setup(${JSON.stringify({
      W: 1920, H: 1080, pal, faces: { anchor: face, caption }, style: { rise: 0 },
      sections: [{ name: "end", startFrame: 0, endFrame: 30, shotIdx: [0], layout: "line" }], layoutBoxes: { end: lb },
      shots: [{ i: 0, startFrame: 0, endFrame: 30, kind: "end" }], sources: [{ kind: "motif", id: "moon", seed: 1, edge: null, r: 0 }],
      texts: [text("Slow down", "anchor", 244, 480, "anchor"), text("Spring", "caption", 59, 580, "endLine")], tones: [{ fill: "ink", plate: false }, { fill: "ink", plate: false }], grain: false,
    })})`);
    await page.session.evaluate("frame(0)");
    const r = await page.session.evaluate(`(() => {
      const items = probe();
      const out = [];
      for (const t of document.querySelectorAll("#texts text")) {
        if (t.getAttribute("display") === "none") continue;
        const b = t.getBBox();
        out.push({ text: t.textContent, bbox: { x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height }, ink: items.find((i) => i.text === t.textContent) });
      }
      return out;
    })()`);
    assert.ok(r.length >= 1);
    for (const { text, bbox, ink } of r) {
      assert.ok(ink, `${text} probed`);
      assert.ok(ink.x0 >= bbox.x0 - 2 && ink.x1 <= bbox.x1 + 2 && ink.y0 >= bbox.y0 - 1 && ink.y1 <= bbox.y1 + 1, `${text}: ink ${JSON.stringify([ink.x0, ink.y0, ink.x1, ink.y1])} vs bbox ${JSON.stringify(bbox)}`);
      assert.ok(ink.x1 - ink.x0 > 0.6 * (bbox.x1 - bbox.x0), `${text}: ink width close to the glyph run (same font)`);
    }
  } finally {
    page.close();
    rmSync(work, { recursive: true, force: true });
  }
});

// The 16:9 porthole is the shortest: its endLine used to sit above the safe area, and the line check,
// sampling straight up where the circle slopes, failed on the encoder's colour blur around saturated motifs.
test("a 16:9 porthole film with an endLine and saturated motifs builds and passes every check (exit 0)", { skip, timeout: 300_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-porthole-test-"));
  try {
    writeFileSync(join(dir, "montage.json"), JSON.stringify({
      topic: "Porthole test", formats: ["16:9"], frame: "porthole", length: 10, rhythm: "steady",
      words: ["Moon", "talk"], endLine: "Friday 5 March 2027",
      shots: [{ motif: "moon" }, { motif: "sun" }, { motif: "sea" }, { motif: "globe" }, { motif: "hill" }, { motif: "moon" }],
    }));
    const r = spawnSync(process.execPath, [BUILD, join(dir, "montage.json")], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /checks: passed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The check reads what the page drew: a stage that ignores the per-shot dims is caught.
test("a page that ignores shotDims fails checkTextContrast; the real stage passes", { skip: skip || (!existsSync(LISBON) && "Lisbon photos not found"), timeout: 300_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-drawn-test-"));
  try {
    const files = ["05-alfama-rooftops.jpg", "01-tram-28.jpg", "06-pastel-de-nata.jpg", "09-rua-augusta-arch.jpg"];
    const spec = {
      topic: "Drawn test", style: "editorial", formats: ["16:9"], frame: "arc", palette: "harbour", rhythm: "auto", fill: "library", sfx: "auto",
      length: 10, audio: { bed: "pulse" }, words: ["There's", "more to", "Lisbon"], shots: files.map((f) => ({ photo: join(LISBON, f) })),
    };
    const ctx = await prepare(spec, dir, { work: dir, formats: ["16:9"] });
    assert.deepEqual(ctx.errors, []);
    const fr = ctx.frames["16:9"];
    assert.ok(fr.shotDims.some((d) => d > 0), "the film dims some shot");
    const contrast = { pal: ctx.pal, layer: darkerOf(ctx.pal), dimFill: dimColour(ctx.pal), ratioOf: toneMeter(ctx, "16:9") };
    const run = async (pageHook) => {
      const r = await render(spec, dir, { format: "16:9", out: join(dir, "out"), preview: true, prepared: ctx, pageHook });
      return checkTextContrast({ texts: r.texts, tones: r.tones, shotDims: r.shotDims, probes: r.probes, ...contrast });
    };
    assert.deepEqual(await run(null), []);
    const broken = `(() => { const f0 = window.frame; window.frame = async (f) => { await f0(f); for (const d of document.querySelectorAll("[data-dim]")) d.setAttribute("opacity", 0); }; })()`;
    const e = await run(broken);
    assert.ok(e.some((m) => /picture is dimmed 0% but the contrast decision is \d+%/.test(m)), e.join("\n"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("checkLogoContrast: the logo must be drawn from the decided file, with the decided plate, and read at 3:1", () => {
  const tone = { role: "logo", file: "brand/logo/primary-white.svg", colour: "#f3ebdd", plate: false, judged: true };
  const colours = { "file:///w.svg": "#f3ebdd", "file:///d.svg": "#3a2a1f" };
  // the meter: the light colour reads 5:1, the dark one 1.5:1, a plate makes anything 6:1
  const ratioOf = (colour, plate) => (plate ? 6 : colour === "#f3ebdd" ? 5 : 1.5);
  const logo = { tone, url: "file:///w.svg", colours, ratioOf };
  const probe = (drawn) => ({ t: 9, shot: 5, drawn: { dim: { opacity: 0, fill: null }, texts: [], logo: drawn } });
  assert.deepEqual(checkLogoContrast({ probes: [probe({ href: "file:///w.svg", plate: false })], logo }), []);
  const e = checkLogoContrast({ probes: [probe({ href: "file:///d.svg", plate: false })], logo });
  assert.equal(e.length, 2, e.join("\n"));
  assert.match(e[0], /frame 270 \(9\.00 s\): the logo is drawn from file:\/\/\/d\.svg but the contrast decision is brand\/logo\/primary-white\.svg/);
  assert.match(e[1], /the logo as drawn reads at 1\.50:1, under 3:1/);
  const p = checkLogoContrast({ probes: [probe({ href: "file:///w.svg", plate: true })], logo });
  assert.deepEqual(p.map((x) => /drawn on a plate but the contrast decision is no plate/.test(x)), [true]);
  assert.deepEqual(checkLogoContrast({ probes: [], logo }), ["the logo is decided for the end shot but no probe of it shows the logo"]);
  // over paper the logo is not judged
  assert.deepEqual(checkLogoContrast({ probes: [probe({ href: "file:///d.svg", plate: false })], logo: { ...logo, tone: { ...tone, judged: false } } }), []);
});
