// The words in a screenshot and where they are, read on this computer: macOS's own text recognition,
// or Tesseract if it is installed. Nothing is uploaded. Returns null when neither is there.
import { spawnSync } from "node:child_process";

const VISION = `ObjC.import("Vision"); ObjC.import("AppKit");
function run(argv) {
  return JSON.stringify(argv.map((f) => {
    const h = $.VNImageRequestHandler.alloc.initWithURLOptions($.NSURL.fileURLWithPath(f), $.NSDictionary.dictionary), r = $.VNRecognizeTextRequest.alloc.init;
    r.recognitionLevel = 0; r.usesLanguageCorrection = false; r.recognitionLanguages = $(["en-US", "zh-Hans"]);
    h.performRequestsError($([r]), Ref()); const out = [], res = r.results;
    for (let i = 0; res && i < res.count; i++) { const o = res.objectAtIndex(i), b = o.boundingBox; out.push({ t: ObjC.unwrap(o.topCandidates(1).objectAtIndex(0).string), x: b.origin.x, y: 1 - b.origin.y - b.size.height, w: b.size.width, h: b.size.height }); }
    return out;
  }));
}`;

const has = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: "utf8" }); return !r.error && r.status === 0; };
let tool;
/** "vision", "tesseract" or null. */
export function ocrTool() {
  if (tool !== undefined) return tool;
  if (process.env.SFAF_OCR === "none") return (tool = null);
  return (tool = process.platform === "darwin" ? "vision" : has("tesseract", ["--version"]) ? "tesseract" : null);
}

/** Text lines of one picture as {t, x, y, w, h}, in shares of its width and height. */
export function readText(file) {
  const kind = ocrTool(); if (!kind) return null;
  if (kind === "vision") {
    // the first call after a restart loads the recogniser and can take a minute or two
    const r = spawnSync("osascript", ["-l", "JavaScript", "-e", VISION, file], { encoding: "utf8", maxBuffer: 1 << 26, timeout: 300000 });
    if (r.status === 0) { try { return JSON.parse(r.stdout)[0].filter((l) => l.w > 0 && l.h > 0).map((l) => ({ ...l, t: l.t.replace(/^[^\p{L}\p{N}\p{Sc}+\-(]+\s+/u, "") })).filter((l) => l.t); } catch { /* fall through */ } }
    if (!has("tesseract", ["--version"])) return null;
  }
  const r = spawnSync("tesseract", [file, "-", "--psm", "11", "tsv"], { encoding: "utf8", maxBuffer: 1 << 26 }); if (r.status) return null;
  const rows = r.stdout.split("\n").slice(1).map((l) => l.split("\t")), page = rows.find((c) => c[0] === "1"); if (!page) return null;
  const W = +page[8], H = +page[9], lines = new Map();
  for (const c of rows) if (c[0] === "5" && +c[10] > 40 && c[11]?.trim()) { const k = c.slice(1, 5).join("."), b = [+c[6], +c[7], +c[6] + +c[8], +c[7] + +c[9]], l = lines.get(k); if (l) { l.t += " " + c[11]; l.b = [Math.min(l.b[0], b[0]), Math.min(l.b[1], b[1]), Math.max(l.b[2], b[2]), Math.max(l.b[3], b[3])]; } else lines.set(k, { t: c[11], b }); }
  return [...lines.values()].map(({ t, b }) => ({ t, x: b[0] / W, y: b[1] / H, w: (b[2] - b[0]) / W, h: (b[3] - b[1]) / H }));
}
