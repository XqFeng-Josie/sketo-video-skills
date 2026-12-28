// Secret and private-address scan for every string that goes on screen or into a file.
// Rule ideas follow gitleaks' default config (MIT, github.com/gitleaks/gitleaks); the
// expressions are written here, not copied. Same rules as repo-launch-kit.

// Paths that are never opened, whatever .gitignore says.
export const NEVER_READ = [
  /(^|\/)\.env(\..*)?$/i, /(^|\/)\.envrc$/i, /\.(pem|key|p12|pfx|jks|keystore|kdbx|ovpn)$/i,
  /(^|\/)id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i, /(^|\/)\.(npmrc|pypirc|netrc|git-credentials|dockercfg)$/i,
  /(^|\/)\.aws\//i, /(^|\/)\.ssh\//i, /(^|\/)\.docker\/config\.json$/i, /(^|\/)\.kube\//i,
  /(^|\/)(secrets?|credentials?)(\.[a-z]+)?$/i, /(^|\/)terraform\.tfstate/i, /(^|\/)\.vercel\//i,
  /(^|\/)firebase-adminsdk.*\.json$/i, /service[-_]?account.*\.json$/i,
];
export const neverRead = (path) => NEVER_READ.some((re) => re.test(path));

const RULES = [
  ['private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['GitHub token', /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/],
  ['GitLab token', /\bglpat-[A-Za-z0-9_-]{20,}\b/],
  ['npm token', /\bnpm_[A-Za-z0-9]{36}\b/],
  ['PyPI token', /\bpypi-[A-Za-z0-9_-]{50,}\b/],
  ['AWS access key', /\b(AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}\b/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Slack token', /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/],
  ['Slack webhook', /hooks\.slack\.com\/services\/[A-Za-z0-9/]+/],
  ['Stripe key', /\b(sk|rk)_(live|test)_[A-Za-z0-9]{20,}\b/],
  ['OpenAI-style key', /\bsk-(proj-|ant-)?[A-Za-z0-9_-]{32,}\b/],
  ['JWT', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
  ['credentials in URL', /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/i],
  ['token in URL', /[?&](token|access_token|api_key|apikey|key|secret|sig|signature)=[^&\s]{12,}/i],
  ['assigned secret', /\b(api[_-]?key|secret|password|passwd|token|auth)\b["']?\s*[:=]\s*["'][^"'\s]{12,}["']/i],
  ['private IP address', /\b(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/],
  ['internal hostname', /\b[a-z0-9-]+(\.[a-z0-9-]+)*\.(internal|corp|lan|intranet|local)\b/i],
];

/** Scan one string. Returns [{rule, match}] (match is masked so reports never echo a secret). */
export function scanText(text) {
  const hits = [];
  for (const [rule, re] of RULES) {
    const m = String(text).match(re);
    if (m) hits.push({ rule, match: mask(m[0]) });
  }
  return hits;
}
const mask = (s) => (s.length <= 8 ? '****' : s.slice(0, 4) + '…' + '*'.repeat(4));

/** Walk any JSON-ish value and scan every string, reporting the key path of each hit. */
export function scanValue(value, path = '$') {
  const out = [];
  if (typeof value === 'string') for (const h of scanText(value)) out.push({ path, ...h });
  else if (Array.isArray(value)) value.forEach((v, i) => out.push(...scanValue(v, `${path}[${i}]`)));
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) out.push(...scanValue(v, `${path}.${k}`));
  return out;
}
