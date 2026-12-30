// Which story, told where: from the boxes found on the page to a finished plan. The page is scaled so that its own cards are the
// measure of everything; a long page is folded so that the last fall is short; the seed picks the jokes, the props and the way round.
import { chance, clamp, D } from "./tools.mjs";
import { finish, newStory, TALL } from "./story.mjs";
import { GAGS } from "./gags.mjs";
import { TRAVEL } from "./travel.mjs";
import { close, PEACE, PRESS, setClosing } from "./ending.mjs";

export const STORIES = {
  cards: "a grid of pictures: he hides behind a card, runs along the row, and rides a card down the page to a button",
  basket: "a shop or gallery with a basket: the hand pulls a product out of the shelf with him on it, and it flies into the basket",
  list: "a list or a form: he wakes up on the first row, kicks rows off, falls down the list, and ticks the last box",
};
export const FORMATS = { "16:9": { size: [1920, 1080], q: 1, span: 860 }, "1:1": { size: [1080, 1080], q: 0.78, span: 660 }, "9:16": { size: [1080, 1920], q: 0.66, span: 560 } };
const F = TALL / 131, LATE = /\b(late|overdue|past due|missed|expired|blocked)\b|逾期|过期|超时|延期/i;
export class PlanError extends Error { constructor(list) { super([].concat(list).join("\n")); this.list = [].concat(list); } }

const rowsOf = (cards) => { const rows = []; for (const c of [...cards].sort((p, q) => p.y - q.y || p.x - q.x)) { const r = rows.find((q) => Math.abs(q[0].y - c.y) < Math.min(q[0].h, c.h) * 0.25); r ? r.push(c) : rows.push([c]); } return rows.map((r) => r.sort((p, q) => p.x - q.x)); };
const median = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];

/** The story this page asks for, if the user names none. */
export function storyFor(L) { const { cards, basket, button } = L, wide = median(cards.map((c) => c.w / c.h)); if (basket && !basketFits(basket, button, cards) && cards.some((c) => c.r <= basket.x + 30 || c.x >= basket.x + basket.w - 30) && wide < 3) return "basket"; if (wide >= 3.6 || button?.kind === "tick") return "list"; return "cards"; }

/** Can the hand drop a product into this basket and can he then jump down on its button? A bag icon is too small, a drawer as tall as the page too deep. */
export function basketFits(K, b, cards) { const k = scaleFor(cards, "basket"); if (K.w * k < 180) return "it is too small beside the products"; if (b && (b.y - K.y) * k > 360) return "its button is too far below its top edge"; if (b && b.w * k < 98) return "its button is too narrow to jump on"; return null; }

/** Page pixels to story units: a card about 250 x 140, a row about 66 tall. */
export function scaleFor(cards, story) { const w = median(cards.map((c) => c.w)), h = median(cards.map((c) => c.h)); let k = story === "list" ? 66 / h : Math.sqrt(35000 / (w * h)); if (story !== "list") k = clamp(k, 150 / w, 460 / w); if (story !== "list" && h * k < 78) k = 78 / h; return clamp(k, 0.12, 6); }

/** Everything in story units, mirrored if the story runs the other way, folded if the page is long. */
function lay(L, k, flip) {
  const W = L.page.w * k, to = (b) => b && { ...b, x: flip ? W - (b.x + b.w) * k : b.x * k, y: b.y * k, w: b.w * k, h: b.h * k, r: (b.r ?? 0) * k };
  return { k, W, H: L.page.h * k, cards: L.cards.map((c) => ({ ...to(c), css: c })), button: to(L.button), basket: to(L.basket), ledges: (L.ledges ?? []).map((e) => to({ ...e, h: 0 })), gaps: (L.gaps ?? []).map(([a, b]) => [a * k, b * k]), texts: (L.texts ?? []).map((t) => to(t)) };
}

/** What stands in for a floor by the button: the nearest edge below it. */
function floorUnder(P, b) { const near = P.ledges.concat(P.cards).filter((e) => e.y > b.y + b.h * 0.5 + 14 * F && e.y < b.y + b.h + 210 * F && e.x < b.x + b.w + 90 * F && e.x + e.w > b.x + b.w + 40 * F).sort((p, q) => p.y - q.y); return near.find((e) => e.y > b.y + b.h + 24 * F) ?? near[0] ?? null; }

function cardsPlan(P, spec, luck, notes) {
  const rows = rowsOf(P.cards), b = P.button; if (!b) throw new PlanError('no button was found for the two of them to press: name one with "button"');
  const edge = floorUnder(P, b), canStand = (r) => { let best = null; for (let i = 0; i < r.length; i++) { let R = r[i].x + r[i].w; for (const q of r.slice(i + 1)) if (q.x - R < 90) R = q.x + q.w; const room = R - (r[i].x + clamp(r[i].w * 0.37, 46 * F, 100 * F) + 36 * F); if (!best || room > best.room + 1) best = { i, room }; } return best; };
  let list = rows.map((r, i) => ({ r, i, ...canStand(r) })).filter((q) => q.r[0].y < b.y - 40); if (!list.length) list = rows.map((r, i) => ({ r, i, ...canStand(r) }));
  const wish = spec.hide ? list.find((q) => q.r.some((c) => c.id === spec.hide)) : null; list.forEach((q) => { const under = rows.length - 1 - q.i, all = q.r.map((c, i) => i).filter((i) => { let R = q.r[i].x + q.r[i].w; for (const c of q.r.slice(i + 1)) if (c.x - R < 90) R = c.x + c.w; return R - q.r[i].x - 150 * F >= 400 * F; }); q.starts = all.length ? all : [q.i0 ?? 0]; q.score = Math.min(q.room, 700) + Math.min(under, 3) * 160 - (q.i === 0 ? 40 : 0) - q.i * 12; });
  const at = wish ?? list.sort((p, q) => q.score - p.score)[0], start = spec.hide ? at.r.findIndex((c) => c.id === spec.hide) : at.starts[at.starts.length > 1 ? (luck.flip(0.6) ? Math.min(1, at.starts.length - 1) : 0) : 0];
  return { rows, row: at.i, hide: at.r[start].id, hat: at.room >= 400 * F, edge };
}

/** Candidate scripts, richest first; the one nearest the wanted length is told. */
/** The script nearest to the wanted length. Leaving out the last joke, the hat or a kick counts as being further off: a second more is better than a film that ends standing still. */
function choose(all, want, kick = 0.7) { const scripts = all.some((s) => s.total <= 20) ? all.filter((s) => s.total <= 20) : all; if (want == null) return scripts[0]; const full = { joke: scripts.some((s) => s.joke !== "none"), hat: scripts.some((s) => s.hat), kicks: Math.max(0, ...scripts.map((s) => s.kick?.length ?? 0)) }, short = want < 14 ? 0.4 : 1, less = (s) => short * ((full.joke && s.joke === "none" ? 1.1 : 0) + (full.hat && !s.hat ? 0.8 : 0) + kick * (full.kicks - (s.kick?.length ?? 0))); return scripts.map((s, i) => ({ s, i, d: Math.abs(s.total - want) + less(s) })).sort((p, q) => (Math.abs(p.d - q.d) < 0.13 ? p.i - q.i : p.d - q.d))[0].s; }
const CLOSE = (joke, hold) => 2.5 + (joke === "none" ? 0 : 1) + hold;

/** L: { page {w,h}, cards [{id,x,y,w,h,r,text}], button {x,y,w,h,r,kind}, basket, ledges [{x,y,w}], gaps [[y0,y1]] } in page pixels;
 *  spec: { story, seed, seconds, format, hide, kick [ids], way, name glyphs }. Returns { S, stage, script, notes }. */
export function plan(L, spec, film) {
  const notes = [], story = spec.story && spec.story !== "auto" ? spec.story : storyFor(L), luck = chance(spec.seed ?? 1); if (!L.cards?.length) throw new PlanError('no cards or rows were found: name them with "cards"');
  const fm = FORMATS[spec.format ?? "16:9"], k = scaleFor(L.cards, story); let flip = false;
  if (story === "basket") { if (!L.basket) throw new PlanError('the basket story needs a basket: a panel on the page, named with "basket". Without one, use "story": "cards"'); const no = basketFits(L.basket, L.button, L.cards); if (no) throw new PlanError(`the basket story doesn't work with this basket: ${no}. Use "story": "cards"`); const c = median(L.cards.map((q) => q.x + q.w / 2)); flip = c > L.basket.x + L.basket.w / 2; }
  else if (spec.way) flip = spec.way === "left"; else if (story === "list") flip = L.button ? L.button.x + L.button.w / 2 > L.cards[0].x + L.cards[0].w / 2 : false; else flip = luck.flip(0.4);
  let P = lay(L, k, flip), script; const jokes = luck.flip() ? ["ripple", "hat"] : ["hat", "ripple"], joke = spec.ending ?? jokes[0], want = spec.seconds ?? null, first = luck.next(), peace = spec.peace ?? (luck.flip(0.65) ? "five" : "bump");
  if (story === "cards") {
    let C = cardsPlan(P, spec, luck, notes); if (!spec.way && !C.hat) { const P2 = lay(L, k, !flip), C2 = cardsPlan(P2, spec, chance(spec.seed ?? 1), []); if (C2.hat) { P = P2; C = C2; flip = !flip; } }
    const opener = spec.opener ?? (first < 0.55 ? "peek" : "nap"), below = C.rows.slice(C.row + 1).filter((r) => r[0].y < P.button.y - 60 * F); const maxN = Math.min(3, below.length), all = [], tilts = C.hat && luck.flip(0.4) ? [true, false] : [false, true];
    for (const hat of C.hat ? [true, false] : [false]) for (const n of [maxN, maxN - 1, maxN - 2].filter((v, i) => v >= 0 && (v > 0 || i === 0))) for (const seesaw of hat ? tilts : [true, false]) for (const j of spec.ending ? [joke] : [joke, "none"]) for (const o of [0, -1, 1, 2]) { const open = 3.5 + o * 0.25, pull = o === 2 ? 1.25 : o === -1 ? 0.75 : 1, hold = o === 2 ? 1 : 0.75; all.push({ opener, open, hat, pull, seesaw, n, joke: j, hold, total: open + (hat ? 2 + pull : 0) + (seesaw ? 2 : 0) + 3.25 + 0.5 * n + (peace === "bump" ? 1 : 0.75) + 1 + CLOSE(j, hold) }); }
    script = { ...C, ...choose(all.filter((s) => (s.seesaw ? P.cards.find((c) => c.id === C.hide).w >= 170 : true)), want), below };
  } else if (story === "basket") {
    const K = P.basket, rows = rowsOf(P.cards), left = rows.map((r) => r.filter((c) => c.x + c.w <= K.x + 24)).filter((r) => r.length), r = spec.hide ? left.find((q) => q.some((c) => c.id === spec.hide)) : left.sort((p, q) => Math.abs(p[0].y - K.y) - Math.abs(q[0].y - K.y))[0]; if (!r) throw new PlanError("every product is on the far side of the basket, or none is beside it"); if (!P.button) throw new PlanError('no button was found in the basket: name it with "button"');
    const said = (P.basket.text ?? "").toLowerCase(), named = r.find((c) => { const t = (c.text ?? "").toLowerCase().split(/\s{2,}|\n|[£$€¥]/)[0].trim(); return t.length > 2 && said.includes(t); }), hide = spec.hide ?? (named ?? r[r.length > 2 && luck.flip(0.4) ? 1 : 0]).id, c = r.find((q) => q.id === hide), last = r.at(-1), slide = clamp(Math.round(((last.x + last.w * 0.8 - (c.x + c.w)) / 560) * 4) / 4, 0.5, 1), has = r.indexOf(c) < r.length - 1, opener = spec.opener ?? (first < 0.5 ? "peek" : "nap"), all = [];
    const tilts = luck.flip(0.35) ? [true, false] : [false, true]; for (const seesaw of tilts) for (const j of spec.ending ? [joke] : [joke, "none"]) for (const o of [0, -1, 1, 2]) { const hold = o === 2 ? 1 : 0.75; all.push({ opener, open: 3.5 + o * 0.25, seesaw, joke: j, hold, total: 3.5 + o * 0.25 + (seesaw ? 2 : 0) + 2.25 + (has ? 0.5 + slide : 0) + 2.5 + 1 + 1.5 + CLOSE(j, hold) }); }
    script = { ...choose(all.filter((s) => !s.seesaw || c.w >= 170), want), hide, slide };
  } else {
    const rows = [...P.cards].sort((p, q) => p.y - q.y), b = P.button; if (rows.length < 3) throw new PlanError("the list story needs at least three rows"); if (!b) throw new PlanError('no tick box or button was found in the list: name one with "button"');
    const home = rows.findIndex((r) => b.y + b.h / 2 >= r.y - 2 && b.y + b.h / 2 <= r.y + r.h + 2), last = home < 0 ? rows.length - 1 : home, usable = rows.slice(1, Math.max(1, last)), named = spec.kick?.length ? spec.kick.map((id) => rows.find((r) => r.id === id)).filter(Boolean) : usable.filter((r) => LATE.test(r.text ?? "")); let out = named.filter((r) => rows.indexOf(r) >= 1 && rows.indexOf(r) < last);
    if (spec.kick?.length && out.length < spec.kick.length) notes.push("he can only kick rows below the first and above the one with the last tick box; the others stay"); if (!out.length) { const n = usable.length; out = n ? [usable[Math.min(n - 1, 1)], usable[Math.min(n - 1, 3)]].filter((r, i, a) => a.indexOf(r) === i) : []; if (!spec.kick?.length) notes.push(`no row says it is late, so he kicks ${out.length === 1 ? "one" : out.length} of his own choice: name them with "kick" if it matters`); } if (!out.length) throw new PlanError("there is no row between the first and the one with the tick box for him to kick");
    out = out.sort((p, q) => p.y - q.y); { const near = [out[0]]; for (const r of out.slice(1)) if (rows.indexOf(r) - rows.indexOf(near.at(-1)) <= 4 && near.length < 3) near.push(r); if (spec.kick?.length && near.length < out.length) notes.push(`he kicks ${near.map((r) => r.id).join(", ")}; the other rows you named are too far down for one film`); out = near; } const opener = spec.opener ?? (first < 0.75 ? "nap" : "peek"), run = opener === "nap" ? 1 : 0, all = [], kinds = { 1: ["big"], 2: luck.pick([["big", "tug"], ["tug", "big"], ["big", "toe"]]), 3: luck.pick([["big", "tug", "toe"], ["big", "tug", "toe"], ["tug", "big", "toe"]]) };
    for (const m of [out.length, out.length - 1, out.length - 2].filter((v) => v > 0)) { const use = out.slice(-m), end = rows.indexOf(use.at(-1)) + 1, steps = rows.slice(end + 1, last + 1), long = steps.length > 5, cut = long ? [end + 3, last - 1] : null, st = long ? [...rows.slice(end + 1, cut[0]), ...rows.slice(cut[1], last + 1)] : steps; for (const j of spec.ending ? [joke] : [joke, "none"]) for (const o of [0, -1, 1, 2]) { const hold = o === 2 ? 1 : 0.75, kick = kinds[m]; all.push({ opener, open: 3 + o * 0.25, kick: use.map((r, i) => [r.id, kick[i]]), steps: st.map((r) => r.id), cut, joke: j, hold, total: 3 + o * 0.25 + kick.reduce((a, q) => a + TRAVEL.kick.seconds[q], 0) + 0.5 + 0.25 * (st.length + 1) + 0.75 + (peace === "bump" ? 1 : 0.75) + 1.5 + run + CLOSE(j, hold) }); } }
    const rowEnd = rows[last]; script = { ...choose(all, want, spec.kick?.length ? 3 : 0.7), last: rowEnd.id }; script.hide = spec.hide ?? rows[Math.max(0, rows.findIndex((r) => r.id === script.kick[0][0]) - 4)].id; const onB = b.w > 250 * F && b.y > rowEnd.y + rowEnd.h * 0.5; if (onB) P.floor = b.y; else { const end = rowEnd.y + rowEnd.h, line = P.ledges.concat(rows).filter((e) => e.y > end - 3 && e.y < end + 46 && e.x < b.x + b.w + 40 && e.x + e.w > b.x + b.w + 220).sort((p, q) => p.y - q.y)[0]; P.floor = line?.y ?? end; }
  }
  // the ground by the button, and the fold in a long page
  let fold = null; if (story === "cards") {
    const B = pickBumps(P, script), top = B.length ? B.at(-1).y : P.cards.find((c) => c.id === script.hide).y; let fl = script.edge?.y; if (fl == null) { fl = Math.min(P.button.y + P.button.h + 74 * F, P.H); if (P.button.w <= 250 * F) notes.push("there is no edge below the button for him to stand on, so he stands on open ground; a footer, a line or a card there would look better"); }
    script.over = B.map((q) => q.id); if (P.button.w > 250 * F && P.button.y > top) { fl = P.button.y; P.onButton = true; } const lastRow = Math.max(...P.cards.filter((c) => Math.abs(c.y - top) < 8).map((c) => c.y + c.h)), long = fl - top, MAX = 700;
    if (long > MAX) { const cut = foldAt(P, lastRow, fl, long - MAX * 0.92, P.button); if (cut) { fold = cut; const d = cut[1] - cut[0], gone = (y) => y > cut[0] && y < cut[1], up = (b) => b && { ...b, y: b.y >= cut[1] ? b.y - d : b.y }; P = { ...P, H: P.H - d, cards: P.cards.filter((c) => !gone(c.y)).map(up), button: up(P.button), basket: up(P.basket) }; fl -= d; } else notes.push("the page has no clean line to fold at, so the fall is long"); }
    P.floor = fl;
  }
  if (story === "list") { P.onButton = P.floor === P.button.y; const list = [...P.cards].sort((p, q) => p.y - q.y); if (script.cut) { // rows are alike, so a long list closes up between two of them without a seam
    const [i, j] = script.cut, seam = (q) => (list[q - 1].y + list[q - 1].h + list[q].y) / 2; fold = [seam(i), seam(j)]; const d = fold[1] - fold[0], gone = new Set(list.slice(i, j).map((c) => c.id)), up = (q) => q && { ...q, y: q.y > fold[1] - 1 ? q.y - d : q.y }; P = { ...P, H: P.H - d, cards: P.cards.filter((c) => !gone.has(c.id)).map(up), button: up(P.button), floor: P.floor - d }; } }
  if (story === "basket") P.floor = P.button.y;
  const stage = { ...P, flip, fold, story, blocks: [...P.cards.map((c) => ({ ...c, z: 10 })), { ...P.button, id: "button", fixed: true, z: 22, thick: P.button.kind === "tick" ? 2.5 : 5 }, ...(P.basket ? [{ ...P.basket, id: "basket", z: 20, fixed: false }] : [])], floor: P.floor };
  if (stage.blocks.at(-1).id === "basket") stage.blocks.at(-1).panel = true;
  const S = newStory(stage, { ...film, seed: spec.seed ?? 1, flip }); S.q = fm.q; S.view = { span: fm.span, tall: (fm.span * fm.size[1]) / fm.size[0] }; S.format = fm;
  // tell it
  const o = script.open; if (script.opener === "peek") GAGS.peek.play(S, { b: script.hide, slam: story === "list" ? o - 0.75 : o - 1 }); else GAGS.nap.play(S, { b: script.hide, pop: o - 1 });
  if (story === "cards") { if (script.hat) GAGS.hat.play(S, { pull: script.pull }); if (script.seesaw && GAGS.seesaw.needs(S)) GAGS.seesaw.play(S); const id = S.now.on, B = pickBumps(P, { ...script, from: id }); TRAVEL.sled.play(S, { over: B.map((q) => q.id), dir: script.dir ?? sledWay(P, id), fall: 0.75 }); standUp(S, peace); }
  if (story === "basket") { if (script.seesaw && GAGS.seesaw.needs(S)) GAGS.seesaw.play(S); TRAVEL.pluck.play(S); TRAVEL.basket.play(S, { slide: script.slide }); PEACE.bump.play(S); }
  if (story === "list") { const first = S.box(script.kick[0][0]), x = first.x + 34 * F, away = Math.abs(S.now.x - x); if (away > 130 * F) TRAVEL.run.play(S, { x, seconds: TRAVEL.run.seconds(away, F) }); for (const [id, how] of script.kick) TRAVEL.kick.play(S, { row: id, how }); const b = S.box("button"); TRAVEL.tumble.play(S, { steps: script.steps, x: P.onButton ? Math.min(b.x + b.w * 0.42, S.now.x + 330 * F) : b.r + 128 * F, floor: P.floor, fx: -1 }); standUp(S, peace); }
  const way = story === "basket" ? ["stomp", "dive", "toe"] : ["toe", "dive", "stomp"], how = way.find((w) => PRESS[w].needs(S)); if (!how) throw new PlanError(`the button is ${Math.round((S.stage.floor - S.box("button").cy) / k)} pixels above the nearest edge he can stand on; choose a button closer to an edge, or a wider one`); PRESS[how].play(S); script.press = how; S.film.end.first = home(stage)?.id ?? null; S.film.end.skip = (script.kick ?? []).map((q) => q[0]);
  close(S, { joke: script.joke, hold: script.hold, leave: luck.pick([[-1, 0], [0, -1], [-1, 0]]) });
  finish(S, S.t, flip ? P.W / 2 : null); return { S, stage, script: { ...script, story, seconds: S.t, flip }, notes, k, story };
}
/** the row or card the button sits in */
export const home = (stage) => { const b = stage.button; return stage.cards.find((c) => c.y <= b.y + 2 && c.y + c.h >= b.y + b.h - 2 && c.x <= b.x + 2 && c.x + c.w >= b.x + b.w - 2); };
const standUp = (S, how) => { if (how === "bump") { const s = S.now; S.F(S.t - 0.14, "open", 0.1); S.P(S.t - 0.02, [s.x - 200 * S.f, S.stage.floor - 120 * S.f], "io"); S.R(S.t - 0.02, 0, "io"); } PEACE[how].play(S); };
/** which way the sled leaves the row: where the lower rows still have cards */
const sledWay = (P, id) => { const c = P.cards.find((q) => q.id === id), left = P.cards.filter((q) => q.y > c.y + 20 && q.x < c.x - 20).length, right = P.cards.filter((q) => q.y > c.y + 20 && q.x > c.x + 20).length; return right > left ? 1 : -1; };
function pickBumps(P, s) { const rows = s.rows.map((r) => r.map((c) => P.cards.find((q) => q.id === c.id)).filter(Boolean)).filter((r) => r.length), row = rows[s.row]; let c = s.from ? row.find((q) => q.id === s.from) : row.at(-1); const dir = sledWay(P, c.id), out = []; for (const r of s.below.map((q) => q.map((v) => P.cards.find((w) => w.id === v.id)).filter(Boolean)).filter((q) => q.length).slice(0, s.n)) { const goal = c.x + c.w / 2 + dir * c.w * 0.9; const pick = [...r].sort((p, q) => Math.abs(p.x + p.w / 2 - goal) - Math.abs(q.x + q.w / 2 - goal))[0]; out.push(pick); c = pick; } return out; }
/** where to fold: from just under the last row he bounces on to a clean line further down, taking out about `want` units */
function foldAt(P, from, floor, want, button) { const g = P.gaps.filter(([a, b]) => b - a > 1.5), mid = ([a, b]) => (a + b) / 2, up = g.filter((q) => q[1] > from + 2 && q[0] < from + 420).sort((p, q) => p[0] - q[0]); let best = null; for (const a of up.slice(0, 14)) for (const b of g) { const y0 = mid(a), y1 = mid(b); if (y1 <= y0 + 30 || b[1] > button.y - 10) continue; const s = Math.abs(y1 - y0 - want) + (y0 - from) * 0.15; if (!best || s < best.s) best = { s, y0, y1 }; } return best && best.s < Math.max(260, want * 0.5) ? [best.y0, best.y1] : null; }
export { setClosing };
