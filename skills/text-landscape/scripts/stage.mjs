// The Chrome page: sets the type (assets/page/engine.js), bakes the static layer and paints frames
// (assets/page/world.js). Chrome only through the shared chrome.mjs, with a throwaway profile removed on exit.
import { readFileSync, mkdtempSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findChrome, launch, removeProfileSync } from "./chrome.mjs";
import { readTexPatterns, makeHyphenator } from "./hyphen.mjs";

const here = dirname(fileURLToPath(import.meta.url));
export const FONTS = resolve(here, "../assets/fonts");
const PAGE = resolve(here, "../assets/page/index.html");

export const FACES = {
  newsreader: { family: "TL Newsreader", file: "Newsreader-Text-Regular.ttf" },
  garamond: { family: "TL Garamond", file: "EBGaramond.woff2" },
  worksans: { family: "TL Work Sans", file: "WorkSans.woff2", weight: 450 },
  song: { family: "TL Song" },
};

function facesCss(text) {
  const css = [];
  for (const f of Object.values(FACES)) if (f.file) css.push(`@font-face{font-family:"${f.family}";src:url("${pathToFileURL(join(FONTS, f.file)).href}");font-weight:100 900;font-display:block}`);
  const need = new Set([...text].map((c) => c.codePointAt(0)).filter((c) => c > 0x2000));
  const man = JSON.parse(readFileSync(join(FONTS, "song-400", "manifest.json"), "utf8"));
  for (const ch of man) {
    const hit = ch.cps.filter((c) => need.has(c)); if (!hit.length) continue;
    css.push(`@font-face{font-family:"TL Song";font-display:block;src:url("${pathToFileURL(join(FONTS, "song-400", ch.file)).href}") format("woff2");unicode-range:${hit.map((c) => `U+${c.toString(16)}`).join(",")}}`);
  }
  return css.join("\n");
}

/** Characters the bundled Chinese face cannot draw (it is a subset). */
export function missingHan(text) {
  const man = JSON.parse(readFileSync(join(FONTS, "song-400", "manifest.json"), "utf8")), have = new Set(man.flatMap((c) => c.cps));
  return [...new Set([...text].filter((c) => /[　-鿿＀-￯]/.test(c) && !have.has(c.codePointAt(0))))];
}

export async function openStage({ W, H, text }) {
  const chrome = findChrome();
  if (!chrome) throw Object.assign(new Error("Google Chrome, Chromium or Edge wasn't found. Install one, or set CHROME_PATH."), { code: 2 });
  const profile = mkdtempSync(join(tmpdir(), "tl-chrome-"));
  const browser = await launch({ chrome, profile, width: Math.min(W, 1400), height: Math.min(H, 1400), scale: 1, url: pathToFileURL(PAGE).href, extraArgs: ["--allow-file-access-from-files"] });
  let closed = false;
  const close = () => { if (closed) return; closed = true; try { browser.close?.(); } catch {} removeProfileSync(browser.proc, profile); };
  process.on("exit", close);
  const ev = (e) => browser.session.evaluate(e);
  for (let i = 0; i < 100 && !(await ev("!!(window.TL && window.TL.frame && window.DOODLE)")); i++) await new Promise((r) => setTimeout(r, 100));
  await ev(`document.getElementById('faces').textContent=${JSON.stringify(facesCss(text))};true`);
  await ev(`window.HY=(${makeHyphenator.toString()})(${JSON.stringify(readTexPatterns())});true`);
  return {
    ev, close,
    measure: (items, fonts, sample) => ev(`TL.measure(${JSON.stringify(items)}, ${JSON.stringify(fonts)}, ${JSON.stringify(sample)})`),
    setup: async (L) => { const r = await ev(`TL.setup(${JSON.stringify(L)}).catch(e=>({error:String(e.message||e)}))`); if (r.error) throw new Error(r.error); return r; },
    bake: (o) => ev(`TL.bake(${JSON.stringify(o)})`),
    frame: (F) => ev(`TL.frame(${JSON.stringify(F)})`),
    jpeg: async (q = 0.92) => Buffer.from(await ev(`TL.jpeg(${q})`), "base64"),
    png: async () => Buffer.from(await ev("TL.png()"), "base64"),
  };
}
