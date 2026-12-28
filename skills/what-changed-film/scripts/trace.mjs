// Every line on screen must point at its source. sources: { "say.problem": [ {"diff": "quote"}, {"how": "…"} ], "scene": […], "cause": […], "hero": […] }
// An entry is one of: {"commit": quote} {"diff": quote} {"file": path, "quote": …} {"before": path, "quote": …} (the file as it was)
// {"tag": name} {"user": their words} {"example": why this made-up input shows it} {"how": how the line follows} {"plain": true} (states no fact)
import { flat, secretIn } from "./git.mjs";
import { plainText } from "./spec.mjs"; import { codeStory } from "./code.mjs";
const nums = (s) => String(s).match(/\d+(?:[.,]\d+)*/g)?.map((n) => n.replace(/,(?=\d{3}\b)/g, "")) ?? [];
const KINDS = ["commit", "diff", "file", "before", "tag", "user", "example", "how", "plain"];

/** What the scene puts on screen, as one text, to compare numbers with the quotes. */
export function sceneText(s) { if (!s) return ""; const o = []; for (const k of ["what", "input", "before", "after", "inputLabel", "outputLabel", "old", "new", "front", "back", "items"]) if (s[k] !== undefined) o.push([].concat(s[k]).join(" ")); for (const x of s.checks ?? []) o.push(x.text); for (const x of s.boxes ?? []) o.push(x.name); return o.join(" "); }

export function trace(spec, change) {
  const bad = [], rows = [], src = spec.sources, need = Object.entries(spec.say).filter(([, v]) => v).map(([k, v]) => [`say.${k}`, plainText(v)]);
  need.push(["scene", sceneText(spec.scene)]); if (spec.cause) need.push(["cause", sceneText(spec.cause)]);
  const seen = [spec.code?.new, spec.scene?.after, spec.scene?.new, spec.scene?.input].flat().map(String);
  if (spec.hero && !seen.some((x) => x.includes(spec.hero))) need.push(["hero", spec.hero]);
  for (const k of Object.keys(src)) if (!need.some(([p]) => p === k) && k !== "hero") bad.push(`sources["${k}"] doesn't match anything on screen`);
  for (const [path, text] of need) {
    const c = src[path]; if (!Array.isArray(c) || !c.length) { bad.push(`${path} has no source: "${text.slice(0, 60)}"`); continue; }
    const quotes = [], how = []; let plain = false, example = false;
    for (const s of c) {
      const kind = KINDS.find((k) => k in s); if (!kind) { bad.push(`${path}: a source must be one of ${KINDS.join(", ")}`); continue; }
      if (kind === "plain") { plain = true; continue; } if (kind === "how") { how.push(s.how); continue; } if (kind === "example") { example = true; how.push(s.example); continue; }
      if (kind === "user") { quotes.push(["you", s.user]); continue; }
      if (kind === "tag") { let ok = false; try { change.git("merge-base", "--is-ancestor", change.to, `refs/tags/${s.tag}`); ok = /^[\w][\w./-]*$/.test(s.tag); } catch {} if (!ok) bad.push(`${path}: the release ${s.tag} doesn't hold this change`); quotes.push(["tag", String(s.tag)]); continue; }
      const q = kind === "file" || kind === "before" ? s.quote : s[kind], where = kind === "commit" ? change.message : kind === "diff" ? change.diff : (kind === "file" ? change.after : change.before)(s[kind]);
      if (!q || flat(q).length < 3) { bad.push(`${path}: give the words from the ${kind}, at least a few characters`); continue; }
      if (where === null || where === undefined) { bad.push(`${path}: ${s[kind]} isn't in the repository ${kind === "before" ? "before" : "after"} the change`); continue; }
      const ok = flat(where).includes(flat(q)) || (kind === "diff" && flat(where.replace(/^[+\- ]/gm, "")).includes(flat(q))); if (!ok) bad.push(`${path}: the quote "${flat(q).slice(0, 80)}" isn't in the ${kind === "commit" ? "message" : kind === "diff" ? "diff" : s[kind]}`);
      quotes.push([kind === "commit" ? "message" : kind === "diff" ? "diff" : s[kind], q]);
    }
    if (plain) { if (nums(text).length) bad.push(`${path} is marked plain but has a number: "${text}"`); if (["say.problem", "say.cause", "say.fix", "say.after", "say.end", "scene", "cause"].includes(path)) bad.push(`${path} states a fact, so it can't be plain; quote the change`); }
    else if (!quotes.length) bad.push(`${path} needs at least one quote${example ? " as well as the example" : ""}`);
    const inQuotes = quotes.flatMap(([, q]) => nums(q)), inHow = how.flatMap(nums), worked = [];
    const has = (pool, n) => pool.some((p) => p === n || p.startsWith(n + "."));
    if (!plain) for (const n of new Set(nums(text))) { if (has(inQuotes, n)) continue; if (has(inHow, n)) worked.push(n); else bad.push(`${path}: ${n} is in no quote. A number on screen must come from the change or from the user`); }
    if (spec.scene.show === "race" && path === "scene") for (const n of [spec.scene.old, spec.scene.new].map(String)) if (!has(inQuotes, n)) bad.push(`scene: ${n} must be in a quote word for word; a speed-up needs a measured number`);
    rows.push({ path, text, quotes, how, plain, example, worked });
  }
  // the code on screen is a real changed line
  const story = codeStory(spec.code, change.lines); if (story.error) bad.push(story.error); else Object.assign(spec.code, story);
  for (const [p, t] of [...need, ["code.line", spec.code.line], ["code: the line as it was", spec.code.was ?? ""]]) { const s = secretIn(t); if (s && !(!p.startsWith("code") && s === "a password or token in code")) bad.push(`${p} looks like ${s}. It must not be shown`); }
  return { bad, rows };
}

/** Publishing how a hole works before people can update puts them at risk. */
export function securityGate(spec, change) {
  const s = spec.security, isSec = spec.story === "security" || change.security; if (!isSec) return { ok: true };
  const said = typeof s?.said === "string" && s.said.trim().length > 1, r = change.release;
  if (s?.is === "not-security" && spec.story !== "security") return s.why ? { ok: true, note: `the change mentions "${change.security}", but it isn't a security fix: ${s.why}` } : { ok: false, lines: ['security.why is missing: say why this isn\'t a security fix'] };
  if (r.status === "released") return { ok: true, note: `a security fix, released in ${r.first.tag} (${r.first.date})` };
  if (s?.is === "released" && said) return { ok: true, note: `a security fix. The repository doesn't show a release; you said: "${s.said}"` };
  if (s?.is === "accept-risk" && said) return { ok: true, note: `a security fix that isn't shown as released. You accepted the risk: "${s.said}"` };
  const what = spec.story === "security" ? "This is a security story" : `The change mentions "${change.security}", so it may be a security fix`;
  return { ok: false, lines: (r.status === "unknown"
    ? [`${what}, and this copy of the repository has no release tags, so it can't be told whether the fix is out.`, "Ask the user: is it released?"]
    : [`${what}, and no release in this repository holds it yet${r.pre ? ` (only the pre-release ${r.pre})` : ""}.`, "Stop. A film that shows the hole before people can update tells attackers how to use it.", "Tell the user this, and go on only if they say the fix is out or that they accept the risk."])
    .concat(['Then add their words: "security": { "is": "released" | "accept-risk", "said": "…" }', ...(spec.story !== "security" ? ['If it closes no hole at all: "security": { "is": "not-security", "why": "…" }'] : [])]) };
}
