// The type bundled with the skill: Archivo for the name over a screenshot, Noto Sans SC for Chinese that the page's own font lacks.
import { readFileSync } from "node:fs"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "fonts");
export function bundled(name, own) { const out = own ? [] : [{ family: "SF Name", data: readFileSync(join(DIR, "Archivo.woff2")) }], need = new Set([...name].map((c) => c.codePointAt(0)).filter((c) => c > 0x2e7f)); if (need.size) { const dir = join(DIR, "sans-sc-700"); for (const ch of JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"))) if (ch.cps.some((c) => need.has(c))) out.push({ family: "SF Han", data: readFileSync(join(dir, ch.file)), weight: "100 900", range: ch.cps.filter((c) => c > 255).map((c) => "U+" + c.toString(16)).join(",") }); } return out; }
/** the page's family with the bundled Chinese behind it */
export const withHan = (type) => ({ ...type, family: `${type.family}, "SF Han"` });
