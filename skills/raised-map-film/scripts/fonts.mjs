// The typefaces that come with the skill, all under the SIL Open Font License.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const at = (f) => join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "fonts", f), up = (file, weight = "400") => ({ file: at(file), weight, style: "normal" }), it = (file, weight = "400") => ({ file: at(file), weight, style: "italic" });
export const FACES = {
  instrument: { family: "Instrument Serif", kind: "serif", files: [up("InstrumentSerif.woff2"), it("InstrumentSerif-Italic.woff2")] },
  garamond: { family: "EB Garamond", kind: "serif", files: [up("EBGaramond.woff2", "400 800"), it("EBGaramond-Italic.woff2", "400 800")] },
  newsreader: { family: "Newsreader", kind: "serif", files: [up("Newsreader.woff2", "200 800"), it("Newsreader-Italic.woff2", "200 800")] },
  bodoni: { family: "Bodoni Moda", kind: "serif", files: [up("BodoniModa.woff2", "400 900"), it("BodoniModa-Italic.woff2", "400 900")] },
  sans: { family: "Instrument Sans", kind: "sans", files: [up("InstrumentSans.woff2", "400 700")] },
  archivo: { family: "Archivo", kind: "sans", files: [up("Archivo.woff2", "100 900")] },
  figtree: { family: "Figtree", kind: "sans", files: [up("Figtree.woff2", "300 900")] },
  geist: { family: "Geist", kind: "sans", files: [up("Geist.woff2", "100 900")] },
  caprasimo: { family: "Caprasimo", kind: "serif", files: [up("Caprasimo.woff2")] },
  bricolage: { family: "Bricolage Grotesque", kind: "sans", files: [up("BricolageGrotesque.woff2", "200 800")] },
};
const CJK = { serif: '"Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", SimSun, serif', sans: '"PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif' };
/** What a canvas calls a face, with a fallback for Chinese and Japanese. */
export const stack = (name) => { const f = FACES[name] ?? { family: name, kind: "sans" }; return `"${f.family}", ${CJK[f.kind]}`; };
