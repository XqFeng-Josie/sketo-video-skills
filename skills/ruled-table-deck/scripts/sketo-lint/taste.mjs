// sketo-shared lint 1.1.2 sha256:c8aa4ba8a24462cd6596b809f3c7b8d753cb4012e6212aff628aa1843dc20d3c: copied from skills/_shared; edit there and re-sync
// Taste rules T1-T8. They only warn: a hit never fails a render. A skill may allow a rule for a stated
// reason ({ rule: "T4", why: "the closing dot's bounce is the story" }); the report prints the exemption.
// Inputs: the page's style facts (probe.js collectStyle), the probe items, the decoded pixels, and what
// the skill declares (its default ground, whether it bundles fonts, its own motion list for canvas work).
import { pixelOklch, hexToOklch, parseHex } from "./color.mjs";

export const TASTE_RULES = {
  T1: { name: "Purple/blue \"AI\" gradient", why: "the default look of generated pages; reads as unconsidered" },
  T2: { name: "Glassmorphism", why: "frosted translucent cards are a template cliche and hurt contrast" },
  T3: { name: "Neon", why: "glowing saturated colour on black is the generic \"tech\" look" },
  T4: { name: "Bounce overuse", why: "elastic and overshoot easing everywhere feels cheap; keep it for one moment" },
  T5: { name: "Default fonts", why: "a fallback or stock system font means the design type didn't load or wasn't chosen" },
  T6: { name: "Dark by default", why: "Sketo defaults are light; dark is an option, not the starting point" },
  T7: { name: "Gloss", why: "gradient text and stacked soft shadows read as stock UI" },
  T8: { name: "Emoji as icons", why: "emoji in headlines or as bullets look like generated copy" },
};

// ---------------------------------------------------------------- CSS colour parsing
/** OKLCH [L, C, h] and alpha of a CSS colour string: hex, rgb()/rgba(), oklch(). null if unknown. */
export function cssColour(s) {
  const v = String(s ?? "").trim();
  const hex = parseHex(v);
  if (hex) return { lch: pixelOklch(...hex), alpha: 1 };
  let m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(v);
  if (m) {
    const a = m[4] == null ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : +m[4];
    return { lch: pixelOklch(...[m[1], m[2], m[3]].map((x) => Math.round(Math.min(255, +x)))), alpha: a };
  }
  m = /^oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/i.exec(v);
  if (m) {
    const L = m[1].endsWith("%") ? parseFloat(m[1]) / 100 : +m[1];
    const a = m[4] == null ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : +m[4];
    return { lch: [L, +m[2], +m[3]], alpha: a };
  }
  return null;
}
/** Every colour inside a CSS value (a gradient, a shadow list). */
export function coloursIn(value) {
  return (String(value ?? "").match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|oklch\([^)]*\)/gi) ?? []).map(cssColour).filter(Boolean);
}
/** Split a CSS list at top-level commas (not inside parentheses). */
export function splitTop(value) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of String(value ?? "")) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
const lengths = (layer) => (layer.replace(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|oklch\([^)]*\)/gi, " ").match(/-?[\d.]+px|\b0\b/g) ?? []).map((x) => parseFloat(x));
const inHue = ([, C, h], lo = 250, hi = 320, minC = 0.1) => C > minC && h >= lo && h <= hi;

// ---------------------------------------------------------------- detectors

const T1 = ({ style, img }) => {
  const hits = [];
  for (const g of style?.gradients ?? []) {
    const n = coloursIn(g.value).filter((c) => inHue(c.lch)).length;
    if (n >= 2) hits.push({ where: g.where, message: `a purple/blue gradient (${n} stops in hue 250-320) on ${g.where}` });
  }
  if (img) {
    const cells = grid(img, 64);
    const cand = cells.filter((c) => inHue(c.lch));
    if (cand.length / cells.length > 0.25) {
      const hs = cand.map((c) => c.lch[2]).sort((a, b) => a - b);
      const spread = hs[Math.floor(hs.length * 0.9)] - hs[Math.floor(hs.length * 0.1)];
      let steps = 0, sum = 0;
      for (const c of cand) { const r = cells[c.i + 1]; if (r && c.x + 1 < c.cols && inHue(r.lch)) { steps++; sum += Math.abs(r.lch[2] - c.lch[2]); } }
      const Ls = cand.map((c) => c.lch[0]).sort((a, b) => a - b);
      const lspread = Ls[Math.floor(Ls.length * 0.9)] - Ls[Math.floor(Ls.length * 0.1)];
      if (steps && sum / steps < 4 && (spread > 12 || lspread > 0.1)) hits.push({ where: "pixels", message: `a smooth purple/blue colour ramp covers ${Math.round((cand.length / cells.length) * 100)}% of the frame` });
    }
  }
  return hits;
};

const T2 = ({ style }) => (style?.elements ?? []).filter((e) => {
  if (!/blur\(/.test(e.backdrop ?? "")) return false;
  const bg = cssColour(e.bg), bd = cssColour(e.border);
  return bg && bg.alpha > 0 && bg.alpha < 0.9 && bg.lch[0] > 0.8 && bd && bd.lch[0] > 0.8 && (e.borderWidth ?? 1) > 0 && (e.borderWidth ?? 1) <= 2;
}).map((e) => ({ where: e.where, message: `frosted glass (backdrop blur on a translucent light fill with a light hairline) on ${e.where}` }));

const T3 = ({ style, img }) => {
  const hits = [];
  for (const e of style?.elements ?? []) {
    for (const [prop, value] of [["text-shadow", e.textShadow], ["drop-shadow", /drop-shadow/.test(e.filter ?? "") ? e.filter : null]]) {
      if (!value || value === "none") continue;
      for (const layer of splitTop(prop === "drop-shadow" ? value.replace(/drop-shadow\(/g, "").replace(/\)\s*$/, "") : value)) {
        const c = coloursIn(layer)[0], ls = lengths(layer);
        if (c && c.lch[1] > 0.1 && c.alpha > 0.2 && (ls[2] ?? 0) >= 8) { hits.push({ where: e.where, message: `a coloured ${prop} glow (blur ${ls[2]} px) on ${e.where}` }); break; }
      }
    }
  }
  if (img) {
    const cells = grid(img, 128);
    const Ls = cells.map((c) => c.lch[0]).sort((a, b) => a - b);
    const ground = Ls[Math.floor(Ls.length / 2)];
    const neon = cells.filter((c) => c.lch[1] > 0.2 && c.lch[0] > 0.7).length / cells.length;
    if (ground < 0.25 && neon > 0.003) hits.push({ where: "pixels", message: `bright saturated colour (${(neon * 100).toFixed(1)}% of the frame) on a near-black ground` });
  }
  return hits;
};

const BOUNCY = (e) => {
  const s = String(e ?? "");
  if (/bounce|elastic|back/i.test(s)) return true;
  const m = /cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/.exec(s);
  if (m && [+m[2], +m[4]].some((y) => y < -0.01 || y > 1.01)) return true;
  const l = /linear\(([^)]*)\)/.exec(s);
  return !!l && l[1].split(",").map((p) => parseFloat(p)).some((y) => y > 1.01 || y < -0.01);
};
const BODY = new Set(["body", "text", "paragraph", "line", "copy"]);
const T4 = ({ style, motion }) => {
  const all = [...(style?.animations ?? []), ...(motion ?? [])];
  if (!all.length) return [];
  const bouncy = all.filter((a) => BOUNCY(a.easing));
  const hits = [];
  if (bouncy.length > all.length / 3) hits.push({ where: "motion", message: `bounce or overshoot easing on ${bouncy.length} of ${all.length} animated items; keep it for one moment, such as the logo` });
  const body = bouncy.filter((a) => BODY.has(a.role));
  if (body.length) hits.push({ where: body[0].where ?? body[0].name ?? "body text", message: `bounce easing on body text (${body.length} item${body.length > 1 ? "s" : ""}); body text should move plainly` });
  return hits;
};

const DEFAULT_FONTS = ["inter", "roboto", "arial", "helvetica", "helvetica neue", "system-ui", "-apple-system", "blinkmacsystemfont", "segoe ui", "times", "times new roman", "sans-serif", "serif"];
const T5 = ({ items, bundledFonts = true }) => {
  if (!bundledFonts) return [];
  const seen = new Set(), hits = [];
  for (const t of items ?? []) {
    if (t.kind !== "text") continue;
    const fam = String(t.family ?? t.fontUsed ?? "").split(",")[0].replace(/["']/g, "").trim().toLowerCase();
    if (fam && DEFAULT_FONTS.includes(fam) && !seen.has(fam)) { seen.add(fam); hits.push({ where: `"${String(t.text).slice(0, 40)}"`, message: `text is set in ${fam}, a default font, although the skill bundles its own` }); }
  }
  return hits;
};

const T6 = ({ defaultGround }) => {
  if (!defaultGround) return [];
  const [L] = hexToOklch(defaultGround);
  return L < 0.35 ? [{ where: "default palette", message: `the default palette has a dark ground (${defaultGround}); make a light palette the default and offer dark as an option` }] : [];
};

const T7 = ({ style }) => (style?.elements ?? []).flatMap((e) => {
  const out = [];
  if (/text/.test(e.clip ?? "") && /gradient/.test(e.bgImage ?? "")) out.push({ where: e.where, message: `gradient text (background-clip: text) on ${e.where}` });
  const layers = e.boxShadow && e.boxShadow !== "none" ? splitTop(e.boxShadow) : [];
  const blurs = layers.map((l) => lengths(l)[2] ?? 0);
  if (layers.length >= 2 && Math.max(...blurs) > 24) out.push({ where: e.where, message: `${layers.length} stacked soft shadows (blur up to ${Math.max(...blurs)} px) on ${e.where}` });
  return out;
});

const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u;
const LEADING_EMOJI = /^\s*(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}️)/u;
const HEAD = new Set(["headline", "title", "head", "hero", "heading", "kicker"]);
const T8 = ({ items }) => (items ?? []).filter((t) => t.kind === "text" && ((HEAD.has(t.role) && EMOJI.test(t.text)) || LEADING_EMOJI.test(t.text)))
  .map((t) => ({ where: `"${String(t.text).slice(0, 40)}"`, message: `emoji ${HEAD.has(t.role) ? "in a headline" : "used as a bullet or icon"}: "${String(t.text).slice(0, 40)}"` }));

const DETECTORS = { T1, T2, T3, T4, T5, T6, T7, T8 };

/** Run every taste rule on one output. ctx: { style, items, img, motion, bundledFonts, defaultGround }. */
export function tasteHits(ctx) {
  const out = [];
  for (const [rule, fn] of Object.entries(DETECTORS)) for (const h of fn(ctx)) out.push({ rule, ...h });
  return out;
}

/** A coarse colour grid of an RGBA image: cells with OKLCH. cols: cells across. */
function grid(img, cols) {
  const step = Math.max(1, Math.floor(img.width / cols)), rows = Math.max(1, Math.floor(img.height / step)), c = Math.max(1, Math.floor(img.width / step));
  const out = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < c; x++) {
    const o = ((Math.min(img.height - 1, y * step + (step >> 1))) * img.width + Math.min(img.width - 1, x * step + (step >> 1))) * 4;
    out.push({ i: out.length, x, y, cols: c, lch: pixelOklch(img.data[o], img.data[o + 1], img.data[o + 2]) });
  }
  return out;
}
