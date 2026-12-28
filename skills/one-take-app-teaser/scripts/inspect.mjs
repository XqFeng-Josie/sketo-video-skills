#!/usr/bin/env node
// Look at the screens before planning a film: captures or reads every shot, marks up its regions with
// numbers, lists what neighbouring screens share and how good a cut on it would be, and points out
// private things. Reads the same teaser.json as render.mjs; only "shots" is needed.
//   node scripts/inspect.mjs teaser.json [--out DIR] [--order] [--fresh]
// --order: compare every pair of screens and suggest the order whose cuts carry best (slower).
// Writes DIR/screens/<id>.jpg, DIR/pairs.jpg and DIR/inspect.md. Exit codes as in render.mjs.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { findChrome, launch, removeProfileSync } from "./chrome.mjs";
import { stageFor } from "./direct.mjs";
import { bestOrder, matches, privateIn } from "./make.mjs";
import { grade, withPictures } from "./match.mjs";
import { ToolError } from "./image.mjs";
import { ocrTool } from "./ocr.mjs";
import { prepare } from "./shots.mjs";
import { readSpec, SpecError } from "./spec.mjs";

const args = process.argv.slice(2), flag = (n) => args.includes("--" + n), log = (...a) => console.log(...a), fail = (code, lines) => { for (const l of [].concat(lines)) console.error(l); process.exit(code); };
const oi = args.indexOf("--out"), specFile = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--out"); if (!specFile || !existsSync(specFile)) fail(1, specFile ? `${specFile} doesn't exist` : "usage: node scripts/inspect.mjs teaser.json [--out DIR] [--order] [--fresh]");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), pct = (v) => Math.round(v * 100) + "%";
try {
  const dir = dirname(resolve(specFile)); let raw; try { raw = JSON.parse(readFileSync(specFile, "utf8")); } catch (e) { fail(1, `${specFile} isn't valid JSON: ${e.message}`); }
  // matches the user has already chosen don't matter here, and may refer to numbers that don't exist yet
  const spec = readSpec({ name: "Draft", ...raw, shots: (raw.shots ?? []).map(({ match: _m, show: _s, ...s }) => s) }), out = resolve(oi < 0 ? "out" : args[oi + 1]), work = join(out, ".work"); mkdirSync(join(out, "screens"), { recursive: true });
  const shots = await prepare(spec, dir, work, { fresh: flag("fresh"), log }), stage = stageFor(spec, shots), H = Math.round(stage.H * (1 - stage.always)); shots.forEach(withPictures);
  const md = [`# ${raw.name ?? "Screens"}`, "", ...stage.notes.map((n) => `- ${n}`), "", "| Screen | Pixels | Density | Closest zoom that stays sharp | Words read by |", "|---|---|---|---|---|"];
  for (const s of shots) md.push(`| ${s.id} | ${s.px.join(" x ")} | ${+s.density.toFixed(2)}x${s.kind === "page" ? "" : raw.shots.find((q, i) => (q.id ?? `screen-${i + 1}`) === s.id)?.width ? "" : " (guessed; give \"width\", the page's width in CSS px, if it's wrong)"} | ${Math.max(1, (s.density * s.size[0]) / stage.W).toFixed(1)}x | ${{ page: "the page itself", vision: "macOS text recognition", tesseract: "Tesseract", none: "nobody (no text recognition here)" }[s.textsFrom]} |`);
  const pairs = [], pairOf = (a, b) => { log(`comparing ${shots[a].id} and ${shots[b].id}`); return matches(shots[a], shots[b], stage, work); };
  for (let k = 1; k < shots.length; k++) pairs.push({ a: k - 1, b: k, m: pairOf(k - 1, k).slice(0, 4) });
  md.push("", "## What neighbouring screens share", "", "\"Carries\" is the share of the picture that is the same before and after the cut: 30% or more is strong, 18-30% fair, less looks like a jump.", "");
  for (const { a, b, m } of pairs) { md.push(`**${shots[a].id} > ${shots[b].id}**`, ""); if (!m.length) md.push("- nothing in common was found"); for (const q of m) md.push(`- ${q.what}: carries ${pct(q.score)} (${grade(q.score)}), ${(q.to[2] / q.from[2]).toFixed(2)}x as big${q.needs?.length ? `. Not possible yet: ${q.needs.join("; ")}` : ""}. \`{"from": [${q.from}], "to": [${q.to}]}\``); md.push(""); }
  if (flag("order") && shots.length > 2 && shots.length <= 7) {
    const v = new Map(); for (let a = 0; a < shots.length; a++) for (let b = a + 1; b < shots.length; b++) v.set(`${a}.${b}`, pairOf(a, b)[0]?.score ?? 0); const best = bestOrder(shots.length, (a, b) => v.get(`${Math.min(a, b)}.${Math.max(a, b)}`));
    const line = best.slice(1).map((b, i) => `${shots[best[i]].id} > ${shots[b].id} ${pct(v.get(`${Math.min(best[i], b)}.${Math.max(best[i], b)}`))}`).join(", "); md.push("## Order that carries best", "", `${best.map((i) => shots[i].id).join(" > ")} (${line})`, "", "Only a suggestion: the order should also tell the product's story.", "");
  }
  const priv = privateIn(shots, spec.allow); md.push("## Private things on the screens", ""); if (!shots.some((s) => s.textsFrom !== "none")) md.push("- not checked: no text recognition on this computer. Look through the screens yourself.");
  const seen = new Map(); for (const p of priv) { const k = `${p.kind}: ${p.value}`; seen.set(k, { level: p.level, on: (seen.get(k)?.on ?? new Set()).add(p.shot) }); } for (const [k, v] of seen) md.push(`- ${v.level === "must" ? "**must be masked or allowed** " : "ask "}${k} (${[...v.on].join(", ")})`); if (!priv.length) md.push("- nothing found. It only knows emails, keys, phone and card numbers, internal addresses and likely names; look through the screens too.");
  // pictures: every screen with its numbers, and both sides of every possible cut
  const chrome = findChrome(); if (!chrome) throw new ToolError("Google Chrome, Chromium or Edge was not found. Install one, or set CHROME_PATH.");
  const srv = createServer((q, r) => { const m = q.url.match(/^\/s\/(\d+)$/); if (!m) return r.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><meta charset=utf-8><body style='margin:0;background:#fff'>"); r.writeHead(200, { "content-type": "image/png" }).end(readFileSync(shots[+m[1]].file)); }); await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const profile = join(work, ".chrome-" + process.pid), c = await launch({ chrome, profile, width: 1600, height: 1000, scale: 1, url: `http://127.0.0.1:${srv.address().port}/` });
  const snap = async (html, w, h, file) => { await c.session.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await c.session.evaluate(`(async () => { document.body.innerHTML = ${JSON.stringify(html)}; await Promise.all([...document.images].map((i) => i.decode())); return 1; })()`); const { data } = await c.session.send("Page.captureScreenshot", { format: "jpeg", quality: 86 }); writeFileSync(file, Buffer.from(data, "base64")); };
  try {
    for (const [i, s] of shots.entries()) {
      const phone = s.size[1] > s.size[0] * 1.3, w = phone ? 760 : 1600, k = w / s.size[0], h = Math.round(s.size[1] * k);
      await snap(`<div style="position:relative;width:${w}px;height:${h}px"><img src="/s/${i}" style="width:100%;display:block">${s.regions.map((r) => { const [x, y, bw, bh] = r.box.map((v) => v * k); return `<i style="position:absolute;left:${x}px;top:${y}px;width:${bw}px;height:${bh}px;outline:2px solid #e0218a"></i><b style="position:absolute;left:${x}px;top:${y}px;background:#e0218a;color:#fff;font:700 15px/19px Arial;padding:0 5px">${r.n}</b>`; }).join("")}</div>`, w, h, join(out, "screens", `${s.id}.jpg`));
    }
    const view = (i, r, z, centre, w, h, k) => { const s = shots[i]; return `<div style="position:relative;overflow:hidden;width:${w}px;height:${h}px;background:#999"><img src="/s/${i}" style="position:absolute;width:${s.size[0] * z * k}px;left:${w / 2 - centre[0] * z * k}px;top:${h / 2 - centre[1] * z * k}px"><i style="position:absolute;left:${w / 2 + (r[0] - centre[0]) * z * k}px;top:${h / 2 + (r[1] - centre[1]) * z * k}px;width:${r[2] * z * k}px;height:${r[3] * z * k}px;outline:3px solid #e0218a"></i></div>`; };
    const rows = pairs.flatMap(({ a, b, m }) => m.filter((q) => q.z).slice(0, 3).map((q) => ({ a, b, q }))), k = (stage.W > H ? 480 : 230) / stage.W, vw = Math.round(stage.W * k), vh = Math.round(H * k), cols = stage.W > H ? 1 : 2;
    const cell = ({ a, b, q }) => { const mid = (r) => [r[0] + r[2] / 2, r[1] + r[3] / 2], za = q.z * q.r, ca = mid(q.from), cb = mid(q.to), at = [0, 1].map((d) => ca[d] + ((q.centre[d] - cb[d]) * q.z) / za); return `<div style="display:flex;gap:10px;margin:0 0 16px">${view(a, q.from, za, at, vw, vh, k)}${view(b, q.to, q.z, q.centre, vw, vh, k)}<div style="font:15px/21px Arial;width:240px"><b>${esc(shots[a].id)} &gt; ${esc(shots[b].id)}</b><br>${esc(q.what)}<br>carries ${pct(q.score)}, ${grade(q.score)}</div></div>`; };
    if (rows.length) await snap(`<div style="padding:16px;columns:${cols}">${rows.map(cell).join("")}</div>`, (vw * 2 + 290) * cols + 16, Math.min(16000, Math.ceil(rows.length / cols) * (vh + 16) + 32), join(out, "pairs.jpg"));
  } finally { c.close(); srv.close(); removeProfileSync(c.proc, profile); }
  writeFileSync(join(out, "inspect.md"), md.join("\n") + "\n"); log(md.join("\n")); log(`in ${out}: screens/ (every screen with numbered regions), pairs.jpg (both sides of each possible cut), inspect.md${ocrTool() ? "" : "; words in screenshots were not read"}`); process.exit(0);
} catch (e) { if (e instanceof SpecError) fail(1, e.list); if (e instanceof ToolError) fail(2, e.message); if (process.env.OTA_DEBUG) throw e; fail(1, e.message); }
