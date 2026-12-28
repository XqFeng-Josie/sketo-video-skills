import { createFilm } from "./film.mjs";
const loadCJK = async (text) => { const set = new Set([...text].map((c) => c.codePointAt(0)).filter((c) => c > 0x17f)); if (!set.size) return []; const have = new Set(); await Promise.all((await (await fetch("/assets/fonts/sans-sc-900/manifest.json")).json()).map(async ({ file, cps }) => { if (!cps.some((c) => set.has(c))) return; cps.forEach((c) => have.add(c)); const f = new FontFace("SCB", `url(/assets/fonts/sans-sc-900/${file})`, { weight: "100 900", unicodeRange: cps.map((c) => "U+" + c.toString(16)).join(",") }); document.fonts.add(await f.load()); })); return [...set].filter((c) => c > 0x2e7f && !have.has(c)).map((c) => String.fromCodePoint(c)); };
let F, last;
window.stage = {
  async setup(o) { const all = JSON.stringify(o.spec); const [glyphs, missing] = await Promise.all([fetch("/assets/glyphs.json").then((r) => r.json()), loadCJK(all + "，。真正改动的那一行代码前已经完成新版到这里就停了还在跑秒毫分钟小时提交年月日放慢快倍实速度和一起看")]); await Promise.all(["800 100px Bric", "700 100px Bric", "800 100px JBM", "600 100px JBM"].map((f) => document.fonts.load(f, "Ag0"))); F = await createFilm({ ...o, glyphs }); F.story.update(0); return { dur: F.PL.dur, T: F.PL.T, sfx: F.PL.sfx, words: F.words(), headBottom: F.headBottom, problems: F.problems(), missing, race: F.PL.race && { unfinished: F.PL.race.unfinished, factor: F.PL.race.factor } }; },
  /** Draws the frame and sends its pixels to the local server. */
  async frame(t, to) { F.E.frame(F.story, t); const r = await fetch(to, { method: "POST", body: F.E.pixels() }); return r.ok; },
  boxes: (t) => F.boxes(t),
};
