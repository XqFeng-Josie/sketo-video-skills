// The user's own mark: an SVG is sawn out of thin board, path by path; a PNG is printed on one.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { Mesh, area, board } from "./kit/hard.mjs";
import { crossing, merge } from "./kit/merge.mjs";
import { rot, turned } from "./kit/soft.mjs";
import { nest } from "./letters.mjs";
import { decodePng } from "./sketo-lint/png.mjs";

const attr = (tag, name) => tag.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*["']([^"']*)["']`))?.[1];
const nums = (s) => (s?.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
const NAMED = { black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff", yellow: "#ffff00", orange: "#ffa500", gray: "#808080", grey: "#808080", navy: "#000080", purple: "#800080", teal: "#008080", pink: "#ffc0cb" };
export function hex(c) {
  if (!c) return null; c = c.trim().toLowerCase(); if (NAMED[c]) return NAMED[c]; if (c === "currentcolor") return "#111111";
  const m = c.match(/^#([0-9a-f]{3,8})$/)?.[1]; if (m) return `#${m.length < 5 ? [...m.slice(0, 3)].map((x) => x + x).join("") : m.slice(0, 6)}`;
  const r = c.startsWith("rgb") ? nums(c) : null; return r?.length >= 3 ? `#${r.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}` : null;
}

/** Path data to closed lines. */
export function outlines(d) {
  const t = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [], out = []; let i = 0, x = 0, y = 0, sx = 0, sy = 0, cmd = "", line = null, px = 0, py = 0, was = "";
  const n = () => Number(t[i++]), curve = (f, k) => { for (let j = 1; j <= k; j++) line.push(f(j / k)); }, size = (a, b) => Math.max(4, Math.min(24, Math.ceil(Math.hypot(a, b) ** 0.5 * 4)));
  const cubic = (a, b, c, e, X, Y) => { const x0 = x, y0 = y; curve((u) => { const v = 1 - u; return [v * v * v * x0 + 3 * v * v * u * a + 3 * v * u * u * c + u * u * u * X, v * v * v * y0 + 3 * v * v * u * b + 3 * v * u * u * e + u * u * u * Y]; }, size(X - x0, Y - y0)); px = c; py = e; x = X; y = Y; };
  while (i < t.length) {
    if (/[a-zA-Z]/.test(t[i])) cmd = t[i++]; const rel = cmd === cmd.toLowerCase(), ox = rel ? x : 0, oy = rel ? y : 0, C = cmd.toUpperCase();
    if (C === "M") { if (line?.length > 2) out.push(line); x = sx = n() + ox; y = sy = n() + oy; line = [[x, y]]; cmd = rel ? "l" : "L"; }
    else if (C === "Z") { if (line?.length > 2) out.push(line); x = sx; y = sy; line = [[x, y]]; }
    else if (C === "L") { x = n() + ox; y = n() + oy; line.push([x, y]); } else if (C === "H") { x = n() + ox; line.push([x, y]); } else if (C === "V") { y = n() + oy; line.push([x, y]); }
    else if (C === "C") { const [a, b, c, e, X, Y] = [n() + ox, n() + oy, n() + ox, n() + oy, n() + ox, n() + oy]; cubic(a, b, c, e, X, Y); }
    else if (C === "S") { const a = "CS".includes(was) ? 2 * x - px : x, b = "CS".includes(was) ? 2 * y - py : y, [c, e, X, Y] = [n() + ox, n() + oy, n() + ox, n() + oy]; cubic(a, b, c, e, X, Y); }
    else if (C === "Q" || C === "T") { const a = C === "Q" ? n() + ox : "QT".includes(was) ? 2 * x - px : x, b = C === "Q" ? n() + oy : "QT".includes(was) ? 2 * y - py : y, X = n() + ox, Y = n() + oy, x0 = x, y0 = y; curve((u) => { const v = 1 - u; return [v * v * x0 + 2 * u * v * a + u * u * X, v * v * y0 + 2 * u * v * b + u * u * Y]; }, size(X - x0, Y - y0)); px = a; py = b; x = X; y = Y; }
    else if (C === "A") {
      let rx = Math.abs(n()), ry = Math.abs(n()); const phi = (n() * Math.PI) / 180, big = n(), sweep = n(), X = n() + ox, Y = n() + oy, c = Math.cos(phi), s = Math.sin(phi), dx = (x - X) / 2, dy = (y - Y) / 2, a = c * dx + s * dy, b = -s * dx + c * dy;
      if (!rx || !ry) line.push([X, Y]); else {
        const L = (a / rx) ** 2 + (b / ry) ** 2; if (L > 1) { rx *= Math.sqrt(L); ry *= Math.sqrt(L); } const q = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * b * b - ry * ry * a * a) / (rx * rx * b * b + ry * ry * a * a))) * (big === sweep ? -1 : 1), cx = (q * rx * b) / ry, cy = (-q * ry * a) / rx, t0 = Math.atan2((b - cy) / ry, (a - cx) / rx); let dt = Math.atan2((-b - cy) / ry, (-a - cx) / rx) - t0; if (sweep && dt < 0) dt += 2 * Math.PI; if (!sweep && dt > 0) dt -= 2 * Math.PI;
        const mx = (x + X) / 2, my = (y + Y) / 2; curve((u) => { const w = t0 + dt * u, p = rx * Math.cos(w) + cx, r = ry * Math.sin(w) + cy; return [c * p - s * r + mx, s * p + c * r + my]; }, Math.max(4, Math.ceil(Math.abs(dt) / 0.16)));
      }
      x = X; y = Y;
    } else throw new Error(`a path command "${cmd}" that this skill can't read`);
    if (t[i] !== undefined && !/[a-zA-Z]/.test(t[i]) && C === "Z") throw new Error("path data that doesn't make sense"); was = C;
  }
  if (line?.length > 2) out.push(line); return out;
}
function matrix(s) { let m = [1, 0, 0, 1, 0, 0]; const by = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]; for (const [, f, v] of (s ?? "").matchAll(/(\w+)\s*\(([^)]*)\)/g)) { const n = nums(v), r = ((n[0] ?? 0) * Math.PI) / 180; m = by(m, f === "matrix" ? n : f === "translate" ? [1, 0, 0, 1, n[0], n[1] ?? 0] : f === "scale" ? [n[0], 0, 0, n[1] ?? n[0], 0, 0] : f === "rotate" ? (n.length > 2 ? by(by([1, 0, 0, 1, n[1], n[2]], [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]), [1, 0, 0, 1, -n[1], -n[2]]) : [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]) : [1, 0, 0, 1, 0, 0]); } return Object.assign(m, { by }); }

/** An SVG as flat colored outlines: { shapes: [{ color, rings }], box }. Anything it can't cut is an error that says what to do. */
export function readSvg(text, name = "logo.svg") {
  const why = (what) => new Error(`${name} has ${what}. Export the logo as a PNG at least 1200 pixels wide with a transparent ground, and use that.`);
  const body = text.replace(/<!--[\s\S]*?-->/g, "").replace(/<(defs|clipPath|mask|symbol)\b[\s\S]*?<\/\1>/g, (q) => { if (/<(linear|radial)Gradient/.test(q) && /url\(#/.test(text)) throw why("a gradient, which can't be cut out of board"); return ""; });
  if (/<(text|image|use|foreignObject)\b/.test(body)) throw why(`a <${body.match(/<(text|image|use|foreignObject)\b/)[1]}> element, not only shapes`); if (/<style\b/.test(body)) throw why("colors in a style sheet");
  const stack = [{ fill: "#000000", m: matrix("") }], shapes = [];
  for (const [tag, close, el, rest, self] of body.matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>/g)) {
    if (close) { if (el === "g" || el === "svg") stack.pop(); continue; }
    const up = stack.at(-1), style = Object.fromEntries((attr(rest, "style") ?? "").split(";").map((q) => q.split(":").map((v) => v.trim()))), fill = style.fill ?? attr(rest, "fill") ?? up.fill, m0 = matrix(attr(rest, "transform")), m = Object.assign(m0.by(up.m, m0), { by: m0.by }), stroke = style.stroke ?? attr(rest, "stroke") ?? up.stroke;
    if (el === "g" || el === "svg") { if (!self) stack.push({ fill, m, stroke }); continue; }
    if (stroke && stroke !== "none" && ["path", "line", "polyline", "circle", "rect", "ellipse", "polygon"].includes(el)) throw why("lines drawn with a stroke; ask for one with outlined strokes, or");
    const v = (k) => Number(attr(rest, k) ?? 0); let rings = null;
    if (el === "path") rings = outlines(attr(rest, "d") ?? ""); else if (el === "polygon") { const n = nums(attr(rest, "points")); rings = [Array.from({ length: n.length / 2 }, (_, i) => [n[i * 2], n[i * 2 + 1]])]; }
    else if (el === "circle" || el === "ellipse") rings = [Array.from({ length: 64 }, (_, k) => [v("cx") + (v("rx") || v("r")) * Math.cos((k * Math.PI) / 32), v("cy") + (v("ry") || v("r")) * Math.sin((k * Math.PI) / 32)])];
    else if (el === "rect") { const [x, y, w, h] = ["x", "y", "width", "height"].map(v), r = Math.min(v("rx") || v("ry"), w / 2, h / 2); rings = outlines(r ? `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`); }
    if (!rings || fill === "none") continue; if (/^url/.test(fill)) throw why("a gradient or pattern, which can't be cut out of board"); const color = hex(fill); if (!color) throw why(`the color "${fill}", which it can't read`);
    shapes.push({ color, rings: rings.map((r) => r.map(([x, y]) => [m[0] * x + m[2] * y + m[4], -(m[1] * x + m[3] * y + m[5])])) });
  }
  if (!shapes.length) throw why("no filled shapes"); const p = shapes.flatMap((s) => s.rings.flat()), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  return { shapes, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}

/** Reads the logo once. */
export function readLogo(file) {
  if (/\.svg$/i.test(file)) return { kind: "svg", ...readSvg(readFileSync(file, "utf8"), basename(file)) };
  if (/\.png$/i.test(file)) { const data = readFileSync(file), p = decodePng(data); if (Math.max(p.width, p.height) < 600) throw new Error(`${basename(file)} is only ${p.width} pixels wide. It needs 1200 or more, or an SVG.`); let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) if (p.data[(y * p.width + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (x1 < 0) throw new Error(`${basename(file)} is empty.`); return { kind: "png", data, name: basename(file), width: p.width, height: p.height, box: [x0, -y1 - 1, x1 + 1, -y0] }; }
  throw new Error(`${basename(file)} can't be used as a logo: it has to be an SVG or a PNG.`);
}
/** The logo as parts of a thing, fitted into the place that `mark` gives it. */
export function stamp(logo, mark) {
  const [x0, y0, x1, y1] = logo.box, k = Math.min(mark.width / (x1 - x0), mark.height / (y1 - y0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = (x1 - x0) * k, h = (y1 - y0) * k, thick = mark.thick, m = rot(mark.turn ?? [0, 0, 0]);
  const put = (mesh) => mesh.move((p) => { const q = mark.turn ? turned(m, p) : p; return q.map((v, i) => v + mark.at[i]); });
  if (logo.kind === "png") { const y = -thick, uv = [x0, x1, x1, x0].map((x, i) => [x / logo.width, 1 + (i < 2 ? y0 : y1) / logo.height]).flat(), mesh = new Mesh(); [[-w / 2, y, -h / 2], [w / 2, y, -h / 2], [w / 2, y, h / 2], [-w / 2, y, h / 2]].forEach((p) => mesh.point(p)); mesh.quad(0, 1, 2, 3); put(mesh); return [{ ...mesh.done, smooth: false, uv, image: { name: logo.name, data: logo.data, alpha: true } }]; }
  return logo.shapes.map((s, i) => { // each layer lies a little in front of the one before
    const mesh = new Mesh(), y = -thick * (1 + i * 0.6), rings = s.rings.map((r) => r.map(([a, b]) => [(a - cx) * k, (b - cy) * k])), low = Math.min(w, h) * 1e-4;
    const whole = rings.filter((r) => Math.abs(area(r)) > low * low); for (const q of nest(crossing(whole) ? merge(whole).filter((r) => Math.abs(area(r)) > w * h * 2e-6) : whole)) { const from = mesh.v.length / 3; board(mesh, q.outer, q.holes, thick, Math.min(thick * 0.3, Math.min(w, h) * 0.006), false); mesh.move((p) => [p[0], p[1] + y, p[2]], from); } put(mesh); return { ...mesh.done, color: s.color };
  });
}
