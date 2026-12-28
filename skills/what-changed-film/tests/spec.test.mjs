import test from "node:test"; import assert from "node:assert/strict"; import { spawnSync } from "node:child_process"; import { mkdtempSync, writeFileSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { join, resolve, dirname } from "node:path"; import { fileURLToPath } from "node:url";
import { check, jargon } from "../scripts/spec.mjs"; import { readChange, redact, secretIn, GitError } from "../scripts/git.mjs"; import { trace, securityGate } from "../scripts/trace.mjs"; import { repo, spec } from "./fixture.mjs";
const errs = (s) => check(s, "/").errors.join("\n");

test("a good spec passes and gets its defaults", (t) => { const r = repo(); t.after(r.end); const { errors, spec: s } = check(spec(r.dir), "/"); assert.deepEqual(errors, []); assert.equal(s.look, "butter"); assert.deepEqual(s.formats, ["16:9"]); assert.equal(s.lang, "en"); });
test("every problem is listed at once, in plain words", () => { const e = errs({ story: "bug", look: "neon", format: "4:3", scene: { show: "explode" }, say: {}, colour: 1 }); for (const w of ['"colour" isn\'t a field', "story must be one of", "look must be one of", "format must be", "scene.show must be one of", "say.open", "code", "repo"]) assert.ok(e.includes(w), w); });
test("programmer's words are refused, everyday words are not", () => {
  for (const s of ["The regex missed it", "1 GiB file", "getUser() failed", "a null value", "It parsed the date", "has_encoded_content", "userName was empty", "正则漏掉了", "a race condition"]) assert.ok(jargon(s), s);
  for (const s of ["The file is copied once", "1 GB file", "Copy a note and it counts on", "Your iPhone shows it", "Two people can share a list", "in 4 seconds", "符号表里没有它"]) assert.equal(jargon(s), null, s);
});
test("a speed story needs two measured numbers, in the right order", (t) => {
  const r = repo(); t.after(r.end); const race = { show: "race", what: "1 GB file", old: 98, new: 1.7, unit: "s" };
  assert.match(errs(spec(r.dir, { story: "speed" })), /two measured numbers/); assert.match(errs(spec(r.dir, { story: "speed", scene: { ...race, old: undefined } })), /measured number/); assert.match(errs(spec(r.dir, { story: "speed", scene: { ...race, new: 99 } })), /isn't a speed-up/); assert.match(errs(spec(r.dir, { story: "speed", scene: { ...race, unit: "GiB" } })), /GB, MB or KB/); assert.equal(errs(spec(r.dir, { story: "speed", scene: race })), "");
});
test("scenes with nothing to see, and sorts with no odd one, are refused", (t) => {
  const r = repo(); t.after(r.end); const bad = (scene, cause) => errs(spec(r.dir, { scene, ...(cause ? { cause } : {}) }));
  assert.match(bad({ show: "check", input: "a", checks: [{ text: "x" }] }), /at least one must change/); assert.match(bad({ show: "cards", before: ["a"], after: ["a"] }), /nothing to see/); assert.match(bad({ show: "result", input: "a", before: "b", after: "b", inputLabel: "x", outputLabel: "y" }), /nothing to see/);
  assert.match(errs(spec(r.dir, { cause: { show: "sort", items: "ab", boxes: [{ name: "x", takes: "ab" }, { name: "y", takes: "c" }] }, say: { ...spec("").say, cause: "why" } })), /every item fits/);
});
test("lines too long for the frame are refused; a Chinese character counts as two", (t) => { const r = repo(); t.after(r.end); assert.match(errs(spec(r.dir, { say: { ...spec("").say, problem: "x".repeat(59) } })), /59 of 58/); assert.match(errs(spec(r.dir, { say: { ...spec("").say, problem: "字".repeat(30) } })), /60 of 58/); assert.match(errs(spec(r.dir, { say: { ...spec("").say, cause: "Because." } })), /say\.cause has nothing/); });

test("reads a commit, a range and a branch without running anything", (t) => {
  const r = repo(); t.after(r.end); r.g("config", "diff.external", "touch " + join(r.dir, "ran")); r.g("config", "core.fsmonitor", "touch " + join(r.dir, "ran"));
  const c = readChange(r.dir, "HEAD"); assert.equal(c.subject, "fix(price): accept the euro sign"); assert.equal(c.date, "2026-03-04"); assert.equal(c.lines.added[0].text, 'const signs = "$£€";'); assert.equal(c.files[0].file, "src/price.js"); assert.equal(readChange(r.dir, "v1.0..v1.1").kind, "range");
  assert.equal(spawnSync("ls", [join(r.dir, "ran")]).status !== 0, true, "a program named in the repository's config ran");
  for (const bad of ["--output=x", "nope", "a b", "HEAD;ls"]) assert.throws(() => readChange(r.dir, bad), GitError);
});
test("release: in a tag, in no tag, no tags, only a pre-release", (t) => {
  const a = repo(), b = repo({ tag: null }), c = repo({ tag: "v2.0-beta.1" }); t.after(() => [a, b, c].forEach((x) => x.end()));
  assert.equal(readChange(a.dir, "HEAD").release.first.tag, "v1.1"); assert.equal(readChange(b.dir, "HEAD").release.status, "not in a release"); assert.equal(readChange(c.dir, "HEAD").release.pre, "v2.0-beta.1"); b.g("tag", "-d", "v1.0"); assert.equal(readChange(b.dir, "HEAD").release.status, "unknown");
});
test("a tool's name in a link isn't a security fix", (t) => { const r = repo({ message: "Update tools\n\n- Bumps [step-security/harden-runner](https://github.com/step-security/harden-runner) and step-security/x from 1 to 2" }), q = repo({ message: "Close a security hole" }); t.after(() => { r.end(); q.end(); }); assert.equal(readChange(r.dir, "HEAD").security, null); assert.equal(readChange(q.dir, "HEAD").security, "security"); });
test("secrets are found and removed", () => { for (const s of ["AKIAABCDEFGHIJKLMNOP", "ghp_" + "a".repeat(36), "me@corp.io", "https://u:p4ss@h.io", 'password = "hunter22"', "10.1.2.3", "db.prod.internal"]) { assert.ok(secretIn(s), s); assert.ok(!redact(`x ${s} y`).includes(s), s); } assert.equal(secretIn("const signs = 3"), null); });

const run = (r, over) => { const { spec: s } = check(spec(r.dir, over), "/"), c = readChange(r.dir, "HEAD"); return trace(s, c).bad.join("\n"); };
test("every line is traced; made-up quotes, numbers and code are caught", (t) => {
  const r = repo(); t.after(r.end); const S = spec(r.dir), src = (k, v) => ({ sources: { ...S.sources, [k]: v } }); assert.equal(run(r), "");
  assert.match(run(r, src("say.problem", undefined)), /say\.problem has no source/); assert.match(run(r, src("say.problem", [{ commit: "twice as fast" }])), /isn't in the message/); assert.match(run(r, src("say.problem", [{ plain: true }])), /states a fact/);
  assert.match(run(r, { say: { ...S.say, end: "Used by 300 shops now." } }), /300 is in no quote/); assert.match(run(r, { say: { ...S.say, end: "Used by 300 shops now." }, ...src("say.end", [{ user: "we have 300 shops" }]) }), /^$/);
  assert.match(run(r, { code: { line: 'const signs = "€";', new: "€" } }), /isn't an added line/); assert.match(run(r, src("say.end", [{ tag: "v1.0" }])), /v1\.0 doesn't hold/); assert.equal(run(r, src("say.end", [{ tag: "v1.1" }])), ""); assert.match(run(r, src("say.end", [{ file: "../x", quote: "abc" }])), /isn't in the repository/);
});
test("a speed-up's numbers must be quoted word for word, not worked out", (t) => { const r = repo(); t.after(r.end); const scene = { show: "race", what: "a file", old: 98, new: 1.7, unit: "s" }, S = spec(r.dir); assert.equal(run(r, { story: "speed", scene, sources: { ...S.sources, scene: [{ commit: "Took 98 seconds before, 1.7 seconds now" }] } }), ""); assert.match(run(r, { story: "speed", scene: { ...scene, new: 2 }, sources: { ...S.sources, scene: [{ commit: "Took 98 seconds before, 1.7 seconds now" }, { how: "rounded to 2" }] } }), /2 must be in a quote/); });
test("a secret in the code line stops the film", (t) => { const line = 'const token = "abcdef123456";', r = repo({ line }); t.after(r.end); assert.match(run(r, { code: { line, new: "abcdef" } }), /must not be shown/); });

test("security fixes wait for a release or the user's word", (t) => {
  const out = repo({ message: "fix: XSS in comments" }), not = repo({ message: "fix: XSS in comments", tag: null }), none = repo({ message: "fix: XSS in comments", tag: null }); none.g("tag", "-d", "v1.0"); t.after(() => [out, not, none].forEach((x) => x.end()));
  const gate = (r, over) => securityGate(check(spec(r.dir, over), "/").spec, readChange(r.dir, "HEAD")); assert.equal(gate(out).ok, true); const g = gate(not); assert.equal(g.ok, false); assert.match(g.lines.join(" "), /Stop\. .*attackers/); assert.match(gate(none).lines.join(" "), /no release tags.*Ask the user/);
  assert.equal(gate(not, { security: { is: "accept-risk", said: "yes, go ahead" } }).ok, true); assert.equal(gate(not, { security: { is: "released" } }).ok, false, "needs the user's words"); assert.equal(gate(not, { story: "security", security: { is: "not-security", why: "x" } }).ok, false); assert.equal(gate(not, { security: { is: "not-security", why: "only a comment" } }).ok, true);
});
test("render.mjs: exit 1 lists problems, exit 4 stops an unreleased security fix", (t) => {
  const r = repo({ message: "fix: XSS in comments, accept the euro sign", tag: null }), d = mkdtempSync(join(tmpdir(), "wcf-cli-")); t.after(() => { r.end(); rmSync(d, { recursive: true, force: true }); }); const f = join(d, "film.json"), go = () => spawnSync(process.execPath, [resolve(dirname(fileURLToPath(import.meta.url)), "../scripts/render.mjs"), f], { encoding: "utf8" });
  writeFileSync(f, JSON.stringify(spec(r.dir, { look: "neon" }))); let x = go(); assert.equal(x.status, 1, x.stderr); assert.match(x.stderr, /look must be/); writeFileSync(f, JSON.stringify(spec(r.dir))); x = go(); assert.equal(x.status, 4, x.stderr); writeFileSync(f, "{"); assert.equal(go().status, 1);
});
test("a space alone can't be the part", (t) => { const r = repo(); t.after(r.end); assert.match(check(spec(r.dir, { code: { line: 'const signs = "$£€";', new: " " } }), "/").errors.join(), /a space can't be seen/); });
