// Lengths as people write them: "5 ft 7 in", "29,032 ft", "4.2 mm", 1.7. Everything is metres inside.
export const FT = 0.3048, IN = 0.0254, MI = 1609.344;
const EACH = { nm: 1e-9, "µm": 1e-6, um: 1e-6, mm: 1e-3, cm: 1e-2, m: 1, km: 1e3, in: IN, inch: IN, inches: IN, '"': IN, "″": IN, ft: FT, foot: FT, feet: FT, "'": FT, "′": FT, yd: 0.9144, mi: MI, mile: MI, miles: MI, metre: 1, meter: 1, metres: 1, meters: 1, 毫米: 1e-3, 厘米: 1e-2, 米: 1, 公里: 1e3, 千米: 1e3 };
const PART = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875 };

/** Metres, or an error that says what was wrong. A plain number is metres. */
export function metres(v, what = "a size") {
  if (typeof v === "number") { if (v > 0 && Number.isFinite(v)) return v; throw new Error(`${what} is ${v}: it has to be more than 0`); }
  if (typeof v !== "string" || !v.trim()) throw new Error(`${what} is missing: give metres (1.7) or a number with its unit ("5 ft 7 in")`);
  const s = point(v.trim().toLowerCase()).replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/^(about|around|roughly|approx\.?|ca\.?|~|≈|约)\s*/, ""); let sum = 0, rest = s, n = 0;
  for (; rest; n++) {
    const m = rest.match(/^(\d+(?:\.\d+)?|\.\d+)?\s*([½¼¾⅓⅔⅛⅜⅝⅞])?\s*-?\s*([a-zµ"'″′\u4e00-\u9fff]+)\.?\s*/); if (!m || (m[1] === undefined && !m[2])) { n = 0; break; }
    const u = EACH[m[3]]; if (!u) throw new Error(`${what} is "${v}": "${m[3]}" is not a unit this skill knows. Use mm, cm, m, km, in, ft or mi`); sum += (Number(m[1] ?? 0) + (PART[m[2]] ?? 0)) * u; rest = rest.slice(m[0].length).replace(/^(and|,)\s*/, "");
  }
  if (!n || !(sum > 0)) throw new Error(`${what} is "${v}": give metres (1.7) or a number with its unit ("5 ft 7 in", "8,849 m")`); return sum;
}
const group = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","), round = (v, digits) => { const p = 10 ** (Math.floor(Math.log10(v)) + 1 - digits); return p >= 1 ? Math.round(v / p) * p : Math.round(v / p) / Math.round(1 / p); };
/** "1,80 m" is one metre eighty; the comma of "8,849 m" stands before three figures and stays. */
function point(s) { return s.replace(/(\d),(?=\d{1,2}(?!\d))/g, "$1."); }
/** "147 mm" stays "147 mm": the text of a size and the system it belongs to, or null when it isn't one plain number with a unit. */
export function asWritten(v) { if (typeof v === "string") v = point(v); const m = typeof v === "string" ? v.trim().match(/^(\d[\d,]*(?:\.\d+)?[½¼¾]?)\s*(mm|cm|m|km|in|ft|mi)\.?$/i) : null; if (!m) { const f = typeof v === "string" ? v.trim().match(/^(\d+)\s*ft\.?\s*(\d+[½¼¾]?)\s*in\.?$/i) : null; return f ? { system: "imperial", text: `${f[1]} ft ${f[2]} in` } : null; } const [a, b] = m[1].replace(/,/g, "").split("."); return { system: /^(in|ft|mi)$/i.test(m[2]) ? "imperial" : "metric", text: `${group(a)}${b ? `.${b}` : ""} ${m[2].toLowerCase()}` }; }
/** How exactly somebody wrote a number: "110.6 m" has four figures, "5 ft 7 in" and 8,000 count as three. */
export const figures = (v) => { const m = String(v).replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?/g); if (!m || m.length > 1 || /ft|in|'|"|½|¼|¾/i.test(String(v))) return 3; const d = m[0].replace(".", "").replace(/^0+/, ""); return Math.max(2, Math.min(5, m[0].includes(".") ? d.length : Math.max(d.replace(/0+$/, "").length, Math.min(d.length, 3)))); };
const text = (v, digits) => { const [a, b] = String(+round(v, digits).toPrecision(12)).split("."); return group(a) + (b ? `.${b}` : ""); };

/** "1.7 m", "19 cm", "7 mm", "8,849 m". digits: how exactly the number is known. */
export function metric(m, digits = 3) {
  const exact = m >= 100 ? 5 : digits; if (m < 1e-4) return `${text(m * 1e6, digits)} µm`; if (m < 0.0995) return `${text(m * 1e3, digits)} mm`; if (m < 0.995) return `${text(m * 100, digits)} cm`; if (m < 9999.5) return `${text(m, m >= 100 ? Math.max(digits, Math.min(exact, Math.ceil(Math.log10(m)))) : digits)} m`; return `${text(m / 1e3, digits)} km`;
}
/** "5 ft 7 in", "7.5 in", "1,083 ft", "12 mi". */
export function imperial(m, digits = 3) {
  const inch = m / IN; if (inch < 1) return `${text(inch, 2)} in`; if (inch < 9.95) return `${text(inch, 2)} in`; if (inch < 23.5) return `${Math.round(inch)} in`;
  if (inch < 119.5) { const all = Math.round(inch), f = Math.floor(all / 12); return all % 12 ? `${f} ft ${all % 12} in` : `${f} ft`; } const f = m / FT; if (f < 100) return `${Math.round(f)} ft`; if (f < 60000) return `${group(Math.round(f))} ft`; return `${text(m / MI, digits)} mi`;
}
/** A mark on the wall. */
export const mark = (m, units) => (units === "imperial" ? markFt(m) : m >= 1e3 ? `${group(+(m / 1e3).toPrecision(6))} km` : m >= 0.9999 ? `${group(+m.toPrecision(6))} m` : m >= 0.0099999 ? `${+(m * 100).toPrecision(6)} cm` : m >= 0.99e-3 ? `${+(m * 1e3).toPrecision(6)} mm` : `${+(m * 1e6).toPrecision(6)} µm`);
const markFt = (m) => { const f = m / FT; return f >= 0.9999 ? `${group(+f.toPrecision(6))} ft` : `${+(m / IN).toPrecision(3)} in`; };
/** A round step that goes into `span` at most `b` times: 1, 2, 5, 10, 20 … */
export function step(span, b = 8) { for (let e = Math.floor(Math.log10(span)) - 2; ; e++) for (const k of [1, 2, 5]) { const v = k * 10 ** e, n = Math.ceil(span / v - 1e-9); if (n <= b) return v; } }
