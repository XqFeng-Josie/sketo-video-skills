#!/usr/bin/env node
// Reader: a git repository -> history.json, the only source of numbers for the film.
// Every number and date carries `src`: the git command (or file:line) that produced it.
// Reads commit metadata, tags, the file tree's history (paths only: no file contents, no diffs),
// package metadata (selected fields) and the changelog headings. Never reads emails into the output.
// Works on a blobless clone (git clone --filter=blob:none): nothing here needs file contents
// except the package file and changelog at HEAD, which it reads from the work tree or `git show`.
//
// Large repos: one streaming pass per question, bucketed by day/month/year as it goes, so memory
// stays bounded by the number of days and directories, not commits. The tree pass walks the
// first-parent line only (merges diffed against their first parent cover their branch), and keeps
// directories to depth 2.
//
// Usage: node read-history.mjs <repo> [--out history.json] [--since YYYY-MM-DD] [--author "Name"]
//        [--until YYYY-MM-DD] [--path sub/dir] [--depth 2]
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { neverRead, scanText } from "./secrets.mjs";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string" }, since: { type: "string" }, until: { type: "string" }, author: { type: "string" }, path: { type: "string" }, depth: { type: "string", default: "2" } },
});
const repo = positionals[0];
if (!repo || !existsSync(repo)) { console.error("Usage: node read-history.mjs <repo> [--out history.json] [--since YYYY-MM-DD] [--author Name] [--path dir]"); process.exit(1); }
if (spawnSync("git", ["--version"]).status !== 0) { console.error("git is needed: https://git-scm.com"); process.exit(2); }

const git = (...a) => { const r = spawnSync("git", ["-C", repo, ...a], { encoding: "utf8", maxBuffer: 1 << 28 }); return r.status === 0 ? r.stdout.trim() : null; };
const top = git("rev-parse", "--show-toplevel");
if (!top || realpathSync(top) !== realpathSync(repo)) { console.error(`${repo} is not the root of a git repository`); process.exit(1); }
if (git("rev-parse", "--is-shallow-repository") === "true") { console.error(`${repo} is a shallow clone, so its history is cut off and every count would be wrong. Clone it in full; a blobless clone is enough and fast: git clone --filter=blob:none <url>  (or run: git fetch --unshallow)`); process.exit(1); }
const head = git("rev-parse", "--abbrev-ref", "HEAD") ?? "HEAD";
const headHash = git("rev-parse", "--short=7", "HEAD");

const filters = [];
if (values.since) filters.push(`--since=${values.since}`);
if (values.until) filters.push(`--until=${values.until}`);
if (values.author) filters.push(`--author=${values.author}`);
const scope = values.path ? ["--", values.path] : [];
const range = ["HEAD", ...filters];
const cmd = (s) => `git ${s}${filters.length ? " " + filters.join(" ") : ""}${values.path ? " -- " + values.path : ""}`;
const DEPTH = Math.max(1, Math.min(3, Number(values.depth) || 2));
const BOT = /\[bot\]|^dependabot|^renovate|^github-actions|^greenkeeper|^snyk|^allcontributors|^web-flow$/i;
// coding agents that commit under their own name are counted with the bots, not credited as people
const AGENT = /^(codex|claude|claude code|copilot|github copilot|devin|devin ai|cursor agent|openhands|sweep ai|jules)$/i;

const blocked = [];
const keep = (text, src) => { const h = scanText(text); if (h.length) { blocked.push({ src, rules: h.map((x) => x.rule) }); return null; } return text; };

function stream(args, onLine) {
  return new Promise((ok, no) => {
    const p = spawn("git", ["-C", repo, ...args], { stdio: ["ignore", "pipe", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    createInterface({ input: p.stdout, crlfDelay: Infinity }).on("line", onLine);
    p.on("close", (c) => (c === 0 ? ok() : no(new Error(`git ${args.join(" ")} failed: ${err.slice(-400)}`))));
  });
}

// ---- 1. Every commit: author date, author (mailmap applied), bucketed by day. ----
const days = new Map();               // YYYY-MM-DD -> commits
const people = new Map();             // key -> { name, emails:Set, commits, first, last }
const byEmail = new Map(), byName = new Map();
let total = 0, botCommits = 0;
const bots = new Set();
await stream(["log", "--use-mailmap", "--format=%as%x09%aN%x09%aE", ...range, ...scope], (line) => {
  const [d, name, email] = line.split("\t");
  if (!d) return;
  // git filters --since/--until by commit date; the film counts author dates, so trim to the period here too
  if ((values.since && d < values.since) || (values.until && d > values.until)) return;
  total++;
  days.set(d, (days.get(d) ?? 0) + 1);
  if (BOT.test(name) || BOT.test(email) || AGENT.test(name.trim())) { botCommits++; bots.add(name); return; }
  const e = email.toLowerCase(), n = name.trim().toLowerCase();
  let p = byEmail.get(e) ?? byName.get(n);
  if (!p) { p = { name: name.includes("@") ? name.trim().split("@")[0] : name.trim(), emails: new Set(), commits: 0, first: d, last: d }; people.set(people.size, p); }
  byEmail.set(e, p); if (n) byName.set(n, p);
  p.emails.add(e); p.commits++;
  if (d < p.first) p.first = d;
  if (d > p.last) p.last = d;
});
if (!total) { console.error("No commits matched."); process.exit(1); }

const dayKeys = [...days.keys()].sort();
const sum = (keyOf) => { const m = {}; for (const [d, c] of days) { const k = keyOf(d); m[k] = (m[k] ?? 0) + c; } return Object.fromEntries(Object.entries(m).sort()); };
const byYear = sum((d) => d.slice(0, 4)), byMonth = sum((d) => d.slice(0, 7)), byWeek = sum(isoWeek);
const firstSubject = git("log", "--reverse", "--format=%s", ...range, ...scope)?.split("\n")[0] ?? "";

// ---- 2. People: real contributors (bots counted apart), first-seen order. ----
const uniq = [...new Set(people.values())];
// Possible duplicates, never merged here: the agent shows them and the user decides (spec "aliases").
// Rules: a name equals another person's GitHub noreply handle; an email's local part spells another
// person's name; a one-word name is the first name of someone active at the same time.
const norm = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
const maybeSame = [];
for (const a of uniq) for (const b of uniq) {
  if (a === b || BOT.test(a.name) || BOT.test(b.name)) continue;
  const handles = [...b.emails].map((e) => e.match(/^(?:\d+\+)?([^@]+)@users\.noreply\.github\.com$/)?.[1]).filter(Boolean).map(norm);
  const locals = [...a.emails].map((e) => norm(e.split("@")[0]));
  let why = null;
  if (handles.includes(norm(a.name))) why = `"${a.name}" is ${b.name}'s GitHub handle`;
  else if (norm(b.name).length >= 6 && locals.includes(norm(b.name))) why = `${a.name}'s email address spells "${b.name}"`;
  else if (!/\s/.test(a.name.trim()) && /\s/.test(b.name) && norm(b.name.split(/\s+/)[0]) === norm(a.name) && a.first <= b.last && a.last >= b.first) why = `"${a.name}" is ${b.name}'s first name, at the same time`;
  if (why && !maybeSame.some((m) => m.name === b.name && m.same === a.name)) maybeSame.push({ name: a.name, same: b.name, why, commits: [a.commits, b.commits] });
}
const list = uniq.filter((p) => keep(p.name, "git log --format=%aN")).map((p) => ({ name: p.name, commits: p.commits, first: p.first, last: p.last }))
  .sort((a, b) => a.first.localeCompare(b.first) || b.commits - a.commits);
const newByYear = {};
for (const p of list) newByYear[p.first.slice(0, 4)] = (newByYear[p.first.slice(0, 4)] ?? 0) + 1;

// ---- 3. Tags and releases. ----
const tagLines = (git("for-each-ref", "refs/tags", "--format=%(refname:short)\t%(creatordate:short)\t%(*committerdate:short)") ?? "").split("\n").filter(Boolean);
// A monorepo tags its packages as name-1.2.3 beside the project's own v1.2.3: keep one series. With --path,
// the folder's own package (crates/ignore -> ignore-*); else the plain series (1.2.3 / v1.2.3); else the largest.
const TAG = /^(v|release-|rel-|[a-z][\w-]*?-)?(\d+)\.(\d+)(?:\.(\d+))?(?:[-.]?((?:alpha|beta|rc|pre|dev)[\w.]*))?$/i;
const series = {};
const own = new Set(["", `${repoName().toLowerCase()}-`]);   // jq tags its releases jq-1.7.1: the project's own series
const keyOf = (pre) => (/^(v|release-|rel-)?$/i.test(pre ?? "") || own.has((pre ?? "").toLowerCase()) ? "" : pre.toLowerCase());
for (const l of tagLines) { const m = l.split("\t")[0].match(TAG); if (m) { const k = keyOf(m[1]); series[k] = (series[k] ?? 0) + 1; } }
const folder = values.path ? `${values.path.split("/").filter(Boolean).pop().toLowerCase()}-` : null;
const want = folder && series[folder] ? folder : series[""] ? "" : Object.entries(series).sort((x, y) => y[1] - x[1])[0]?.[0] ?? "";
const releases = tagLines.map((l) => {
  const [name, created, peeled] = l.split("\t");
  const m = name.match(TAG);
  if (!m) return null;
  if (keyOf(m[1]) !== want) return null;
  m.splice(1, 1);
  return { tag: name, version: `${m[1]}.${m[2]}${m[3] != null ? "." + m[3] : ""}`, major: +m[1], minor: +m[2], patch: +(m[3] ?? 0), pre: m[4] ?? null, date: peeled || created, src: `git log -1 --format=%cs ${name}` };
}).filter(Boolean).filter((r) => (!values.since || r.date >= values.since) && (!values.until || r.date <= values.until))
  // one folder's story: the project's releases while that folder was being worked on
  .filter((r) => !values.path || folder && want === folder || (r.date >= dayKeys[0] && r.date <= dayKeys.at(-1))).sort((a, b) => a.date.localeCompare(b.date) || cmpVer(a, b));

// ---- 4. Package metadata and changelog headings (selected fields; secrets never read). ----
const product = {};
const filesAtHead = (git("ls-tree", "-r", "--name-only", "HEAD") ?? "").split("\n").filter(Boolean);
const readHead = (f) => { if (neverRead(f)) return null; const p = join(repo, f); return existsSync(p) ? readFileSync(p, "utf8") : git("show", `HEAD:${f}`); };
const meta = ["package.json", "Cargo.toml", "pyproject.toml", "go.mod"].find((f) => filesAtHead.includes(f));
if (meta) {
  const t = readHead(meta) ?? "";
  for (const k of ["name", "description", "license"]) {
    const m = t.match(new RegExp(`^\\s*"?${k}"?\\s*[:=]\\s*"([^"]*)"`, "m"));
    if (m && keep(m[1], meta)) product[k] = { value: m[1], src: `${meta}:${t.slice(0, m.index).split("\n").length}` };
  }
  if (meta === "go.mod") { const m = t.match(/^module\s+(\S+)/m); if (m) product.name = { value: m[1].split("/").pop(), src: "go.mod:1" }; }
}
const licenseFile = filesAtHead.find((f) => /^(licen[sc]e|copying)(-[a-z]+)?(\.(md|txt))?$/i.test(f)) ?? null;
const logFile = filesAtHead.find((f) => /^(changelog|changes|history|news|releases)(\.md|\.rst|\.txt)?$/i.test(f));
const changelog = [];
if (logFile) {
  const lines = (readHead(logFile) ?? "").split("\n");
  lines.forEach((l, i) => {
    let m = l.match(/^#{1,3}\s+\[?v?(\d+\.\d+(?:\.\d+)?(?:-[\w.]+)?)\]?(?:\(.*?\))?\s*(?:[-–(/]\s*(\d{4}-\d{2}-\d{2}))?/);
    if (!m && /^[-=]{3,}\s*$/.test(lines[i + 1] ?? "")) m = l.match(/^v?(\d+\.\d+(?:\.\d+)?)\s*(?:\/\s*(\d{4}-\d{2}-\d{2}))?\s*$/);
    if (!m) m = l.match(/^(\d+\.\d+(?:\.\d+)?)\s+\/\s+(\d{4}-\d{2}-\d{2})\s*$/);   // express's History.md: "4.0.0 / 2014-04-09"
    if (m) changelog.push({ version: m[1], date: m[2] ?? null, src: `${logFile}:${i + 1}`, ...(m[2] ? { dateSrc: `${logFile}:${i + 1}` } : {}) });
  });
}

// ---- 5. The tree: files added/deleted per directory (depth <= DEPTH) along the first-parent line. ----
const dirs = new Map();               // dir -> { born, files, filesByYear:{}, touchesByYear:{} }
const dirOf = (path) => { const parts = path.split("/"); return parts.length === 1 ? "(root)" : parts.slice(0, Math.min(DEPTH, parts.length - 1)).join("/"); };
let year = null, date = null, files = 0;
const filesByYear = {}, filesByMonth = {};
const D = (k) => { let d = dirs.get(k); if (!d) { d = { born: date, files: 0, peak: 0, filesByYear: {}, filesByMonth: {}, touchesByYear: {} }; dirs.set(k, d); } return d; };
await stream(["log", "--first-parent", "--diff-merges=first-parent", "--reverse", "--no-renames", "--format=@%as", "--name-status", ...range, ...scope], (line) => {
  if (line.startsWith("@")) { date = line.slice(1); year = date.slice(0, 4); return; }
  const m = line.match(/^([AMDT])\t(.+)$/);
  if (!m || neverRead(m[2])) return;
  const [, s, path] = m;
  const parts = path.split("/");
  for (let k = 1; k <= Math.min(DEPTH, Math.max(1, parts.length - 1)); k++) {
    const key = parts.length === 1 ? "(root)" : parts.slice(0, k).join("/");
    const d = D(key);
    d.touchesByYear[year] = (d.touchesByYear[year] ?? 0) + 1;
    if (s === "A") { d.files++; if (d.files > d.peak) d.peak = d.files; }
    if (s === "D") d.files = Math.max(0, d.files - 1);
    d.filesByYear[year] = d.files;
    d.filesByMonth[date.slice(0, 7)] = d.files;
    if (parts.length === 1) break;
  }
  if (s === "A") files++;
  if (s === "D") files = Math.max(0, files - 1);
  filesByYear[year] = files;
  filesByMonth[date.slice(0, 7)] = files;
});
// Files per folder at HEAD, exact (the first-parent walk above gives the growth curve; labels use these).
const now = {};
for (const f of filesAtHead) { const parts = f.split("/"); if (parts.length === 1) { now["(root)"] = (now["(root)"] ?? 0) + 1; continue; } for (let k = 1; k <= Math.min(DEPTH, parts.length - 1); k++) { const key = parts.slice(0, k).join("/"); now[key] = (now[key] ?? 0) + 1; } }
const tree = Object.fromEntries([...dirs].sort((a, b) => a[1].born.localeCompare(b[1].born)).map(([k, v]) => [k, v]));

// ---- 6. Milestones: only events the repo itself records. ----
const milestones = [];
milestones.push({ kind: "first-commit", date: dayKeys[0], label: values.since || values.author ? "First commit of the period" : "First commit", note: keep(firstSubject, "git log --reverse") ?? "", src: "git log --reverse --format=%as%x09%s | head -1" });
const second = list.find((p) => p.first > dayKeys[0]);
if (second) milestones.push({ kind: "second-contributor", date: second.first, label: "A second contributor", note: second.name, src: "git log --use-mailmap --format=%as%x09%aN (first date of the 2nd person)" });
const stable = releases.filter((r) => !r.pre);
const firstTag = stable[0];
if (firstTag) milestones.push({ kind: "first-release", date: firstTag.date, label: values.since || values.author ? `Release ${firstTag.version}` : `First release, ${firstTag.version}`, version: firstTag.version, src: firstTag.src });
// Headline releases: majors (x.0.0) when the project has at least two, else minors (x.y.0).
// A changelog version without a tag date takes the date its heading gives; with neither it is left out.
const tagged = new Map(stable.map((r) => [`${r.major}.${r.minor}.${r.patch}`, r]));
for (const c of changelog) {
  const v = c.version.match(/^(\d+)\.(\d+)(?:\.(\d+))?$/); if (!v) continue;
  const key = `${+v[1]}.${+v[2]}.${+(v[3] ?? 0)}`, t = tagged.get(key);
  if (t) { c.date ??= t.date; c.dateSrc = c.dateSrc ?? t.src; }
  else if (c.date) tagged.set(key, { version: c.version, major: +v[1], minor: +v[2], patch: +(v[3] ?? 0), date: c.date, src: c.src });
}
const all = [...tagged.values()].sort((a, b) => a.date.localeCompare(b.date));
const majors = all.filter((r) => r.minor === 0 && r.patch === 0 && r.major >= 1);
let heads = (majors.length >= 2 ? majors : all.filter((r) => r.patch === 0)).filter((r) => r !== firstTag);
if (heads.length > 6) heads = Array.from({ length: 6 }, (_, i) => heads[Math.round((i * (heads.length - 1)) / 5)]);
for (const r of heads) milestones.push({ kind: "release", date: r.date, label: r.version, version: r.version, src: r.src });
let run = 0; const roundAt = []; const marks = [1000, 5000, 10000, 50000, 100000, 500000, 1000000];
for (const d of dayKeys) { const before = run; run += days.get(d); for (const m of marks) if (before < m && run >= m) roundAt.push({ m, d }); }
for (const { m, d } of roundAt) milestones.push({ kind: "commit-count", date: d, label: `Commit no. ${m.toLocaleString("en-US")}`, value: m, src: "running count of git log --format=%as" });
const latest = stable.at(-1);
if (latest && !milestones.some((x) => x.version === latest.version)) milestones.push({ kind: "latest-release", date: latest.date, label: `Latest release, ${latest.version}`, version: latest.version, src: latest.src });
milestones.sort((a, b) => a.date.localeCompare(b.date));

const peakYear = Object.entries(byYear).sort((a, b) => b[1] - a[1])[0];
const history = {
  schema: "sketo.repo-history/1",
  read: { at: new Date().toLocaleDateString("sv-SE"), branch: head, head: headHash, filters: { since: values.since ?? null, until: values.until ?? null, author: values.author ?? null, path: values.path ?? null }, depth: DEPTH },
  repo: { name: repoName(), product, license: licenseFile, changelog: logFile ?? null },
  span: { first: { value: dayKeys[0], src: cmd("log --reverse --format=%as") + " | head -1" }, last: { value: dayKeys.at(-1), src: cmd("log -1 --format=%as") }, years: Object.keys(byYear).length },
  commits: {
    total: { value: total, src: cmd("rev-list --count HEAD") },
    bots: { value: botCommits, names: [...bots], src: "authors matching [bot]/dependabot/renovate/github-actions" },
    activeDays: { value: days.size, src: cmd("log --format=%as") + " | sort -u | wc -l" },
    peakYear: { year: peakYear[0], value: peakYear[1], src: cmd("log --format=%as (counted per year)") },
    byYear, byMonth, byWeek, byDay: Object.fromEntries(dayKeys.map((d) => [d, days.get(d)])),
  },
  people: { total: { value: list.length, src: "git log --use-mailmap --format=%aN%x09%aE (merged by name or email, bots left out)" }, newByYear, list, maybeSame },
  releases: { total: { value: stable.length, src: "git tag (semver, pre-releases left out)" }, list: releases },
  changelog,
  tree: { files: { value: filesAtHead.length, src: "git ls-tree -r --name-only HEAD | wc -l" }, filesByYear, filesByMonth, now: { value: now, src: "git ls-tree -r --name-only HEAD (counted per folder)" }, dirs: tree },
  milestones,
  blocked,
};
const json = JSON.stringify(history, null, 1);
if (values.out) writeFileSync(values.out, json + "\n"); else console.log(json);
console.error(`${history.repo.name}: ${total} commits ${dayKeys[0]} → ${dayKeys.at(-1)}, ${list.length} people, ${stable.length} releases, ${dirs.size} folders, ${files} files${blocked.length ? `, held back ${blocked.length}` : ""}`);

// The name people know: the remote's repository name, else the folder's (a package may be called fd-find).
function repoName() {
  const url = git("config", "--get", "remote.origin.url");
  const fromUrl = url?.replace(/\.git$/, "").split(/[/:]/).filter(Boolean).pop();
  return fromUrl || basename(realpathSync(repo));
}
function isoWeek(d) {
  const t = new Date(d + "T00:00:00Z"); const day = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - day + 3);
  const y = t.getUTCFullYear(), first = new Date(Date.UTC(y, 0, 4));
  const w = 1 + Math.round(((t - first) / 864e5 - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
  return `${y}-W${String(w).padStart(2, "0")}`;
}
function cmpVer(a, b) { return a.major - b.major || a.minor - b.minor || a.patch - b.patch; }
