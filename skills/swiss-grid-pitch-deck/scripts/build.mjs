#!/usr/bin/env node
// Build a Swiss-grid deck from deck.json.
//
//   node build.mjs <deck.json> <output folder> [--no-export]
//
// Writes deck.html (one self-contained file: fonts embedded, works offline, arrow keys to
// navigate), then, using local headless Chrome, checks every slide for overflowing text and
// exports deck.pdf and slides/slide-NN.png, all in one Chrome driven over the DevTools protocol
// (Node 22+). No network, no npm packages; writes only to the output folder (and a temporary
// Chrome profile). Exit codes: 0 ok, 1 bad input, 2 Chrome missing or won't start (deck.html is
// still written), 3 slides whose text doesn't fit (shorten them and run again), 4 Chrome failed
// while exporting (run again).

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolvePalette } from "./palette.mjs";
import { findChrome, launch } from "./chrome.mjs";

const W = 1920;
const H = 1080;
const HERE = dirname(fileURLToPath(import.meta.url));
const font = (f) => readFileSync(resolve(HERE, "../assets/fonts", f)).toString("base64");

const LAYOUTS = ["title", "statement", "bignumber", "columns", "bars", "line", "list", "quote", "timeline", "closing"];

function fail(code, msg) {
  console.error(msg);
  process.exit(code);
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (v) => typeof v === "number" && Number.isFinite(v);

function validate(d) {
  const e = [];
  if (!d || typeof d !== "object") return ["deck.json must be an object"];
  if (!d.title) e.push("title is required");
  if (d.accent && !/^#[0-9a-fA-F]{6}$/.test(d.accent)) e.push("accent must be a hex colour like #E5322D");
  if (!Array.isArray(d.slides) || d.slides.length < 3 || d.slides.length > 30) return [...e, "slides must be a list of 3 to 30 slides"];
  d.slides.forEach((s, i) => {
    const at = `slide ${i + 1} (${s.layout})`;
    if (!LAYOUTS.includes(s.layout)) return e.push(`slide ${i + 1}: layout must be one of ${LAYOUTS.join(", ")}`);
    const need = { title: ["title"], statement: ["text"], bignumber: ["number", "label"], columns: ["title", "items"], bars: ["title", "data"], line: ["title", "data"], list: ["title", "items"], quote: ["text"], timeline: ["title", "items"], closing: ["title"] }[s.layout];
    for (const k of need) if (s[k] === undefined || s[k] === "") e.push(`${at}: ${k} is required`);
    if (s.layout === "columns" && Array.isArray(s.items) && (s.items.length < 2 || s.items.length > 4)) e.push(`${at}: columns needs 2 to 4 items`);
    if (s.layout === "list" && Array.isArray(s.items) && (s.items.length < 2 || s.items.length > 6)) e.push(`${at}: list needs 2 to 6 items`);
    if (s.layout === "timeline" && Array.isArray(s.items) && (s.items.length < 2 || s.items.length > 6)) e.push(`${at}: timeline needs 2 to 6 items`);
    if ((s.layout === "bars" || s.layout === "line") && Array.isArray(s.data)) {
      if (s.data.length < 2 || s.data.length > 12) e.push(`${at}: data needs 2 to 12 points`);
      if (!s.data.every((p) => p && p.label !== undefined && num(p.value))) e.push(`${at}: every data point needs a label and a numeric value`);
    }
  });
  return e;
}

const fmt = (v, unit = "") => {
  const s = Math.abs(v) >= 1e6 ? `${+(v / 1e6).toFixed(2)}M` : Math.abs(v) >= 1e4 ? `${+(v / 1e3).toFixed(1)}k` : (+v.toFixed(2)).toLocaleString("en-US");
  return unit === "$" ? `$${s}` : unit === "%" ? `${s}%` : unit ? `${s} ${unit}` : s;
};

function bars(s) {
  const cw = 1440, ch = 380, max = Math.max(...s.data.map((p) => p.value), 0) || 1;
  const n = s.data.length, gap = 28, bw = (cw - gap * (n - 1)) / n;
  const hi = s.highlight ?? n - 1;
  return `<svg class="chart" viewBox="0 0 ${cw} ${ch + 90}" role="img" aria-label="${esc(s.title)}">${s.data
    .map((p, i) => {
      const h = Math.max(4, (p.value / max) * (ch - 64)), x = i * (bw + gap), y = ch - h; // 64: room for the tallest bar's label under the headline
      return `<rect x="${x}" y="${y}" width="${bw}" height="${h}" class="${i === hi ? "bar hi" : "bar"}"/><text x="${x}" y="${y - 18}" class="val">${esc(fmt(p.value, s.unit))}</text><text x="${x}" y="${ch + 56}" class="lab">${esc(p.label)}</text>`;
    })
    .join("")}<line x1="0" y1="${ch}" x2="${cw}" y2="${ch}" class="axis"/></svg>`;
}

function line(s) {
  const cw = 1440, ch = 380, vals = s.data.map((p) => p.value);
  const max = Math.max(...vals), min = Math.min(0, ...vals), span = max - min || 1, n = s.data.length;
  const pt = (p, i) => [(i / (n - 1)) * (cw - 40) + 20, ch - ((p.value - min) / span) * (ch - 80)]; // 80: room for the end label
  const pts = s.data.map(pt);
  const last = pts.at(-1);
  return `<svg class="chart" viewBox="0 0 ${cw} ${ch + 90}" role="img" aria-label="${esc(s.title)}"><line x1="0" y1="${ch}" x2="${cw}" y2="${ch}" class="axis"/><polyline points="${pts.map((p) => p.join(",")).join(" ")}" class="ln"/>${pts
    .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i === n - 1 ? 14 : 7}" class="${i === n - 1 ? "dot hi" : "dot"}"/><text x="${x}" y="${ch + 56}" class="lab" text-anchor="middle">${esc(s.data[i].label)}</text>`)
    .join("")}<text x="${last[0] - 24}" y="${last[1] - 34}" class="val" text-anchor="end">${esc(fmt(s.data.at(-1).value, s.unit))}</text></svg>`;
}

function slideHtml(s, i, total, deck) {
  const head = `<header class="head"><span>${esc(deck.title)}</span><span class="pg">${String(i + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}</span></header>`;
  const foot = deck.footer ? `<footer class="foot">${esc(deck.footer)}</footer>` : "";
  const kicker = s.kicker ? `<p class="kicker">${esc(s.kicker)}</p>` : "";
  const note = s.note ? `<p class="note">${esc(s.note)}</p>` : "";
  let body;
  switch (s.layout) {
    case "title":
      body = `<div class="fill title-slide fit"><div class="bar-accent"></div>${kicker}<h1 class="t-xxl" data-max="190" data-min="96">${esc(s.title)}</h1>${s.subtitle ? `<p class="lede">${esc(s.subtitle)}</p>` : ""}</div>`;
      break;
    case "statement":
      body = `<div class="fill center fit">${kicker}<p class="t-xl" data-max="124" data-min="64">${esc(s.text)}</p>${note}</div>`;
      break;
    case "bignumber":
      body = `<div class="fill grid2 fit"><div class="big accent" data-max="420" data-min="200">${esc(s.number)}</div><div class="col-r">${kicker}<p class="t-l" data-max="72" data-min="44">${esc(s.label)}</p>${note}</div></div>`;
      break;
    case "columns":
      body = `<div class="fill fit">${kicker}<h2 class="t-l" data-max="88" data-min="52">${esc(s.title)}</h2><div class="cols c${s.items.length}">${s.items
        .map((it, k) => `<div class="colitem"><span class="idx accent">${String(k + 1).padStart(2, "0")}</span><h3>${esc(it.title)}</h3><p data-max="34" data-min="26">${esc(it.body ?? "")}</p></div>`)
        .join("")}</div></div>`;
      break;
    case "bars":
    case "line":
      body = `<div class="fill fit">${kicker}<h2 class="t-l" data-max="80" data-min="48">${esc(s.title)}</h2>${s.layout === "bars" ? bars(s) : line(s)}${note}</div>`;
      break;
    case "list":
      body = `<div class="fill grid2 fit"><div>${kicker}<h2 class="t-l" data-max="96" data-min="52">${esc(s.title)}</h2></div><ol class="list">${s.items.map((t) => `<li data-max="44" data-min="28">${esc(t)}</li>`).join("")}</ol></div>`;
      break;
    case "quote":
      body = `<div class="fill center fit"><div class="qmark accent">“</div><blockquote class="t-xl" data-max="104" data-min="56">${esc(s.text)}</blockquote>${s.who ? `<p class="who">${esc(s.who)}</p>` : ""}</div>`;
      break;
    case "timeline":
      body = `<div class="fill fit">${kicker}<h2 class="t-l" data-max="88" data-min="52">${esc(s.title)}</h2><ol class="tl n${s.items.length}">${s.items
        .map((it) => `<li><span class="when accent">${esc(it.when)}</span><span class="what" data-max="34" data-min="24">${esc(it.what)}</span></li>`)
        .join("")}</ol></div>`;
      break;
    case "closing":
      body = `<div class="fill title-slide fit"><div class="bar-accent"></div><h2 class="t-xxl" data-max="170" data-min="88">${esc(s.title)}</h2>${s.contact ? `<p class="lede">${esc(s.contact)}</p>` : ""}</div>`;
      break;
  }
  return `<section class="slide l-${s.layout}" data-i="${i}">${head}${body}${foot}</section>`;
}

function css(c) {
  return `
@font-face { font-family: "Inter Tight"; src: url(data:font/ttf;base64,${font("InterTight.ttf")}) format("truetype"); font-weight: 100 900; }
@font-face { font-family: "Inter"; src: url(data:font/ttf;base64,${font("Inter.ttf")}) format("truetype"); font-weight: 100 900; }
:root { --accent: ${c.accent}; --ink: ${c.ink}; --soft: ${c.soft}; --line: ${c.line}; --bg: ${c.bg}; --m: 120px; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { height: 100%; background: #1a1a1a; }
body { font-family: "Inter", system-ui, sans-serif; color: var(--ink); -webkit-font-smoothing: antialiased; overflow: hidden; }
#viewport { position: fixed; inset: 0; display: grid; place-items: center; }
#stage { width: ${W}px; height: ${H}px; position: relative; transform-origin: center center; flex: none; }
.slide { position: absolute; inset: 0; background: var(--bg); padding: 88px var(--m) 80px; display: flex; flex-direction: column; visibility: hidden; opacity: 0; transition: opacity .35s ease; }
.slide.active { visibility: visible; opacity: 1; }
.head { display: flex; justify-content: space-between; font-size: 24px; font-weight: 500; color: var(--soft); border-top: 4px solid var(--line); padding-top: 18px; }
.head .pg { font-variant-numeric: tabular-nums; color: var(--ink); font-weight: 600; }
.foot { font-size: 22px; color: var(--soft); }
.fill { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: center; padding: 40px 0 24px; overflow: hidden; }
.center { justify-content: center; }
.accent { color: var(--accent); }
.kicker { font-size: 30px; font-weight: 600; color: var(--accent); margin-bottom: 28px; }
h1, h2, h3, .t-xl, .t-xxl, .t-l, .big, blockquote { font-family: "Inter Tight", "Inter", sans-serif; }
.t-xxl { font-weight: 800; line-height: 0.92; letter-spacing: -0.045em; max-width: 15ch; }
.t-xl { font-weight: 700; line-height: 1.02; letter-spacing: -0.035em; max-width: 22ch; }
.t-l { font-weight: 700; line-height: 1.02; letter-spacing: -0.03em; max-width: 24ch; }
.lede { margin-top: 40px; font-size: 40px; line-height: 1.3; color: var(--soft); max-width: 40ch; }
.note { margin-top: 32px; font-size: 28px; line-height: 1.4; color: var(--soft); max-width: 60ch; }
.bar-accent { width: 160px; height: 22px; background: var(--accent); margin-bottom: 56px; }
.title-slide { justify-content: flex-end; padding-bottom: 40px; }
.grid2 { display: grid; grid-template-columns: 7fr 5fr; gap: 80px; align-items: center; }
.big { font-weight: 800; line-height: 0.85; letter-spacing: -0.06em; white-space: nowrap; }
.col-r .t-l { max-width: 18ch; }
.cols { margin-top: 64px; display: grid; gap: 56px; }
.cols.c2 { grid-template-columns: repeat(2, 1fr); } .cols.c3 { grid-template-columns: repeat(3, 1fr); } .cols.c4 { grid-template-columns: repeat(4, 1fr); }
.colitem { border-top: 3px solid var(--line); padding-top: 24px; }
.colitem .idx { font-size: 26px; font-weight: 700; font-variant-numeric: tabular-nums; }
.colitem h3 { margin-top: 18px; font-size: 44px; line-height: 1.05; letter-spacing: -0.025em; font-weight: 700; }
.colitem p { margin-top: 18px; line-height: 1.45; color: var(--soft); }
.chart { margin-top: 56px; width: 1440px; max-width: 100%; height: auto; max-height: 560px; overflow: visible; }
.chart .bar { fill: ${c.bar}; } .chart .bar.hi { fill: var(--accent); }
.chart .val { font: 700 34px "Inter Tight", sans-serif; fill: var(--ink); }
.chart .lab { font: 500 26px "Inter", sans-serif; fill: var(--soft); }
.chart .axis { stroke: var(--line); stroke-width: 3; }
.chart .ln { fill: none; stroke: var(--ink); stroke-width: 6; stroke-linejoin: round; }
.chart .dot { fill: var(--ink); } .chart .dot.hi { fill: var(--accent); }
.list { list-style: none; counter-reset: n; display: flex; flex-direction: column; gap: 28px; }
.list li { counter-increment: n; display: grid; grid-template-columns: 72px 1fr; line-height: 1.3; border-top: 2px solid var(--line); padding-top: 20px; font-weight: 500; }
.list li::before { content: counter(n, decimal-leading-zero); color: var(--accent); font-weight: 700; font-size: 26px; padding-top: 8px; }
.qmark { font: 800 260px/0.7 "Inter Tight", sans-serif; height: 130px; }
.who { margin-top: 40px; font-size: 32px; color: var(--soft); }
.tl { list-style: none; margin-top: 72px; display: grid; gap: 40px; grid-auto-flow: column; grid-auto-columns: 1fr; border-top: 3px solid var(--line); }
.tl li { padding-top: 28px; position: relative; }
.tl li::before { content: ""; position: absolute; top: -13px; left: 0; width: 22px; height: 22px; background: var(--accent); }
.tl .when { display: block; font: 800 40px "Inter Tight", sans-serif; letter-spacing: -0.02em; }
.tl .what { display: block; margin-top: 14px; line-height: 1.4; color: var(--soft); }
#progress { position: fixed; left: 0; bottom: 0; height: 4px; background: var(--accent); transition: width .3s ease; z-index: 2; }
@media (prefers-reduced-motion: reduce) { .slide { transition: none; } }
@page { size: ${W}px ${H}px; margin: 0; }
@media print {
  html, body { background: #fff; overflow: visible; height: auto; }
  #viewport { position: static; display: block; }
  #stage { transform: none !important; width: auto; height: auto; }
  .slide { position: relative; visibility: visible; opacity: 1; width: ${W}px; height: ${H}px; break-after: page; transition: none; }
  #progress { display: none; }
}`;
}

const JS = `
const slides = [...document.querySelectorAll(".slide")];
const stage = document.getElementById("stage");
const progress = document.getElementById("progress");
function fitStage() { const s = Math.min(innerWidth / ${W}, innerHeight / ${H}); stage.style.transform = "scale(" + s + ")"; }
let cur = 0;
function show(n) {
  cur = Math.max(0, Math.min(slides.length - 1, n));
  slides.forEach((el, i) => el.classList.toggle("active", i === cur));
  progress.style.width = ((cur + 1) / slides.length) * 100 + "%";
  history.replaceState(null, "", "#" + (cur + 1));
}
addEventListener("resize", fitStage);
addEventListener("keydown", (e) => {
  if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) { e.preventDefault(); show(cur + 1); }
  if (["ArrowLeft", "PageUp", "Backspace"].includes(e.key)) { e.preventDefault(); show(cur - 1); }
  if (e.key === "Home") show(0);
  if (e.key === "End") show(slides.length - 1);
});
document.addEventListener("click", (e) => show(cur + (e.clientX > innerWidth / 3 ? 1 : -1)));
let tx = null;
document.addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; }, { passive: true });
document.addEventListener("touchend", (e) => { if (tx === null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1)); tx = null; });
// Shrink text that doesn't fit its slide; record what still overflows for the build check.
document.fonts.ready.then(() => {
  const over = [];
  slides.forEach((sl, i) => {
    sl.style.visibility = "visible";
    for (const el of sl.querySelectorAll("[data-max]")) {
      const box = el.closest(".fit");
      let size = +el.dataset.max;
      const min = +el.dataset.min;
      el.style.fontSize = size + "px";
      while ((box.scrollHeight > box.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) && size > min) { size -= 2; el.style.fontSize = size + "px"; }
    }
    const box = sl.querySelector(".fit");
    if (box && box.scrollHeight > box.clientHeight + 1) over.push(i + 1);
    sl.style.visibility = "";
  });
  document.body.dataset.overflow = over.join(",");
  document.body.dataset.ready = "1";
});
const q = new URLSearchParams(location.search);
// Exports pass ?slide=N; the progress bar is for presenting only.
if (q.has("slide")) progress.style.display = "none";
fitStage();
show((+q.get("slide") || +location.hash.slice(1) || 1) - 1);
`;

function deckHtml(d, tokens) {
  const total = d.slides.length;
  return `<!doctype html><html lang="${esc(d.lang ?? "en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(d.title)}</title><style>${css(tokens)}</style></head><body><div id="viewport"><div id="stage">${d.slides
    .map((s, i) => slideHtml(s, i, total, d))
    .join("")}</div></div><div id="progress"></div><script>${JS}</script></body></html>`;
}

async function main() {
  const args = process.argv.slice(2);
  const noExport = args.includes("--no-export");
  const [input, out] = args.filter((a) => !a.startsWith("--"));
  if (!input || !out) fail(1, "usage: node build.mjs <deck.json> <output folder> [--no-export]");
  let d;
  try {
    d = JSON.parse(readFileSync(input, "utf8"));
  } catch (e) {
    fail(1, `cannot read ${input}: ${e.message}`);
  }
  const pal = resolvePalette(d);
  const errors = [...validate(d), ...pal.errors];
  if (errors.length) fail(1, `deck.json has problems:\n- ${errors.join("\n- ")}`);

  const outDir = resolve(out);
  mkdirSync(outDir, { recursive: true });
  const htmlPath = join(outDir, "deck.html");
  for (const w of pal.warnings) console.error(`warning: ${w}`);
  writeFileSync(htmlPath, deckHtml(d, pal.tokens));
  console.log(`deck.html (${d.slides.length} slides)`);
  if (noExport) return;

  const chrome = findChrome();
  const needChrome = "deck.html is ready, but exporting PDF and PNGs needs Google Chrome, Chromium or Edge. Install Chrome from https://www.google.com/chrome/ or set CHROME_PATH, then run again.";
  if (!chrome) fail(2, needChrome);
  const url = pathToFileURL(htmlPath).href;
  const profile = mkdtempSync(join(tmpdir(), "swiss-deck-chrome-"));
  let browser;
  try {
    browser = await launch({ chrome, profile, width: W, height: H, scale: 1 });
  } catch (e) {
    rmSync(profile, { recursive: true, force: true });
    fail(2, `Chrome at ${chrome} didn't start (${e.message}). ${needChrome}`);
  }
  // wait for Chrome to exit before removing its profile folder
  const stop = () => new Promise((done) => { if (browser.proc.exitCode !== null) return done(); const t = setTimeout(done, 3000); browser.proc.once("exit", () => { clearTimeout(t); done(); }); browser.close(); });
  const cleanup = async () => { await stop(); try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch {} };
  const { session } = browser;
  const open = async (u) => {
    const loaded = new Promise((r) => { const off = session.on("Page.loadEventFired", () => { off(); r(); }); });
    await session.send("Page.navigate", { url: u });
    await loaded;
    // the deck's own script sets data-ready once fonts are in and every slide is fitted; then let
    // the slide's fade-in transition finish, or the screenshot catches it half-way
    await session.evaluate(`new Promise((ok) => { const t0 = Date.now(); (function w() { if (document.body && document.body.dataset.ready) Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))).then(() => requestAnimationFrame(() => requestAnimationFrame(() => ok(true)))); else if (Date.now() - t0 > 20000) ok(false); else setTimeout(w, 20); })(); })`);
  };
  let over = "";
  try {
    await session.send("Page.enable");
    await session.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    mkdirSync(join(outDir, "slides"), { recursive: true });
    for (let i = 1; i <= d.slides.length; i++) {
      await open(`${url}?slide=${i}`);
      if (i === 1) over = await session.evaluate(`document.body.dataset.overflow || ""`);
      const shot = await session.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
      writeFileSync(join(outDir, "slides", `slide-${String(i).padStart(2, "0")}.png`), Buffer.from(shot.data, "base64"));
    }
    console.log(`slides/slide-01.png … slide-${String(d.slides.length).padStart(2, "0")}.png`);
    await open(url);
    const pdf = await session.send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
    writeFileSync(join(outDir, "deck.pdf"), Buffer.from(pdf.data, "base64"));
    console.log("deck.pdf");
  } catch (e) {
    await cleanup();
    fail(4, `Exporting failed in Chrome: ${e.message}. deck.html is ready; run the same command again for the PDF and PNGs.`);
  }
  await cleanup();

  if (over) fail(3, `These slides only fit with text below the readable minimum. Shorten them and run again: ${over.split(",").map((n) => `slide ${n}`).join(", ")}`);
  console.log(`Done: ${outDir}`);
}

await main();
