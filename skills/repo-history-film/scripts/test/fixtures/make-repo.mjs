// Builds a small, deterministic git repository for the tests: four people (one of them twice, under a
// handle), a bot, semver tags and a changelog, from March 2023 to November 2026. Fictional names.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function makeRepo(dir) {
  mkdirSync(dir, { recursive: true });
  const g = (args, env = {}) => execFileSync("git", ["-C", dir, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", ...env }, stdio: ["ignore", "pipe", "pipe"] }).toString();
  g(["init", "-q", "-b", "main"]);
  const people = [
    ["Ada Lindqvist", "4821+adal@users.noreply.github.com"],
    ["adal", "adal@home.example"],
    ["Tomás Reyes", "tomas@example.org"],
    ["Priya Natarajan", "priya@example.org"],
    ["dependabot[bot]", "49699333+dependabot[bot]@users.noreply.github.com"],
  ];
  let n = 0;
  const commit = (date, who, file = "src/main.txt") => {
    const [name, email] = people[who];
    mkdirSync(join(dir, file, ".."), { recursive: true });
    writeFileSync(join(dir, file), `change ${++n}\n`);
    g(["add", "-A"]);
    const env = { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email, GIT_AUTHOR_DATE: `${date}T12:00:00Z`, GIT_COMMITTER_DATE: `${date}T12:00:00Z` };
    g(["commit", "-q", "-m", `change ${n}`], env);
  };
  const tag = (t) => g(["tag", t]);
  // a deterministic walk through the days
  let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const start = Date.UTC(2023, 2, 6), end = Date.UTC(2026, 10, 20);
  for (let t = start; t <= end; t += 864e5) {
    const d = new Date(t).toISOString().slice(0, 10), yr = +d.slice(0, 4);
    if (r() > (yr === 2026 ? 0.28 : 0.14)) continue;
    const k = 1 + Math.floor(r() * (r() > 0.9 ? 6 : 2));
    for (let i = 0; i < k; i++) commit(d, t < Date.UTC(2023, 8, 1) ? (r() < 0.5 ? 0 : 1) : Math.floor(r() * 4), r() < 0.3 ? "docs/guide.txt" : "src/main.txt");
    if (r() < 0.04) commit(d, 4, "package-lock.txt");
    if (d === "2023-06-12") tag("v0.1.0");
    if (d === "2024-02-05") tag("v1.0.0");
    if (d === "2024-09-16") tag("v1.1.0");
    if (d === "2025-04-07") tag("v1.1.1");
    if (d === "2026-03-02") tag("v2.0.0-beta.1");
    if (d === "2026-05-18") tag("v2.0.0");
  }
  // tags land on the nearest commit if the planned day had none
  const have = g(["tag"]).split("\n").filter(Boolean);
  for (const t of ["v0.1.0", "v1.0.0", "v1.1.0", "v1.1.1", "v2.0.0-beta.1", "v2.0.0"]) if (!have.includes(t)) { const h = g(["rev-list", "-1", `--before=${{ "v0.1.0": "2023-06-13", "v1.0.0": "2024-02-06", "v1.1.0": "2024-09-17", "v1.1.1": "2025-04-08", "v2.0.0-beta.1": "2026-03-03", "v2.0.0": "2026-05-19" }[t]}`, "main"]).trim(); g(["tag", t, h]); }
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "quillmark", description: "A fictional Markdown linter", license: "MIT" }, null, 2));
  writeFileSync(join(dir, "CHANGELOG.md"), "# Changelog\n\n## 2.0.0 - 2026-05-18\n\n## 1.1.0 - 2024-09-16\n\n## 1.0.0 - 2024-02-05\n");
  commit("2026-11-24", 2, "README.md");
  return dir;
}
