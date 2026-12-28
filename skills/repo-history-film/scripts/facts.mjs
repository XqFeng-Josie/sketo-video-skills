// The fact table: every number the film may show, with where it comes from.
// Numbers come from history.json (git), stars.json (GitHub's API or the user's typed points) or the
// user's own moments. The plates draw only numbers they compute from these files and tag each with
// its source; words the user or agent writes (kicker, headline, closing line) are checked here.

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000 };
const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, fifteenth: 15, twentieth: 20, twenty_fifth: 25 };

/** The number tokens of a string, normalised ("6,186" -> "6186", "1.7.1" stays, "10k" -> "10000"). */
export function numbersIn(s) {
  const out = [];
  const str = String(s ?? "");
  for (const m of str.matchAll(/(\d+(?:[.,]\d+)*)(\s?[kK]\b)?/g)) {
    let t = m[1];
    if (/^\d{1,3}(,\d{3})+$/.test(t)) t = t.replace(/,/g, "");
    if (m[2]) t = String(Math.round(parseFloat(t.replace(/,/g, "")) * 1000));
    out.push(t);
  }
  // spelled-out numbers ("seventeen years", "twenty-one") and ordinals other than "first"
  const lower = str.toLowerCase().replace(/-/g, " ");
  for (const m of lower.matchAll(/\b(?:(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\s+)?(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/g)) {
    out.push(String((m[1] ? WORDS[m[1]] : 0) + WORDS[m[2]]));
  }
  for (const m of lower.matchAll(/\b(second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|fifteenth|twentieth)\b/g)) out.push(String(ORD[m[1]]));
  return out;
}

const iso = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? "");

/**
 * Build the table from the histories (name -> history.json), the stars (or null) and the spec's moments.
 * Returns Map<token, src>.
 */
export function factTable(histories, stars, moments = [], spec = null) {
  const t = new Map();
  const add = (v, src) => { if (v == null) return; for (const k of numbersIn(typeof v === "number" ? String(v) : v)) if (!t.has(k)) t.set(k, src); };
  const addDate = (d, src) => { if (!iso(d)) return; add(d.slice(0, 4), src); add(String(+d.slice(8, 10)), src); add(d, src); };
  for (const h of Object.values(histories)) {
    const c = h.commits;
    add(c.total.value, c.total.src); add(c.bots.value, c.bots.src); add(c.activeDays.value, c.activeDays.src);
    add(c.peakYear.value, c.peakYear.src); add(c.peakYear.year, c.peakYear.src);
    for (const [y, n] of Object.entries(c.byYear)) { add(y, `git log (year ${y})`); add(n, `git log, commits in ${y}`); }
    add(h.people.total.value, h.people.total.src);
    if (spec) add(mergedPeople(h, spec), "git log authors, after your merges and exclusions");
    for (const [y, n] of Object.entries(h.people.newByYear ?? {})) add(n, `git log, people whose first commit was in ${y}`);
    add(h.releases.total.value, h.releases.total.src);
    for (const r of h.releases.list) { add(r.version, `git tag ${r.tag}`); addDate(r.date, r.src); }
    for (const c2 of h.changelog ?? []) { add(c2.version, c2.src); addDate(c2.date, c2.src); }
    addDate(h.span.first.value, h.span.first.src); addDate(h.span.last.value, h.span.last.src);
    const y0 = +h.span.first.value.slice(0, 4), y1 = +h.span.last.value.slice(0, 4);
    add(y1 - y0, `${h.span.first.value} to ${h.span.last.value}`); add(y1 - y0 + 1, `${h.span.first.value} to ${h.span.last.value} (calendar years)`);
    const fullYears = Math.floor((Date.parse(h.span.last.value) - Date.parse(h.span.first.value)) / (365.2425 * 864e5));
    add(fullYears, `${h.span.first.value} to ${h.span.last.value} (whole years)`);
    for (const y of Object.keys(c.byYear)) add(+y - y0 + 1, `the ${+y - y0 + 1}th calendar year of the history`);
    add(h.tree?.files?.value, h.tree?.files?.src);
    for (const m of h.milestones) { addDate(m.date, m.src); if (m.value) add(m.value, m.src); if (m.version) add(m.version, m.src); }
    addDate(h.read.at, "the date the history was read");
    for (const k of ["since", "until"]) if (h.read.filters?.[k]) addDate(h.read.filters[k], `read filter --${k}`);
    for (const p of h.people.list) { addDate(p.first, "git log, a contributor's first commit"); addDate(p.last, "git log, a contributor's last commit"); add(p.commits, `git log, commits by ${p.name}`); }
  }
  if (stars) {
    add(stars.total?.value, stars.total?.src ?? "stars");
    add(stars.weeklySum?.value, stars.weeklySum?.src);
    addDate(stars.read, "the date the stars were read");
    if (stars.source === "given") for (const [d, v] of stars.points) { add(v, "given by you"); addDate(d, "given by you"); }
    else {
      const perYear = {};
      for (const [d, v] of stars.weeks) perYear[d.slice(0, 4)] = (perYear[d.slice(0, 4)] ?? 0) + v;
      for (const [y, n] of Object.entries(perYear)) add(n, `sum of GitHub's weekly star counts for the weeks starting in ${y}`);
      let run = 0;
      for (const [d, v] of stars.weeks) {
        const before = run; run += v;
        for (const m of ROUND_STARS) if (before < m && run >= m) { add(m, `running sum of GitHub's weekly star counts, crossed the week of ${d}`); addDate(d, "GitHub weekly star counts"); }
      }
    }
  }
  for (const m of moments ?? []) { addDate(m.date, "given by you (moment)"); add(m.text, "given by you (moment)"); }
  return t;
}
/** The people the credits show: aliases merged, exclusions left out (the same rule as the plates). */
export function mergedPeople(h, spec = {}) {
  const excl = new Set((spec.exclude ?? []).map((x) => x.toLowerCase())), al = spec.aliases ?? {}, out = new Set();
  for (const p of h.people.list) { const to = al[p.name] ?? p.name; if (excl.has(p.name.toLowerCase()) || excl.has(to.toLowerCase())) continue; out.add(to); }
  return out.size;
}
export const ROUND_STARS = [100, 250, 500, 1000, 2000, 2500, 5000, 10000, 15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000, 150000, 200000];

/** Which numbers in a string are not in the table. Month-day numbers next to a month name count as dates. */
export function untraced(s, table) {
  const bad = [];
  for (const k of numbersIn(s)) if (!table.has(k)) bad.push(k);
  return [...new Set(bad)];
}
export { MONTHS };
