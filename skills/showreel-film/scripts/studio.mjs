// The room the film is made in: a local page server, one Chrome, and the prepared pieces. Used by look.mjs and build.mjs.
import { createServer } from "node:http";
import { spawnSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findChrome, launch, removeProfileSync } from "./chrome.mjs";
import { frames, probe, readable } from "./pieces.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), ASSETS = resolve(HERE, "../assets"), TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".svg": "image/svg+xml", ".bmp": "image/bmp", ".gif": "image/gif" };
export const stop = (code, m) => { console.error(m); process.exit(code); };
export function tools() {
  if (Number(process.versions.node.split(".")[0]) < 22) stop(2, `Node.js 22 or newer is needed (this is ${process.version}): https://nodejs.org`);
  for (const t of ["ffmpeg", "ffprobe"]) if (spawnSync(t, ["-version"]).status !== 0) stop(2, `${t} was not found. Install FFmpeg: brew install ffmpeg (macOS), winget install ffmpeg (Windows)`);
  return findChrome() ?? stop(2, "Chrome was not found. Install Google Chrome, or set CHROME_PATH");
}
export async function studio({ W = 1280, H = 720, font } = {}) {
  const chrome = tools(), tmp = mkdtempSync(join(tmpdir(), "showreel-")); let take = null, src = []; mkdirSync(join(tmp, "p"));
  const srv = createServer((q, r) => {
    const u = decodeURIComponent(new URL(q.url, "http://x").pathname); if (u.includes("..")) { r.writeHead(400); return r.end(); }
    if (q.method === "POST") { const c = []; q.on("data", (d) => c.push(d)); q.on("end", () => { const b = Buffer.concat(c); if (u === "/px") take = b; else if (/^\/p\/\d+\/(full|thumb)$/.test(u)) writeFileSync(join(tmp, "p", u.slice(3).replace("/", "-")), b); r.writeHead(204); r.end(); }); return; }
    const m = u.match(/^\/clip\/(\d+)\/(\d+\.jpg)$/), p = u === "/font" ? font : u.startsWith("/src/") ? src[+u.slice(5).split(".")[0]] : u.startsWith("/p/") ? join(tmp, "p", u.slice(3).replace("/", "-")) : m ? join(tmp, `clip-${m[1]}`, m[2]) : u.startsWith("/tmp/") ? join(tmp, u.slice(5)) : ["/score.mjs", "/looks.mjs"].includes(u) ? join(HERE, u) : join(ASSETS, u);
    if (!p || !existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TYPES[extname(p).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" }); createReadStream(p).pipe(r);
  });
  srv.listen(0, "127.0.0.1"); await once(srv, "listening"); const site = `http://127.0.0.1:${srv.address().port}`; let br = null; process.on("exit", () => { try { removeProfileSync(br?.proc, tmp); } catch {} });
  try { br = await launch({ chrome, profile: join(tmp, "chrome"), width: W, height: H, scale: 1, startSeconds: 60, extraArgs: [...(process.platform === "darwin" ? ["--use-angle=metal"] : []), "--ignore-gpu-blocklist"] }); } catch (e) { stop(2, `Chrome didn't start: ${e.message}`); }
  const X = br.session; await X.send("Page.enable"); await X.send("Runtime.enable");
  const call = (fn, ...a) => X.evaluate(`${fn}(${a.map((v) => JSON.stringify(v ?? null)).join(", ")})`), size = (w, h) => X.send("Emulation.setDeviceMetricsOverride", { width: Math.round(w), height: Math.round(h), deviceScaleFactor: 1, mobile: false });
  const go = async (u, ready) => { await X.send("Page.navigate", { url: site + u }); for (let i = 0; i < 400; i++) { if (await X.evaluate(ready).catch(() => false)) return; await new Promise((r) => setTimeout(r, 50)); } stop(3, `${u} didn't start in Chrome`); };
  /** Prepares pieces one by one. seconds(i): how much of a clip is wanted. Returns what the stage needs to know about each. */
  const prepare = async (pieces, { fps = 30, seconds = () => 0, max = 2560, wide = 1920 } = {}) => {
    await go("/prep.html", "!!window.prep"); const out = []; src = [];
    for (const [i, p] of pieces.entries()) {
      let r; try { if (p.kind === "clip") { const need = Math.max(seconds(i), 0.1), f = frames(p, tmp, i, fps, need, wide), one = join(f.dir, `${String(Math.max(1, Math.round(f.n / 2))).padStart(4, "0")}.jpg`); src[i] = one; r = await call("prep", `/src/${i}.jpg`, `/p/${i}`, { max: wide, still: false }); r = { ...r, frames: f.n, loop: /\.gif$/i.test(p.file), from: probe(p.file) }; } else { src[i] = readable(p, tmp, i); r = await call("prep", `/src/${i}${extname(src[i]).toLowerCase()}`, `/p/${i}`, { max }); } } catch (e) { stop(3, e.message); }
      if (r.error) stop(3, `${p.id}: ${r.error} (${p.file})`); out.push({ ...r, id: p.id, title: p.title ?? "", full: `/p/${i}/full`, thumb: `/p/${i}/thumb` });
    } return out;
  };
  return { X, tmp, site, call, size, go, prepare, async px(expr) { take = null; await X.evaluate(expr); return take; }, async snap(to, format = "jpeg") { writeFileSync(to, Buffer.from((await X.send("Page.captureScreenshot", { format, ...(format === "jpeg" ? { quality: 88 } : {}) })).data, "base64")); }, async sheet(html, w, to) { writeFileSync(join(tmp, "sheet.html"), `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:18px;background:#fff;font:15px/1.4 system-ui;color:#222}figure{margin:0}img{display:block}</style>${html}`); await size(w, 900); await go("/tmp/sheet.html", "[...document.images].every((i) => i.complete)"); const h = await X.evaluate("document.documentElement.scrollHeight"); await size(w, h); await this.snap(to); } };
}
