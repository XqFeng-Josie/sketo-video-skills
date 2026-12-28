// A small repository made on the spot, and a spec that fits it.
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { spawnSync } from "node:child_process";
export function repo({ tag = "v1.1", message = "fix(price): accept the euro sign\n\nTook 98 seconds before, 1.7 seconds now.", line = 'const signs = "$£€";', extra } = {}) {
  const d = mkdtempSync(join(tmpdir(), "wcf-test-")), env = { PATH: process.env.PATH, GIT_AUTHOR_NAME: "a", GIT_AUTHOR_EMAIL: "a@example.com", GIT_COMMITTER_NAME: "a", GIT_COMMITTER_EMAIL: "a@example.com", GIT_AUTHOR_DATE: "2026-03-04T10:00:00Z", GIT_COMMITTER_DATE: "2026-03-04T10:00:00Z", GIT_CONFIG_GLOBAL: "/dev/null" };
  const g = (...a) => { const r = spawnSync("git", ["-C", d, ...a], { env, encoding: "utf8" }); if (r.status) throw new Error(r.stderr); return r.stdout.trim(); };
  g("init", "-q", "-b", "main"); mkdirSync(join(d, "src")); writeFileSync(join(d, "src/price.js"), 'const signs = "$£";\nconst least = 1;\n'); g("add", "."); g("commit", "-qm", "first"); g("tag", "v1.0");
  writeFileSync(join(d, "src/price.js"), `${line}\nconst least = 1;\n`); if (extra) writeFileSync(join(d, "src/extra.js"), extra); g("add", "."); g("commit", "-qm", message); if (tag) g("tag", tag);
  return { dir: d, g, end: () => rmSync(d, { recursive: true, force: true }) };
}
export const spec = (dir, over = {}) => ({
  repo: dir, change: "HEAD", project: "Shop", story: "fix",
  scene: { show: "check", input: "5€", checks: [{ text: "number" }, { text: "price sign", ok: false }] },
  code: { line: 'const signs = "$£€";', new: "€" },
  say: { open: "A price in euros.", problem: "Refused.", fix: "The fix: accept the `€`.", after: "Now it passes.", end: "Prices in euros now work." },
  sources: { "say.open": [{ plain: true }], "say.problem": [{ commit: "accept the euro sign" }], "say.fix": [{ commit: "accept the euro sign" }], "say.after": [{ commit: "accept the euro sign" }], "say.end": [{ commit: "accept the euro sign" }], scene: [{ diff: 'const signs = "$£€";' }, { example: "5€ is a made-up price" }] }, ...over,
});
