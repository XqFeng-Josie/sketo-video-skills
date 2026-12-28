#!/usr/bin/env node
// Stars over time -> stars.json. Stars are not in git, so this is opt-in and has two sources only:
//   1. GitHub's star-history endpoint (REST API version 2026-03-10), read through the user's `gh`:
//      GET /repos/{owner}/{repo}/stargazers/history -> weekly counts, 30 weeks a page, at most 100 pages
//      (3,000 weeks, about 57 years). Exact, not sampled, and no stargazer identities are returned.
//   2. Numbers the user types: --given "2023-01-01=1200,2024-06-30=5000" (each point marked "given by you").
// With neither, nothing is written and the film leaves the star plate out. Nothing is ever estimated.
// Usage: node read-stars.mjs <owner/repo> [--out stars.json]
//        node read-stars.mjs --given "YYYY-MM-DD=N,..." [--out stars.json]
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const { positionals, values } = parseArgs({ allowPositionals: true, options: { out: { type: "string" }, given: { type: "string" } } });
const today = new Date().toLocaleDateString("sv-SE");
let out;
if (values.given) {
  const points = [], bad = [];
  for (const part of values.given.split(",")) {
    const m = part.trim().match(/^(\d{4}-\d{2}-\d{2})\s*=\s*([\d_,.]+)$/);
    if (!m) { bad.push(part); continue; }
    points.push([m[1], Number(m[2].replace(/[_,.]/g, ""))]);
  }
  if (bad.length || !points.length) { console.error(`--given needs YYYY-MM-DD=N pairs; could not read: ${bad.join(", ") || "(nothing)"}`); process.exit(1); }
  points.sort((a, b) => a[0].localeCompare(b[0]));
  out = { schema: "sketo.repo-stars/1", source: "given", src: "given by you", read: today, points, total: { value: points.at(-1)[1], src: "given by you" } };
} else {
  const repo = positionals[0];
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? "")) { console.error("Usage: node read-stars.mjs <owner/repo> | --given \"YYYY-MM-DD=N,...\""); process.exit(1); }
  if (spawnSync("gh", ["--version"]).status !== 0) { console.error("The GitHub CLI (gh) is needed for stars: https://cli.github.com, then `gh auth login`. Or type the numbers with --given."); process.exit(2); }
  const api = (path) => { const r = spawnSync("gh", ["api", "-H", "X-GitHub-Api-Version: 2026-03-10", path], { encoding: "utf8", maxBuffer: 1 << 26 }); return r.status === 0 ? JSON.parse(r.stdout) : { error: (r.stderr || r.stdout).trim() }; };
  const meta = api(`repos/${repo}`);
  if (meta.error) { console.error(`Can't read ${repo}: ${meta.error}`); process.exit(1); }
  const weeks = [];
  for (let page = 1; page <= 100; page++) {
    const rows = api(`repos/${repo}/stargazers/history?per_page=30&page=${page}`);
    if (rows.error) { console.error(`Star history unavailable for ${repo} (${rows.error}). Leave the star plate out, or type the numbers with --given.`); process.exit(1); }
    for (const w of rows) weeks.push([new Date(w.week * 1000).toISOString().slice(0, 10), w.total]);
    if (rows.length < 30) break;
  }
  weeks.sort((a, b) => a[0].localeCompare(b[0]));
  const sum = weeks.reduce((a, w) => a + w[1], 0);
  out = {
    schema: "sketo.repo-stars/1", source: "github", read: today, repo, weeks,
    total: { value: meta.stargazers_count, src: `gh api repos/${repo} (stargazers_count)` },
    weeklySum: { value: sum, src: `gh api repos/${repo}/stargazers/history (sum of weekly counts)` },
    src: `GET /repos/${repo}/stargazers/history, GitHub REST API 2026-03-10, weekly counts, read ${today}`,
  };
  if (sum !== meta.stargazers_count) console.error(`Note: weekly counts add up to ${sum}, the repo shows ${meta.stargazers_count} (stars removed since). The plate ends on the repo's count and says so.`);
}
const json = JSON.stringify(out, null, 1);
if (values.out) writeFileSync(values.out, json + "\n"); else console.log(json);
console.error(`stars: ${out.source}, ${out.weeks ? out.weeks.length + " weeks" : out.points.length + " points"}, total ${out.total.value ?? out.total}`);
