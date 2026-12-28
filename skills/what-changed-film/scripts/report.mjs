// report.md: what is in the film and where each line comes from, for the user to check before posting.
const q = (s) => String(s).replace(/\s+/g, " ").replace(/\|/g, "\\|").trim(), cut = (s, n) => (s.length > n ? s.slice(0, n) + "…" : s);
export function report({ spec, change, rows, made, gate, notes, ref, preview }) {
  const o = [`# ${spec.project}: ${preview ? "preview" : "film"} report`, "", `Change: ${ref}. ${change.release.status === "released" ? `First released in ${change.release.first.tag} (${change.release.first.date}).` : change.release.status === "unknown" ? "The repository has no release tags, so it isn't known whether this is released." : "No release in this repository holds it yet."}`];
  if (gate.note) o.push("", `Security: ${gate.note}`); for (const n of notes) o.push("", `Colours: ${n}`);
  o.push("", "## Files", ...made.map((m) => `- ${m.format}, ${m.dur.toFixed(1)} s: ${m.files.map((f) => f.split(/[\\/]/).at(-1)).join(", ")}`), "", "## Where each line comes from", "", "| On screen | Source | How it follows |", "|---|---|---|");
  for (const r of rows) o.push(`| ${q(r.text)} | ${r.plain ? "states no fact" : r.quotes.map(([w, t]) => `${q(w)}: "${cut(q(t), 160)}"`).join("; ")} | ${q(r.how.join("; "))}${r.worked.length ? ` (worked out: ${r.worked.join(", ")})` : ""} |`);
  const c = spec.code; o.push(`| ${q(c.line)} | ${q(c.file)}, ${{ line: c.rewritten ? "a rewritten line" : "a new line", cut: "the line before the change", drop: "a line that was taken out" }[c.kind] ?? "a changed line"}, word for word | ${c.was && c.was !== c.line ? `Before, from the diff: ${q(c.was)}` : c.kind === "cut" ? `Now, from the diff: ${q(c.now)}` : ""} |`);
  const made2 = rows.filter((r) => r.example); if (made2.length) o.push("", "## Made-up examples", ...made2.map((r) => `- ${q(r.text)}: ${q(r.how.join("; "))}`));
  o.push("", "The sound was made by the skill. Its level was set by measurement; nobody has listened to it.", ""); return o.join("\n");
}
