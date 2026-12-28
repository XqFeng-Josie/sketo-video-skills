// Capture screens of a running page (or a local HTML file) at a high pixel density, with every line of
// text and every block on it. The page is only looked at: the skill never signs in and never types.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve, sep } from "node:path";
import { findChrome, launch, removeProfileSync } from "./chrome.mjs";
import { ToolError } from "./image.mjs";

const MIME = { ".html": "text/html", ".htm": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf" };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Serves one folder on 127.0.0.1 so local pages with modules and fonts work. */
export async function serve(root) {
  const srv = createServer((q, r) => {
    const f = resolve(root, "." + decodeURIComponent(q.url.split(/[?#]/)[0]));
    if ((f !== root && !f.startsWith(root + sep)) || !existsSync(f) || !statSync(f).isFile()) return r.writeHead(404).end();
    r.writeHead(200, { "content-type": MIME[extname(f).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" }).end(readFileSync(f));
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r)); return { base: `http://127.0.0.1:${srv.address().port}`, close: () => srv.close() };
}

/** Runs in the page: text lines, and the boxes of things that look like things (cards, pictures, charts, buttons). */
const READ = `(() => {
  const W = innerWidth, H = innerHeight, texts = [], blocks = [], round = (r) => [r.left, r.top, r.width, r.height].map((v) => +v.toFixed(2));
  const seen = (e) => { for (let p = e; p && p !== document.documentElement; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === "none" || s.visibility === "hidden" || +s.opacity < 0.05) return false; } return true; };
  const inside = (r) => r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < W && r.top < H;
  const top = (r, e) => { const q = document.elementFromPoint(Math.min(W - 1, Math.max(0, r.left + r.width / 2)), Math.min(H - 1, Math.max(0, r.top + r.height / 2))); return !q || q === e || e.contains(q) || q.contains(e); };
  const add = (t, r, e) => { t = t.replace(/\\s+/g, " ").trim(); if (t && inside(r) && top(r, e)) texts.push({ t, x: r.left, y: r.top, w: r.width, h: r.height, size: parseFloat(getComputedStyle(e).fontSize) }); };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode()); ) {
    const e = n.parentElement; if (!n.data.trim() || !e || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(e.tagName) || !seen(e)) continue;
    if (e.closest("svg")) { if (e.closest("text")) add(n.data, e.getBoundingClientRect(), e); continue; }
    const g = document.createRange(); if (getComputedStyle(e).writingMode !== "horizontal-tb") { g.selectNodeContents(n); const r = g.getBoundingClientRect(); add(n.data, r, e); continue; } let line = null, from = 0; const chars = n.data.length;
    if (chars > 4000) continue;
    for (let i = 0; i < chars; i++) { g.setStart(n, i); g.setEnd(n, i + 1); const r = g.getClientRects()[0]; if (!r || !r.width) continue; if (line && Math.abs(r.top - line.top) > r.height * 0.5) { add(n.data.slice(from, i), line, e); line = null; } if (!line) { line = { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; from = i; } line.right = Math.max(line.right, r.right); line.left = Math.min(line.left, r.left); line.bottom = Math.max(line.bottom, r.bottom); line.width = line.right - line.left; line.height = line.bottom - line.top; }
    if (line) add(n.data.slice(from), line, e);
  }
  for (const e of document.querySelectorAll("input,textarea")) if (seen(e) && (e.value || e.placeholder) && e.type !== "password") add(e.value || e.placeholder, e.getBoundingClientRect(), e);
  const kinds = /^(IMG|SVG|CANVAS|VIDEO|BUTTON|TABLE|PICTURE|svg)$/;
  for (const e of document.body.querySelectorAll("*")) {
    if (e.closest("svg") && e.tagName !== "svg") continue; const r = e.getBoundingClientRect(); if (!inside(r) || r.width < 16 || r.height < 12 || r.width * r.height > 0.9 * W * H) continue;
    const s = getComputedStyle(e), painted = (s.backgroundColor !== "rgba(0, 0, 0, 0)" && s.backgroundColor !== "transparent") || s.backgroundImage !== "none" || parseFloat(s.borderTopWidth) + parseFloat(s.borderLeftWidth) > 1;
    if ((painted || kinds.test(e.tagName) || e.children.length > 1) && seen(e)) blocks.push(round(r));
  }
  return { texts: texts.map((t) => ({ ...t, x: +t.x.toFixed(2), y: +t.y.toFixed(2), w: +t.w.toFixed(2), h: +t.h.toFixed(2) })), blocks, pictures: [...document.querySelectorAll("canvas,img")].filter((e) => inside(e.getBoundingClientRect())).length };
})()`;

/** items: [{page, width, height, density, do, hide, file}]. Fills in texts and blocks and writes each PNG. */
export async function capture(items, { profile, dir }) {
  const chrome = findChrome(); if (!chrome) throw new ToolError("Google Chrome, Chromium or Edge was not found. Install one, or set CHROME_PATH.");
  const servers = new Map(), c = await launch({ chrome, profile, width: 1440, height: 900, scale: 2, extraArgs: ["--force-color-profile=srgb"] }), out = [], ev = (s) => c.session.evaluate(s);
  try {
    for (const it of items) {
      let url = it.page;
      if (!/^https?:\/\//.test(url)) {
        const [, path, rest] = url.match(/^([^?#]*)(.*)$/), f = resolve(dir, path); if (!existsSync(f)) throw new Error(`${it.id}: ${path} doesn't exist`);
        const root = resolve(dirname(f), it.root ?? "."); if (!servers.has(root)) servers.set(root, await serve(root));
        url = `${servers.get(root).base}/${f.slice(root.length + 1).split(sep).map(encodeURIComponent).join("/") || basename(f)}${rest}`;
      }
      // a fresh address each time, so a page that only reads its #hash at the start is loaded again
      await c.session.send("Page.navigate", { url: "about:blank" }); await wait(60);
      await c.session.send("Emulation.setDeviceMetricsOverride", { width: it.width, height: it.height, deviceScaleFactor: it.density, mobile: false }); await c.session.send("Emulation.setScrollbarsHidden", { hidden: true });
      const nav = await c.session.send("Page.navigate", { url }); if (nav?.errorText) throw new Error(`${it.id}: ${it.page} didn't open (${nav.errorText}). Is the app running?`);
      for (let i = 0; ; i++) { await wait(100); if (await ev(`document.readyState==="complete" && location.href!=="about:blank"`).catch(() => false)) break; if (i > 200) throw new Error(`${it.id}: ${it.page} didn't finish loading`); }
      await ev(`Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 4000))]).then(() => 1)`);
      await wait(it.wait ?? 600);
      for (const step of it.do ?? []) {
        if (step.click) { const ok = await ev(`(() => { const q = ${JSON.stringify(step.click)}, all = [...document.querySelectorAll("button,a,[role=button],[role=tab],label,li,td,div,span")]; let e = null; try { e = document.querySelector(q); } catch {} e ??= all.filter((x) => x.textContent.trim() === q).pop(); if (!e) return false; e.click(); return true; })()`); if (!ok) throw new Error(`${it.id}: nothing to click for "${step.click}"`); }
        if (step.scroll != null) await ev(`scrollTo(0, ${Number(step.scroll)}), 1`);
        await wait(step.wait ?? 500);
      }
      if (it.hide?.length) await ev(`(() => { const s = document.createElement("style"); s.textContent = ${JSON.stringify(it.hide.map((h) => `${h}{visibility:hidden!important}`).join("\n"))}; document.head.append(s); return 1; })()`);
      await ev(`(() => { document.activeElement?.blur?.(); const s = document.createElement("style"); s.textContent = "*{caret-color:transparent!important}"; document.head.append(s); return 1; })()`);
      const { data } = await c.session.send("Page.captureScreenshot", { format: "png" }); writeFileSync(it.file, Buffer.from(data, "base64"));
      out.push({ ...(await ev(READ)), title: await ev("document.title") });
    }
  } finally { c.close(); for (const s of servers.values()) s.close(); removeProfileSync(c.proc, profile); }
  return out;
}

/** The stage page and its picture sources, for render.mjs. */
export { MIME };
export const readJson = (f) => JSON.parse(readFileSync(f, "utf8")), under = (dir, f) => join(dir, f);
