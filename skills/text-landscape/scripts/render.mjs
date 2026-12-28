#!/usr/bin/env node
// text-landscape: landscape.json -> a film (MP4 with the music and foley), a poster (PNG and JPG), a contact
// sheet, the resolved spec and a quality report.
//   node scripts/render.mjs landscape.json [--out DIR] [--preview]
// Exit codes: 0 ok, 1 the spec has problems (all listed), 2 a tool is missing, 3 a quality check failed.
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, statSync, copyFileSync } from "node:fs";
import { join, resolve, dirname, basename } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { check } from "./spec.mjs";
import { openStage, FACES, missingHan } from "./stage.mjs";
import { Terrain, polyOf } from "./terrain.mjs";
import { Director, sample } from "./story.mjs";
import { glyphPoses } from "./physics.mjs";
import { analyseMusic, bedMusic, clock as makeClock } from "./music.mjs";
import { mix, writeMix, level, measure, decodeWindow } from "./sound.mjs";
import * as C from "./checks.mjs";
import { fitArms, geometry } from "./rig.mjs";

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const preview = args.includes("--preview");
const die = (code, msg) => { console.error(msg); process.exit(code); };
if (!args[0] || args[0].startsWith("--")) die(1, "usage: node scripts/render.mjs landscape.json [--out DIR] [--preview]");
if (+process.versions.node.split(".")[0] < 22) die(2, `Node.js 22 or newer is needed (this is ${process.version}).`);
for (const t of ["ffmpeg", "ffprobe"]) if (spawnSync(t, ["-version"]).status !== 0) die(2, `${t} wasn't found. Install FFmpeg (macOS: brew install ffmpeg; Windows: winget install ffmpeg).`);

const specFile = resolve(args[0]); let raw;
try { raw = JSON.parse(readFileSync(specFile, "utf8")); } catch (e) { die(1, `${args[0]}: ${e.message}`); }
const { errors, spec, look, picked } = check(raw, dirname(specFile));
if (errors.length) die(1, `landscape.json has problems:\n${errors.map((e) => `- ${e}`).join("\n")}`);
const out = resolve(opt("out", join(dirname(specFile), "landscape-out"))); mkdirSync(out, { recursive: true });
const zh = spec.lang === "zh";
if (zh) { const miss = missingHan(spec.text + spec.keep + (spec.key || "") + (spec.credit || "")); if (miss.length) die(1, `landscape.json has problems:\n- the bundled Chinese face has no ${miss.slice(0, 12).join(" ")}; rephrase with common characters`); }
const tpl = await import(`./templates/${spec.template}.mjs`);
const FPS = 24, [W, H] = spec.size, fmt = spec.format.replace(":", "x"), base = `${spec.name}-${fmt}`;
const log = (...a) => console.log(...a);
const t0 = Date.now();

// ---- music: the user's track, or the composed bed
let music = spec.music ? analyseMusic(spec.music.file) : bedMusic();
if (music.error) die(1, `landscape.json has problems:\n- music: ${music.error}; leave music out to use the composed bed`);
const clk = makeClock(music, { start: spec.music?.start });

// ---- set the type: the largest size at which the text fills the landform once
const allText = [spec.text, spec.keep, spec.key, spec.credit].filter(Boolean).join("") + "-";
let stage;
try { stage = await openStage({ W, H, text: allText }); } catch (e) { die(e.code || 2, e.message); }
const face = FACES[zh ? "song" : look.face];
const sample0 = [...new Set(allText)].join("");
const fontsFor = (size, extra = {}) => { const f = { body: { family: face.family, size, weight: face.weight || 400 }, credit: { family: face.family, size: zh ? 26 : 22, weight: face.weight || 400 } }; for (const [k, v] of Object.entries(extra)) f[k] = { family: face.family, size: v, weight: face.weight || 400 }; return f; };
const measureAt = async (text, font, size) => (await stage.measure([{ text, font: font || "body", size }], fontsFor(size, font && font !== "body" ? { [font]: size } : {}), sample0))[0];
const leadOf = (s, v = {}) => Math.round(s * (v.leading ?? tpl.leading?.(spec) ?? (zh ? 1.5 : 1.27)));
// the credit sits small at the top left, or (when the template says so) just above where its text begins
const caps = (size, lay) => { if (!spec.credit) return []; const at = tpl.creditAt?.(lay, { W, H }) ?? {}; return [{ text: zh ? spec.credit : spec.credit.toUpperCase(), font: "credit", size: zh ? 26 : 22, x: at.x ?? Math.round(W * 0.075), y: at.y ?? Math.round(H * (H / W > 1.5 ? 0.06 : 0.065)), align: at.align ?? "left", tracking: zh ? 0.3 : 0.18, tone: "soft" }]; };
const blocksFor = (lay) => lay.blocks.map((b) => ({ script: b.vertical ? "han" : "latin", font: "body", hyphenate: !zh, ...b }));
async function layoutAt(size, variant) {
  const lay = await tpl.layout({ W, H, size, lead: leadOf(size, variant), spec, zh, variant, measure: (t, f, s) => measureAt(t, f, s ?? size), stage });
  if (lay.error) return { lay, rep: { overflow: true }, error: lay.error };
  const r = await stage.setup({ W, H, scale: 1, layoutOnly: true, fonts: fontsFor(size, lay.fonts), blocks: blocksFor(lay), sample: sample0, palette: look });
  return { lay, rep: r.report };
}
// for each variant of the landform (e.g. a narrower column), the largest size at which the text fits; the first
// variant whose text fills the page (no empty rows left at the bottom) wins
const [smin, smax] = tpl.sizeRange({ W, H, zh, spec });
let size = null, lay = null, rep = null, lastErr = null, pick = null;
for (const variant of tpl.variants?.({ W, H, zh, spec }) ?? [{}]) {
  const fitsAt = async (s) => { const r = await layoutAt(s, variant); if (r.error) lastErr = r.error; return !r.rep.overflow && !r.error ? r : null; };
  let lo = smin, hi = smax, best = await fitsAt(lo), bs = lo;
  if (!best) continue;
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2), r = await fitsAt(mid); if (r) { lo = mid; best = r; bs = mid; } else hi = mid; }
  { const r = await fitsAt(hi); if (r) { best = r; bs = hi; } }
  const empty = tpl.emptyOf?.(best.rep, best.lay) ?? best.rep.lines.filter((l) => l.empty).length;
  if (!pick || empty < pick.empty) pick = { size: bs, lay: best.lay, rep: best.rep, empty, variant };
  lastErr = null;
  if (empty <= (tpl.emptyOk ?? 1)) break;
}
if (!pick) { stage.close(); die(1, `landscape.json has problems:\n- ${lastErr || `the text is too long to set as ${spec.template} at a readable size in ${spec.format}; shorten it or use another template`}`); }
({ size, lay, rep } = pick);
if (pick.empty > (tpl.emptyMax ?? 2)) { stage.close(); die(1, `landscape.json has problems:\n- the text is too short to fill a ${spec.format} page as ${spec.template} (${pick.empty} rows would stay empty at the bottom): give more of the text, or use ${spec.format === "9:16" ? "4:5 or 1:1" : "1:1"}`); }
const lead = leadOf(size, pick.variant);
const SC = 3;
// set, build the world and prepare the story; a template can ask for another layout (Bridge: the simulated
// topple did not land across the gap) a bounded number of times, then the render stops with exit 1
let res, glyphs, movers, mv, friendH, U, ls, ctx, T, D;
for (let attempt = 0; ; attempt++) {
  res = await stage.setup({ W, H, scale: SC, seed: spec.seed, palette: look, shadow: look.shadow, fonts: fontsFor(size, lay.fonts), blocks: blocksFor(lay), captions: caps(size, lay), sample: sample0 });
  glyphs = res.glyphs;
  movers = tpl.movers(glyphs); mv = new Set(movers);
  await stage.bake({ OW: W, OH: H, movers });
    friendH = tpl.friendSize?.({ size, lead, W, H, lay }) ?? lead * 2.6;
  U = friendH / 95; ls = Math.max(0.55, Math.min(2.4, friendH / 260));
  ctx = { W, H, size, lead, spec, look, glyphs, report: res.report, captions: res.captions, movers, U, ls, events: [], impacts: [], FPS, beatAt: clk.beatAt, timeOfBeat: clk.timeOfBeat, bpm: clk.bpm, Z: Math.min(3.15, (0.23 * H) / friendH) };
  T = { meta: lay.meta, acts: tpl.acts, inkPath: tpl.inkPath, revealCam: tpl.revealCam, sagAt: tpl.sagAt };
  Object.assign(T, tpl.places(ctx, lay.meta)); T.P = T;
  ctx.terrain = new Terrain(glyphs.map((g, i) => (mv.has(i) ? null : polyOf(g))).filter(Boolean), 16, Math.max(9, U * (tpl.sole?.(spec) ?? 6.5)));
  // the page measures a friend's drawn ink against the letters (choosing seats and spots by pixels), the pose
  // fitted exactly as the film will draw it (elbows and knees the rig flips to keep limbs clear of the body)
  ctx.probe = (fr, ex) => stage.ev(`TL.probe(${JSON.stringify({ ...fr, pose: fitArms(spec.friend, fr.pose), kind: spec.friend, U, ls, medium: look.friend.medium, media: look.friend.media })}, ${JSON.stringify(ex)})`);
  D = new Director(ctx, T);
  await tpl.prepare?.(D, ctx);
  if (!T.bridgeTry) break;
  log(`${spec.name}: topple try ${attempt + 1}: ${T.bridgeTry.ok ? "landed" : "missed"} (${T.bridgeTry.note})`);
  if (T.bridgeTry.ok) { T.bridgeInfo = { ok: true, tries: attempt + 1, note: T.bridgeTry.note }; break; }
  let next = null;
  for (let a = attempt + 1; a < (tpl.maxTries ?? 6) && !next; a++) { const r = await layoutAt(size, { ...pick.variant, try: a }); if (!r.error && !r.rep.overflow) next = { r, a }; else attempt = a; }
  if (!next) { stage.close(); die(1, `landscape.json has problems:\n- the kept sentence would not land across the gap as a bridge after ${attempt + 1} tries (${T.bridgeTry.note}); use a shorter kept sentence or a longer text, or another format`); }
  lay = next.r.lay; attempt = next.a - 1;
}
log(`${spec.name}: ${spec.template}, ${glyphs.length} letters at ${size} px (${spec.format}, ${spec.look}, ${spec.friend})`);
await D.run(tpl.story.map(([ph, act, a]) => (spec.ink === "none" && act === "inkWalk" ? [ph, "walkTo", a] : [ph, act, a])).filter(([, act]) => spec.ink !== "none" || act !== "ink"));
const endBeat = D.end ?? D.b + 4;
const frames = sample(D, { endBeat });
const dur = frames.length / FPS;
if (!music.composed && clk.srcOfBeat(endBeat) > music.duration + 0.05) { stage.close(); die(1, `landscape.json has problems:\n- music: the film needs ${(clk.srcOfBeat(endBeat) - clk.m0).toFixed(1)} s of the track from ${clk.m0.toFixed(1)} s, but it ends at ${music.duration.toFixed(1)} s; set music.start earlier or use a longer track`); }
log(`${spec.name}: ${frames.length} frames (${dur.toFixed(2)} s), story beats -1..${endBeat.toFixed(1)} at ${clk.bpm.toFixed(0)} BPM`);

// ---- the world reacts: friend landings and physical hits jolt the letters near them; strong ones pop a letter
const landings = [];
for (let f = 1; f < frames.length; f++) { const a = frames[f - 1].friend, b = frames[f].friend; if (a.air && !b.air) { landings.push({ f, t: f / FPS, b: frames[f].bF }); ctx.impacts.push({ t: f / FPS, x: b.root[0], y: b.root[1] + size * 0.35, e: 0.45, crumbs: 5, r: size * 2.2 }); } }
const keepSet = new Set(glyphs.map((g, i) => (g.keep ? i : -1)).filter((i) => i >= 0));
const imp = ctx.impacts.map((m, n) => {
  const r = m.r ?? size * 3.2, near = [];
  glyphs.forEach((g, i) => { if (mv.has(i)) return; const d = Math.hypot(g.x - m.x, g.y - m.y); if (d < r) near.push([i, d]); });
  near.sort((a, b) => a[1] - b[1]);
  // a letter that pops never flies into the friend (nor jolts under it): letters near the friend stay put
  const fAt = frames[Math.min(frames.length - 1, Math.round(m.t * FPS))].friend.root, nearFriend = (i) => Math.hypot(glyphs[i].x - fAt[0], glyphs[i].y - (fAt[1] - friendH * 0.4)) < friendH * 1.6;
  // (nor into the friend's ink mark under the kept line)
  const nearInk = (i) => !!D.inkMark && D.inkMark.pts.some(([x, y]) => Math.hypot(glyphs[i].x - x, glyphs[i].y - y) < size * 1.6);
  for (let k = near.length - 1; k >= 0; k--) if (nearFriend(near[k][0]) || nearInk(near[k][0])) near.splice(k, 1);
  const pops = m.e > 0.55 ? near.filter(([i]) => !keepSet.has(i) && /[a-z.,;:'’!?一-鿿，。、]/i.test(glyphs[i].ch)).slice(0, m.e > 0.85 ? 2 : 1).map(([i]) => i) : [];
  let rs = (n + 1) * 9301; const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
  const crumbs = Array.from({ length: Math.round((m.crumbs ?? 12) * m.e) }, () => ({ vx: (rnd() - 0.5) * 420, vy: -120 - rnd() * 320, s: 1.4 + rnd() * 2.6, life: 0.6 + rnd() * 0.6 }));
  return { ...m, r, near, pops, crumbs, dir: rnd() < 0.5 ? -1 : 1, tone: look.crumb || "ink" };
});
function worldAt(f) {
  const t = f / FPS, poses = {}, crumbs = [];
  for (const m of imp) {
    const tau = t - m.t; if (tau < 0 || tau > 1.4) continue;
    for (const [i, d] of m.near) {
      if (i in poses) continue;
      const g = glyphs[i], w = m.e * (1 - d / m.r) ** 2;
      if (m.pops.includes(i) && tau < 0.55) { const u = tau / 0.55, h = (24 + 24 * m.e) * Math.sin(Math.PI * u); poses[i] = [g.x + m.dir * 10 * Math.sin(Math.PI * u) * (1 - u), g.y - h, (g.a || 0) + m.dir * 2 * Math.PI * u * u * (3 - 2 * u), 0.7 * Math.sin(Math.PI * u)]; continue; }
      if (tau > 0.6) continue;
      const amp = 7 * w * Math.exp(-tau * 7), dy = -Math.abs(Math.sin(tau * 34)) * amp, da = Math.sin(tau * 28) * 0.06 * w * Math.exp(-tau * 7) * Math.sign(g.x - m.x || 1);
      if (Math.abs(dy) > 0.15 || Math.abs(da) > 0.002) poses[i] = [g.x, g.y + dy, (g.a || 0) + da, 0];
    }
    for (const c of m.crumbs) { if (tau > c.life) continue; crumbs.push([m.x + c.vx * tau, m.y + c.vy * tau + 0.5 * 1500 * tau * tau, c.s, Math.min(1, 1.6 * (1 - tau / c.life)), m.tone]); }
  }
  return { poses, crumbs };
}
// ---- the camera eases after its target (critically damped), clamped to the page
const camAt = []; { let cam = null;
  for (const F of frames) { const Tg = F.cam; if (!cam) cam = Tg.slice(0, 3); const a = 1 - Math.exp(-1 / FPS / (Tg[3] ?? 0.3)); cam = [cam[0] + (Tg[0] - cam[0]) * a, cam[1] + (Tg[1] - cam[1]) * a, cam[2] + (Tg[2] - cam[2]) * a];
    const z = Math.max(1, cam[2]), vw = W / z / 2, vh = H / z / 2; camAt.push([Math.min(W - vw, Math.max(vw, cam[0])), Math.min(H - vh, Math.max(vh, cam[1])), z]); } }
const media = look.friend.medium, friendMedia = look.friend.media;
function bent(P, bend) { if (!bend || !tpl.sagAt) return P; for (const i in P) P[i] = [P[i][0], P[i][1] + tpl.sagAt(bend, P[i][0]), P[i][2], P[i][3]]; return P; }
const frameAt = (f) => {
  const F = frames[f], w = worldAt(f), poses = { ...w.poses };
  if (F.piece) Object.assign(poses, bent(glyphPoses(D.piece, F.piece.pose, F.piece.lift), F.piece.bend));
  for (const [i, p] of Object.entries(tpl.extraPoses?.(D, F) || {})) poses[i] = p;
  return { t: F.t, b: F.b, cam: camAt[f], poses, crumbs: w.crumbs, friend: { ...F.friend, kind: spec.friend, U, ls, medium: media, media: friendMedia } };
};

// ---- checks that need no pixels
const checks = [];
const terrainGlyphs = glyphs.filter((g) => g.role === "terrain");
if (zh) checks.push(C.checkSetting(res.report, { zh: true }));
else { checks.push(C.checkWords(terrainGlyphs)); checks.push(C.checkSetting({ ...res.report, lines: res.report.lines.filter((l) => l.block === "body" || l.block?.startsWith("bank")) }, { stairs: tpl.settingNotes?.(D) })); }
// geometry of every drawing: feet on the type, limbs and body clear of the letters, the rig check
const rigIssues = [];
const footErr = [], creditHits = [], geoAt = new Map();
const holding = (bF) => D.holds.some((h) => bF >= h.b0 && bF < h.b1);
for (let f0 = 0; f0 < frames.length; f0 += 40) {
  const idx = []; for (let f = f0; f < Math.min(frames.length, f0 + 40); f++) if (f === 0 || frames[f].friend.seed !== frames[f - 1].friend.seed) idx.push(f);
  const geos = idx.map((f) => { const fr = frames[f].friend, g = geometry(spec.friend, fr.pose, fr.root, U, fr.facing, fr.lag, frames[f].t, frames[f].bF); rigIssues.push(...g.issues); return g; });
  idx.forEach((f, k) => {
    const F = frames[f], g = geos[k], fr = F.friend;
    // the piece counts as ground and obstacle only while it rests (a falling word passing the friend is fine)
    const piecePolys = F.piece && F.piece.lift <= 0.3 ? (() => { const P = bent(glyphPoses(D.piece, F.piece.pose), F.piece.bend); return D.ids.map((i) => ({ id: i, p: C.shrink(polyOf(glyphs[i], P[i]), 1.6) })); })() : [];
    const hold = holding(F.bF);
    if (!fr.air && !fr.seated && !F.noFoot) {
      // the planted foot (in a step on uneven type the swing foot can be the lower one): the nearer of the two
      ctx.terrain.setDynamic(tpl.walkOnPiece && F.piece && !hold ? piecePolys.map((e) => e.p) : []);
      // nothing under either foot within 14 px counts as floating (a large error), not as unmeasured
      const errs = g.feet.map((p) => { const gy = ctx.terrain.foot(p[0], p[1], undefined, 14, 14); return gy === null ? 20 : Math.abs(p[1] + 1 - gy); });
      footErr.push(Math.min(...errs));
    }
    geoAt.set(f, { g, hold });
    // the friend and a moving word never pass over the credit
    for (const c of res.captions || []) {
      const boxes = [[...g.limbs.armL, ...g.limbs.armR, ...g.limbs.legL, ...g.limbs.legR, [g.head.c[0] - g.head.r, g.head.c[1] - g.head.r], [g.head.c[0] + g.head.r, g.head.c[1] + g.head.r]]];
      if (F.piece && F.piece.lift > 0) { const e = D.box(F.piece.pose); boxes.push([[e.left, e.top], [e.right, e.bottom]]); }
      for (const xs of boxes) { const x0 = Math.min(...xs.map((p) => p[0])), x1 = Math.max(...xs.map((p) => p[0])), y0 = Math.min(...xs.map((p) => p[1])), y1 = Math.max(...xs.map((p) => p[1])); if (x0 < c.x1 && x1 > c.x0 && y0 < c.y1 && y1 > c.y0) { creditHits.push(F.t); break; } }
    }
  });
}
ctx.terrain.setDynamic([]);
const rig = { issues: rigIssues, count: rigIssues.length };
checks.push(C.checkFooting(footErr));
if (spec.credit) checks.push(creditHits.length > 3 ? { id: "credit", ok: false, detail: `the friend or a moving word passes over the credit in ${creditHits.length} drawings (first at ${creditHits[0].toFixed(2)} s). A bug in the credit's placement: report it; as a workaround leave the credit out` } : { id: "credit", ok: true, detail: "the credit stays clear of the friend and the moving words" });
// the poster: the last frame
const last = frameAt(frames.length - 1), lastPoses = last.poses;
const keptIds = glyphs.map((g, i) => i).filter((i) => glyphs[i].keep);
const posOf = (i) => (i in lastPoses && lastPoses[i] ? lastPoses[i] : [glyphs[i].x, glyphs[i].y]);
let inkHits = null;
if (D.inkMark) { const h = new C.Hulls(glyphs, mv).hits(D.inkMark.pts, D.ids.map((i) => ({ id: i, p: C.shrink(polyOf(glyphs[i], lastPoses[i]), 0.5) }))); inkHits = h.size ? { kind: D.inkMark.kind, n: h.size } : 0; }
checks.push(C.checkKept({ kept: keptIds.map((i) => ({ x: posOf(i)[0], y: posOf(i)[1], size: glyphs[i].size, ch: glyphs[i].ch })), others: glyphs.map((g, i) => i).filter((i) => !keptIds.includes(i) && i in lastPoses && lastPoses[i]).map((i) => ({ x: lastPoses[i][0], y: lastPoses[i][1], ch: glyphs[i].ch })), cam: last.cam, W, H, zoomPx: glyphs[keptIds[0]].size * last.cam[2] * 0.72, pal: look, inkHits }));
checks.push(C.checkContrast(look, friendMedia.ink, media));
checks.push(C.checkStory(D, tpl.needs));
checks.push(C.checkBeats({ landings, keys: D.keys, clock: clk, FPS, music }));
if (T.bridgeInfo) checks.push(C.checkBridge({ ...T.bridgeInfo, ok: T.bridgeInfo.ok && D.story.landed > 0 }));

// ---- pixels: poster, contact sheet, the film
// the friend's ink against the letters' ink, exactly, in every drawing (pixels, not outlines)
const overlaps = [];
{ let prev = null;
  for (const [f, { g, hold }] of geoAt) {
    const F = frames[f], fr = F.friend, allow = [];
    if (!fr.air && !fr.seated) for (const p of g.feet) allow.push([p[0] - U * 7, p[1] - U * 3.5, p[0] + U * 7, p[1] + U * 3]); // a sole on a letter's top
    if (fr.seated) allow.push([fr.root[0] - U * 10, fr.root[1] - U * 3, fr.root[0] + U * 10, fr.root[1] + U * 2]); // the seat (a dress hem, a round body)
    if (hold) for (const h of [g.limbs.armL.at(-1), g.limbs.armR.at(-1)]) allow.push([h[0] - U * 9, h[1] - U * 9, h[0] + U * 9, h[1] + U * 9]); // hands (and fingertips) on the word
    await stage.frame(frameAt(f));
    const o = await stage.ev(`TL.overlap(${JSON.stringify({ allow, pieceIds: F.piece ? D.ids : [] })})`);
    const moving = fr.air || (prev && Math.hypot(fr.root[0] - prev[0], fr.root[1] - prev[1]) > U * 2);
    overlaps.push({ f, t: F.t, letters: o.letters, piece: o.piece, at: o.at, moving, reveal: D.revealAt != null && F.bF >= D.revealAt });
    prev = fr.root;
  }
  // and the poster itself
  await stage.frame(last); const o = await stage.ev(`TL.overlap(${JSON.stringify({ allow: [], pieceIds: [] })})`);
  overlaps.push({ f: frames.length - 1, t: last.t, letters: o.letters, piece: o.piece, at: o.at, moving: false, reveal: true, poster: true });
}
checks.splice(checks.findIndex((c) => c.id === "footing") + 1, 0, C.checkOverlap(overlaps, rig));
const files = [];
await stage.frame(last);
const toOut = ([x, y]) => [(x - last.cam[0]) * last.cam[2] + W / 2, (y - last.cam[1]) * last.cam[2] + H / 2];
const capBoxes = (res.captions || []).map((c) => { const a = toOut([c.x0, c.y0]), b = toOut([c.x1, c.y1]); return [a[0] - 6, a[1] - 6, b[0] + 6, b[1] + 6]; });
const bands = await stage.ev(`TL.bands(${JSON.stringify(look.ground)}, ${JSON.stringify(capBoxes)})`);
// the friend whole in the poster: no edge of the frame cuts through its drawn ink
await stage.frame(last);
const cutOff = await (async () => { const b = await stage.ev("TL.friendBox()"); if (!b) return null; const [cx, cy, z] = last.cam, hw = W / z / 2, hh = H / z / 2;
  return b[1] < cy - hh + 1 ? "top" : b[1] + b[3] > cy + hh - 1 ? "bottom" : b[0] < cx - hw + 1 ? "left" : b[0] + b[2] > cx + hw - 1 ? "right" : null; })();
checks.push(C.checkBands(bands, cutOff));
{ const sp = await stage.ev("TL.spread()"); if (!(sp > 4)) { stage.close(); die(3, "the page painted a blank frame (Chrome ran out of memory?); render again, and close other heavy apps"); } }
writeFileSync(join(out, `${base}-poster.png`), await stage.png()); writeFileSync(join(out, `${base}-poster.jpg`), await stage.jpeg(0.93)); files.push(`${base}-poster.png`, `${base}-poster.jpg`);
{ const tmp = mkdtempSync(join(tmpdir(), "tl-sheet-")), picks = [0, 0.13, 0.27, 0.4, 0.54, 0.68, 0.84, 1].map((u) => Math.round(u * (frames.length - 1)));
  for (let k = 0; k < picks.length; k++) { await stage.frame(frameAt(picks[k])); writeFileSync(join(tmp, `s${k}.jpg`), await stage.jpeg(0.85)); }
  spawnSync("nice", ["-n", "10", "ffmpeg", "-y", "-v", "error", "-framerate", "1", "-i", join(tmp, "s%d.jpg"), "-vf", `scale=${W > H ? 480 : 270}:-1,pad=iw+12:ih+12:6:6:color=0xE9E6DF,tile=8x1`, "-frames:v", "1", join(out, `${base}-sheet.jpg`)]);
  rmSync(tmp, { recursive: true, force: true }); files.push(`${base}-sheet.jpg`); }
for (const t of (opt("stills", "") || "").split(",").filter(Boolean).map(Number)) { const f = Math.min(frames.length - 1, Math.round(t * FPS)); await stage.frame(frameAt(f)); writeFileSync(join(out, `${base}-still-${t.toFixed(2)}.png`), await stage.png()); }
let renderSec = 0;
if (!preview) {
  const silent = join(out, `.${base}.video.mp4`), mp4 = join(out, `${base}.mp4`);
  const ff = spawn("nice", ["-n", "10", "ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", String(FPS), "-i", "pipe:0", "-c:v", "libx264", "-preset", "medium", "-crf", "22", "-x264-params", "deblock=1,1", "-pix_fmt", "yuv420p", "-movflags", "+faststart", silent], { stdio: ["pipe", "ignore", "inherit"] });
  const tr0 = Date.now();
  for (let f = 0; f < frames.length; f++) {
    await stage.frame(frameAt(f));
    const jpg = await stage.jpeg(0.9);
    if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once("drain", r));
    if (f % 96 === 0) log(`  frame ${f}/${frames.length} (${((Date.now() - tr0) / 1000).toFixed(0)} s)`);
  }
  ff.stdin.end();
  await new Promise((r, j) => ff.on("close", (c) => (c ? j(new Error("FFmpeg failed while encoding the frames")) : r())));
  renderSec = (Date.now() - tr0) / 1000;
  // sound: the music window under the story, the foley, levelled and checked after AAC
  const for0 = ctx.events.concat(D.cues.map((c) => ({ t: clk.timeOfBeat(c.b), kind: c.kind, x: c.x, e: c.e, d: c.d })));
  const win = music.composed ? { L: music.bed.L.subarray(Math.round(clk.m0 * 44100), Math.round((clk.m0 + dur) * 44100)), R: music.bed.R.subarray(Math.round(clk.m0 * 44100), Math.round((clk.m0 + dur) * 44100)) } : decodeWindow(spec.music.file, clk.m0, dur);
  const wav = join(out, `.${base}.mix.wav`), lev = join(out, `.${base}.lev.wav`);
  writeMix(mix({ duration: dur, music: win, events: for0, material: look.material, foleyGain: 1, fadeOut: Math.min(2.2, 4 * 60 / clk.bpm) }), wav);
  let m = null, target = -14, tp = -1.6;
  for (let pass = 0; pass < 4; pass++) {
    level(wav, lev, { target, tp });
    const mux = spawnSync("nice", ["-n", "10", "ffmpeg", "-y", "-v", "error", "-i", silent, "-i", lev, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", mp4]);
    if (mux.status !== 0) { stage.close(); die(3, "FFmpeg failed while adding the sound"); }
    m = measure(mp4); if (!m) break;
    if (Math.abs(m.I + 14) <= 0.5 && m.TP <= -1.05) break;
    target += -14 - m.I; if (m.TP > -1.05) tp -= m.TP + 1.25;
  }
  rmSync(silent, { force: true }); rmSync(wav, { force: true }); rmSync(lev, { force: true });
  files.unshift(`${base}.mp4`);
  checks.push(C.checkLoudness(m));
  const pr = spawnSync("ffprobe", ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", mp4], { encoding: "utf8" });
  checks.push(C.checkFile(pr.status === 0 ? JSON.parse(pr.stdout) : null, { W, H, duration: dur, fps: FPS, bytes: statSync(mp4).size }));
}
stage.close();

// ---- the report
const musicNote = music.composed ? `the composed bed (${music.bpm} BPM; no track given)` : `your track ${basename(spec.music.file)}, from ${clk.m0.toFixed(2)} s for ${dur.toFixed(1)} s (${music.bpm.toFixed(0)} BPM, ${music.mode})`;
const resolved = { ...spec, music: spec.music ? { ...spec.music, file: basename(spec.music.file), from: +clk.m0.toFixed(3) } : null, picked, typeSize: size, lead, friendHeight: Math.round(friendH), duration: +dur.toFixed(2), beats: { bpm: +clk.bpm.toFixed(1), storyBeats: [-1, +endBeat.toFixed(2)] },
  phases: D.phases.map((p) => ({ phase: p.phase, act: p.act, beats: [+p.b0.toFixed(2), +p.b1.toFixed(2)] })), bridge: T.bridgeInfo ?? undefined };
writeFileSync(join(out, `${spec.name}.resolved.json`), JSON.stringify(resolved, null, 2) + "\n");
copyFileSync(specFile, join(out, "landscape.json"));
const failed = checks.filter((c) => c && !c.ok);
const report = { name: spec.name, template: spec.template, look: spec.look, friend: spec.friend, format: spec.format, language: zh ? `zh (${spec.setting === "vertical" ? "竖排" : "横排"})` : "en", duration: +dur.toFixed(2), music: musicNote, files, renderSeconds: +renderSec.toFixed(1), checks: checks.filter(Boolean) };
writeFileSync(join(out, "quality-report.json"), JSON.stringify(report, null, 2) + "\n");
const md = [`# Quality report: ${spec.name}`, "", `Template **${spec.template}**, look **${look.name}**, friend **${spec.friend}**, ${spec.format}, ${report.language}, ${dur.toFixed(1)} s. Kept sentence: “${spec.keep}”${spec.key ? `; key word: “${spec.key}”` : ""}.`, "", `Music: ${musicNote}.`, "", "| check | result | detail |", "|---|---|---|",
  ...report.checks.map((c) => `| ${c.id} | ${c.ok ? (c.warn ? "warn" : "ok") : "**fail**"} | ${c.detail.replace(/\|/g, "/")} |`)];
if (failed.length) md.push("", "How to fix:", ...failed.map((c) => `- **${c.id}**: ${C.HOW_TO_FIX[c.id]}`));
md.push("", "Files:", ...files.map((f) => `- ${f}`), "");
writeFileSync(join(out, "quality-report.md"), md.join("\n"));
for (const c of report.checks) log(`${c.ok ? (c.warn ? "warn" : "ok  ") : "FAIL"} ${c.id}: ${c.detail}`);
for (const f of files) log(`wrote ${join(out, f)}`);
log(`${failed.length ? "Some checks failed" : "All checks passed"} (${((Date.now() - t0) / 1000).toFixed(0)} s). Report: ${join(out, "quality-report.md")}`);
process.exit(failed.length ? 3 : 0);
