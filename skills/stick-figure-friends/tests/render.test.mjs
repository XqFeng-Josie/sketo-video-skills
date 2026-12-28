// The command line and the in-page checks (needs Chrome and FFmpeg; skipped without them).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findChrome, launch, removeProfileSync } from "../scripts/chrome.mjs";

const here = dirname(fileURLToPath(import.meta.url)), CLI = join(here, "../scripts/build.mjs");
const chrome = findChrome(), ff = spawnSync("ffmpeg", ["-version"]).status === 0, skip = !chrome || !ff;
const run = (spec, files = {}) => {
  const d = mkdtempSync(join(tmpdir(), "pdf-cli-")); const f = join(d, "doodle.json");
  writeFileSync(f, typeof spec === "string" ? spec : JSON.stringify(spec));
  // each fixture photo: a plain colour with a ledge at 60% of the height (a darker band below it)
  for (const [n, c] of Object.entries(files)) spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=${c}:s=1200x1600,drawbox=y=960:w=1200:h=640:color=0x6a6460:t=fill`, "-frames:v", "1", join(d, n)]);
  const r = spawnSync("node", [CLI, f, "--out", join(d, "out"), "--preview"], { encoding: "utf8", timeout: 240000 });
  return { ...r, dir: d, done: () => rmSync(d, { recursive: true, force: true }) };
};
const ledge = [[0, 0.6], [1, 0.6]];

test("exit 1: unreadable JSON", { skip }, () => { const r = run("{ nope"); assert.equal(r.status, 1); r.done(); });
test("exit 1: spec problems listed", { skip }, () => { const r = run({ scenes: [{ photo: "none.jpg", template: "dance" }] }); assert.equal(r.status, 1); assert.ok(r.stderr.includes("none.jpg") && r.stderr.includes("stage"), r.stderr); r.done(); });
test("auto ink: a white line on a dark photo, dark ink on a bright one; both read", { skip }, () => {
  const r = run({ music: { mood: "none" }, mode: "story", friend: "rio", scenes: [{ photo: "w.jpg", template: "dance", stage: ledge, x: 0.5, words: "hello there" }, { photo: "k.jpg", template: "dance", stage: ledge, x: 0.5 }] }, { "w.jpg": "0xF4F1EA", "k.jpg": "0x23262B" });
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.ok(r.stdout.includes("ok   legibility"), r.stdout);
  const res = JSON.parse(spawnSync("cat", [join(r.dir, "out/doodle.resolved.json")], { encoding: "utf8" }).stdout);
  assert.equal(res.chosen[0].inks[0], "#2E2624"); assert.equal(res.chosen[1].inks[0], "#FFFDF8"); r.done();
});
test("exit 3: white ink forced on a white photo does not read (legibility)", { skip }, () => {
  const r = run({ music: { mood: "none" }, friend: "rio", scenes: [{ photo: "white.jpg", template: "dance", ink: "white", stage: ledge, x: 0.5 }] }, { "white.jpg": "white" });
  assert.equal(r.status, 3, r.stdout + r.stderr); assert.ok(r.stdout.includes("FAIL legibility"), r.stdout); r.done();
});
test("exit 1: a gag that doesn't fit the friend or the template is refused", { skip }, () => {
  const r = run({ music: { mood: "none" }, friend: "miso", scenes: [{ photo: "w.jpg", template: "dance", stage: ledge, gags: ["umbrella-flip"] }] }, { "w.jpg": "0x8A8F99" });
  assert.equal(r.status, 1, r.stdout + r.stderr); assert.ok(r.stderr.includes("umbrella"), r.stderr); r.done();
});
// every gag, every friend: arms clear of the body, planted feet that never slide, no pops
test("motion: every gag keeps every friend's arms clear, its feet planted and its motion smooth", { skip }, async () => {
  const profile = mkdtempSync(join(tmpdir(), "pdf-chrome-"));
  const br = await launch({ chrome, profile, width: 400, height: 400, scale: 1, url: pathToFileURL(join(here, "../assets/stage.html")).href });
  try {
    for (let i = 0; i < 50; i++) { if (await br.session.evaluate("typeof PDF !== 'undefined'")) break; await new Promise((r) => setTimeout(r, 100)); }
    const bad = [], gags = ["groove", "bits", "stroll", "double-take", "slip", "hat-chase", "umbrella-flip", "balloon-lift", "sneeze", "stretch-yawn", "trip-roll", "victory", "finale", "proud", "sit-miss", "sit-down", "swing", "dream", "dream-pop", "nod-off", "laugh", "fish-nibble", "star-catch", "fish-wait", "seat-bits", "bits:6", "bits:7", "seat-bits:6", "seat-bits:3"];
    const standing = new Set(["groove", "bits", "stroll", "double-take", "slip", "hat-chase", "umbrella-flip", "balloon-lift", "sneeze", "stretch-yawn", "trip-roll", "victory", "finale", "proud", "laugh", "bits:6", "bits:7"]);
    for (const kind of ["stick", "snowy", "rio", "poppy", "bun", "miso", "puddle"]) for (const g of gags.concat(["groove:28"])) {
      const wear = g === "balloon-lift" ? { hold: "balloon" } : g === "umbrella-flip" ? { hold: "umbrella" } : g === "hat-chase" && !["snowy", "rio"].includes(kind) ? { head: "santa" } : g.startsWith("fish") || g === "star-catch" ? { hold: "none" } : {};
      const [r] = await br.session.evaluate(`PDF.testGags(${JSON.stringify(kind)}, [${JSON.stringify(g)}], ${JSON.stringify(wear)})`);
      if (r.issues || r.slideMax > 1.2 || r.pops) bad.push(`${kind}/${g}: ${r.issues} arm issue(s) ${JSON.stringify(r.first)}, slide ${r.slideMax}, pops ${r.pops} ${JSON.stringify(r.firstPop)}`);
      if (standing.has(g.split(":")[0]) && r.sinks) bad.push(`${kind}/${g}: feet below the edge ${r.sinks} frame(s) ${JSON.stringify(r.firstSink)}`);
    }
    // the dance routine from every starting move, with a big friend (a skid shows more in pixels)
    for (const kind of ["stick", "snowy", "rio", "poppy", "bun", "miso", "puddle"]) for (let k = 0; k < 7; k++) {
      const [r] = await br.session.evaluate(`PDF.testGags(${JSON.stringify(kind)}, ["groove@${k}:32"], {}, 8)`);
      if (r.issues || r.slideMax > 1.2 || r.pops || r.sinks) bad.push(`${kind}/groove@${k} (big): ${r.issues} arm issue(s), slide ${r.slideMax} ${JSON.stringify(r.firstSlide)}, pops ${r.pops}, sinks ${r.sinks}`);
    }
    assert.deepEqual(bad, []);
  } finally { br.close(); removeProfileSync(br.proc, profile); }
});
// songs run at any tempo and their beats rarely land on a frame: a snap must still take more than one
test("motion: no gag jumps in one frame, from a slow song to a fast one", { skip }, async () => {
  const profile = mkdtempSync(join(tmpdir(), "pdf-chrome-"));
  const br = await launch({ chrome, profile, width: 400, height: 400, scale: 1, url: pathToFileURL(join(here, "../assets/stage.html")).href });
  try {
    for (let i = 0; i < 50; i++) { if (await br.session.evaluate("typeof PDF !== 'undefined'")) break; await new Promise((r) => setTimeout(r, 100)); }
    const gags = ["groove", "bits", "stroll", "double-take", "slip", "hat-chase", "umbrella-flip", "balloon-lift", "sneeze", "stretch-yawn", "trip-roll", "victory", "finale", "proud", "sit-miss", "sit-down", "swing", "dream", "dream-pop", "nod-off", "laugh", "fish-nibble", "star-catch", "fish-wait", "seat-bits", "bath-sneeze", "bath-nap"];
    const bad = [];
    for (const kind of ["stick", "rio", "poppy", "bun"]) for (const g of gags) for (const bpm of [70, 100, 120, 140, 160]) for (const off of [0, 0.011, 0.022]) {
      const wear = g === "balloon-lift" ? { hold: "balloon" } : g === "umbrella-flip" ? { hold: "umbrella" } : g === "hat-chase" && kind !== "rio" ? { head: "santa" } : g.startsWith("fish") || g === "star-catch" ? { hold: "none" } : {};
      const [r] = await br.session.evaluate(`PDF.testGags(${JSON.stringify(kind)}, [${JSON.stringify(g)}], ${JSON.stringify(wear)}, 4, ${60 / bpm}, ${off})`);
      if (r.pops || r.slideMax > 1.2 || r.issues) bad.push(`${kind}/${g} at ${bpm} bpm: pops ${r.pops} ${JSON.stringify(r.firstPop)}, slide ${r.slideMax}, arms ${r.issues}`);
    }
    assert.deepEqual(bad, []);
  } finally { br.close(); removeProfileSync(br.proc, profile); }
});
test("rig check: an arm lying along the body is caught", { skip }, async () => {
  const profile = mkdtempSync(join(tmpdir(), "pdf-chrome-"));
  const br = await launch({ chrome, profile, width: 400, height: 400, scale: 1, url: pathToFileURL(join(here, "../assets/stage.html")).href });
  try {
    for (let i = 0; i < 50; i++) { if (await br.session.evaluate("typeof PDF !== 'undefined'")) break; await new Promise((r) => setTimeout(r, 100)); }
    for (const kind of ["snowy", "rio", "poppy"]) { const n = await br.session.evaluate(`PDF.testArmsDown(${JSON.stringify(kind)})`); assert.ok(n > 0, kind); }
  } finally { br.close(); removeProfileSync(br.proc, profile); }
});
test("exit 3: a friend standing in mid-air, or on a soft horizon (stage)", { skip }, () => {
  const d0 = run({ music: { mood: "none" }, scenes: [{ photo: "flat.jpg", template: "dance", stage: [[0, 0.3], [1, 0.3]] }] }, { "flat.jpg": "0xDDD8CC" });
  assert.equal(d0.status, 3, d0.stdout + d0.stderr); assert.ok(d0.stdout.includes("FAIL stage"), d0.stdout); d0.done();
  // a soft sea horizon: grey sky blurring into blue sea
  const d = mkdtempSync(join(tmpdir(), "pdf-cli-")); const f = join(d, "doodle.json");
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0xC9CFD3:s=1200x1600,drawbox=y=640:w=1200:h=960:color=0x3E5F78:t=fill,gblur=sigma=14", "-frames:v", "1", join(d, "sea.jpg")]);
  writeFileSync(f, JSON.stringify({ music: { mood: "none" }, scenes: [{ photo: "sea.jpg", template: "dance", stage: [[0, 0.4], [1, 0.4]] }] }));
  const r = spawnSync("node", [CLI, f, "--out", join(d, "out"), "--preview"], { encoding: "utf8", timeout: 240000 });
  assert.equal(r.status, 3, r.stdout + r.stderr); assert.ok(r.stdout.includes("soft horizon"), r.stdout);
  writeFileSync(f, JSON.stringify({ music: { mood: "none" }, scenes: [{ photo: "sea.jpg", template: "fishing", stage: [[0, 0.4], [1, 0.4]] }] }));
  const r2 = spawnSync("node", [CLI, f, "--out", join(d, "out"), "--preview"], { encoding: "utf8", timeout: 240000 });
  assert.equal(r2.status, 3, r2.stdout + r2.stderr); assert.ok(r2.stdout.includes("soft horizon"), r2.stdout); // fishing hovering over the sea is refused too
  rmSync(d, { recursive: true, force: true });
});
// two friends bump, land on their bottoms on the ledge, laugh and high-five: feet never sink below the edge
test("bump: both friends stay on top of the ledge (a fixture with the old hanging sit fails)", { skip }, async () => {
  const profile = mkdtempSync(join(tmpdir(), "pdf-chrome-"));
  const br = await launch({ chrome, profile, width: 400, height: 400, scale: 1, url: pathToFileURL(join(here, "../assets/stage.html")).href });
  try {
    for (let i = 0; i < 50; i++) { if (await br.session.evaluate("typeof PDF !== 'undefined'")) break; await new Promise((r) => setTimeout(r, 100)); }
    for (const [a, b] of [["poppy", "rio"], ["stick", "stick"], ["snowy", "bun"], ["puddle", "miso"]]) {
      const r = await br.session.evaluate(`PDF.testBump(${JSON.stringify(a)}, ${JSON.stringify(b)})`);
      assert.equal(r.sinks, 0, `${a}+${b} ${JSON.stringify(r.firstSink)}`); assert.equal(r.issues, 0, `${a}+${b} ${JSON.stringify(r.first)}`); assert.equal(r.pops, 0, `${a}+${b} ${JSON.stringify(r.firstPop)}`);
    }
    // the fixture: the old bump sat on the edge with the legs hanging down in front of the wall
    const sunk = await br.session.evaluate(`(() => { const M = window.MOTION; const save = M.G.bump; M.G.bump = (A, B) => { const r = save(A, B); return r.map((c, i) => { const X = i ? B : A; const at = c.at.bind(c); c.at = (b) => { const o = at(b); if (b > 4 && b < 6.5) o.pose = X.S.sit(0, { fx: o.pose.fx, dx: o.pose.dx }); return o; }; return c; }); }; const r = PDF.testBump("poppy", "rio"); M.G.bump = save; return r.sinks; })()`);
    assert.ok(sunk > 0, "the hanging-legs sit is caught");
  } finally { br.close(); removeProfileSync(br.proc, profile); }
});
// faces stay on the head: eyes, cheeks and mouth inside the outline; a duck's bill rooted in the outline on
// the facing side, between the eyes and the chin, never over an eye; for every friend, look, expression and eye size
test("faces: features on the head, the bill attached on the facing side (a fixture with the old bill fails)", { skip }, async () => {
  const profile = mkdtempSync(join(tmpdir(), "pdf-chrome-"));
  const br = await launch({ chrome, profile, width: 400, height: 400, scale: 1, url: pathToFileURL(join(here, "../assets/stage.html")).href });
  try {
    for (let i = 0; i < 50; i++) { if (await br.session.evaluate("typeof PDF !== 'undefined'")) break; await new Promise((r) => setTimeout(r, 100)); }
    const bad = await br.session.evaluate(`(() => { const C = window.CAST, out = [];
      const inPoly = (q, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > q[1]) !== (yj > q[1]) && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
      for (const key of Object.keys(C.CAST)) for (const look of [-1.6, -1, -0.4, 0, 0.35, 0.8, 1.6]) for (const lookY of [-1, 0, 1]) for (const eye of [1, 1.6, 2.1]) for (const face of ["smile", "grin", "laugh", "wink", "oh", "shock", "sneeze", "yawn", "flat", "smug", "worried", "sleep", "closed", "squint"]) {
        const P = { look, lookY, eye, face }, G = C.faceGeom(C.CAST[key], P), poly = G.poly, tag = key + " " + JSON.stringify(P);
        for (const e of G.eyes) for (const q of [[e.x - e.r, e.y], [e.x + e.r, e.y], [e.x, e.y - e.ry], [e.x, e.y + e.ry]]) if (!inPoly(q, poly)) { out.push(tag + ": an eye leaves the head"); break; }
        for (const c of G.cheeks) for (const q of [[c.x - c.rx, c.y], [c.x + c.rx, c.y]]) if (!inPoly(q, poly)) { out.push(tag + ": a cheek leaves the head"); break; }
        if (G.mouth && !(inPoly([G.mouth.x - G.mouth.w, G.mouth.y], poly) && inPoly([G.mouth.x + G.mouth.w, G.mouth.y], poly))) out.push(tag + ": the mouth leaves the head");
        if (C.CAST[key].K.face && C.CAST[key].K.face.bill) { const all = G.bill.upper.concat(G.bill.lower), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
          if (!inPoly(G.bill.upper[0], poly) || !inPoly(G.bill.lower[4], poly)) out.push(tag + ": the bill is not rooted in the head");
          if (Math.max(...xs) < C.edgeX(poly, G.ey0 + 3.4) + 4) out.push(tag + ": the bill doesn't stick out on the facing side");
          if (Math.min(...ys) < G.ey0 - 0.5 || Math.max(...ys) > G.ey0 + 9) out.push(tag + ": the bill is not between the eyes and the chin");
          for (const e of G.eyes) { const pts = [[e.x, e.y], [e.x - e.r, e.y], [e.x + e.r, e.y], [e.x, e.y - e.ry], [e.x, e.y + e.ry], [e.x + e.r * 0.7, e.y + e.ry * 0.7]];
            if (pts.some((q) => inPoly(q, G.bill.upper) || inPoly(q, G.bill.lower)) || all.some(([x, y]) => ((x - e.x) / (e.r + 0.6)) ** 2 + ((y - e.y) / (e.ry + 0.6)) ** 2 < 1)) out.push(tag + ": the bill overlaps an eye"); } } }
      return [...new Set(out)].slice(0, 20); })()`);
    assert.deepEqual(bad, []);
    // the fixture: the old bill, drawn inside the face and sliding with the look, fails
    const old = await br.session.evaluate(`(() => { const C = window.CAST, poly = C.headPoly(C.CAST.puddle); const look = 0; const bill = [[look + 5, 2.2], [look + 10.4, 1.6], [look + 12.2, 3.6], [look + 10, 5.6], [look + 5, 5.4]];
      return Math.max(...bill.map((p) => p[0])) < C.edgeX(poly, 3.8) + 4; })()`);
    assert.equal(old, true, "the old bill did not stick out of the head");
  } finally { br.close(); removeProfileSync(br.proc, profile); }
});
// the words start cleanly: only whole words ever show, never a lone letter or a tiny glyph
test("words: written on a word at a time, never a lone letter (a fixture with letter-by-letter fails)", { skip }, async () => {
  const profile = mkdtempSync(join(tmpdir(), "pdf-chrome-"));
  const br = await launch({ chrome, profile, width: 400, height: 400, scale: 1, url: pathToFileURL(join(here, "../assets/stage.html")).href });
  try {
    for (let i = 0; i < 50; i++) { if (await br.session.evaluate("typeof PDF !== 'undefined'")) break; await new Promise((r) => setTimeout(r, 100)); }
    const check = `(lines, fn) => { const bad = []; for (let k = 0; k <= 400; k++) { const r = k / 400, u = fn(lines, r);
      lines.forEach((line, li) => { const ch = [...line]; let w = []; const flush = () => { if (!w.length) return; const vis = w.map((ci) => u[li][ci].alpha > 0); if (vis.some(Boolean) && !vis.every(Boolean)) bad.push(r + ": part of a word"); w = []; };
        ch.forEach((c, ci) => { if (/\\s/.test(c) || /[\\u3000-\\u9fff]/.test(c)) { flush(); if (/[\\u3000-\\u9fff]/.test(c)) { w = [ci]; flush(); } } else w.push(ci); if (u[li][ci].alpha > 0 && u[li][ci].scale < 0.69) bad.push(r + ": a tiny glyph"); }); flush(); }); }
      return [...new Set(bad)].length; }`;
    const now = await br.session.evaluate(`(${check})(["hold onto your hat!"], PDF.revealUnits) + (${check})(["oops, sorry!", "high five!"], PDF.revealUnits) + (${check})(["gone fishing", "caught a star"], PDF.revealUnits) + (${check})(["今天风有点大"], PDF.revealUnits)`);
    assert.equal(now, 0);
    const old = await br.session.evaluate(`(${check})(["hold onto your hat!"], (lines, r) => { const total = lines.reduce((a, l) => a + [...l].length, 0); let idx = 0; return lines.map((l) => [...l].map(() => { const shown = r * total - idx++; const k = Math.max(0, Math.min(1, shown / 1.5)); return { alpha: shown > 0 ? 1 : 0, scale: k }; })); })`);
    assert.ok(old > 0, "letter by letter is caught");
  } finally { br.close(); removeProfileSync(br.proc, profile); }
});
// a dance split by a gag carries on with the next move of its routine instead of starting it over
test("dance: the routine carries on after a gag (a second stretch doesn't repeat the first move)", { skip }, async () => {
  const profile = mkdtempSync(join(tmpdir(), "pdf-chrome-"));
  const br = await launch({ chrome, profile, width: 400, height: 400, scale: 1, url: pathToFileURL(join(here, "../assets/stage.html")).href });
  try {
    for (let i = 0; i < 50; i++) { if (await br.session.evaluate("typeof PDF !== 'undefined'")) break; await new Promise((r) => setTimeout(r, 100)); }
    const same = await br.session.evaluate(`(() => { const C = window.CAST, M = window.MOTION, wr = C.resolveWear("stick", {}), A = { i: 0, key: "stick", wear: wr, S: M.Poser("stick", wr), U: 4, x: 540, dir: 1 };
      const a = M.G.groove(A, 8), b = M.G.groove(A, 8); return JSON.stringify(a.keys[0][1]) === JSON.stringify(b.keys[0][1]); })()`);
    assert.equal(same, false);
  } finally { br.close(); removeProfileSync(br.proc, profile); }
});
// the paper fill: on a vivid mid-tone (a green hedge, as dark as the old luminance rule filled) white lines stay hollow; on a dark, dull photo (coffee,
// shadow) the head and body get the fill so the friend doesn't read as a dark face, and it still reads
test("fill: white lines on a mid-green texture stay hollow; a dark dull photo gets the paper fill", { skip }, () => {
  const d = mkdtempSync(join(tmpdir(), "pdf-cli-")), f = join(d, "doodle.json");
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x386A20:s=1200x1600,noise=alls=40:allf=u,drawbox=y=960:w=1200:h=640:color=0x6a6460:t=fill", "-frames:v", "1", join(d, "green.jpg")]);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x2A221C:s=1200x1600,noise=alls=20:allf=u,drawbox=y=960:w=1200:h=640:color=0x8a8078:t=fill", "-frames:v", "1", join(d, "coffee.jpg")]);
  const go = (photo, friend) => { writeFileSync(f, JSON.stringify({ music: { mood: "none" }, friend, scenes: [{ photo, template: "dance", stage: [[0, 0.6], [1, 0.6]], x: 0.5 }] }));
    const r = spawnSync("node", [CLI, f, "--out", join(d, "out"), "--preview"], { encoding: "utf8", timeout: 240000 }); return { r, res: JSON.parse(spawnSync("cat", [join(d, "out/doodle.resolved.json")], { encoding: "utf8" }).stdout) }; };
  const g = go("green.jpg", "stick"); assert.equal(g.r.status, 0, g.r.stdout + g.r.stderr); assert.equal(g.res.chosen[0].fills[0], "none");
  const c = go("coffee.jpg", "bun"); assert.equal(c.r.status, 0, c.r.stdout + c.r.stderr); assert.equal(c.res.chosen[0].fills[0], "paper"); assert.ok(c.r.stdout.includes("ok   legibility"), c.r.stdout);
  rmSync(d, { recursive: true, force: true });
});
// a closed body over a mid-dark photo reads as a grey body: it gets the fill (a stick figure's lines never do);
// and one friend keeps one look all film long: filled in one scene, filled in every scene
test("fill: a pear body over mid-grey is filled, a stick figure is not; a friend filled in one scene is filled in all", { skip }, () => {
  const d = mkdtempSync(join(tmpdir(), "pdf-cli-")), f = join(d, "doodle.json");
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x6E6E6E:s=1200x1600,drawbox=y=960:w=1200:h=640:color=0x2a2826:t=fill", "-frames:v", "1", join(d, "grey.jpg")]);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x2A221C:s=1200x1600,noise=alls=20:allf=u,drawbox=y=960:w=1200:h=640:color=0x8a8078:t=fill", "-frames:v", "1", join(d, "coffee.jpg")]);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x5E93C9:s=1200x1600,drawbox=y=960:w=1200:h=640:color=0x6a5040:t=fill", "-frames:v", "1", join(d, "sky.jpg")]);
  const go = (scenes, friend) => { writeFileSync(f, JSON.stringify({ music: { mood: "none" }, mode: scenes.length > 1 ? "story" : undefined, friend, scenes: scenes.map((photo) => ({ photo, template: "dance", stage: [[0, 0.6], [1, 0.6]], x: 0.5, ink: "white" })) }));
    const r = spawnSync("node", [CLI, f, "--out", join(d, "out"), "--preview"], { encoding: "utf8", timeout: 240000 }); return { r, res: JSON.parse(spawnSync("cat", [join(d, "out/doodle.resolved.json")], { encoding: "utf8" }).stdout) }; };
  const b = go(["grey.jpg"], "bun"); assert.equal(b.res.chosen[0].fills[0], "paper", b.r.stdout);
  const s = go(["grey.jpg"], "stick"); assert.equal(s.res.chosen[0].fills[0], "none", s.r.stdout);
  const sky = go(["sky.jpg"], "snowy"); assert.equal(sky.res.chosen[0].fills[0], "none", sky.r.stdout); // on its own the sky scene stays hollow
  const two = go(["coffee.jpg", "sky.jpg"], "snowy"); assert.deepEqual(two.res.chosen.map((c) => c.fills[0]), ["paper", "paper"], two.r.stdout);
  rmSync(d, { recursive: true, force: true });
});
// words put at the top (not at an exact spot) over a leafy band move to the calm band nearby; over clean sky they stay
test("words: a caption over a leafy band moves to calm sky; a caption over clean sky stays", { skip }, () => {
  const d = mkdtempSync(join(tmpdir(), "pdf-cli-")), f = join(d, "doodle.json");
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x8FB4D8:s=1200x1600,drawbox=y=960:w=1200:h=640:color=0x6a6460:t=fill", "-frames:v", "1", join(d, "sky.png")]);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-i", join(d, "sky.png"), "-f", "lavfi", "-i", "color=c=0xC07020:s=150x70,geq=r='if(lt(random(1),0.5),230,90)':g='if(lt(random(1),0.5),140,50)':b='if(lt(random(1),0.5),30,20)',scale=1200:560:flags=neighbor", "-filter_complex", "[0][1]overlay=0:0", "-frames:v", "1", join(d, "leaves.png")]);
  const go = (photo) => { writeFileSync(f, JSON.stringify({ music: { mood: "none" }, friend: "stick", scenes: [{ photo, template: "dance", stage: [[0, 0.6], [1, 0.6]], x: 0.75, words: ["windy day"], wordsAt: "top" }] }));
    const r = spawnSync("node", [CLI, f, "--out", join(d, "out"), "--preview"], { encoding: "utf8", timeout: 240000 }); return { r, res: JSON.parse(spawnSync("cat", [join(d, "out/doodle.resolved.json")], { encoding: "utf8" }).stdout) }; };
  const sky = go("sky.png"); assert.ok(!sky.r.stdout.includes("words sat on busy detail"), sky.r.stdout); assert.ok(sky.r.stdout.includes("ok   words-calm"), sky.r.stdout);
  const lv = go("leaves.png"); assert.ok(lv.r.stdout.includes("words sat on busy detail"), lv.r.stdout); assert.ok(lv.r.stdout.includes("ok   words-calm"), lv.r.stdout);
  assert.ok(lv.res.spec && true); assert.ok(lv.res.wordsClutter[0] <= 0.12, JSON.stringify(lv.res.wordsClutter));
  rmSync(d, { recursive: true, force: true });
});
// a daydream near the right edge, facing it: the thought cloud goes to the other side of the head and stays in the frame
test("props: a thought cloud near the frame's edge stays inside it", { skip }, () => {
  const d = mkdtempSync(join(tmpdir(), "pdf-cli-")), f = join(d, "doodle.json");
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x8FB4D8:s=1200x1600,drawbox=y=960:w=1200:h=640:color=0x6a6460:t=fill", "-frames:v", "1", join(d, "sky.png")]);
  for (const [x, facing] of [[0.9, 1], [0.12, -1]]) {
    writeFileSync(f, JSON.stringify({ music: { mood: "none" }, friend: "bun", scenes: [{ photo: "sky.png", template: "daydream", stage: [[0, 0.6], [1, 0.6]], x, facing }] }));
    const r = spawnSync("node", [CLI, f, "--out", join(d, "out"), "--preview"], { encoding: "utf8", timeout: 240000 });
    assert.ok(!r.stdout.includes("cut off by the frame"), r.stdout); assert.ok(/(ok|warn) +props/.test(r.stdout), r.stdout);
  }
  rmSync(d, { recursive: true, force: true });
});
