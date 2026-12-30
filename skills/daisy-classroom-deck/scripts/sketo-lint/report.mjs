// sketo-shared lint 1.1.2 sha256:7aab4875503800eba50b077ab73ae0f694958deddd6ae065653715862e2f9442: copied from skills/_shared; edit there and re-sync
// quality-report.md (for people; short enough to forward to a client) and quality-report.json
// (schema "sketo.lint/1", for the agent and tests).
import { writeFileSync } from "node:fs";
import { join, relative, isAbsolute, sep } from "node:path";
import { TASTE_RULES } from "./taste.mjs";

export const REPORT_SCHEMA = "sketo.lint/1";
const CHECK_NAMES = { C1: "Contrast", C2: "Overflow", C3: "Collisions", C4: "Safe areas", C5: "Minimum type", C6: "Frozen frames", C7: "Loudness", C8: "Numbers from facts", C9: "Weekdays and dates", C10: "Fonts loaded", C11: "File facts", C12: "Brand" };
export { CHECK_NAMES };

/** The JSON report object. */
export function buildReport({ title, brand, outputs, taste, exemptions, cwd = process.cwd() }) {
  const failed = outputs.some((o) => o.checks.some((c) => c.status === "fail"));
  const verdict = failed ? "fail" : taste.length ? "warn" : "pass";
  const rel = (p) => { const r = relative(cwd, p); return !r.startsWith("..") && !isAbsolute(r) ? `.${sep}${r}` : p; };
  return {
    schema: REPORT_SCHEMA,
    verdict,
    title: title ?? null,
    brand: brand ? { name: brand.name, path: rel(brand.source.path), schema: brand.schema, sha: brand.source.sha, updated: brand.updated || null, edition: brand.source.edition || null } : null,
    outputs: outputs.map((o) => ({ file: o.file, kind: o.kind, platform: o.platform ?? null, verdict: o.checks.some((c) => c.status === "fail") ? "fail" : "pass", checks: o.checks })),
    taste,
    exemptions,
    fixes: brand?.fixes ?? [],
    notes: brand?.notes ?? [],
  };
}

const ruleName = (id) => TASTE_RULES[id]?.name ?? id;
const cell = (o, id) => o.checks.find((c) => c.id === id && c.status === "pass")?.value;

/** The Markdown report. */
export function renderMarkdown(r) {
  const n = r.outputs.length;
  const fixFiles = r.outputs.filter((o) => o.verdict === "fail").length;
  const L = [];
  L.push(`# Quality report${r.title ? `: ${r.title}` : ""} (${n} file${n === 1 ? "" : "s"})`);
  L.push(`Passed: ${n - fixFiles} · Needs a fix: ${fixFiles} · Taste notes: ${r.taste.length}`);
  if (r.brand) {
    const lifted = r.fixes.length ? ` ${r.fixes.map((f) => f.endsWith(".") ? f : `${f}.`).join(" ")}` : "";
    L.push(`Brand: ${r.brand.name} (${r.brand.path}${r.brand.updated ? `, updated ${r.brand.updated}` : ""}, sha ${r.brand.sha.slice(0, 6)}).${lifted}`);
  } else L.push("Brand: none (the skill's own palette).");
  L.push("");
  const fails = r.outputs.flatMap((o) => o.checks.filter((c) => c.status === "fail").map((c) => ({ o, c })));
  if (fails.length) {
    L.push("## Needs a fix");
    for (const { c } of fails) L.push(`- ${c.message} (${c.id})`);
    L.push("");
  }
  if (r.taste.length) {
    L.push("## Taste notes");
    for (const t of r.taste) L.push(`- ${t.file}: ${t.message} (${t.rule}, ${ruleName(t.rule).toLowerCase()}).`);
    L.push("");
  }
  if (r.exemptions.length) {
    L.push("## Allowed by the skill");
    for (const e of r.exemptions) L.push(`- ${e.rule} (${ruleName(e.rule)}): ${e.why}${e.hits.length ? ` (${e.hits.length} note${e.hits.length > 1 ? "s" : ""} not shown)` : ""}`);
    L.push("");
  }
  if (r.notes.length) {
    L.push("## Brand notes");
    for (const x of r.notes) L.push(`- ${x}`);
    L.push("");
  }
  const byNote = new Map();
  for (const o of r.outputs) for (const c of o.checks.filter((x) => x.status === "skip")) {
    const ids = byNote.get(c.note) ?? new Set();
    ids.add(c.id);
    byNote.set(c.note, ids);
  }
  if (byNote.size) {
    L.push("## Not checked");
    for (const [note, ids] of byNote) L.push(`- ${[...ids].map((id) => `${id} ${CHECK_NAMES[id].toLowerCase()}`).join(", ")}: ${note}`);
    L.push("");
  }
  L.push("## Measured");
  L.push("| File | Contrast (min) | Smallest type | Safe area | Loudness |");
  L.push("|---|---|---|---|---|");
  for (const o of r.outputs) {
    const k = cell(o, "C1"), t = cell(o, "C5"), s = o.checks.filter((c) => c.id === "C4"), lu = cell(o, "C7");
    const safe = !s.length || s.every((c) => c.status === "skip") ? "—" : s.some((c) => c.status === "fail") ? "needs a fix" : `${s[0].value} ok`;
    L.push(`| ${o.file} | ${k != null ? `${k}:1` : "—"} | ${t ?? "—"} | ${safe} | ${lu ?? "—"} |`);
  }
  return L.join("\n") + "\n";
}

export function writeReports(outDir, r) {
  writeFileSync(join(outDir, "quality-report.json"), JSON.stringify(r, null, 2) + "\n");
  writeFileSync(join(outDir, "quality-report.md"), renderMarkdown(r));
}
