// Things in a screenshot that shouldn't be in a public film. `must` findings stop the render until the
// user masks them or says they are fine; `ask` findings (people's names) and `note` findings (prices) are listed for the user.
const luhn = (s) => { let n = 0; [...s].reverse().forEach((c, i) => { let d = +c; if (i % 2) { d *= 2; if (d > 9) d -= 9; } n += d; }); return n % 10 === 0; };
const KEYS = /\b(?:sk|pk|rk)[-_](?:live|test|proj|ant)?[-_]?[A-Za-z0-9_-]{16,}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bgithub_pat_\w{20,}|\bAKIA[0-9A-Z]{12,}|\bAIza[\w-]{30,}|\bxox[abprs]-[\w-]{10,}|\beyJ[\w-]{8,}\.[\w-]{8,}|-----BEGIN [A-Z ]*PRIVATE KEY|\bglpat-[\w-]{16,}|\bBearer\s+[\w.-]{16,}/;
const HOST = /\b(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?\b|\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b|\b[\w-]+(?:\.[\w-]+)*\.(?:internal|intranet|corp|lan|local)\b/i;
const SURNAMES = "王李张刘陈杨赵黄周吴徐孙胡朱高林何郭马罗梁宋郑谢韩唐冯于董萧程曹袁邓许傅沈曾彭吕苏卢蒋蔡贾丁魏薛叶阎余潘杜戴夏钟汪田任姜范方石姚谭廖邹熊金陆郝孔白崔康毛邱秦江史顾侯邵孟龙万段雷钱汤尹黎易常武乔贺赖龚文";
const NOT_NAMES = new Set("The A An And Or Of For To In On At By With From New Add All My Your Our Best Next Last First Today Week Day Month Year Time Open Close Save Edit View Show Hide Search Sign Log Start Stop End Due Total Recent Settings Home Help About Plain Tea Off Not No Yes Sun Mon Tue Wed Thu Fri Sat Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec Before After Route Water Light Island Sound Head Port Bay Street Road Project Team File Order See Buy Get Shop Read Learn Browse Explore Contact Join Try Download Continue Back More Free Pro Plus Blog News Privacy Terms Cookie Third".split(" "));
const PRICE = /(?:[$£€¥₹]|US\$|HK\$)\s?\d[\d.,]*|\b\d[\d.,]*\s?(?:USD|EUR|GBP|CNY|RMB)\b|\d[\d.,]*\s?元/g;
const initials = (t) => t.split(/\s+/).map((w) => w[0]).join("").toUpperCase();

export function findPrivate(texts) {
  const out = [], put = (level, kind, value, t, full = value) => out.push({ level, kind, value, full, box: [t.x, t.y, t.w, t.h] }), prices = texts.filter((t) => (t.t.match(PRICE) ?? []).length || /^•{2,}$/.test(t.t.trim())), marks = new Set(texts.filter((t) => /^\p{Lu}{2,3}$/u.test(t.t)).map((t) => t.t));
  for (const t of texts) {
    const s = t.t; let m;
    if ((m = s.match(KEYS))) { put("must", "key or token", m[0].slice(0, 8) + "...", t, m[0]); continue; }
    if ((m = s.match(/[\w.+-]+\s?@\s?[\w-]+(?:\.[\w-]+)+/))) put("must", "email", m[0].replace(/\s/g, ""), t);
    if ((m = s.match(HOST))) put("must", "internal address", m[0], t);
    for (const d of s.match(/\d(?:[ -]?\d){12,18}/g) ?? []) if (luhn(d.replace(/\D/g, ""))) put("must", "card number", "ends " + d.replace(/\D/g, "").slice(-4), t, d);
    if ((m = s.match(/(?:\+\d{1,3}[ .-]?)(?:\(?\d{1,4}\)?[ .-]?){2,5}\d{2,4}|\(\d{3}\)\s?\d{3}[ -]\d{4}|\b\d{3}[ .-]\d{3}[ .-]\d{4}\b|\b1[3-9]\d[ -]?\d{4}[ -]?\d{4}\b/)) && m[0].replace(/\D/g, "").length >= 9) put("must", "phone number", m[0], t);
    if ((m = s.match(/[?&](?:token|key|secret|password|auth)=[^&\s]{6,}/i))) put("must", "address with a secret in it", m[0].slice(0, 12) + "...", t, m[0]);
    for (const p of s.match(PRICE) ?? []) put("note", "price", p.trim().replace(/[.,]+$/, ""), t);
    const words = s.split(/\s+/), sold = prices.length > 2 && prices.some((q) => { const dy = Math.abs(q.y + q.h / 2 - t.y - t.h / 2), dx = Math.max(q.x - t.x - t.w, t.x - q.x - q.w); return (dy < 1.3 * t.h && dx < 340) || (dy < 3.2 * t.h && dx < 0); }); // a thing with a price beside it is for sale
    if (!sold && words.length >= 2 && words.length <= 3 && words.every((w) => /^\p{Lu}[\p{Ll}'’-]+\.?$|^\p{Lu}\.$/u.test(w)) && !words.some((w) => NOT_NAMES.has(w))) put("ask", marks.has(initials(s)) ? "a person's name" : "maybe a person's name", s, t);
    if (/^[一-鿿]{2,3}$/.test(s) && SURNAMES.includes(s[0]) && texts.some((q) => q !== t && q.t === s[0] || q.t === s.slice(-2) || q.t === s.slice(-1))) put("ask", "maybe a person's name", s, t);
  }
  return out;
}
/** Split findings by what the spec says about them: allow is a list of values, "names" or "all". */
export function settle(found, allow = []) {
  const ok = (f) => allow.some((a) => a.toLowerCase() === f.value.toLowerCase() || a === "all" || (a === "names" && f.level === "ask"));
  return { open: found.filter((f) => !ok(f)), allowed: found.filter(ok) };
}
/** The words that a list of masks hides: "text:..." as written, a kind ("emails", "names", "prices"), or "all" findings. */
export function masked(found, mask = []) {
  const kind = { emails: (f) => f.kind === "email", names: (f) => f.level === "ask", prices: (f) => f.level === "note", all: () => true };
  return [...new Set(mask.flatMap((m) => (m.startsWith("text:") ? [m.slice(5).trim()] : found.filter(kind[m] ?? (() => false)).map((f) => f.full ?? f.value))))].filter(Boolean).sort((a, b) => b.length - a.length);
}
