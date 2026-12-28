// From teaser.json to a finished camera plan: the steps inspect.mjs and render.mjs share.
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { apply, matrix, shotAt } from "./camera.mjs";
import { cutText, LIMITS, lint } from "./checks.mjs";
import { direct, stageFor } from "./direct.mjs";
import { bandColours, LOOKS } from "./looks.mjs";
import { bestCut, content, grade, propose, refine, settle as fine, withPictures } from "./match.mjs";
import { findPrivate, settle } from "./private.mjs";
import { ncc, patch } from "./image.mjs";
import { region } from "./shots.mjs";
import { FORMATS } from "./spec.mjs";

const sha = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);
const MATCH_VERSION = 9;

/** Shared things for one pair of screens, remembered in the work folder. */
export function matches(A, B, stage, work) {
  const H = Math.round(stage.H * (1 - stage.always)), key = sha([MATCH_VERSION, statSync(A.file).size, statSync(B.file).size, A.file, A.px, A.texts, A.masks, B.file, B.px, B.texts, B.masks, stage.W, H]), f = join(work, `match-${key}.json`);
  if (existsSync(f)) return JSON.parse(readFileSync(f)); const p = propose(A, B, stage.W, H); writeFileSync(f, JSON.stringify(p)); return p;
}
const isWhole = (m) => m.what === "the same screen";

/** Is the thing shared by screens k - 1 and k a menu or header: in the same place on them and on some other screen? */
export function onMenu(shots, k, { from, to }) {
  if (Math.max(...from.map((v, i) => Math.abs(v - to[i]))) >= 4) return false;
  const A = shots[k - 1], look = (q) => patch(q.pic.grey, from.map((v) => v * q.pic.k), 32, 32), a = look(A);
  return shots.some((o, i) => { if (i === k || i === k - 1 || o.size[0] !== A.size[0]) return false; const b = look(o); return a && b && ncc(a, b) > 0.85; });
}

/** One match for every cut: the user's, or the one that carries most of the picture. */
export function chooseCuts(spec, shots, stage, work, log = () => {}) {
  const H = Math.round(stage.H * (1 - stage.always)), mid = (r) => [r[0] + r[2] / 2, r[1] + r[3] / 2];
  const options = shots.map((B, k) => {
    if (!k) return null; const A = shots[k - 1], s = spec.shots[k]; withPictures(A); withPictures(B); log(`matching ${A.id} > ${B.id}`);
    if (s.match) {
      const from = region(A, s.match.from, `${B.id}.match.from`); let to = region(B, s.match.to, `${B.id}.match.to`); const r = refine(A, from, B, [to[0] + to[2] / 2 - from[2] * (to[3] / from[3]) / 2, to[1], from[2] * (to[3] / from[3]), to[3]]), q = refine(A, from, B, to), best = r.v > q.v ? r : q;
      // the same words set in another size are still one thing: lay one box on the other even if the pixels differ
      if (best.v > 0.5) to = best.b; const c = bestCut(A, B, from, to, stage.W, H), full = from[2] * from[3] > 0.8 * A.size[0] * A.size[1] && c.score > 0.5 && Math.abs(to[2] / from[2] - 1) < 0.01;
      const others = grade(c.score) === "weak" ? matches(A, B, stage, work).filter((m) => m.score > c.score + 0.05).slice(0, 2) : [];
      return [{ from, to, what: "your match", score: c.score, needs: c.needs, z: c.z, state: full, alike: +best.v.toFixed(2), better: others.length ? `Better here: ${others.map((m) => `${m.what} (${Math.round(m.score * 100)}%)`).join(", ")}; leave "match" out to use it.` : null }];
    }
    const p = matches(A, B, stage, work), whole = p.find(isWhole), pack = (m) => ({ from: m.from, to: m.to, what: m.what, score: m.score, carry: m.carry, needs: m.needs, z: m.z, alike: m.alike, state: isWhole(m) && m.score > 0.55 });
    if (whole && whole.score > 0.55) return [pack(whole)]; const ok = p.filter((m) => m.z && grade(m.score) !== "weak"); if (ok.length) return ok.slice(0, 4).map(pack);
    return [p[0] ? pack(p[0]) : { from: [0, 0, ...A.size], to: [0, 0, B.size[0], (B.size[0] * A.size[1]) / A.size[0]], what: "nothing in common", score: 0, needs: [], none: true }];
  });
  // of the good cuts, the ones the camera can reach without racing across a screen
  const far = (p, n) => (p && p.z && n.z ? Math.max(0, (Math.hypot(...mid(p.to).map((v, i) => v - mid(n.from)[i])) * p.z) / stage.W - 0.8) : 0); let best = [{ v: 0, path: [null] }];
  // ... or away from what the user asked to see on it
  const shown = shots.map((q, k) => (q.show ? region(q, q.show, `${q.id}.show`) : null)), off = (r, m, z, k) => (shown[k] && z ? Math.max(0, (Math.hypot(...mid(r).map((v, i) => v - mid(shown[k])[i])) * z) / stage.W - 0.8) : 0), ratio = (m) => m.to[2] / m.from[2];
  // ... and not on a menu: a part that sits in the same place on other screens too says nothing about these two
  const menu = (m, k) => (!isWhole(m) && !m.none && onMenu(shots, k, m) ? 0.4 : 0);
  for (let k = 1; k < shots.length; k++) best = options[k].map((m) => best.map((b) => ({ v: b.v + Math.min(m.score, 0.45) - menu(m, k) - 0.16 * (far(b.path.at(-1), m) + off(m.from, m, (m.z ?? 0) * ratio(m), k - 1) + off(m.to, m, m.z, k)), path: [...b.path, m] })).sort((p, q) => q.v - p.v)[0]);
  return best.sort((p, q) => q.v - p.v)[0].path.map((m, k) => (!m || m.state || m.none || isWhole(m) ? m : { ...m, to: fine(shots[k - 1], m.from, shots[k], m.to).b }));
}

/** The best order for the screens, keeping the first where it is: walks every order for up to 7 screens. */
export function bestOrder(n, score) {
  let best = { v: -1 }; const go = (path, v) => { if (path.length === n) { const w = Math.min(...path.slice(1).map((b, i) => score(path[i], b))) * 2 + v / (n - 1); if (w > best.v) best = { v: w, path: [...path] }; return; } for (let i = 1; i < n; i++) if (!path.includes(i)) go([...path, i], v + score(path.at(-1), i)); };
  go([0], 0); return best.path;
}

/** Private things that can be seen in the film, and what the spec says about them. */
export function privateIn(shots, allow, st = null) {
  return shots.flatMap((s, k) => settle(findPrivate(s.texts), allow).open.filter((f) => {
    if (!st) return true; const [x, y, w, h] = f.box, c = [x + w / 2, y + h / 2]; if (st.shots[k].open && c[1] > st.shots[k].size[1]) return false;
    for (let i = 0; i < st.N; i += 4) if (shotAt(st, i) === k) { const p = apply(matrix(st, i, k), ...c); if (p[0] > -w && p[1] > -h && p[0] < st.W + w && p[1] < st.H + h) return true; } return false;
  }).map((f) => ({ ...f, shot: s.id })));
}

/** Plan and check everything that needs no rendering. */
export function make(spec, shots, work, { log, clock } = {}) {
  let stage = stageFor(spec, shots), cuts = null; const look = LOOKS[spec.look]; shots.forEach(withPictures);
  cuts = chooseCuts(spec, shots, stage, work, log); const bad = (c) => c.filter((q) => q && !q.state && (q.needs?.length || grade(q.score) === "weak")).length;
  // ordinary screenshots: a cut that needs more pixels than there are may work in a smaller film
  for (const k of [0.75, 2 / 3]) {
    if (!bad(cuts) || stage.always || shots.every((s) => s.kind === "page") || Math.round(FORMATS[spec.format][0] * k) >= stage.W) continue;
    const s2 = { ...stage, W: Math.round((FORMATS[spec.format][0] * k) / 2) * 2, H: Math.round((FORMATS[spec.format][1] * k) / 2) * 2 }, c2 = chooseCuts(spec, shots, s2, work, log);
    if (bad(c2) < bad(cuts)) { cuts = c2; stage = { ...s2, notes: [...stage.notes, `The film is ${s2.W} x ${s2.H}: at full size these screenshots don't have the pixels for a good cut between every pair. Bigger ones, or the running page, would give full size.`] }; }
  }
  // in a tall or square film a lower picture leaves more room to zoom: try it when a cut doesn't work without
  if (stage.H >= stage.W && !stage.always && bad(cuts)) { const s2 = { ...stage, always: spec.format === "9:16" ? 0.26 : 0.2, notes: [...stage.notes, "The band with the name is there from the start: the lower picture above it gives the camera room for these cuts."] }, c2 = chooseCuts(spec, shots, s2, work, log); if (bad(c2) < bad(cuts)) { stage = s2; cuts = c2; } }
  cuts.forEach((c, k) => { if (c?.state && c.carry > 0.985) stage.notes.push(`"${shots[k - 1].id}" and "${shots[k].id}" are the same picture; leave one out, or show the screen after something has changed.`); });
  // the strongest match first; if the move then drags a frame edge through words, a slightly weaker one that doesn't
  const go = (strict) => direct(spec, shots, cuts.map((c) => c && { ...c }), look, { stage, beats: clock, strict, regionOf: (s, r) => region(s, r, `${s.id}.show`) }), slips = (q) => cutText(q.st).filter((t) => !t.long && t.seconds >= LIMITS.cutError - 0.01 && t.px >= 0.036 * Math.min(stage.W, stage.H)).length;
  let d = go(1); for (const s of [0.4, 0]) { if (!slips(d)) break; const e = go(s); if (slips(e) < slips(d)) d = e; }
  d.cutAt.forEach((c, k) => { if (c) cuts[k].score = c.used?.score ?? c.score; });
  const band = bandColours(spec.palette, shots.map((s) => s.pic.rgb[0])), priv = privateIn(shots, spec.allow, d.st), words = [];
  // words the spec says come from the interface must be there
  const norm = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), all = shots.flatMap((s) => [...s.texts.map((t) => norm(t.t)), norm(s.title ?? "")]);
  for (const k of ["name", "line"]) if (spec[k] && spec.wordsFrom[k] === "interface" && !all.some((t) => t.includes(norm(spec[k])))) words.push(`the ${k} "${spec[k]}" isn't on any of the screens. Ask the user for it, or use words that are there.`);
  const res = lint(d.st, { cuts, visible: (k, q) => ({ content: content(shots[k], q) }), words, end: d.end, priv: priv.filter((p) => p.level === "must").map((p) => `"${p.shot}" shows a ${p.kind} (${p.value}). Add it to that shot's "mask", or to "allow" if the user says it may stay.`) });
  const asks = new Map(); for (const p of priv) if (p.level === "ask") asks.set(p.value, (asks.get(p.value) ?? new Set()).add(p.shot)); if (asks.size) res.notes.push(`names of people can be read: ${[...asks].map(([v, on]) => `${v} (${[...on].join(", ")})`).join("; ")}. Ask the user whether they may be public; "mask" hides one, "allow": ["names"] records a yes.`);
  return { spec, look, stage, cuts, ...d, band, lint: res, priv };
}
