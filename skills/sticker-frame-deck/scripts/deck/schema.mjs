// sketo-shared deck 1.4.1 sha256:a4cde60f4c5e9741442866958c70e2d42c18c2c4ae04ceb74096142df0207f45: copied from skills/_shared; edit there and re-sync
// The deck schema: the 17 common layouts, their limits, aliases, density and signature fallbacks.
// One portable deck.json is checked here before anything renders. Pure data and functions, no I/O
// beyond reading signatures.json once at import.
import { readFileSync } from "node:fs";

export const LAYOUTS = ["title", "agenda", "section", "statement", "bullets", "columns", "bignumber", "stats", "bars", "line", "timeline", "process", "comparison", "quote", "image", "team", "closing"];

// Word limits are [speaker, reading]; a single number applies to both.
export const LIMITS = {
  title: { title: 12, subtitle: 24 },
  agenda: { items: 6, itemWords: 8 },
  section: { title: 8 },
  statement: { text: [25, 45] },
  bullets: { items: 6, itemWords: [14, 24] },
  columns: { items: 4, itemTitle: 6, body: [30, 50] },
  stats: { items: 4, label: 10, value: 8 },
  process: { items: 4, itemTitle: 6, body: [25, 40] },
  bignumber: { numberChars: 8, label: 12 },
  bars: { min: 2, max: 8, label: 16 },
  line: { min: 2, max: 12, label: 16 },
  timeline: { min: 2, max: 6, what: 12 },
  comparison: { items: 5, itemWords: 12 },
  quote: { text: [40, 70] },
  image: { caption: 20 },
  team: { items: 6, name: 4, role: 6 },
  closing: { title: 10, contact: 60 },
  kicker: 6,
  footnote: 20,
  body: 60,
  slides: { min: 3, max: 40 },
};

export const ALIASES = { layout: { list: "bullets" }, field: { note: "footnote" }, deck: { accent: "style.palette.accent" } };

const REJECTED = { flow: "process or timeline", diagram: "image (a prepared diagram) or columns", gallery: "image or columns" };
export const STEP_LAYOUTS = new Set(["bullets", "columns", "process", "stats", "timeline"]);

// required -> optional field names per layout (slides may also carry notes, footnote, body, steps and a
// kicker: every layout takes one; a style may show it or drop it, so a slide must read complete without it)
const FIELDS = {
  title: [["title"], ["kicker", "subtitle"]],
  agenda: [["items"], []],
  section: [["title"], ["number", "kicker"]],
  statement: [["text"], ["kicker"]],
  bullets: [["title", "items"], []],
  columns: [["title", "items"], []],
  bignumber: [["number", "label"], ["kicker"]],
  stats: [["items"], ["title"]],
  bars: [["title", "data"], ["unit"]],
  line: [["title", "data"], ["unit"]],
  timeline: [["title", "items"], []],
  process: [["title", "items"], []],
  comparison: [["title", "left", "right"], []],
  quote: [["text"], ["who"]],
  image: [["src"], ["caption", "alt"]],
  team: [["items"], ["title"]],
  closing: [["title"], ["contact", "subtitle"]],
};
const COMMON = ["layout", "notes", "footnote", "body", "steps", "kicker"];

export function wordCount(s) {
  if (s == null) return 0;
  const t = String(s).trim();
  return t ? t.split(/\s+/).length : 0;
}

let registry = {};
try { registry = JSON.parse(readFileSync(new URL("./signatures.json", import.meta.url), "utf8")); } catch { registry = {}; }

export function registerSignature(map) { Object.assign(registry, map); }
export function signatureFallback(name) {
  const e = registry[name];
  return e && LAYOUTS.includes(e.fallback) ? e.fallback : null;
}

const clone = (v) => JSON.parse(JSON.stringify(v));

// normalize plus what it had to drop: { deck, warnings }. A slide with both `note` and `footnote` keeps
// the footnote; the warning is only visible here because the normalized deck no longer has the note.
export function normalizeWithWarnings(deck) {
  const warnings = [];
  const d = clone(deck ?? {});
  const styleOk = d.style === undefined || (d.style && typeof d.style === "object" && !Array.isArray(d.style));
  if (d.accent !== undefined && styleOk) {
    const st = d.style ?? (d.style = {});
    const p = st.palette;
    st.palette = p && typeof p === "object" ? { ...p, accent: d.accent } : p ? { name: p, accent: d.accent } : { accent: d.accent };
    delete d.accent;
  }
  if (Array.isArray(d.slides)) {
    d.slides = d.slides.map((s, i) => {
      if (!s || typeof s !== "object") return s;
      const o = { ...s };
      if (o.layout === "list") o.layout = "bullets";
      if (o.note !== undefined) {
        if (o.footnote === undefined) o.footnote = o.note;
        else warnings.push(`slide ${i + 1}: both note and footnote given; footnote kept, note ignored`);
        delete o.note; // when both exist, footnote wins
      }
      return o;
    });
  }
  return { deck: d, warnings };
}

export function normalize(deck) {
  return normalizeWithWarnings(deck).deck;
}

const pick = (v, reading) => (Array.isArray(v) ? v[reading ? 1 : 0] : v);

export function validate(deck, { style = null } = {}) {
  const errors = [];
  const warnings = [];
  if (!deck || typeof deck !== "object" || Array.isArray(deck)) return { errors: ["deck: must be an object"], warnings };
  const { deck: d, warnings: dropped } = normalizeWithWarnings(deck);
  if (typeof d.title !== "string" || !d.title.trim()) errors.push("deck: title is required");
  if (d.lang !== undefined && (typeof d.lang !== "string" || !d.lang)) errors.push("deck: lang must be a string");
  const st = d.style ?? {};
  const density = st.density ?? "speaker";
  if (d.style !== undefined && (typeof st !== "object" || Array.isArray(st))) errors.push("deck: style must be an object");
  if (density !== "speaker" && density !== "reading") errors.push(`deck: style.density must be "speaker" or "reading", got ${JSON.stringify(density)}`);
  const reading = density === "reading";
  if (d.brand !== undefined && d.brand !== false && typeof d.brand !== "string") errors.push("deck: brand must be a path string or false");
  if (d.footer !== undefined && typeof d.footer !== "string") errors.push("deck: footer must be a string");
  if (!Array.isArray(d.slides)) { errors.push("deck: slides must be an array"); return { errors, warnings }; }
  const n = d.slides.length;
  if (n < LIMITS.slides.min || n > LIMITS.slides.max) errors.push(`deck: slides: ${LIMITS.slides.min} to ${LIMITS.slides.max} slides, got ${n}`);

  const dropAt = new Map(dropped.map((w) => [Number(/^slide (\d+):/.exec(w)?.[1]), w]));
  d.slides.forEach((s, i) => {
    const at = `slide ${i + 1}`;
    if (dropAt.has(i + 1)) warnings.push(dropAt.get(i + 1));
    const err = (m) => errors.push(`${at}: ${m}`);
    if (!s || typeof s !== "object") return err("must be an object");
    let layout = s.layout;
    if (typeof layout !== "string") return err(`layout is required (one of ${LAYOUTS.join(", ")})`);
    if (REJECTED[layout]) return err(`layout "${layout}" is not supported; use ${REJECTED[layout]}`);
    if (!LAYOUTS.includes(layout)) {
      const own = style?.signature?.[layout];
      if (own) {
        if (!LAYOUTS.includes(own.fallback)) return err(`signature layout "${layout}" needs a common fallback layout`);
        layout = own.fallback; // checked against the fallback's fields and limits
      } else if (registry[layout]) {
        const fb = signatureFallback(layout);
        if (!fb) return err(`signature layout "${layout}" has no valid fallback`);
        warnings.push(`${at}: layout "${layout}" belongs to style ${registry[layout].style}; rendered as "${fb}"`);
        layout = fb;
      } else return err(`unknown layout "${layout}"; the layouts are ${LAYOUTS.join(", ")}`);
    }
    const [req, opt] = FIELDS[layout];
    const allowed = new Set([...COMMON, ...req, ...opt, ...(s.layout !== layout ? Object.keys(s) : [])]);
    for (const f of req) if (s[f] === undefined || s[f] === null || s[f] === "") err(`${layout}: ${f} is required`);
    if (s.layout === layout) for (const k of Object.keys(s)) if (!allowed.has(k)) warnings.push(`${at}: ${layout}: unknown field "${k}" ignored`);
    if (s.steps !== undefined && !STEP_LAYOUTS.has(layout)) warnings.push(`${at}: steps is ignored on ${layout}`);

    const words = (label, v, max) => { if (typeof v === "string" || typeof v === "number") { if (wordCount(v) > max) err(`${layout}: ${label} at most ${max} words, got ${wordCount(v)}`); } else if (v !== undefined && v !== null) err(`${layout}: ${label} must be text`); };
    const arr = (f, min, max, label = "items") => {
      const v = s[f];
      if (v === undefined) return null;
      if (!Array.isArray(v)) { err(`${layout}: ${f} must be an array`); return null; }
      if (v.length < min) err(`${layout}: ${label}: at least ${min} ${min === 1 ? "item" : "items"}, got ${v.length}`);
      if (v.length > max) err(`${layout}: ${label}: at most ${max} items, got ${v.length}`);
      return v;
    };
    const L = LIMITS[layout] ?? {};
    if (s.kicker !== undefined) words("kicker", s.kicker, LIMITS.kicker);
    const obj = (it, j, keys, what) => { if (!it || typeof it !== "object") { err(`${layout}: ${what} ${j + 1} must be an object`); return false; } for (const k of keys) if (it[k] === undefined || it[k] === "") err(`${layout}: ${what} ${j + 1}: ${k} is required`); return true; };

    switch (layout) {
      case "title": words("title", s.title, L.title); words("subtitle", s.subtitle, L.subtitle); break;
      case "agenda": (arr("items", 1, L.items) ?? []).forEach((it) => words("each item", it, L.itemWords)); break;
      case "section": words("title", s.title, L.title); break;
      case "statement": words("text", s.text, pick(L.text, reading)); break;
      case "bullets": (arr("items", 1, L.items) ?? []).forEach((it) => words("each item", it, pick(L.itemWords, reading))); break;
      case "columns": (arr("items", 1, L.items) ?? []).forEach((it, j) => { if (obj(it, j, ["title", "body"], "item")) { words("item title", it.title, L.itemTitle); } if (it && typeof it === "object") words("body", it.body, pick(L.body, reading)); }); break;
      case "process": (arr("items", 1, L.items) ?? []).forEach((it, j) => { if (obj(it, j, ["title", "body"], "item")) { words("item title", it.title, L.itemTitle); } if (it && typeof it === "object") words("body", it.body, pick(L.body, reading)); }); break;
      case "stats": (arr("items", 1, L.items) ?? []).forEach((it, j) => { if (obj(it, j, ["value", "label"], "item")) { words("label", it.label, L.label); if (String(it.value ?? "").length > L.value) err(`stats: value at most ${L.value} characters, got ${String(it.value).length}`); } }); break;
      case "bignumber": if (s.number !== undefined && String(s.number).length > L.numberChars) err(`bignumber: number at most ${L.numberChars} characters, got ${String(s.number).length}`); words("label", s.label, L.label); break;
      case "bars": case "line": {
        const v = arr("data", L.min, L.max, "data");
        (v ?? []).forEach((p, j) => {
          if (!obj(p, j, ["label"], "data point")) return;
          if (typeof p.value !== "number" || !Number.isFinite(p.value)) err(`${layout}: data point ${j + 1}: value must be a number`);
          if (p.label !== undefined && String(p.label).length > L.label) err(`${layout}: data point ${j + 1}: label at most ${L.label} characters, got ${String(p.label).length}`);
        });
        break;
      }
      case "timeline": (arr("items", L.min, L.max) ?? []).forEach((it, j) => { if (obj(it, j, ["when", "what"], "item")) words("what", it.what, L.what); }); break;
      case "comparison":
        for (const side of ["left", "right"]) {
          const c = s[side];
          if (c === undefined) continue;
          if (!c || typeof c !== "object") { err(`comparison: ${side} must be an object`); continue; }
          if (!c.title) err(`comparison: ${side}.title is required`);
          if (!Array.isArray(c.items) || !c.items.length) err(`comparison: ${side}.items is required`);
          else {
            if (c.items.length > L.items) err(`comparison: ${side}: at most ${L.items} items, got ${c.items.length}`);
            c.items.forEach((it) => words(`${side} item`, it, L.itemWords));
          }
        }
        break;
      case "quote": words("text", s.text, pick(L.text, reading)); break;
      case "image": words("caption", s.caption, L.caption); break;
      case "team": (arr("items", 1, L.items) ?? []).forEach((it, j) => { if (obj(it, j, ["name", "role"], "person")) { words("name", it.name, L.name); words("role", it.role, L.role); } }); break;
      case "closing": words("title", s.title, L.title); if (s.contact !== undefined && String(s.contact).length > L.contact) err(`closing: contact at most ${L.contact} characters, got ${String(s.contact).length}`); break;
    }
    if (s.footnote !== undefined) words("footnote", s.footnote, LIMITS.footnote);
    if (s.body !== undefined) {
      if (!reading) warnings.push(`${at}: body ignored in speaker density`);
      else words("body", s.body, LIMITS.body);
    }
  });
  return { errors, warnings };
}
