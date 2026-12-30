#!/usr/bin/env node
// Build an editorial feature deck (a print-magazine spread on a 16:9 stage) from deck.json.
//
//   node build.mjs <deck.json> <output folder> [--no-export]
//
// 1. Reads deck.json and checks every field and word limit.
// 2. With local headless Chrome: decodes each photo, applies its EXIF rotation, downscales it,
//    re-encodes it (which also drops location data) and measures its brightness, so type set
//    over or beside a photo gets the shade it needs to stay readable.
// 3. Writes deck.html: one self-contained file (fonts and photos embedded, works offline,
//    arrow keys / click / #N to navigate, ?still for no motion, print CSS), plus images/.
// 4. With Chrome: checks every slide for text that doesn't fit, then saves slides/slide-NN.png
//    and deck.pdf.
// No network, no npm packages; writes only inside the output folder.
// Exit codes: 0 ok, 1 bad input, 2 Chrome missing (deck.html is still written),
// 3 text that only fits below the readable minimum (the message names slide and field).

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolveColours } from "./palette.mjs";

const W = 1920;
const H = 1080;
const HERE = dirname(fileURLToPath(import.meta.url));
const fontB64 = (f) => readFileSync(resolve(HERE, "../assets/fonts", f)).toString("base64");

function fail(code, msg) {
  console.error(msg);
  process.exit(code);
}

function findChrome() {
  return (
    [
      process.env.CHROME_PATH,
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    ]
      .filter(Boolean)
      .find((p) => existsSync(p)) ?? null
  );
}

// ---------- text helpers ----------

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** Typographer's quotes and dashes for plain ASCII input. */
const smart = (s) =>
  String(s ?? "")
    .replace(/(^|[\s([{\u2014-])"/g, "$1\u201c")
    .replace(/"/g, "\u201d")
    .replace(/(^|[\s([{\u2014-])'/g, "$1\u2018")
    .replace(/'/g, "\u2019")
    .replace(/\s--\s/g, "\u2009\u2014\u2009")
    .replace(/\.\.\./g, "\u2026");
/** *italic* and `code` only; everything else is escaped. Code is left untouched by smart quotes. */
function inline(s) {
  return String(s ?? "")
    .split(/(`[^`]+`)/)
    .map((part) => (part.startsWith("`") && part.endsWith("`") && part.length > 2 ? `<code>${esc(part.slice(1, -1))}</code>` : esc(smart(part)).replace(/\*([^*]+)\*/g, "<em>$1</em>")))
    .join("")
    .replace(/\n/g, "<br>");
}
const plain = (s) => String(s ?? "").replace(/[*`]/g, "");
const words = (s) => plain(s).trim().split(/\s+/).filter(Boolean).length;

// ---------- validation ----------

const LAYOUTS = ["cover", "opening", "spread", "fullbleed", "figure", "diptych", "pullquote", "facts", "closing"];
const RASTER = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"]);

function validate(d) {
  const e = [];
  if (!d || typeof d !== "object") return ["deck.json must be an object"];
  const str = (v) => typeof v === "string" && v.trim() !== "";
  const maxW = (at, k, v, n) => {
    if (v !== undefined && !str(v)) e.push(`${at}: ${k} must be a non-empty string`);
    else if (v !== undefined && words(v) > n) e.push(`${at}: ${k} has ${words(v)} words; the limit is ${n}`);
  };
  const maxC = (at, k, v, n) => {
    if (v !== undefined && !str(v)) e.push(`${at}: ${k} must be a non-empty string`);
    else if (v !== undefined && plain(v).length > n) e.push(`${at}: ${k} has ${plain(v).length} characters; the limit is ${n}`);
  };
  const need = (at, k, v) => {
    if (v === undefined || v === "" || v === null) e.push(`${at}: ${k} is required`);
  };
  const image = (at, im, { required = false, noteWords = 0 } = {}) => {
    if (im === undefined) {
      if (required) e.push(`${at}: image is required`);
      return;
    }
    if (!im || typeof im !== "object" || !str(im.src)) return e.push(`${at}: image needs src (a path relative to deck.json)`);
    if (!str(im.caption)) e.push(`${at}: image needs a caption (what it shows, and who or what made it)`);
    else maxW(at, "image caption", im.caption, 30);
    maxW(at, "image credit", im.credit, 8);
    maxW(at, "image alt", im.alt, 30);
    if (noteWords) maxW(at, "image note", im.note, noteWords);
    else if (im.note !== undefined) e.push(`${at}: image note is only used in diptych; put the text in the slide's own fields`);
    if (im.focus !== undefined) {
      const f = im.focus;
      const ok = f && typeof f === "object" && [f.x, f.y].every((v) => typeof v === "number" && v >= 0 && v <= 100);
      if (!ok) e.push(`${at}: image focus must be { "x": 0-100, "y": 0-100 } (percent from the left and from the top)`);
    }
    const ext = extname(im.src).toLowerCase();
    if ([".heic", ".heif"].includes(ext)) e.push(`${at}: ${im.src} is HEIC; export it as JPEG first (Photos > File > Export, or Preview > Export)`);
    else if (!RASTER.has(ext)) e.push(`${at}: ${im.src} must be a JPEG, PNG, WebP, GIF or AVIF image`);
  };

  need("deck", "title", d.title);
  maxW("deck", "title", d.title, 8);
  maxC("deck", "publication", d.publication, 24);
  maxC("deck", "issue", d.issue, 44);
  maxC("deck", "footer", d.footer, 44);
  if (d.accent !== undefined && !/^#[0-9a-fA-F]{6}$/.test(d.accent)) e.push("deck: accent must be a hex colour like #1444DF");
  if (!Array.isArray(d.slides) || d.slides.length < 4 || d.slides.length > 20) return [...e, "slides must be a list of 4 to 20 slides"];

  d.slides.forEach((s, i) => {
    if (!s || typeof s !== "object") return e.push(`slide ${i + 1}: must be an object`);
    const at = `slide ${i + 1} (${s.layout})`;
    if (!LAYOUTS.includes(s.layout)) return e.push(`slide ${i + 1}: layout must be one of ${LAYOUTS.join(", ")}`);
    switch (s.layout) {
      case "cover":
        need(at, "title", s.title);
        maxW(at, "title", s.title, 10);
        maxW(at, "kicker", s.kicker, 5);
        maxW(at, "standfirst", s.standfirst, 40);
        maxW(at, "byline", s.byline, 8);
        maxW(at, "label", s.label, 3);
        image(at, s.image);
        break;
      case "opening": {
        need(at, "title", s.title);
        maxW(at, "title", s.title, 12);
        need(at, "body", s.body);
        const paras = Array.isArray(s.body) ? s.body : [s.body];
        if (paras.length > 3 || !paras.every(str)) e.push(`${at}: body must be a string or a list of 1 to 3 paragraphs`);
        else if (paras.reduce((n, p) => n + words(p), 0) > 160) e.push(`${at}: body has ${paras.reduce((n, p) => n + words(p), 0)} words; the limit is 160`);
        image(at, s.image);
        break;
      }
      case "spread":
        need(at, "title", s.title);
        maxW(at, "title", s.title, 14);
        maxW(at, "label", s.label, 5);
        maxW(at, "note", s.note, 50);
        image(at, s.image, { required: true });
        break;
      case "fullbleed":
        need(at, "title", s.title);
        maxW(at, "title", s.title, 10);
        maxW(at, "text", s.text, 30);
        if (s.textAt !== undefined && !["left", "right", "bottom-left", "bottom-right", "top-left", "top-right"].includes(s.textAt)) e.push(`${at}: textAt must be one of bottom-left, bottom-right, top-left, top-right (or leave it out to pick the calmest corner)`);
        image(at, s.image, { required: true });
        break;
      case "figure":
        need(at, "title", s.title);
        maxW(at, "title", s.title, 12);
        maxW(at, "text", s.text, 60);
        image(at, s.image, { required: true });
        break;
      case "diptych":
        need(at, "title", s.title);
        maxW(at, "title", s.title, 12);
        if (!Array.isArray(s.images) || s.images.length !== 2) e.push(`${at}: images must be a list of exactly 2 images`);
        else s.images.forEach((im, k) => image(`${at} image ${k + 1}`, im, { required: true, noteWords: 25 }));
        break;
      case "pullquote":
        need(at, "text", s.text);
        maxW(at, "text", s.text, 30);
        maxW(at, "who", s.who, 10);
        maxW(at, "note", s.note, 20);
        break;
      case "facts":
        need(at, "title", s.title);
        maxW(at, "title", s.title, 12);
        maxW(at, "body", s.body, 60);
        maxW(at, "listTitle", s.listTitle, 6);
        if (!Array.isArray(s.items) || s.items.length < 2 || s.items.length > 6) e.push(`${at}: items must be a list of 2 to 6 entries`);
        else
          s.items.forEach((it, k) => {
            const t = typeof it === "string" ? it : it?.text;
            if (!str(t)) e.push(`${at}: item ${k + 1} needs text`);
            else if (words(t) > 8) e.push(`${at}: item ${k + 1} has ${words(t)} words; the limit is 8`);
            if (typeof it === "object") maxC(at, `item ${k + 1} tag`, it.tag, 12);
          });
        if (s.terms !== undefined) {
          if (!Array.isArray(s.terms) || s.terms.length < 2 || s.terms.length > 3) e.push(`${at}: terms must be a list of 2 or 3 entries`);
          else
            s.terms.forEach((t, k) => {
              if (!t || !str(t.word)) e.push(`${at}: term ${k + 1} needs a word`);
              else maxC(at, `term ${k + 1} word`, t.word, 12);
              maxW(at, `term ${k + 1} note`, t?.note, 10);
            });
        }
        if (s.footnote !== undefined) {
          if (!s.footnote || !str(s.footnote.text)) e.push(`${at}: footnote needs text`);
          else maxW(at, "footnote text", s.footnote.text, 30);
          maxW(at, "footnote title", s.footnote?.title, 4);
        }
        break;
      case "closing":
        need(at, "title", s.title);
        maxW(at, "title", s.title, 8);
        maxW(at, "text", s.text, 25);
        maxC(at, "signature", s.signature, 16);
        if (s.card !== undefined) {
          const c = s.card;
          if (!c || typeof c !== "object" || !str(c.title)) e.push(`${at}: card needs a title`);
          else {
            maxW(at, "card title", c.title, 6);
            maxW(at, "card label", c.label, 3);
            maxW(at, "card subtitle", c.subtitle, 10);
            if (c.rows !== undefined && (!Array.isArray(c.rows) || c.rows.length > 3 || !c.rows.every((r) => r && str(r.label) && str(r.value)))) e.push(`${at}: card rows must be up to 3 entries of { label, value }`);
            else (c.rows ?? []).forEach((r, k) => (maxW(at, `card row ${k + 1} label`, r.label, 2), maxW(at, `card row ${k + 1} value`, r.value, 8)));
            if (c.steps !== undefined && (!Array.isArray(c.steps) || c.steps.length < 1 || c.steps.length > 4 || !c.steps.every(str))) e.push(`${at}: card steps must be a list of 1 to 4 strings`);
            else (c.steps ?? []).forEach((t, k) => maxW(at, `card step ${k + 1}`, t, 12));
            if (c.foot !== undefined && (!Array.isArray(c.foot) || c.foot.length > 2 || !c.foot.every(str))) e.push(`${at}: card foot must be a list of up to 2 short strings`);
            else (c.foot ?? []).forEach((t, k) => maxW(at, `card foot ${k + 1}`, t, 6));
          }
        }
        break;
    }
  });
  return e;
}

// ---------- photos ----------

/** In Chrome: decode each photo (EXIF rotation applied), downscale, re-encode, and measure it. */
const PHOTO_JS = String.raw`
const JOBS = JSON.parse(document.getElementById("jobs").textContent);
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
function one(J) {
  return new Promise((ok) => {
    const im = new Image();
    im.onerror = () => ok({ error: "decode" });
    im.onload = () => {
      const w0 = im.naturalWidth, h0 = im.naturalHeight;
      const k = Math.min(1, J.edge / Math.max(w0, h0));
      const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, w, h);
      // brightness grid, 64 cells across
      const gw = 64, gh = Math.max(4, Math.round(64 * h0 / w0));
      const g = document.createElement("canvas"); g.width = gw; g.height = gh;
      const gx = g.getContext("2d"); gx.imageSmoothingQuality = "high"; gx.drawImage(im, 0, 0, gw, gh);
      const d = gx.getImageData(0, 0, gw, gh).data;
      const lum = []; let alpha = false;
      for (let i = 0; i < d.length; i += 4) { lum.push(+(0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2])).toFixed(3)); if (d[i + 3] < 250) alpha = true; }
      // edge colour: is the photo on a plain background (an illustration, a product shot)?
      let r = 0, gg = 0, b = 0, n = 0; const px = [];
      for (let yy = 0; yy < gh; yy++) for (let xx = 0; xx < gw; xx++) {
        if (xx > 1 && xx < gw - 2 && yy > 1 && yy < gh - 2) continue;
        const i = (yy * gw + xx) * 4; if (d[i + 3] < 128) continue; r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; px.push([d[i], d[i + 1], d[i + 2]]);
      }
      n = Math.max(1, n); const mean = [r / n, gg / n, b / n];
      const spread = Math.sqrt(px.reduce((a, p) => a + (p[0] - mean[0]) ** 2 + (p[1] - mean[1]) ** 2 + (p[2] - mean[2]) ** 2, 0) / n);
      ok({ w: w0, h: h0, ow: w, oh: h, alpha, gw, gh, lum, edge: mean.map(Math.round), edgeSpread: +spread.toFixed(1), data: c.toDataURL(alpha ? "image/png" : "image/jpeg", 0.84) });
    };
    im.src = J.src;
  });
}
(async () => {
  const out = [];
  for (const J of JOBS) out.push(await one(J));
  const pre = document.createElement("pre"); pre.id = "o"; pre.textContent = JSON.stringify(out);
  document.body.replaceChildren(pre);
})();
`;

/** Headless Chrome with its own throwaway profile in the work folder, and no background traffic. */
const chromeBase = (work) => ["--headless=new", "--disable-gpu", `--user-data-dir=${join(work, "profile")}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-component-update", "--disable-background-networking", "--disable-sync"];
/** Chrome's --dump-dom output. Chrome sometimes exits non-zero after printing the page; the page is what counts. */
function dumpDom(chrome, flags, url, timeout) {
  try {
    return execFileSync(chrome, [...flags, "--dump-dom", url], { encoding: "utf8", maxBuffer: 1024 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"], timeout });
  } catch (e) {
    if (typeof e.stdout === "string" && e.stdout.includes("</html>")) return e.stdout;
    fail(1, `Chrome stopped before finishing (${e.signal ?? `exit ${e.status}`}). Run again; if it repeats, try smaller photos.`);
  }
}
/** Run Chrome for a screenshot or PDF; succeed if the file appeared. */
function chromeTo(chrome, args, file, timeout) {
  try {
    execFileSync(chrome, args, { stdio: "ignore", timeout });
  } catch (e) {
    if (!existsSync(file)) fail(1, `Chrome could not write ${basename(file)} (${e.signal ?? `exit ${e.status}`}). Run again.`);
  }
}

const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

/** Width and height from the file header, for when Chrome is missing. */
function headerSize(buf) {
  try {
    if (buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
    if (buf.toString("ascii", 0, 3) === "GIF") return { w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) };
    if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
      const kind = buf.toString("ascii", 12, 16);
      if (kind === "VP8 ") return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
      if (kind === "VP8L") { const b = buf.readUInt32LE(21); return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
      if (kind === "VP8X") return { w: buf.readUIntLE(24, 3) + 1, h: buf.readUIntLE(27, 3) + 1 };
    }
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let p = 2;
      while (p < buf.length) {
        if (buf[p] !== 0xff) { p++; continue; }
        const m = buf[p + 1];
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: buf.readUInt16BE(p + 5), w: buf.readUInt16BE(p + 7) };
        p += 2 + buf.readUInt16BE(p + 2);
      }
    }
  } catch {}
  return null;
}

const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".avif": "image/avif" };

function processPhotos(chrome, list, baseDir, outDir, work) {
  // list: unique { key, src, edge }
  const results = new Map();
  if (!list.length) return results;
  mkdirSync(join(outDir, "images"), { recursive: true });
  const used = new Set();
  const nameFor = (src) => {
    let stem = basename(src, extname(src)).replace(/[^\w-]/g, "-").toLowerCase().slice(0, 40) || "photo";
    while (used.has(stem)) stem += "-2";
    used.add(stem);
    return stem;
  };
  for (const it of list) {
    it.from = resolve(baseDir, it.src);
    if (!existsSync(it.from) || !statSync(it.from).isFile()) fail(1, `image not found: ${it.src} (paths are relative to deck.json)`);
  }
  if (!chrome) {
    for (const it of list) {
      const buf = readFileSync(it.from);
      const size = headerSize(buf);
      if (!size) fail(1, `cannot read the size of ${it.src}; save it as JPEG or PNG and try again`);
      const ext = extname(it.from).toLowerCase();
      const name = `${nameFor(it.src)}${ext === ".jpeg" ? ".jpg" : ext}`;
      copyFileSync(it.from, join(outDir, "images", name));
      results.set(it.key, { w: size.w, h: size.h, alpha: ext === ".png", lum: null, edge: null, edgeSpread: 99, data: `data:${MIME[ext]};base64,${buf.toString("base64")}`, file: `images/${name}` });
    }
    return results;
  }
  const page = join(work, "photos.html");
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><body><script type="application/json" id="jobs">${JSON.stringify(list.map((j) => ({ src: pathToFileURL(j.from).href, edge: j.edge }))).replace(/</g, "\\u003c")}</script><script>${PHOTO_JS}</script>`);
  const dom = dumpDom(chrome, [...chromeBase(work), "--allow-file-access-from-files", `--virtual-time-budget=${20000 + list.length * 6000}`], pathToFileURL(page).href, 300000);
  const m = /<pre id="o">([\s\S]*?)<\/pre>/.exec(dom);
  if (!m) fail(1, "Chrome could not read the photos; check they are JPEG, PNG or WebP files.");
  JSON.parse(unesc(m[1])).forEach((o, i) => {
    const it = list[i];
    if (o.error) fail(1, `Chrome could not decode ${it.src}; save it as JPEG or PNG and try again.`);
    const name = `${nameFor(it.src)}${o.alpha ? ".png" : ".jpg"}`;
    writeFileSync(join(outDir, "images", name), Buffer.from(o.data.split(",")[1], "base64"));
    results.set(it.key, { ...o, file: `images/${name}` });
  });
  return results;
}

// ---------- geometry and legibility ----------

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Largest box with the photo's aspect that fits in maxW x maxH. */
const fitBox = (ar, maxW, maxH) => (ar >= maxW / maxH ? { w: maxW, h: Math.round(maxW / ar) } : { w: Math.round(maxH * ar), h: maxH });
/** Share of the photo a cover crop into a box of this aspect cuts away. */
const cropLoss = (arImg, arBox) => 1 - Math.min(arImg / arBox, arBox / arImg);

/** Brightness values of the photo under a rectangle of its box (cover crop at the focus). */
function region(P, bw, bh, rect) {
  if (!P.lum) return null;
  const s = Math.max(bw / P.w, bh / P.h), dw = P.w * s, dh = P.h * s;
  const ox = (bw - dw) * P.fx, oy = (bh - dh) * P.fy;
  const vals = [];
  for (let gy = 0; gy < P.gh; gy++)
    for (let gx = 0; gx < P.gw; gx++) {
      const bx = ox + ((gx + 0.5) / P.gw) * dw, by = oy + ((gy + 0.5) / P.gh) * dh;
      if (bx >= rect.x && bx <= rect.x + rect.w && by >= rect.y && by <= rect.y + rect.h) vals.push(P.lum[gy * P.gw + gx]);
    }
  return vals.length ? vals.sort((a, b) => a - b) : null;
}
const pct = (v, p) => v[Math.min(v.length - 1, Math.floor(v.length * p))];
/**
 * How to set text over a part of a photo: light text with a shade strong enough for about 4.5:1
 * contrast against the bright 90% of that part, or ink text if the part is bright all over.
 */
function legible(vals) {
  if (!vals) return { dark: false, shade: 0.62, sd: 0.2 };
  const hi = pct(vals, 0.9), lo = pct(vals, 0.1);
  const mean = vals.reduce((a, v) => a + v, 0) / vals.length;
  const sd = Math.sqrt(vals.reduce((a, v) => a + (v - mean) ** 2, 0) / vals.length);
  if (lo >= 0.3 && sd < 0.12) return { dark: true, shade: 0, sd };
  const LMAX = (0.91 + 0.05) / 4.5 - 0.05;
  // A busy area (strong detail under the words) gets extra shade.
  if (hi <= LMAX) return { dark: false, shade: +clamp(0.18 + sd * 1.5, 0.18, 0.5).toFixed(2), sd };
  return { dark: false, shade: +clamp((hi - LMAX) / (hi - 0.005) + 0.1 + sd, 0.25, 0.86).toFixed(2), sd };
}
/** Small type over a photo (a caption, a label): plain if the area is calm, on a plate if not. */
function overPhoto(vals) {
  const v = legible(vals);
  if (v.dark && v.sd < 0.06) return "ink";
  if (!v.dark && v.shade <= 0.3 && v.sd < 0.06) return "";
  return v.dark ? "ink plate-paper" : "plate";
}
/** The shade behind type over photos, "r,g,b" (set from the palette when the deck is written). */
let SCRIM = "10,11,14";

/** A photo element. mode: "cover" (crop at the focus) or "mount" (whole photo on a plate). */
function pic(P, mode, extraCls = "") {
  const pos = `${(P.fx * 100).toFixed(1)}% ${(P.fy * 100).toFixed(1)}%`;
  const plate = P.plate ?? "var(--plate)";
  return `<div class="ph ${mode} ${extraCls}" style="--plate:${plate}"><img src="${P.data}" alt="${esc(plain(P.alt ?? P.caption))}" style="object-position:${pos};transform-origin:${pos}"></div>`;
}
/** Use the whole photo when cropping it to the box would lose too much. */
function slotMode(P, bw, bh, limit = 0.3) {
  return cropLoss(P.w / P.h, bw / bh) > limit ? "mount" : "cover";
}

// ---------- slides ----------

function caption(P, cls = "") {
  const credit = P.credit ? ` <span class="credit">${inline(P.credit)}</span>` : "";
  return `<p class="cap ${cls}"><b>Fig.&nbsp;${P.fig}</b> ${inline(P.caption)}${credit}</p>`;
}

function brushTitle(raw) {
  const t = String(raw).trim().split(/\s+/);
  const last = t.pop();
  if (!t.length || /\*/.test(last)) return inline(raw);
  const brush = `<svg viewBox="0 0 600 46" preserveAspectRatio="none" aria-hidden="true"><path d="M6 30 C 120 18, 260 14, 420 18 S 570 26, 594 20 L 592 34 C 470 34, 300 30, 160 36 S 30 42, 8 40 Z" fill="var(--accent)" opacity=".88" filter="url(#brush)"/></svg>`;
  return `${inline(t.join(" "))} <span class="u">${inline(last)}${brush}</span>`;
}

function slideHtml(s, i, total, d, P) {
  const n = i + 1;
  const pg = String(n).padStart(2, "0");
  const left = d.publication ? `<span class="wm">${esc(d.publication)}</span>` : `<span>${inline(d.title)}</span>`;
  const mid = d.publication ? `<span class="mid">${inline(d.title)}</span>` : "";
  const head = (style = "", withMid = true) => `<div class="head" style="${style}">${left}${withMid ? mid : ""}${d.issue ? `<span>${esc(d.issue)}</span>` : "<span></span>"}</div><div class="rule top" style="${style}"></div>`;
  const folio = (style = "") => `<div class="folio" style="${style}"><span class="pg">${n}</span><span>${esc(d.footer ?? "")}</span></div>`;
  const R = (k) => `style="--d:${(0.1 + k * 0.15).toFixed(2)}s"`;
  let body = "", cls = "", extra = "";

  switch (s.layout) {
    case "cover": {
      const kicker = s.kicker ? `<p class="kicker r" ${R(0)}>${inline(s.kicker)}</p>` : "";
      const stand = s.standfirst ? `<p class="stand r" data-field="standfirst" data-max="34" data-min="26" ${R(2)}>${inline(s.standfirst)}</p>` : "";
      const by = s.byline ? `<p class="byline r" ${R(3)}>${inline(s.byline)}</p>` : "";
      if (s.image) {
        const p = P(s.image);
        const lab = overPhoto(region(p, 900, 1080, { x: 600, y: 20, w: 280, h: 60 }));
        cls = "with-img";
        body = `${head("right:924px", false)}<div class="cv-img">${pic(p, "cover")}${s.label ? `<p class="imglabel ${lab}">${inline(s.label)}</p>` : ""}</div>
<div class="cv-text fit" data-field="title">${kicker}<h1 class="display r" data-field="title" data-max="214" data-min="104" ${R(1)}>${brushTitle(s.title)}</h1>${stand}<div class="grow"></div><div class="cv-foot">${by || "<span></span>"}${caption(p, "r cv-cap")}</div></div>`;
      } else {
        cls = "no-img";
        body = `${head()}<div class="cv-text fit">${kicker}<div class="grow"></div><h1 class="display r" data-field="title" data-max="300" data-min="120" ${R(1)}>${brushTitle(s.title)}</h1><div class="cv-row"><div class="cv-by">${by}</div>${stand}</div></div>`;
      }
      break;
    }
    case "opening": {
      const paras = Array.isArray(s.body) ? s.body : [s.body];
      // Columns by length: a float drop cap needs columns taller than itself.
      const nw = paras.reduce((n, t) => n + words(t), 0);
      const cols = (most) => `c${Math.min(most, nw <= 45 ? 1 : nw <= 100 ? 2 : 3)}`;
      const txt = paras.map((t, k) => `<p class="${k === 0 ? "dropcap" : ""}">${inline(t)}</p>`).join("");
      const h2 = (max, min) => `<h2 class="display r" data-field="title" data-max="${max}" data-min="${min}" ${R(0)}>${inline(s.title)}</h2>`;
      if (!s.image) {
        cls = "o-text";
        body = `${head()}<div class="o-wrap fit">${h2(150, 76)}<div class="grow"></div><div class="cols ${cols(3)} body r" data-field="body" data-max="30" data-min="21" ${R(1)}>${txt}</div></div>${folio()}`;
      } else {
        const p = P(s.image);
        const ar = p.w / p.h;
        if (ar <= 1.25) {
          const box = fitBox(ar, 588, 735);
          cls = "o-side";
          body = `${head()}<div class="o-wrap fit" style="width:${1728 - box.w - 96}px">${h2(128, 72)}<div class="cols ${cols(2)} body r" data-field="body" data-max="29" data-min="21" ${R(1)}>${txt}</div></div>
<figure class="o-fig" style="width:${box.w}px"><div class="r" ${R(2)} style="width:${box.w}px;height:${box.h}px">${pic(p, "cover")}</div>${caption(p, "r")}</figure>${folio()}`;
        } else {
          const box = fitBox(ar, 780, 520);
          cls = "o-wide";
          body = `${head()}<div class="o-wrap fit">${h2(120, 68)}<div class="o-row"><div class="cols ${cols(2)} body r" data-field="body" data-max="27" data-min="21" ${R(1)}>${txt}</div><figure class="o-fig" style="width:${box.w}px"><div class="r" ${R(2)} style="width:${box.w}px;height:${box.h}px">${pic(p, "cover")}</div>${caption(p, "r")}</figure></div></div>${folio()}`;
        }
      }
      break;
    }
    case "spread":
    case "fullbleed": {
      const p = P(s.image);
      const ar = p.w / p.h;
      const label = s.label ? `<p class="label r" ${R(2)}>${inline(s.label)}</p>` : "";
      if (s.layout === "spread" && ar >= 1.15) {
        cls = "dark sp-land";
        body = `${head()}<div class="sp-img">${pic(p, "cover")}</div><div class="sp-side fit"><h2 class="display r" data-field="title" data-max="84" data-min="50" ${R(1)}>${inline(s.title)}</h2><div class="grow"></div>${label}${s.note ? `<p class="note r" data-field="note" data-max="27" data-min="21" ${R(3)}>${inline(s.note)}</p>` : ""}</div>${caption(p, "sp-cap r")}${folio()}`;
        break;
      }
      if (s.layout === "spread" || ar < 1.0) {
        // Portrait photo: a full-height panel, the words beside it.
        const iw = clamp(Math.round(1080 * ar), 560, 980);
        const dark = s.layout === "spread";
        cls = `${dark ? "dark" : ""} sp-port`;
        const text = s.layout === "spread" ? s.note : s.text;
        const textCls = s.layout === "spread" ? "note" : "stand";
        body = `${head(`left:${iw + 80}px`)}<div class="sp-pimg" style="width:${iw}px">${pic(p, "cover")}</div><div class="sp-side fit" style="left:${iw + 80}px"><h2 class="display r" data-field="title" data-max="${iw > 860 ? 92 : 112}" data-min="56" ${R(1)}>${inline(s.title)}</h2><div class="grow"></div>${label}${text ? `<p class="${textCls} r" data-field="${s.layout === "spread" ? "note" : "text"}" data-max="${dark ? 27 : 31}" data-min="21" ${R(3)}>${inline(text)}</p>` : ""}${caption(p, "r side-cap")}</div>${folio(`left:${iw + 80}px`)}`;
        break;
      }
      // Full bleed: type over the photo, with the shade the photo needs.
      // Where the words go: the corner the user asked for, or the calmest of the four.
      const RECTS = { "bottom-left": { x: 0, y: 470, w: 1250, h: 560 }, "bottom-right": { x: 670, y: 470, w: 1250, h: 560 }, "top-left": { x: 0, y: 100, w: 1250, h: 540 }, "top-right": { x: 670, y: 100, w: 1250, h: 540 } };
      const asked = { left: "bottom-left", right: "bottom-right" }[s.textAt] ?? s.textAt;
      // Prefer calm, even areas: shade needed plus how busy the area is (spread of brightness).
      const score = (k) => {
        const v = legible(region(p, W, H, RECTS[k]));
        return { k, v, cost: (v.dark ? 0.05 : v.shade) + 1.5 * v.sd };
      };
      const pickAt = asked ? score(asked) : Object.keys(RECTS).map(score).reduce((a, b) => (b.cost < a.cost - 0.08 ? b : a));
      const at = pickAt.k, L = pickAt.v, top = at.startsWith("top");
      const T = top ? L : legible(region(p, W, H, { x: 0, y: 0, w: W, h: 100 }));
      const B = top ? legible(region(p, W, H, { x: 0, y: 1000, w: W, h: 80 })) : L;
      cls = `fb ${L.dark ? "fb-ink" : "fb-light"} fb-${at.split("-")[1]} ${top ? "fb-top" : ""} ${T.dark ? "head-ink" : "head-light"} ${B.dark ? "foot-ink" : "foot-light"}`;
      // --reach (set in the browser once the type is sized) carries the strong shade past the last line
// of words when they run deeper than 38% of the slide; otherwise the stops are 38/62/82%.
      const g = (dir, a) => `<div class="scrim" style="background:linear-gradient(${dir}, rgba(${SCRIM},${a}) 0%, rgba(${SCRIM},${(a * 0.92).toFixed(2)}) var(--reach,38%), rgba(${SCRIM},${(a * 0.45).toFixed(2)}) calc(var(--reach,38%) + 24%), rgba(${SCRIM},0) calc(var(--reach,38%) + 44%))"></div>`;
      const shade = L.dark ? "" : g(top ? "to bottom" : "to top", L.shade);
      const edge = (dir, v) => (v.dark || v.shade < 0.2 ? "" : `<div class="scrim" style="background:linear-gradient(${dir}, rgba(${SCRIM},${Math.max(0, v.shade - 0.1).toFixed(2)}) 0, rgba(${SCRIM},0) 180px)"></div>`);
      const copy = `<h2 class="display r" data-field="title" data-max="150" data-min="80" ${R(1)}>${inline(s.title)}</h2>${s.text ? `<p class="stand r" data-field="text" data-max="32" data-min="24" ${R(2)}>${inline(s.text)}</p>` : ""}${caption(p, "r fb-cap")}`;
      body = `<div class="fb-img">${pic(p, "cover")}</div>${shade}${top ? edge("to top", B) : edge("to bottom", T)}${head()}<div class="fb-text fit">${top ? copy + '<div class="grow"></div>' : '<div class="grow"></div>' + copy}</div>${folio()}`;
      break;
    }
    case "figure": {
      const p = P(s.image);
      const ar = p.w / p.h;
      const wideCol = ar < 2.6 && 1728 - fitBox(ar, 1180, 820).w - 72 >= 700;
      const text = s.text ? `<p class="body r" data-field="text" data-max="${wideCol ? 30 : 25}" data-min="21" ${R(2)}>${inline(s.text)}</p>` : "";
      if (ar >= 2.6) {
        const box = { w: 1728, h: Math.min(500, Math.round(1728 / ar)) };
        cls = "fg-wide";
        body = `${head()}<figure class="fg-fig" style="width:${box.w}px;height:${box.h}px"><div class="r" ${R(0)} style="width:100%;height:100%">${pic(p, "cover")}</div></figure><div class="fg-row fit" style="top:${150 + box.h + 40}px"><h2 class="display r" data-field="title" data-max="84" data-min="52" ${R(1)}>${inline(s.title)}</h2><div class="fg-col">${text}${caption(p, "r")}</div></div>${folio()}`;
      } else {
        const box = fitBox(ar, 1180, 820);
        cls = "fg-side";
        body = `${head()}<figure class="fg-fig" style="width:${box.w}px;height:${box.h}px"><div class="r" ${R(0)} style="width:100%;height:100%">${pic(p, "cover")}</div></figure><div class="fg-text fit" style="left:${96 + box.w + 72}px"><h2 class="display r" data-field="title" data-max="${1728 - box.w - 72 >= 1000 ? 140 : 1728 - box.w - 72 >= 700 ? 112 : 88}" data-min="52" ${R(1)}>${inline(s.title)}</h2>${text}<div class="grow"></div>${caption(p, "r")}</div>${folio()}`;
      }
      break;
    }
    case "diptych": {
      const [a, b] = s.images.map(P);
      const ma = slotMode(a, 944, 650), mb = slotMode(b, 724, 452);
      const note = (p, k) => (p.note ? `<p class="note r" data-field="image ${k} note" data-max="25" data-min="20" ${R(k + 2)}>${inline(p.note)}</p>` : "");
      cls = "dp";
      body = `${head()}<div class="dp-title fit"><h2 class="display r" data-field="title" data-max="108" data-min="60" ${R(0)}>${inline(s.title)}</h2></div><div class="dp-a">${pic(a, ma)}</div><div class="dp-b">${pic(b, mb)}</div><div class="dp-caps fit">${caption(a, "r")}${note(a, 1)}<div class="gap"></div>${caption(b, "r")}${note(b, 2)}</div>${folio("left:1100px")}`;
      break;
    }
    case "pullquote": {
      const after = s.who || s.note ? `<div class="att r" ${R(3)}>${s.who ? `<p class="byline">${inline(s.who)}</p>` : ""}${s.note ? `<p class="cap">${inline(s.note)}</p>` : ""}</div>` : "";
      cls = "pq";
      body = `${head()}<div class="qm r" aria-hidden="true">\u201c</div><div class="pq-box fit"><div class="grow"></div><blockquote class="display r" data-field="text" data-max="200" data-min="92" ${R(1)}>${inline(s.text)}</blockquote>${after}<div class="grow"></div></div>${folio()}`;
      break;
    }
    case "facts": {
      const items = s.items.map((it) => (typeof it === "string" ? { text: it } : it));
      const terms = s.terms ? `<div class="terms r" ${R(3)}>${s.terms.map((t, k) => `<div class="term"><div class="w ${k === s.terms.length - 1 ? "acc" : ""}" data-field="terms" data-max="112" data-min="64">${inline(t.word)}</div>${t.note ? `<p class="cap">${inline(t.note)}</p>` : ""}</div>`).join("")}</div>` : "";
      const bodyP = s.body ? `<p class="body r" data-field="body" data-max="25" data-min="21" ${R(1)}>${inline(s.body)}</p>` : "";
      cls = `fx ${s.terms ? "" : "no-terms"}`;
      body = `${head()}<div class="fx-left fit"><h2 class="display r" data-field="title" data-max="140" data-min="72" ${R(0)}>${inline(s.title)}</h2>${s.terms ? bodyP : '<div class="grow"></div>' + bodyP}${s.terms ? '<div class="grow"></div>' + terms : ""}</div>
<aside class="fx-box fit r" ${R(2)}>${s.listTitle ? `<p class="label">${inline(s.listTitle)}</p>` : ""}<ul data-field="items">${items.map((it) => `<li><span data-max="24" data-min="20">${inline(it.text)}</span>${it.tag ? `<em class="tag">${esc(it.tag)}</em>` : ""}</li>`).join("")}</ul>${s.footnote ? `<div class="fx-foot">${s.footnote.title ? `<b>${inline(s.footnote.title)}</b>` : ""}<p data-field="footnote" data-max="19" data-min="17">${inline(s.footnote.text)}</p></div>` : ""}</aside>${folio()}`;
      break;
    }
    case "closing": {
      const sig = s.signature ? `<div class="sig r" data-field="signature" data-max="210" data-min="96" ${R(3)}>${esc(s.signature)}<i></i></div>` : "";
      const text = s.text ? `<p class="stand r" data-field="text" data-max="34" data-min="26" ${R(1)}>${inline(s.text)}<span class="endmark" aria-hidden="true"></span></p>` : "";
      if (s.card) {
        const c = s.card;
        cls = "cl with-card";
        body = `${head()}<div class="cl-left fit"><h2 class="display r" data-field="title" data-max="200" data-min="96" ${R(0)}>${inline(s.title)}</h2>${text}<div class="grow"></div>${sig}</div>
<div class="card fit r" ${R(2)}><div class="top"><span class="label">${inline(c.label ?? "")}</span><span class="no">No.&nbsp;${String(n).padStart(2, "0")}</span></div><h3 data-field="card title" data-max="76" data-min="48">${inline(c.title)}</h3>${c.subtitle ? `<p class="sub">${inline(c.subtitle)}</p>` : ""}${c.rows?.length ? `<div class="rows">${c.rows.map((r) => `<span class="label">${inline(r.label)}</span><span class="val">${inline(r.value)}</span>`).join("")}</div>` : ""}${c.steps?.length ? `<ol>${c.steps.map((t) => `<li><span data-max="26" data-min="20">${inline(t)}</span></li>`).join("")}</ol>` : ""}<div class="grow"></div>${c.foot?.length ? `<div class="foot">${c.foot.map((t) => `<span>${inline(t)}</span>`).join("")}</div>` : ""}</div>`;
      } else {
        cls = "cl no-card";
        body = `${head()}<div class="cl-left fit"><h2 class="display r" data-field="title" data-max="240" data-min="110" ${R(0)}>${inline(s.title)}</h2>${text}<div class="grow"></div>${sig}</div>`;
      }
      break;
    }
  }
  return `<section class="slide l-${s.layout} ${cls}" data-n="${n}">${body}${extra}</section>`;
}

// ---------- page ----------

function css(t) {
  return `
@font-face { font-family: "Fraunces"; src: url(data:font/ttf;base64,${fontB64("Fraunces.ttf")}) format("truetype"); font-weight: 100 900; font-style: normal; }
@font-face { font-family: "Fraunces"; src: url(data:font/ttf;base64,${fontB64("Fraunces-Italic.ttf")}) format("truetype"); font-weight: 100 900; font-style: italic; }
@font-face { font-family: "Geist"; src: url(data:font/ttf;base64,${fontB64("Geist.ttf")}) format("truetype"); font-weight: 100 900; }
@font-face { font-family: "Geist Mono"; src: url(data:font/ttf;base64,${fontB64("GeistMono.ttf")}) format("truetype"); font-weight: 100 900; }
:root { --paper:${t.paper}; --plate:${t.plate}; --ink:${t.ink}; --ink-soft:${t.inkSoft}; --line-strong:${t.lineStrong}; --line:${t.line}; --accent:${t.accent}; --accent-lift:${t.accentLift};
  --serif:"Fraunces", Georgia, serif; --sans:"Geist", system-ui, sans-serif; --mono:"Geist Mono", ui-monospace, monospace; }
* { box-sizing:border-box; margin:0; padding:0; }
html, body { height:100%; background:#0b0b0c; overflow:hidden; }
body { font-family:var(--sans); color:var(--ink); -webkit-font-smoothing:antialiased; text-rendering:optimizeLegibility; }
#viewport { position:fixed; inset:0; display:flex; align-items:center; justify-content:center; }
#stage { position:relative; width:${W}px; height:${H}px; flex:none; transform-origin:center center; overflow:hidden; background:var(--paper); }
.slide { position:absolute; inset:0; background:var(--paper); visibility:hidden; opacity:0; transition:opacity .6s ease, visibility 0s linear .6s; overflow:hidden; }
.slide.on { visibility:visible; opacity:1; transition:opacity .6s ease; }
.slide.dark { background:${t.night}; color:${t.nightInk}; }
.slide::after { content:""; position:absolute; inset:0; pointer-events:none; z-index:50; opacity:.5; mix-blend-mode:multiply;
  background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 ${t.grain}  0 0 0 .16 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>"); }
.slide.dark::after, .slide.fb::after { mix-blend-mode:screen; opacity:.3; }

.head, .folio { position:absolute; left:96px; right:96px; display:flex; justify-content:space-between; align-items:flex-end; font:500 15px/1 var(--sans); letter-spacing:.14em; text-transform:uppercase; color:var(--ink-soft); z-index:20; }
.head { top:40px; height:24px; }
.head > span { max-width:34%; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.head .wm { font:600 22px/1 var(--sans); letter-spacing:-.035em; text-transform:none; color:var(--ink); }
.head .mid { position:absolute; left:50%; bottom:0; transform:translateX(-50%); }
.head em { font-style:normal; }
.folio { bottom:40px; }
.folio .pg { font:400 17px/1 var(--serif); font-variation-settings:"opsz" 14; letter-spacing:0; color:var(--ink); }
.rule { position:absolute; left:96px; right:96px; height:1px; background:var(--ink); z-index:20; }
.rule.top { top:78px; }
.dark .head, .dark .folio { color:${t.nightSoft}; } .dark .head .wm, .dark .folio .pg { color:${t.nightInk}; } .dark .rule { background:${t.nightRule}; }
.fit { position:absolute; overflow:hidden; display:flex; flex-direction:column; }
.grow { flex:1 1 0; min-height:0; }

.kicker { font:600 15px/1.2 var(--sans); letter-spacing:.2em; text-transform:uppercase; color:var(--accent); margin-bottom:34px; }
.display { font-family:var(--serif); font-weight:300; font-variation-settings:"opsz" 144, "SOFT" 0; letter-spacing:-.03em; line-height:.92; text-wrap:balance; overflow-wrap:break-word; }
.display em { font-style:italic; font-weight:300; }
.stand { font:300 34px/1.36 var(--serif); font-variation-settings:"opsz" 30; text-wrap:pretty; letter-spacing:-.005em; max-width:800px; }
.byline, .label { font:600 15px/1.3 var(--sans); letter-spacing:.16em; text-transform:uppercase; color:var(--ink-soft); }
.body { font:400 25px/1.52 var(--sans); color:${t.body}; text-wrap:pretty; hanging-punctuation:first; letter-spacing:-.003em; }
.body em { font-style:italic; }
code { font-family:var(--mono); font-size:.88em; letter-spacing:-.01em; }
.cols { column-gap:60px; column-fill:balance; }
.cols.c1 { max-width:1150px; } .cols.c2 { column-count:2; } .cols.c3 { column-count:3; }
.cols p + p { margin-top:.7em; }
.dropcap::first-letter { float:left; font-family:var(--serif); font-weight:400; font-variation-settings:"opsz" 144; color:var(--accent); font-size:6.6em; line-height:.78; margin:.06em .1em 0 -.03em; }
.cap { font:400 17px/1.45 var(--sans); color:var(--ink-soft); text-wrap:pretty; }
.cap b { font-weight:600; color:var(--accent); letter-spacing:.02em; }
.cap code { color:var(--ink); }
.cap .credit { opacity:.75; }
.note { font:300 italic 27px/1.42 var(--serif); font-variation-settings:"opsz" 30; text-wrap:pretty; hanging-punctuation:first; }
.dark .cap { color:${t.nightCap}; } .dark .cap code { color:${t.nightInk}; } .dark .cap b, .dark .label { color:var(--accent-lift); } .dark .note { color:${t.nightNote}; }

.ph { position:relative; width:100%; height:100%; overflow:hidden; background:var(--plate); }
.ph img { display:block; width:100%; height:100%; object-fit:cover; }
.ph.mount img { object-fit:contain; padding:4%; }

/* cover */
.l-cover .cv-img { position:absolute; left:1020px; top:0; width:900px; height:1080px; }
.l-cover .cv-text { left:96px; top:150px; width:900px; bottom:40px; }
.l-cover h1 { isolation:isolate; }
.l-cover .stand { margin-top:56px; }
.l-cover h1 .u { position:relative; display:inline-block; }
.l-cover h1 .u svg { position:absolute; left:-2%; bottom:-.03em; width:104%; height:.22em; z-index:-1; overflow:visible; }
.l-cover .imglabel { position:absolute; top:44px; right:56px; font:500 15px/1 var(--sans); letter-spacing:.14em; text-transform:uppercase; color:rgba(${t.lightRgb},.9); z-index:20; }
.l-cover .cv-foot { display:flex; justify-content:space-between; align-items:flex-end; gap:48px; margin-top:32px; }
.l-cover .cv-foot .byline { flex:none; }
.l-cover .cv-cap { max-width:440px; text-align:right; }
.l-cover .on-img { position:absolute; right:30px; bottom:44px; max-width:400px; text-align:right; color:rgba(${t.lightRgb},.88); z-index:20; }
.l-cover .on-img b, .l-cover .on-img code { color:${t.lightHi}; }
.l-cover .ink { color:var(--ink) !important; } .l-cover .on-img.ink b { color:var(--accent); } .l-cover .on-img.ink code { color:var(--ink); }
.l-cover .plate { background:rgba(${t.plateRgb},.9); padding:10px 14px; }
.l-cover .plate-paper { background:rgba(${t.lightRgb},.96); padding:10px 14px; }
.l-cover.no-img .cv-text { width:1728px; top:150px; bottom:56px; }
.l-cover.no-img h1 { max-width:1600px; }
.l-cover .cv-row { margin-top:72px; display:flex; justify-content:space-between; align-items:flex-end; gap:80px; }
.l-cover .cv-row .stand { margin-top:0; max-width:860px; }

/* opening */
.l-opening .o-wrap { left:96px; top:140px; bottom:96px; right:96px; }
.l-opening .o-wrap .body { margin-top:60px; }
.l-opening.o-text h2 { max-width:1560px; }
.l-opening.o-side .o-fig { position:absolute; right:96px; top:120px; }
.l-opening .o-fig .cap { margin-top:22px; }
.l-opening .o-row { margin-top:56px; display:flex; gap:72px; align-items:flex-start; }
.l-opening .o-row .body { margin-top:0; flex:1; }
.l-opening.o-wide .o-fig { flex:none; }

/* spread */
.l-spread .sp-img { position:absolute; left:0; top:142px; width:1264px; height:790px; }
.sp-side { left:1336px; top:142px; width:488px; height:790px; }
.sp-side .label { margin:32px 0 20px; }
.sp-side .display { color:inherit; }
.l-spread .sp-cap { position:absolute; left:96px; top:952px; width:1100px; }
.sp-port .sp-pimg { position:absolute; left:0; top:0; height:1080px; }
.sp-port .sp-side { top:142px; right:96px; width:auto; height:858px; }
.sp-port .stand { max-width:none; }
.side-cap { margin-top:36px; }

/* full bleed */
.fb .fb-img { position:absolute; inset:0; }
.fb .scrim { position:absolute; inset:0; z-index:2; pointer-events:none; }
.fb .head, .fb .folio, .fb .rule { z-index:20; }
.fb.head-light .head, .fb.head-light .head .wm { color:rgba(${t.lightRgb},.92); } .fb.head-light .rule { background:rgba(${t.lightRgb},.55); }
.fb .fb-text { z-index:10; left:96px; bottom:110px; width:1180px; top:170px; }
.fb.fb-right .fb-text { left:auto; right:96px; align-items:flex-end; text-align:right; }
.fb .fb-text .stand { margin-top:34px; }
.fb .fb-cap { margin-top:30px; max-width:760px; }
.fb.fb-top .fb-text { top:130px; bottom:120px; }
.fb.fb-light .fb-text { color:${t.photoInk}; }
.fb.foot-light .folio, .fb.foot-light .folio .pg { color:rgba(${t.lightRgb},.9); }
.fb.fb-light .cap { color:rgba(${t.lightRgb},.86); } .fb.fb-light .cap b, .fb.fb-light .cap code { color:${t.lightHi}; }

/* figure */
.l-figure .fg-fig { position:absolute; left:96px; top:150px; }
.fg-side .fg-text { top:150px; right:96px; bottom:96px; }
.fg-side .fg-text .body { margin-top:40px; }
.fg-wide .fg-row { left:96px; right:96px; bottom:96px; flex-direction:row; align-items:flex-start; gap:80px; }
.fg-wide .fg-row h2 { width:980px; flex:none; }
.fg-wide .fg-col { flex:1; display:flex; flex-direction:column; gap:24px; }

/* diptych */
.dp .dp-title { left:96px; top:140px; width:960px; height:270px; }
.dp .dp-a { position:absolute; left:96px; top:430px; width:944px; height:650px; }
.dp .dp-b { position:absolute; left:1100px; top:150px; width:724px; height:452px; }
.dp .dp-caps { left:1100px; top:636px; width:724px; bottom:96px; }
.dp .dp-caps .note { margin-top:12px; font-size:25px; }
.dp .dp-caps .gap { height:30px; flex:none; }

/* pull quote */
.pq .qm { position:absolute; left:58px; top:110px; font:400 520px/1 var(--serif); font-variation-settings:"opsz" 144; color:var(--accent); }
.pq .pq-box { left:300px; top:150px; right:96px; bottom:100px; }
.pq blockquote { line-height:.94; letter-spacing:-.035em; max-width:1500px; }
.pq blockquote em { color:var(--accent); }
.pq .att { margin-top:60px; }
.pq .att .byline { color:var(--ink); margin-bottom:10px; }
.pq .att .cap { font-size:20px; }

/* facts */
.fx .fx-left { left:96px; top:150px; width:960px; bottom:96px; }
.fx .fx-left .body { margin-top:44px; max-width:900px; }
.fx.no-terms .fx-left .body { margin-top:0; }
.fx .terms { display:flex; border-top:2px solid var(--ink); margin-top:40px; }
.fx .term { flex:1; padding-top:24px; min-width:0; }
.fx .term + .term { padding-left:32px; border-left:1px solid var(--line-strong); }
.fx .term .w { font:300 112px/1 var(--serif); font-variation-settings:"opsz" 144; letter-spacing:-.035em; white-space:nowrap; }
.fx .term .w.acc { font-style:italic; color:var(--accent); }
.fx .term .cap { margin-top:12px; font-size:18px; max-width:260px; }
.fx .fx-box { left:1180px; top:150px; width:644px; bottom:96px; border-top:6px solid var(--ink); padding-top:26px; }
.fx .fx-box .label { color:var(--ink); margin-bottom:10px; }
.fx ul { list-style:none; }
.fx li { font:400 24px/1.25 var(--sans); padding:18px 0; border-bottom:1px solid var(--line-strong); display:flex; justify-content:space-between; align-items:baseline; gap:20px; color:${t.body}; }
.fx li .tag { font:400 15px/1 var(--mono); font-style:normal; color:var(--ink-soft); white-space:nowrap; }
.fx .fx-foot { margin-top:40px; }
.fx .fx-foot b { display:block; font:300 italic 34px/1.1 var(--serif); font-variation-settings:"opsz" 60; margin-bottom:8px; }
.fx .fx-foot p { font:400 19px/1.5 var(--sans); color:var(--ink-soft); }

/* closing */
.cl .cl-left { left:96px; top:150px; width:900px; bottom:66px; }
.cl.no-card .cl-left { width:1728px; }
.cl .stand { margin-top:48px; }
.cl .endmark { display:inline-block; width:.45em; height:.45em; background:var(--accent); margin-left:.3em; vertical-align:-.02em; }
.cl .sig { font:600 210px/.8 var(--sans); letter-spacing:-.055em; white-space:nowrap; margin-left:-.04em; padding-bottom:.16em; }
.cl .sig i { display:inline-block; width:.16em; height:.16em; background:var(--accent); margin-left:.06em; }
.cl .card { left:1088px; top:150px; width:736px; max-height:855px; background:${t.card}; border:1px solid var(--line-strong); padding:44px 52px; }
.cl .card .top { display:flex; justify-content:space-between; align-items:baseline; border-bottom:2px solid var(--ink); padding-bottom:18px; }
.cl .card .no { font:400 italic 22px/1 var(--serif); color:var(--accent); }
.cl .card h3 { font:400 76px/1 var(--serif); font-variation-settings:"opsz" 144; letter-spacing:-.025em; margin:30px 0 10px; text-wrap:balance; }
.cl .card .sub { font:500 17px/1.4 var(--sans); color:var(--ink-soft); }
.cl .card .rows { display:grid; grid-template-columns:150px 1fr; gap:12px 0; margin-top:30px; padding-bottom:24px; border-bottom:1px solid var(--line-strong); }
.cl .card .rows .label { padding-top:4px; }
.cl .card .rows .val { font:400 19px/1.45 var(--mono); letter-spacing:-.01em; }
.cl .card ol { list-style:none; counter-reset:m; margin-top:14px; }
.cl .card ol li { counter-increment:m; display:grid; grid-template-columns:60px 1fr; padding:20px 0; border-bottom:1px solid var(--line); font:300 italic 26px/1.35 var(--serif); font-variation-settings:"opsz" 30; }
.cl .card ol li:last-child { border-bottom:0; }
.cl .card ol li::before { content:counter(m); font:300 normal 40px/1 var(--serif); font-variation-settings:"opsz" 144; color:var(--accent); margin-top:-4px; }
.cl .card ol code { font-style:normal; font-size:.82em; }
.cl .card .foot { padding-top:18px; border-top:2px solid var(--ink); display:flex; justify-content:space-between; gap:20px; font:500 14px/1.2 var(--sans); letter-spacing:.16em; text-transform:uppercase; color:var(--ink-soft); }

/* motion */
.r { opacity:0; transform:translateY(34px); }
.slide.on .r { opacity:1; transform:none; transition:opacity .9s cubic-bezier(.2,.7,.2,1) var(--d,0s), transform 1.1s cubic-bezier(.2,.7,.2,1) var(--d,0s); }
.ph img { transform:scale(1); }
.slide.on .ph.cover img { transform:scale(1.06); transition:transform 14s cubic-bezier(.25,.1,.25,1); }
.still .r, .still .slide.on .r, .measuring .r { opacity:1 !important; transform:none !important; transition:none !important; }
.still .slide, .still .slide.on { transition:none !important; }
.still .ph img, .still .slide.on .ph.cover img { transform:scale(1.02) !important; transition:none !important; }
.still .ph.mount img, .still .slide.on .ph.mount img { transform:none !important; }
@media (prefers-reduced-motion: reduce) {
  .r { opacity:1; transform:none; }
  .slide.on .r { transition:opacity .4s ease; }
  .slide.on .ph img, .ph img { transform:none; transition:none; }
}
#count { position:fixed; right:18px; bottom:14px; font:500 12px/1 var(--sans); letter-spacing:.12em; color:rgba(140,140,140,.7); z-index:100; pointer-events:none; }
.still #count { display:none; }
@page { size:${W}px ${H}px; margin:0; }
@media print {
  html, body { height:auto; overflow:visible; background:var(--paper); }
  #viewport { position:static; display:block; }
  #stage { transform:none !important; width:${W}px; height:auto; overflow:visible; background:none; }
  .slide { position:relative; visibility:visible !important; opacity:1 !important; width:${W}px; height:${H}px; break-after:page; transition:none !important; }
  .slide::after { display:none; }
  .r { opacity:1 !important; transform:none !important; transition:none !important; }
  .ph img { transform:none !important; transition:none !important; }
  #count { display:none; }
  * { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
}${t.extra}`;
}

const JS = `
const q = new URLSearchParams(location.search);
if (q.has("still")) document.documentElement.classList.add("still");
const stage = document.getElementById("stage");
const slides = [...document.querySelectorAll(".slide")];
const count = document.getElementById("count");
let cur = 0;
function fitStage() { const s = Math.min(innerWidth / ${W}, innerHeight / ${H}); stage.style.transform = "scale(" + s + ")"; }
function show(n) {
  cur = Math.max(0, Math.min(slides.length - 1, n));
  slides.forEach((el, i) => el.classList.toggle("on", i === cur));
  count.textContent = String(cur + 1).padStart(2, "0") + " / " + String(slides.length).padStart(2, "0");
  const h = "#" + (cur + 1);
  if (location.hash !== h) history.replaceState(null, "", location.pathname + location.search + h);
}
const fromHash = () => { const n = parseInt(location.hash.slice(1), 10); return isNaN(n) ? 0 : n - 1; };
addEventListener("resize", fitStage);
addEventListener("hashchange", () => { const n = fromHash(); if (n !== cur) show(n); });
addEventListener("keydown", (e) => {
  if (["ArrowRight", "PageDown", " ", "Spacebar"].includes(e.key)) { e.preventDefault(); show(cur + 1); }
  else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); show(cur - 1); }
  else if (e.key === "Home") show(0); else if (e.key === "End") show(slides.length - 1);
});
addEventListener("click", (e) => { if (e.button === 0) show(cur + (e.clientX < innerWidth * 0.25 ? -1 : 1)); });
let tx = null;
addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; }, { passive: true });
addEventListener("touchend", (e) => { if (tx === null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1)); tx = null; });
// Shrink text that doesn't fit its box, never below its readable minimum; record what still doesn't fit.
// Layout boxes only: a glyph's descender or italic overhang is not overflow.
const over = (box) => { const r = box.getBoundingClientRect(), k = r.width / box.offsetWidth || 1; return [...box.children].some((c) => { const q = c.getBoundingClientRect(); return q.height > 0 && (q.bottom > r.bottom + k || q.right > r.right + k || q.top < r.top - k); }); };
const FIT = JSON.parse(document.getElementById("fit").textContent);
// Full-bleed slides: how deep the words go, so the shade behind them reaches past the last line.
const reach = () => slides.forEach((sl) => {
  if (!sl.classList.contains("fb-light")) return;
  const r = sl.getBoundingClientRect(), top = sl.classList.contains("fb-top");
  const kids = [...sl.querySelectorAll(".fb-text > :not(.grow)")].map((c) => c.getBoundingClientRect()).filter((q) => q.height > 0);
  if (!kids.length) return;
  const depth = top ? (Math.max(...kids.map((q) => q.bottom)) - r.top) / r.height : (r.bottom - Math.min(...kids.map((q) => q.top))) / r.height;
  sl.dataset.capBottom = (depth * 100).toFixed(1);
  sl.style.setProperty("--reach", (Math.max(0.38, depth + 0.03) * 100).toFixed(1) + "%");
});
document.fonts.ready.then(() => {
  const all = [...document.querySelectorAll("[data-max]")];
  if (Array.isArray(FIT) && FIT.length === all.length) {
    // Sizes found by the build's fit check.
    all.forEach((el, i) => { el.style.fontSize = FIT[i] + "px"; });
    reach();
    document.body.dataset.ready = "1";
    return;
  }
  document.documentElement.classList.add("measuring");
  const bad = [];
  slides.forEach((sl) => {
    for (const box of sl.querySelectorAll(".fit")) {
      const els = [...box.querySelectorAll("[data-max]")];
      els.forEach((el) => { el.style.fontSize = el.dataset.max + "px"; });
      const tooWide = () => els.some((el) => el.scrollWidth > el.clientWidth + 2);
      let guard = 0;
      while ((over(box) || tooWide()) && guard++ < 200) {
        let moved = false;
        for (const el of els) {
          const size = parseFloat(el.style.fontSize), min = +el.dataset.min;
          if (size > min) { el.style.fontSize = Math.max(min, size - Math.max(1, size * 0.03)) + "px"; moved = true; }
        }
        if (!moved) break;
      }
      if (over(box) || tooWide()) {
        const f = [...new Set(els.map((el) => el.dataset.field || el.closest("[data-field]")?.dataset.field).filter(Boolean))];
        bad.push({ slide: +sl.dataset.n, fields: f.length ? f : ["text"] });
      }
    }
  });
  document.documentElement.classList.remove("measuring");
  document.body.dataset.overflow = JSON.stringify(bad);
  document.body.dataset.sizes = JSON.stringify(all.map((el) => +parseFloat(el.style.fontSize).toFixed(1)));
  reach();
  document.body.dataset.ready = "1";
});
fitStage();
show(fromHash());
`;

function deckHtml(d, P, tokens) {
  SCRIM = tokens.scrimRgb;
  const total = d.slides.length;
  const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><filter id="brush" x="-5%" y="-40%" width="110%" height="180%"><feTurbulence type="fractalNoise" baseFrequency=".035 .6" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="9"/></filter></defs></svg>`;
  return `<!doctype html><html lang="${esc(d.lang ?? "en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(plain(d.title))}</title><style>${css(tokens)}</style></head><body>${defs}<div id="viewport"><div id="stage">${d.slides
    .map((s, i) => slideHtml(s, i, total, d, P))
    .join("\n")}</div></div><div id="count"></div><script id="fit" type="application/json">null</script><script>${JS}</script></body></html>`;
}

// ---------- main ----------

/** Long edge to keep, by how large the slot shows the photo. */
const EDGE = { cover: 2000, spread: 2200, fullbleed: 2400, figure: 2000, opening: 1600, diptych: 1800 };
const NEED = { cover: 1080, spread: 1400, fullbleed: 1920, figure: 1200, opening: 800, diptych: 1000 };

function main() {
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
  const colours = resolveColours(d);
  const errors = [...validate(d), ...colours.errors];
  if (errors.length) fail(1, `deck.json has problems:\n- ${errors.join("\n- ")}`);
  for (const w of colours.warnings) console.warn(`warning: ${w}`);

  const baseDir = dirname(resolve(input));
  const outDir = resolve(out);
  mkdirSync(outDir, { recursive: true });
  rmSync(join(outDir, "images"), { recursive: true, force: true });
  rmSync(join(outDir, "slides"), { recursive: true, force: true });
  const work = join(outDir, ".work");
  mkdirSync(work, { recursive: true });
  process.on("exit", () => rmSync(work, { recursive: true, force: true }));
  const chrome = noExport ? null : findChrome();

  // Every photo, in slide order; each file is processed once at the largest size it needs.
  const uses = [];
  d.slides.forEach((s, i) => {
    const ims = s.layout === "diptych" ? s.images : s.image ? [s.image] : [];
    for (const im of ims) uses.push({ im, layout: s.layout, slide: i + 1 });
  });
  const byFile = new Map();
  for (const u of uses) {
    const key = resolve(baseDir, u.im.src);
    const cur = byFile.get(key);
    byFile.set(key, { key, src: u.im.src, edge: Math.max(cur?.edge ?? 0, EDGE[u.layout]) });
  }
  const photos = processPhotos(chrome, [...byFile.values()], baseDir, outDir, work);
  const warnings = [];
  let fig = 0;
  const info = new Map();
  for (const u of uses) {
    const ph = photos.get(resolve(baseDir, u.im.src));
    const f = u.im.focus ?? { x: 50, y: 50 };
    // A plain background around the photo (an illustration, a product shot) becomes its plate.
    // A transparent image sits straight on the paper.
    const plate = ph.alpha ? "transparent" : ph.edge && ph.edgeSpread < 14 ? `rgb(${ph.edge.join(",")})` : null;
    info.set(u.im, { ...ph, ...u.im, fx: f.x / 100, fy: f.y / 100, fig: ++fig, plate });
    const long = Math.max(ph.w, ph.h);
    if (ph.w < NEED[u.layout] * 0.75 && long < NEED[u.layout]) warnings.push(`slide ${u.slide}: ${u.im.src} is only ${ph.w}×${ph.h}px and will look soft as a ${u.layout}; use a larger file${["figure", "diptych", "opening"].includes(u.layout) ? "" : ", or show it smaller in a figure, diptych or opening slide"}`);
    const ar = ph.w / ph.h;
    if (u.layout === "cover" && cropLoss(ar, 900 / 1080) > 0.62) warnings.push(`slide ${u.slide}: ${u.im.src} is very wide for the cover's tall panel; set image.focus on the subject, or use a cover without an image and show this photo in a fullbleed slide`);
    if (u.layout === "fullbleed" && ar >= 1 && cropLoss(ar, W / H) > 0.45) warnings.push(`slide ${u.slide}: ${u.im.src} loses much of its frame at 16:9; check the focus point in the PNG`);
  }
  const P = (im) => info.get(im);

  const htmlPath = join(outDir, "deck.html");
  writeFileSync(htmlPath, deckHtml(d, P, colours.tokens));
  const mb = (statSync(htmlPath).size / 1048576).toFixed(1);
  console.log(`deck.html (${d.slides.length} slides, ${mb} MB${photos.size ? `, ${photos.size} photo${photos.size > 1 ? "s" : ""} in images/` : ""})`);
  for (const w of warnings) console.warn(`warning: ${w}`);
  if (noExport) return rmSync(work, { recursive: true, force: true });
  if (!chrome) {
    rmSync(work, { recursive: true, force: true });
    fail(2, "deck.html is ready, but photos were copied without resizing, and the fit check, PNGs and PDF need Google Chrome or Chromium. Install Chrome from https://www.google.com/chrome/ or set CHROME_PATH, then run again.");
  }

  const url = pathToFileURL(htmlPath).href;
  const flags = [...chromeBase(work), "--hide-scrollbars", "--force-device-scale-factor=1", "--virtual-time-budget=4000", `--window-size=${W},${H}`];
  const dom = dumpDom(chrome, flags, `${url}?still`, 120000);
  const raw = /data-overflow="([^"]*)"/.exec(dom)?.[1];
  const sizes = /data-sizes="([^"]*)"/.exec(dom)?.[1];
  if (raw === undefined || sizes === undefined) fail(1, "Chrome did not finish laying out the deck; run again, and if it repeats, check deck.json for unusual characters.");
  const bad = JSON.parse(unesc(raw));
  // Keep the sizes the check found, so the deck opens already fitted.
  writeFileSync(htmlPath, readFileSync(htmlPath, "utf8").replace('<script id="fit" type="application/json">null</script>', `<script id="fit" type="application/json">${unesc(sizes)}</script>`));

  mkdirSync(join(outDir, "slides"), { recursive: true });
  for (let i = 1; i <= d.slides.length; i++) {
    const png = join(outDir, "slides", `slide-${String(i).padStart(2, "0")}.png`);
    chromeTo(chrome, [...flags, `--screenshot=${png}`, `${url}?still#${i}`], png, 120000);
  }
  console.log(`slides/slide-01.png … slide-${String(d.slides.length).padStart(2, "0")}.png`);
  rmSync(join(outDir, "deck.pdf"), { force: true });
  chromeTo(chrome, [...chromeBase(work), "--virtual-time-budget=8000", "--no-pdf-header-footer", `--print-to-pdf=${join(outDir, "deck.pdf")}`, `${url}?still`], join(outDir, "deck.pdf"), 180000);
  console.log(`deck.pdf (${(statSync(join(outDir, "deck.pdf")).size / 1048576).toFixed(1)} MB)`);
  rmSync(work, { recursive: true, force: true });

  if (bad.length) fail(3, `Some text only fits below the readable minimum. Shorten it and run again:\n- ${bad.map((b) => `slide ${b.slide} (${d.slides[b.slide - 1].layout}): ${b.fields.join(", ")}`).join("\n- ")}`);
  console.log(`Done: ${outDir}`);
}

try {
  main();
} catch (e) {
  fail(1, `build failed: ${e.message.split("\n")[0]}`);
}
