// read-history.mjs on a tiny real repository, the shallow-clone refusal, and read-stars --given.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url));
const hasGit = spawnSync("git", ["--version"]).status === 0;
const env = { PATH: process.env.PATH, HOME: process.env.HOME, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };

function tinyRepo(dir) {
  const g = (args, e = {}) => execFileSync("git", ["-C", dir, ...args], { env: { ...env, ...e }, stdio: "pipe" });
  g(["init", "-q", "-b", "main"]);
  const who = [["Ada Lindqvist", "4821+adal@users.noreply.github.com"], ["adal", "adal@home.example"], ["Tomás Reyes", "tomas@example.org"], ["dependabot[bot]", "1+dependabot[bot]@users.noreply.github.com"], ["Codex", "codex@agents.example"]];
  const days = [["2024-01-08", 0], ["2024-01-08", 0], ["2024-01-09", 1], ["2024-06-03", 2], ["2025-02-10", 3], ["2025-02-11", 2], ["2025-02-11", 0], ["2025-02-12", 4]];
  days.forEach(([d, w], i) => {
    writeFileSync(join(dir, "a.txt"), `${i}\n`); g(["add", "-A"]);
    const [n, e] = who[w], at = `${d}T10:00:00Z`;
    g(["commit", "-q", "-m", `c${i}`], { GIT_AUTHOR_NAME: n, GIT_AUTHOR_EMAIL: e, GIT_COMMITTER_NAME: n, GIT_COMMITTER_EMAIL: e, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at });
    if (i === 2) g(["tag", "v1.0.0"]);
    if (i === 5) g(["tag", "v1.1.0-rc.1"]);
  });
}

test("read-history counts commits, days, people and tags; bots apart; pairs offered, never merged", { skip: !hasGit && "git not found" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "rhf-read-"));
  try {
    tinyRepo(dir);
    const r = spawnSync(process.execPath, [script("read-history.mjs"), dir, "--out", join(dir, "h.json")], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    const h = JSON.parse(readFileSync(join(dir, "h.json"), "utf8"));
    assert.equal(h.commits.total.value, 8);
    assert.equal(h.commits.activeDays.value, 6);
    assert.deepEqual(h.commits.byYear, { 2024: 4, 2025: 4 });
    assert.equal(h.commits.bots.value, 2, "the bot and the coding agent");
    assert.equal(h.people.total.value, 3);
    assert.equal(h.people.maybeSame.length, 1);
    assert.equal(h.releases.total.value, 1);
    assert.equal(h.releases.list.find((x) => x.pre).version, "1.1.0");
    assert.ok(!JSON.stringify(h).includes("example.org"), "emails never written out");
    const shallow = join(dir, "shallow");
    execFileSync("git", ["clone", "-q", "--depth", "2", `file://${dir}`, shallow], { env, stdio: "pipe" });
    const s = spawnSync(process.execPath, [script("read-history.mjs"), shallow], { encoding: "utf8" });
    assert.equal(s.status, 1);
    assert.match(s.stderr, /shallow clone/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("read-stars --given keeps the user's points and marks them", () => {
  const dir = mkdtempSync(join(tmpdir(), "rhf-stars-"));
  try {
    const r = spawnSync(process.execPath, [script("read-stars.mjs"), "--given", "2025-03-01=880, 2024-01-10=120", "--out", join(dir, "s.json")], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    const s = JSON.parse(readFileSync(join(dir, "s.json"), "utf8"));
    assert.equal(s.source, "given");
    assert.deepEqual(s.points, [["2024-01-10", 120], ["2025-03-01", 880]]);
    const bad = spawnSync(process.execPath, [script("read-stars.mjs"), "--given", "lots"], { encoding: "utf8" });
    assert.equal(bad.status, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
