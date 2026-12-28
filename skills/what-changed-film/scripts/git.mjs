// Reading a repository that may not be trusted: git only, nothing in it is ever run. Hooks, external diff and
// text filters, signature programs, lazy fetching and the user's own git config are switched off.
import { spawnSync } from "node:child_process";

const SAFE = ["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-c", "core.attributesFile=/dev/null", "-c", "diff.external=", "-c", "log.showSignature=false", "-c", "gpg.program=false", "-c", "protocol.allow=never", "-c", "core.quotePath=false", "--no-pager", "--no-optional-locks"];
export class GitError extends Error {}

export function gitIn(repo) {
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, SYSTEMROOT: process.env.SYSTEMROOT, LC_ALL: "C.UTF-8", GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_NO_LAZY_FETCH: "1", GIT_TERMINAL_PROMPT: "0", GIT_NO_REPLACE_OBJECTS: "1" };
  return (...a) => {
    const r = spawnSync("git", [...SAFE, "-C", repo, ...a], { encoding: "utf8", maxBuffer: 256 << 20, env });
    if (r.error?.code === "ENOENT") throw new GitError("git wasn't found");
    if (r.status !== 0) {
      const err = (r.stderr || "git failed").trim();
      if (/not a git repository/i.test(err)) throw new GitError(`${repo} isn't a git repository`);
      if (/lazy fetching disabled|promisor/i.test(err)) throw new GitError("this copy of the repository was cloned without all its files, so the change can't be read; clone it again without --filter, or fetch this change first");
      throw new GitError(err.split("\n").at(-1));
    }
    return r.stdout;
  };
}

const NAME = /^[\w][\w./@{}^~+-]*$/;
/** "abc123", "v1.2..v1.3", "main...feature" or a branch name -> { from, to, kind }. from = the state before. */
export function resolveChange(git, name) {
  const [, a, dots, b] = /^(.*?)(\.{2,3})(.*)$/.exec(name) ?? [null, name];
  for (const x of [a, b]) if (x !== undefined && !NAME.test(x)) throw new GitError(`"${name}" isn't a commit, a range (A..B) or a branch`);
  const sha = (x) => { try { return git("rev-parse", "--verify", "--quiet", "--end-of-options", `${x}^{commit}`).trim(); } catch { throw new GitError(`"${x}" isn't in this repository (a shallow clone may not have it)`); } };
  if (dots) { const A = sha(a), B = sha(b), from = dots === "..." ? git("merge-base", A, B).trim() : A; return { from, to: B, kind: "range" }; }
  const to = sha(a);
  const parents = git("rev-list", "--parents", "-n", "1", to).trim().split(" ").slice(1);
  return { from: parents[0] ?? "4b825dc642cb6eb9a060e54bf8d69288fbee4904", to, kind: parents.length > 1 ? "merge" : "commit" };
}

export const flat = (s) => String(s).replace(/\s+/g, " ").trim();
export const SECRETS = [
  ["an access key", /\b(AKIA|ASIA)[0-9A-Z]{16}\b/], ["a GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{30,}/], ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY/],
  ["a Slack token", /\bxox[abeprs]-[\w-]{10,}/], ["an API key", /\b(sk|pk|rk)[-_](live|test|ant|proj)?[-_]?[A-Za-z0-9_-]{20,}/], ["a Google key", /\bAIza[\w-]{35}/], ["a signed token", /\beyJ[\w-]{15,}\.[\w-]{10,}/],
  ["a password or token in code", /(passwd|password|secret|token|api[_-]?key|access[_-]?key)["'\]]?\s*[:=]\s*["'][^"'\s]{6,}["']/i], ["a login in a web address", /:\/\/[^\s/:@"']+:[^\s/@"']+@/],
  ["an email address", /\b[\w.+-]+@(?!example\.)[\w-]+(\.[\w-]+)*\.[a-z]{2,}\b/i], ["a private network address", /\b(10\.\d{1,3}|192\.168|172\.(1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/], ["an internal host name", /\b[\w-]+(\.[\w-]+)*\.(internal|corp|intranet|lan)\b/i],
];
export const secretIn = (s) => SECRETS.find(([, r]) => r.test(s))?.[0] ?? null;
export const redact = (s) => SECRETS.reduce((t, [n, r]) => t.replace(new RegExp(r.source, r.flags.includes("i") ? "gi" : "g"), `[${n} removed]`), s);

const SECURITY = /\b(security|vulnerab\w*|CVE-\d{4}-\d+|GHSA-[\w-]+|XSS|CSRF|SSRF|RCE|ReDoS|denial.of.service|injection|sanitiz\w*|exploit\w*|malicious|privilege|path traversal|directory traversal|prototype pollution|bypass\w*|spoof\w*|untrusted|overflow|use.after.free|out.of.bounds|leak(s|ed|ing)? (secret|token|credential|password)s?)\b/i;

/** Is it released? "released" (a tag holds it), "not in a release" (there are tags, none holds it), "unknown" (no tags to tell). */
export function release(git, to) {
  const list = (...a) => { try { return git("for-each-ref", ...a, "--sort=creatordate", "--format=%(refname:short)%09%(creatordate:short)", "refs/tags").trim().split("\n").filter(Boolean).map((l) => l.split("\t")); } catch { return []; } };
  const all = list(), has = all.length ? list("--contains", to) : [];
  const stable = has.filter(([n]) => !/(alpha|beta|rc|canary|nightly|dev|pre|next)/i.test(n));
  const first = (stable[0] ?? null);
  return { status: first ? "released" : all.length ? "not in a release" : "unknown", first: first && { tag: first[0], date: first[1] }, pre: !first && has.length ? has[0][0] : null, tags: all.length };
}

/** Everything the film may use, each piece named so a claim can point at it. */
export function readChange(repo, name) {
  const git = gitIn(repo); git("rev-parse", "--git-dir"); const ch = resolveChange(git, name);
  const isRoot = ch.from.startsWith("4b825dc6");
  const msg = ch.kind === "commit" || ch.kind === "merge" ? git("show", "-s", "--format=%h %cs %as%n%B", ch.to) : git("log", "--format=%h %cs%n%B", "-n", "60", `${ch.from}..${ch.to}`);
  const args = ["diff", "--no-ext-diff", "--no-textconv", "--no-color", "-M", ch.from, ch.to];
  const diff = git(...args), files = git("diff", "--no-ext-diff", "--no-textconv", "--numstat", "-M", ch.from, ch.to).trim().split("\n").filter(Boolean).map((l) => { const [a, d, f] = l.split("\t"); return { file: f, added: +a || 0, removed: +d || 0, test: /(^|\/)(tests?|spec|__tests__|e2e)(\/|$)|[._-](test|spec)\.|_test\./i.test(f) }; });
  const [head] = msg.split("\n"), short = git("rev-parse", "--short=7", ch.to).trim(), date = git("show", "-s", "--format=%as", ch.to).trim();
  const lines = { added: [], removed: [] }; let file = "", block = 0;
  for (const l of diff.split("\n")) { if (!/^[+\-\\]/.test(l)) block++; if (l.startsWith("+++ ")) file = l.slice(4).replace(/^b\//, ""); else if (l.startsWith("--- ")) continue; else if (l[0] === "+") lines.added.push({ file, block, text: l.slice(1) }); else if (l[0] === "-") lines.removed.push({ file, block, text: l.slice(1) }); }
  const at = (rev) => (path) => { try { return git("show", `${rev}:${path}`); } catch { return null; } };
  const testFree = lines.added.filter((l) => !/test|spec/i.test(l.file)).map((l) => l.text).join("\n");
  const said = msg.replace(/\]\([^)]*\)|https?:\/\/\S+|\b[\w.-]+\/[\w./-]+/g, " "), m = said.match(SECURITY) ?? testFree.match(/\/\/.*|#.*|\*.*/g)?.join("\n").match(SECURITY) ?? null;
  return { git, ...ch, isRoot, short, date, message: msg, subject: ch.kind === "range" ? null : msg.split("\n")[1] ?? head, diff, files, lines, after: at(ch.to), before: isRoot ? () => null : at(ch.from), release: release(git, ch.to), security: m ? m[0] : null };
}
