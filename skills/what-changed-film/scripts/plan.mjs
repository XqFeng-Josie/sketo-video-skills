// The timeline, worked out from the words and the scenes. Pure: the page and the tests use the same numbers.
export const FPS = 30;
const TIME = { ms: 0.001, s: 1, min: 60, h: 3600 };
const cjk = (s) => (s.match(/[㐀-鿿]/g) ?? []).length;
/** Seconds a first-time viewer needs to read a line. */
export function reading(s, lang) { if (!s) return 0; const t = s.replace(/`/g, ""); return lang === "zh" ? Math.max(1.5, 0.7 + cjk(t) * 0.17 + (t.replace(/[㐀-鿿]/g, " ").match(/\S+/g) ?? []).length * 0.2) : Math.max(1.5, 0.7 + t.split(/\s+/).length * 0.3); }

/** How the two clocks run: at real speed when that shows something, else slowed down or sped up, and said so on screen. */
export function raceClock({ old, new: nw, unit }) {
  if (!TIME[unit]) { const s = 2.6; return { kind: "amount", rate: old / s, oldEnd: s, newEnd: (nw / old) * s, unfinished: false }; }
  const o = old * TIME[unit], n = nw * TIME[unit], nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 1e6];
  let f = 1;
  if (n > 4) f = nice.find((k) => n / k <= 4) ?? nice.at(-1); // sped up until the new one ends within 4 s
  else if (o < 2.2) f = 1 / (nice.find((k) => o * k >= 3) ?? nice.at(-1)); // slowed down until the old one takes 3 s
  const oldEnd = o / f, newEnd = n / f;
  return { kind: "time", factor: f, rate: f / TIME[unit], oldEnd, newEnd, unfinished: oldEnd > 9 };
}
const STR = {
  en: { code: { insert: "The real line of code that changed", line: "The new line of code", rewritten: "The real line of code, after the change", drop: "The line of code that was taken out" }, before: "Before", now: "Now", real: "Before and now, in real time.", slow: (n) => `Before and now, slowed down ${n} times.`, fast: (n) => `Before and now, sped up ${n} times.`, amount: "Before and now, side by side.", done: "The new version is done.", less: "The new version stops here.", running: (a, b, u) => `Before: still going, ${a} of ${b} ${u}`, static: (b, u) => `Before: ${b} ${u}`, units: { s: "seconds", ms: "milliseconds", min: "minutes", h: "hours" }, ref: (p, c, d) => `${p}, ${d}, commit ${c}` },
  zh: { code: { insert: "真正改动的那一行代码", line: "新加的那一行代码", rewritten: "改动后的那一行代码", drop: "删掉的那一行代码" }, before: "改动前", now: "改动后", real: "改动前和改动后，真实速度。", slow: (n) => `改动前和改动后，放慢 ${n} 倍。`, fast: (n) => `改动前和改动后，加快 ${n} 倍。`, amount: "改动前和改动后，放在一起看。", done: "新版已经完成。", less: "新版到这里就停了。", running: (a, b, u) => `改动前：还在跑，${a} / ${b} ${u}`, static: (b, u) => `改动前：${b} ${u}`, units: { s: "秒", ms: "毫秒", min: "分钟", h: "小时" }, ref: (p, c, d) => `${p}，${d}，提交 ${c}` },
};
export const strings = (lang) => STR[lang];
export function niceDate(iso, lang) { const [y, m, d] = iso.split("-").map(Number); return lang === "zh" ? `${y} 年 ${m} 月 ${d} 日` : `${d} ${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][m - 1]} ${y}`; }

/** spec (checked) + ref line -> { T, words, sfx, events, dur, race } */
export function plan(spec, ref) {
  const { scene, cause, say, lang } = spec, L = STR[lang], rd = (s) => reading(s, lang), T = {}, sfx = [], words = [];
  const W = (role, text, a, b, layer = "a") => { if (text) words.push({ role, text, t: [a, b], layer }); };
  let race = null, t = 0;
  // 1. the moment, with the old version. The problem line lands with its evidence, never before it.
  if (scene.show === "race") {
    race = raceClock(scene); const num = (x) => String(+x.toFixed(x < 10 ? 3 : 0));
    T.lanes = Math.max(1.7, rd(say.open)); T.go = T.lanes + 0.95 + Math.max(0, rd(L.real) - 2.4); T.newDone = T.go + race.newEnd; T.oldDone = T.go + race.oldEnd;
    const how = race.kind === "amount" ? L.amount : race.factor === 1 ? L.real : race.factor < 1 ? L.slow(num(1 / race.factor)) : L.fast(num(race.factor));
    T.done = Math.max(T.newDone, T.lanes + rd(how)); const next = race.unfinished ? T.done + rd(L.done) : Math.max(T.oldDone, T.done + rd(race.kind === "amount" ? L.less : L.done)); T.problem = next;
    W("headline", say.open, -1, T.lanes); W("headline", how, T.lanes, T.done); W("headline", race.kind === "amount" ? L.less : L.done, T.done, T.problem);
    sfx.push(["whoosh", T.lanes], ["ok", T.newDone, 4]); if (!race.unfinished) sfx.push(["thunk", T.oldDone]); for (let i = 0; i * 0.34 < Math.min(race.newEnd, 3); i++) sfx.push(["tick", T.go + i * 0.34, 0.1]);
  } else {
    const n = scene.show === "check" ? [...scene.input].length : 0;
    if (scene.show === "check") {
      T.type = 0.2; T.per = Math.min(0.13, 1.7 / n); const typed = T.type + n * T.per + 0.22; const k = scene.checks.length, first = Math.max(typed + 0.2, rd(say.open) - 0.12 - (k - 1) * 0.32); T.checks = scene.checks.map((_, i) => first + i * 0.32); T.problem = T.checks.at(-1) + 0.12;
      for (let i = 0; i < n; i++) sfx.push(["key", T.type + 0.2 + i * T.per]); scene.checks.forEach((c, i) => sfx.push(c.ok === false ? ["no", T.checks[i] + 0.05] : ["ok", T.checks[i] + 0.05, i]));
    } else if (scene.show === "result") { T.arrow = Math.max(1.0, rd(say.open) - 1.15); T.out = T.arrow + 0.45; T.verdict = T.out + 0.6; T.problem = T.verdict + 0.1; sfx.push(["slide", T.arrow], ["thunk", T.out + 0.3], ["no", T.verdict]); }
    else if (scene.show === "cards") { const k = scene.after.length; T.cards = Array.from({ length: k }, (_, i) => (i ? 0.75 + i * 0.4 : -1)); T.problem = Math.max(rd(say.open), T.cards.at(-1) + 0.45); T.cards.forEach((x, i) => i && sfx.push(["thunk", x + 0.3])); sfx.push(["no", T.problem - 0.1]); }
    else if (scene.show === "steps") { const k = scene.before.length; T.steps = Array.from({ length: k }, (_, i) => (i ? 0.5 + i * 0.5 : -1)); T.problem = Math.max(rd(say.open), T.steps.at(-1) + 0.6); T.steps.forEach((x, i) => i && sfx.push(["drop", x + 0.3, i])); sfx.push(["no", T.problem - 0.1]); }
    W("headline", say.open, -1, T.problem);
  }
  t = T.problem + rd(say.problem) + 0.25; W("headline", say.problem, T.problem, t);
  // 2. the cause, acted out
  T.cause = t;
  if (cause) {
    let end = t + rd(say.cause) + 0.3;
    if (cause.show === "sort") { const n = [...cause.items].filter((c) => c !== " ").length, per = Math.min(0.17, 2 / n); T.sortPer = per; T.sorted = t + 0.45 + n * per + 0.55; T.tap = T.sorted - 0.1; const k = cause.boxes.length; T.tapEnd = T.tap + k * 0.42; T.lone = T.tapEnd + 0.1; end = Math.max(end, T.lone + 1.5); [...cause.items].filter((c) => c !== " ").forEach((_, i) => sfx.push(["drop", t + 0.98 + i * per, i % 4])); for (let i = 0; i < k; i++) sfx.push(["knock", T.tap + (i + 1) * 0.42]); sfx.push(["whoosh", T.lone]); }
    if (cause.show === "copies") { T.land = [1.05, 2.0, 2.75, 3.35, 3.85, 4.25, 4.6, 4.9].map((x) => t + x); end = Math.max(end, t + 5.5); T.land.forEach((x) => sfx.push(["thunk", x])); }
    if (cause.show === "flip") { T.flip = t + 1.1; const n = cause.front.length; end = Math.max(end, T.flip + n * 0.2 + 1.7); for (let i = 0; i < n; i++) sfx.push(["key", T.flip + i * 0.2 + 0.3]); }
    if (cause.show === "steps") { T.csteps = cause.before.map((_, i) => t - 0.12 + i * 0.5); T.cbad = T.csteps.at(-1) + 0.7; end = Math.max(end, T.cbad + 1.4); T.csteps.forEach((x, i) => sfx.push(["drop", x + 0.3, i])); if (cause.bad) sfx.push(["no", T.cbad]); }
    W("headline", say.cause, t, end); t = end; sfx.push(["whoosh", T.cause - 0.1]);
  }
  // 3. the line of code. A swap shows the old text long enough to be seen before it goes.
  const kind = spec.code.kind ?? (spec.code.gone ? "cut" : "insert");
  T.strip = t; T.fixIn = t + (cause?.show === "sort" ? 0.2 : 0.1); T.zoom = T.strip + 1.25; T.seat = T.zoom + 1.25 + ({ replace: 0.9, close: 0.6 }[kind] ?? 0); T.up = Math.max(T.seat + 1.7, T.fixIn + rd(say.fix) + 0.2); T.sweep = T.up + 1.05; T.swept = T.sweep + 1.5;
  W("headline", say.fix, T.fixIn, T.sweep); words.push({ role: "caption", text: L.code[kind === "line" && spec.code.rewritten ? "rewritten" : kind] ?? L.code.insert, t: [T.strip + 0.7, T.up - 0.05], layer: "a" });
  W("headline", say.problem, T.up, T.swept, "b"); sfx.push(["slide", T.strip], ["thunk", T.seat], ["whoosh", T.up], ["sweep", T.sweep, 1.5]);
  // 4. the same moment again, then the end card
  T.tick = T.swept + 0.3; const hold = Math.max(rd(say.after) - 0.6, 2.2); T.end = T.swept + hold; W("headline", say.after, T.sweep, T.end, "c"); sfx.push(["ok", T.tick, 4], ["whoosh", T.end], ["thunk", T.end + 0.7]);
  T.endWords = T.end + 0.35; W("end", say.end, T.endWords, 1e9, "c"); W("note", say.note, T.endWords + 0.35, 1e9, "c"); words.push({ role: "ref", text: ref, t: [T.endWords + 0.55, 1e9], layer: "c" });
  T.dur = Math.min(T.end + 5.2, T.end + 1.1 + Math.max(2.6, rd(say.end) * 0.8 + rd(say.note) * 0.6)); T.dur = Math.round(T.dur * FPS) / FPS;
  if (race) { T.dock = T.problem + rd(say.problem) + 0.0; const u = L.units[scene.unit] ?? scene.unit; if (race.kind === "time") race.label = (x) => (x < T.oldDone ? L.running(live(scene, race, x - T.go), scene.old, scene.unit === "ms" ? "ms" : scene.unit === "min" && lang === "en" ? "min" : lang === "zh" ? u : scene.unit) : L.static(scene.old, u)); else race.label = () => L.static(scene.old, u); race.unit = u; race.stillAtEnd = T.oldDone > T.dur; race.before = L.before; race.now = L.now; }
  return { T, words, sfx, dur: T.dur, race };
}
/** A clock reading, with the same decimals as the measured number. */
export function live(scene, race, x) { const v = Math.max(0, Math.min(scene.old, x * race.rate)); const k = scene.old >= 10 ? 0 : decimals(scene); return v >= scene.old ? String(scene.old) : (Math.floor(v * 10 ** k + 1e-6) / 10 ** k).toFixed(k); }
export const decimals = (s) => Math.min(3, Math.max(...[s.old, s.new].map((n) => (String(n).split(".")[1] ?? "").length), TIME[s.unit] && s.old < 10 ? 1 : 0));
