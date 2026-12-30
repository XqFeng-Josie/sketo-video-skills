// Copy the bundled fonts a render needs into its stage folder and return the @font-face rules:
// the Latin families always, and for Chinese only the character chunks the text uses.
import { copyFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FONTS = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "fonts");
const LATIN = [
  ["Fraunces", "Fraunces.ttf", "normal", "100 900", "normal"], ["Fraunces", "Fraunces-Italic.ttf", "italic", "100 900", "normal"],
  ["Instrument Serif", "InstrumentSerif.ttf", "normal", "100 900", "normal"], ["Instrument Serif", "InstrumentSerif-Italic.ttf", "italic", "100 900", "normal"],
  ["Newsreader", "Newsreader.ttf", "normal", "100 900", "normal"], ["Newsreader", "Newsreader-Italic.ttf", "italic", "100 900", "normal"],
  ["Archivo", "Archivo.ttf", "normal", "100 900", "62% 125%"], ["Geist", "Geist.ttf", "normal", "100 900", "normal"], ["Geist Mono", "GeistMono.ttf", "normal", "100 900", "normal"],
];
const ranges = (cps) => {
  const s = [...cps].sort((a, b) => a - b), o = [];
  for (let i = 0; i < s.length; i++) { let j = i; while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++; o.push(j > i ? `U+${s[i].toString(16)}-${s[j].toString(16)}` : `U+${s[i].toString(16)}`); i = j; }
  return o.join(",");
};

/** fontsDir: the stage's fonts folder (exists). Returns { faces: [css], missing: [chars not in the bundled CJK fonts] }. */
export function stageFonts(fontsDir, text, zh) {
  const faces = LATIN.map(([fam, f, style, weight, stretch]) => {
    copyFileSync(join(FONTS, f), join(fontsDir, f));
    return `@font-face{font-family:"${fam}";src:url("fonts/${f}");font-style:${style};font-weight:${weight};font-stretch:${stretch};font-display:block}`;
  });
  const used = new Set([...(text + "一二三四五六日月天")].map((c) => c.codePointAt(0)).filter((c) => c > 0x2e7f));
  const missing = new Set(used);
  if (zh) {
    for (const [fam, dir] of [["YIN Sans SC", "sans-sc-400"], ["YIN Sans SC Black", "sans-sc-900"], ["YIN Serif SC", "serif-sc-400"], ["YIN Serif SC Bold", "serif-sc-600"]]) {
      const manifest = JSON.parse(readFileSync(join(FONTS, dir, "manifest.json"), "utf8"));
      for (const chunk of manifest) {
        const hit = chunk.cps.filter((c) => used.has(c));
        if (!hit.length) continue;
        hit.forEach((c) => missing.delete(c));
        const name = `${dir}-${chunk.file}`;
        copyFileSync(join(FONTS, dir, chunk.file), join(fontsDir, name));
        faces.push(`@font-face{font-family:"${fam}";src:url("fonts/${name}") format("woff2");font-weight:100 900;font-display:block;unicode-range:${ranges(hit)}}`);
      }
    }
  }
  return { faces, missing: zh ? [...missing].map((c) => String.fromCodePoint(c)) : [] };
}
