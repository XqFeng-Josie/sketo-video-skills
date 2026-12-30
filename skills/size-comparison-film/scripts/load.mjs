// Turns the things of a film into meshes, several at a time, and keeps them so that the next run is quick.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deserialize, serialize } from "node:v8";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { outline, words } from "./item.mjs";
import { make } from "./kit/make.mjs";
import { readLogo } from "./logo.mjs";
import { printed } from "./printed.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), CACHE = join(tmpdir(), "sketo-size-comparison");
const kit = () => { const h = createHash("sha256"); for (const f of [...readdirSync(join(HERE, "kit")).filter((f) => f.endsWith(".mjs")).sort().map((f) => join(HERE, "kit", f)), join(HERE, "logo.mjs"), join(HERE, "printed.mjs")]) h.update(readFileSync(f)); return h.digest("hex"); };

if (!isMainThread && workerData?.job) { const { file, picture, logo, lay } = workerData.job, t = file ? JSON.parse(readFileSync(file, "utf8")) : null, m = t ? make(t, { lay, logo: logo ? readLogo(logo) : undefined }) : make(printed(picture)); for (const p of m.parts) delete p.name; parentPort.postMessage(m); }
const build = (job) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { job } }); w.once("message", ok); w.once("error", no); });

/** Items for the plan: { name, made, o (outline), h (height in metres), way, span, words … } */
export async function load({ film, things, you, notes = [] }) {
  const list = [...things, ...(you ? [you] : [])], K = kit(), jobs = list.map((t) => { const about = t.file ? JSON.parse(readFileSync(t.file, "utf8")) : {}, marked = about.parts?.some((p) => p.mark), logo = marked ? film.logoFile : null, lay = t.way === "length" && !!about.lies, h = createHash("sha256").update(K + lay); for (const f of [t.file, t.picture, logo]) if (f) h.update(readFileSync(f)); return { file: t.file, picture: t.file ? null : t.picture, logo, lay, about, marked, key: h.digest("hex").slice(0, 24) }; }), made = {}, todo = [...new Map(jobs.map((j) => [j.key, j])).values()];
  mkdirSync(CACHE, { recursive: true }); const work = async () => { for (let j; (j = todo.shift()); ) { const f = join(CACHE, `${j.key}.mesh`); if (existsSync(f)) { try { made[j.key] = deserialize(readFileSync(f)); continue; } catch { /* half written: make it again */ } } made[j.key] = await build({ file: j.file, picture: j.picture, logo: j.logo, lay: j.lay }).catch((e) => { throw new Error(`${j.file || j.picture ? basename(j.file ?? j.picture) : "A thing"}: ${e.message}`); }); writeFileSync(f, serialize(made[j.key])); } }; await Promise.all(Array.from({ length: Math.min(6, Math.max(1, availableParallelism() - 2)) }, work));
  const items = list.map((t, i) => {
    const m = made[jobs[i].key], a = jobs[i].about, wide = m.box[1][0] - m.box[0][0]; if (t.way === "length" && wide < 0.6) { t = { ...t, way: "height" }; notes.push(`${t.name} stands upright, so its length is shown as its height.`); }
    const turn = t.turn ?? (t.way === "length" ? a.lies?.turn ?? a.lengthTurn ?? 0 : a.turn) ?? 0, o = outline(m, turn), s = m.span && t.way === "length" ? m.span : [-o.left, o.right], real = t.way === "height" ? t.metres : t.metres / (s[1] - s[0]);
    return { ...t, made: m, o, h: real, span: s, rodAt: m.spanAt, turn, sway: jobs[i].lay ? undefined : a.sway, goes: a.goes ?? "hop", marked: jobs[i].marked, words: { name: t.name, ...words(t, film) }, drawn: t.picture && !t.file ? "your picture, printed on a board" : t.file.startsWith(join(HERE, "..")) ? "from the set" : `your model ${basename(t.file)}` };
  }); return you ? { items: items.slice(0, -1), you: items.at(-1) } : { items, you: null };
}
