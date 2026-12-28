// Lays out one newspaper page as real HTML and puts the camera on the phrase.
// Every page is a whole page: masthead, columns, rules, neighbours. Nothing is drawn through the type.

// eight sets of type: masthead face, weight and size; headline face and weight; text face and size
const SETS = [
  { mast: "unifraktur", mw: 400, ms: 74, head: "tinos", hw: 700, body: "tinos", bs: 10.6 },
  { mast: "oldstd", mw: 700, ms: 58, head: "oldstd", hw: 700, body: "oldstd", bs: 10.8, caps: 1 },
  { mast: "caslon", mw: 700, ms: 62, head: "caslon", hw: 700, body: "caslon", bs: 9.4 },
  { mast: "unifraktur", mw: 400, ms: 72, head: "gelasio", hw: 700, body: "gelasio", bs: 10 },
  { mast: "domine", mw: 700, ms: 62, head: "domine", hw: 700, body: "domine", bs: 9.4 },
  { mast: "source", mw: 600, ms: 62, head: "source", hw: 640, body: "source", bs: 10.2 },
  { mast: "pt", mw: 700, ms: 64, head: "pt", hw: 700, body: "pt", bs: 9.8 },
  { mast: "gelasio", mw: 700, ms: 60, head: "gelasio", hw: 500, body: "tinos", bs: 10.6 },
];
const SETS_ZH = [["songb", "songb"], ["heib", "heib"], ["songb", "song"], ["heib", "songb"], ["songb", "heib"], ["heib", "song"], ["songb", "songb"], ["song", "heib"]]
  .map(([mast, head], i) => ({ mast, mw: 400, ms: 62, head, hw: 400, body: "song", bs: [10.4, 10, 10.6, 10.2][i % 4] }));
const ZODIAC = "aries taurus gemini cancer leo virgo libra scorpio sagittarius capricorn aquarius pisces 白羊座 金牛座 双子座 巨蟹座 狮子座 处女座 天秤座 天蝎座 射手座 摩羯座 水瓶座 双鱼座".split(" ");
const DISPLAY = ["banner", "head", "deck", "quote"]; // set large enough to break their lines to the frame
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
let BANK = null, WORDS = [], ZH = false, LOOP = false, AIM = null, PHOTO = null; // AIM: every word's share of the phrase's width, the same on all pages

function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
/** Deals a list out in shuffled order and only starts again when all of it is used. */
function bag(list, r) { let left = [], last = null; return () => { if (!left.length) { left = [...list]; for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [left[i], left[j]] = [left[j], left[i]]; } if (left.length > 1 && left.at(-1) === last) left.unshift(left.pop()); } return (last = left.pop()); }; }

const SEG = new Intl.Segmenter("zh", { granularity: "word" });
/** Text that only breaks between words. Chinese has no spaces, so the words are found first; a mark stays with the word it closes, an opening quote with the word it opens. */
const words = (s) => { if (!ZH) return esc(s); let o = "", open = true; for (const { segment: w } of SEG.segment(s)) { o += (open || /^[，。！？、；：）》」”’…·,.!?;:)%]/.test(w) ? "" : "<wbr>") + esc(w); open = /[“‘（《「]$/.test(w); } return o; };
const phrase = () => `<span class="ph">${WORDS.map((w) => `<span class="w">${esc(w)}</span>`).join("")}<i class="base"></i></span>`;
/** The sentence around the phrase. "|" is a chosen line break; `brk` 1 breaks before the phrase, 2 after it, 3 both. */
function sentence(t, brk = 0) {
  const html = t.split("|").map((part) => {
    const i = part.indexOf("{}"); if (i < 0) return words(part);
    const a = part.slice(0, i), b = part.slice(i + 2); // whatever touches the phrase (a quote mark, a comma) must not wrap away from it
    const pre = a.match(ZH ? /[“‘《（「]*$/ : /\S*$/)[0], post = b.match(ZH ? /^[”’》，。！？、；：）」]*/ : /^\S*/)[0], before = a.slice(0, a.length - pre.length), after = b.slice(post.length);
    return `${words(before)}${ZH && before.trim() ? "<wbr>" : ""}${brk & 1 && before.trim() ? "<br>" : ""}<span class="nb">${esc(pre)}${phrase()}${esc(post)}</span>${brk & 2 && after.trim() ? "<br>" : ""}${ZH && after.trim() ? "<wbr>" : ""}${words(after)}`;
  }).join("<br>");
  return `<span class="T">${html}</span>`;
}

function build(c, brk = 0) {
  const P = (ZH ? SETS_ZH : SETS)[c.set], r = rng(c.seed), L = BANK.labels, B = { body: bag(BANK.body, r) };
  ["heads", "decks", "by", "ads", "stars", "tv", "clues", "weather", "reviews", "ears", "inside"].forEach((k, j) => { const a = BANK[k]; let at = (c.at ?? 0) * (k === "heads" ? 7 : k === "decks" || k === "ears" ? 3 : 5) + j; B[k] = () => a[at++ % a.length]; }); // read round from a new place on each page, so close pages never share a story
  const topic = (t) => t.replace("{}", "").split(/[.:：,，]/)[0].trim().toLowerCase(), signs = [...new Set(BANK.stars.map(topic))].sort((a, b) => ZODIAC.indexOf(a) - ZODIAC.indexOf(b)), here = signs.indexOf(topic(c.text)), from = here < 0 ? (c.at ?? 0) % signs.length : here;
  const star = (d) => { const of = BANK.stars.filter((x) => topic(x) === signs[(from + d + signs.length) % signs.length]); return of[(c.at ?? 0) % of.length]; }, other = (next) => { const seen = new Set([topic(c.text)]); return () => { let x = next(); for (let i = 0; i < 40 && seen.has(topic(x)); i++) x = next(); seen.add(topic(x)); return x; }; }, sky = other(B.weather); // the signs run in their own order round the user's; no place is forecast twice
  const para = (n) => `<p>${Array.from({ length: n }, () => esc(B.body())).join(ZH ? "" : " ")}</p>`, paras = (k) => Array.from({ length: k }, () => para(2 + Math.floor(r() * 2))).join("");
  const pour = (cols = 1) => `<div class="pour${cols > 1 ? ` c${cols}` : ""}"></div>`; // filled to the foot of its row once the page is laid out
  const T = sentence(c.text, brk), it = c.italic && !ZH ? "font-style:italic;" : "", wt = `font-weight:${c.light ? 400 : P.hw};`, by = () => `<div class="by">${esc(B.by())}</div>`;
  const small = ZH ? 1.06 : 1, h = (html, px, extra = "") => `<h2 class="${html.includes('class="T"') ? "T0" : ""}" style="font-size:${px}px;${extra}">${html}</h2>`, deck = () => `<div class="deck">${esc(B.decks())}</div>`;
  const story = (px, k, d) => `${h(esc(B.heads()), px)}${d ? deck() : ""}${by()}${pour(k)}`;
  const ad = (x) => `<div class="ad">${x}</div>`, lab = (x) => `<div class="lab">${esc(x)}</div>`, list = (rows) => rows.map(([a, b]) => `<div class="tv"><b>${a}</b><span>${b}</span></div>`).join("");
  const target = {
    banner: () => `<div class="banner" style="${it}${wt}${c.px ? `font-size:${c.px}px` : ""}">${T}</div><div class="deck big">${esc(c.deck ?? B.decks())}</div>`,
    head: () => `${h(T, 36, it + wt)}${deck()}${by()}${pour(2)}`,
    deck: () => `${h(esc(B.heads()), 30)}<div class="deck T0" style="font-size:19px;">${T}</div>${by()}${pour(2)}`,
    body: () => `${paras(2)}<p>${esc(B.body())} ${T} ${esc(B.body())}</p>${pour()}`,
    quote: () => `${paras(1)}<blockquote style="${it}">${T}</blockquote>${pour(2)}`,
    ad: () => `${lab(L.ad)}${[0, 1].map(() => ad(esc(B.ads()))).join("")}<div class="ad box">${T}</div>${[0, 1, 2].map(() => ad(esc(B.ads()))).join("")}${pour()}`,
    stars: () => `${lab(L.stars)}${ad(esc(star(-1)))}${ad(T)}${ad(esc(star(1)))}${ad(esc(star(2)))}${pour()}`,
    weather: () => `${lab(L.weather)}${ad(esc(sky()))}${ad(T)}${ad(esc(sky()))}${ad(esc(sky()))}${pour()}`,
    review: () => `${lab(L.review)}${ad(esc(B.reviews()))}<div class="ad box">${T}</div>${ad(esc(B.reviews()))}${pour()}`,
    fix: () => `<div class="boxed">${lab(L.fix)}<p>${T}</p></div>${pour()}`,
    letter: () => `${lab(L.letter)}<p>${T}</p><p class="sig">${esc(L.sig)}</p>${pour()}`,
    tv: () => `${lab(L.tv)}${list(["7.00", "7.30", "8.00", "9.00", "9.45", "10.15"].map((t, i) => [t, i === 2 ? T : esc(B.tv())]))}${pour()}`,
    clue: () => `${lab(L.clue)}${list([9, 11, 14, 17, 20].map((n, i) => [n, i === 2 ? T : esc(B.clues())]))}${pour()}`,
  };
  const el = document.getElementById("page"), name = c.name ?? BANK.names[c.set];
  el.className = LOOP ? "loop" : ""; el.style.cssText = `font-family:${P.body};font-size:${P.bs * small}px;--head:${P.head};--hw:${P.hw};--sans:${ZH ? "heib" : "franklin"}`;
  const cell = (span, html) => `<section class="${html.includes('class="ph"') ? "tgt" : ""}" style="grid-column:span ${span}${c.up > 1 && html.includes('class="ph"') ? `;font-size:${c.up}em` : ""}">${html}</section>`, row = (cells, tall = 400, cls = "") => `<div class="row ${cls}" style="height:${tall}px">${cells.join("")}</div>`;
  const pageNo = (n) => (ZH ? `${L.page}${n}${L.pages}` : `${L.page} ${n}`), filler = () => row([cell(2, story(26, 2, true)), cell(1, story(17, 1)), cell(2, story(24, 2)), cell(1, story(16, 1))]);

  if (c.kind === "cut") { // one story cut out of its page
    el.classList.add("cut"); el.style.width = "640px";
    el.innerHTML = `<div class="cut-top"><span>${esc(name)}</span><span>${esc(c.date)}</span></div><div class="banner" style="${wt}font-size:${c.px}px">${T}</div>${c.deck ? `<div class="deck big">${esc(c.deck)}</div>` : ""}${PHOTO ? `<figure><canvas></canvas>${c.caption ? `<figcaption>${esc(c.caption)}</figcaption>` : ""}</figure>` : ""}${by()}<div class="row" style="border:0;margin:0;padding:0;height:${PHOTO ? 150 : 300}px"><section style="grid-column:span 6;padding:0">${pour(3)}</section></div>`;
    return el;
  }
  el.style.width = "1180px";
  const inside = () => `<div class="inside">${[0, 1, 2].map(() => B.inside()).map(([a, b, n]) => `<div><b>${esc(a)}</b> ${esc(b)} <span>${pageNo(n)}</span></div>`).join("")}</div>`, ears = [B.ears(), B.ears()].map(([a, b]) => `<div class="ear">${esc(a)}<br>${esc(b)}</div>`);
  const mast = `<header>${ears[0]}<div class="mast" style="font-family:${P.mast};font-weight:${P.mw};font-size:${P.ms}px;${P.caps ? "text-transform:uppercase;letter-spacing:.02em" : ""}"><span>${esc(name)}</span></div>${ears[1]}</header><div class="date"><span>${esc(L.no)}${ZH ? "" : " "}${1000 + Math.floor(r() * 8000)}${ZH ? "期" : ""}</span><span>${esc(c.date)}</span><span>${2 + Math.floor(r() * 60)} ${L.pages}</span></div>`;
  const html = target[c.kind](), wide = c.kind === "head" || c.kind === "deck", quote = c.kind === "quote";
  if (c.kind === "banner") {
    const under = c.front && PHOTO ? row([cell(1, story(18, 1)), cell(4, `<figure><canvas></canvas><figcaption>${esc(c.caption ?? "")}</figcaption></figure>${pour(2)}`), cell(1, story(17, 1))], photoTall(4) + 210)
      : row([cell(2, `${by()}${pour(2)}`), cell(1, story(18, 1)), cell(2, story(27, 2, true)), cell(1, story(16, 1))], 560);
    el.innerHTML = `${c.front || r() < 0.5 ? inside() : ""}${mast}<div id="lift"></div>${html}${under}${filler()}${filler()}`;
  } else {
    const mid = wide ? row([cell(1, story(18, 1)), cell(3, html), cell(1, pour()), cell(1, story(17, 1))], 520) : row([cell(1, story(18, 1)), cell(1, pour()), cell(quote ? 2 : 1, html), cell(1, pour()), cell(quote ? 1 : 2, story(24, quote ? 1 : 2))], 520 * Math.max(1, c.up ?? 1) ** 2);
    el.innerHTML = (c.low ? mast + filler() : filler()) + mid + filler();
  }
  const m = el.querySelector(".mast"), sp = m?.firstElementChild; if (sp) { const w = m.clientWidth - 24; if (sp.offsetWidth > w) m.style.fontSize = `${(P.ms * w) / sp.offsetWidth}px`; }
  el.lift = (px) => { const at = el.querySelector("#lift"); if (at && px > 120) at.outerHTML = row([cell(2, story(24, 2)), cell(2, story(26, 2, true)), cell(1, story(16, 1)), cell(1, story(17, 1))], px - 12, "above"); };
  return el;
}
const photoTall = (span) => { const w = (span / 6) * 1128 - 20, a = Math.max(0.5, Math.min(0.78, PHOTO.height / PHOTO.width)); return Math.round(w * a); };

// run copy to the foot of every column: whole lines only, cut at a word, as when a story jumps to page 4
function fillColumns(el, seed) {
  const next = bag(BANK.body, rng(seed + 71)), all = Array.from({ length: BANK.body.length }, next), there = el.textContent, list = [...all.filter((s) => !there.includes(s)), ...all.filter((s) => there.includes(s))], gap = ZH ? "" : " "; let from = 0; // one round of the bank for the whole page: a story comes back only when all of them are in print
  for (const t of el.querySelectorAll(".pour")) {
    const foot = t.closest(".row").getBoundingClientRect().bottom, top = t.getBoundingClientRect().top, lh = parseFloat(getComputedStyle(t).lineHeight), h = Math.floor((foot - top) / lh) * lh; if (h < lh) { t.remove(); continue; } t.style.height = `${h}px`;
    const of = [], words = Array.from({ length: ZH ? 90 : 60 }, (_, i) => list[(from + i) % list.length]).flatMap((s, i) => (ZH ? [...s] : s.split(" ")).map((w, j) => { of.push(i); return (j === 0 && i % 3 === 0 && i ? "\n" : "") + w; })), put = (n) => { t.innerHTML = `<p>${esc(words.slice(0, n).join(gap)).replace(/ ?\n/g, "</p><p>")}</p>`; return t.scrollHeight <= h + 1 && t.scrollWidth <= t.clientWidth + 1; };
    let a = 0, b = words.length; while (a < b) { const m = (a + b + 1) >> 1; if (put(m)) a = m; else b = m - 1; } put(a); if (a) from += of[a - 1] + 1;
  }
}
// a news photo: grey, a little hard, screened into dots at 45 degrees
function print(cv) {
  const w = cv.parentElement.clientWidth, h = Math.round(w * Math.max(0.5, Math.min(0.78, PHOTO.height / PHOTO.width))), Q = 4, x = cv.getContext("2d", { willReadFrequently: true }); cv.style.width = `${w}px`; cv.style.height = `${h}px`; cv.width = w * Q; cv.height = h * Q;
  const s = Math.max(cv.width / PHOTO.width, cv.height / PHOTO.height), sw = cv.width / s, sh = cv.height / s; x.drawImage(PHOTO, (PHOTO.width - sw) / 2, (PHOTO.height - sh) * 0.35, sw, sh, 0, 0, cv.width, cv.height);
  const d = x.getImageData(0, 0, cv.width, cv.height), px = d.data, pitch = 2.5 * Q, c = Math.SQRT1_2;
  // the darkroom: reds kept from going black, a full range from paper to ink, and a dark picture opened up until its middle tone is a middle grey
  const grey = (o) => 0.42 * px[o] + 0.44 * px[o + 1] + 0.14 * px[o + 2], hist = new Float64Array(256); let n = 0; for (let o = 0; o < px.length; o += 4 * 7) { hist[Math.round(grey(o))]++; n++; }
  const at = (q) => { let s = 0; for (let i = 0; i < 256; i++) { s += hist[i]; if (s >= n * q) return i / 255; } return 1; }, lo = at(0.01) * 0.85, hi = 1 - (1 - at(0.99)) * 0.85, mid = Math.max(0.02, Math.min(0.98, (at(0.5) - lo) / Math.max(0.05, hi - lo))), gamma = Math.max(0.5, Math.min(1.25, Math.log(0.54) / Math.log(mid))), curve = (v) => { const t = Math.max(0, Math.min(1, (v / 255 - lo) / Math.max(0.05, hi - lo))) ** gamma; return Math.max(0, Math.min(1, (t - 0.5) * 1.12 + 0.52)); };
  for (let j = 0; j < cv.height; j++) for (let i = 0; i < cv.width; i++) { const o = (j * cv.width + i) * 4, u = ((i + j) * c) / pitch, v = ((i - j) * c) / pitch, cell = (Math.cos(u * 2 * Math.PI) + Math.cos(v * 2 * Math.PI)) / 4 + 0.5, k = Math.max(0, Math.min(1, (curve(grey(o)) * 0.94 + 0.04 - cell) * 5 + 0.5)); px[o] = px[o + 1] = px[o + 2] = k * 255; }
  x.putImageData(d, 0, 0);
}

// the phrase: measured in the type it is set in, then tracked a hair so each word lands exactly on the same word of the page before
const widths = (el) => { const ph = el.querySelector(".ph"), fs = parseFloat(getComputedStyle(ph).fontSize); return { fs, w: [...ph.querySelectorAll(".w")].map((x) => x.getBoundingClientRect().width / fs) }; };
function measure(c) { const { w } = widths(build(c)), gap = 0.26, all = w.reduce((a, b) => a + b, 0) + gap * (w.length - 1); return { shares: w.map((x) => x / all), gap: gap / all, em: all }; }
function track(el) {
  const ph = el.querySelector(".ph"), ws = [...ph.querySelectorAll(".w")], { fs, w } = widths(el), n = WORDS.map((x) => [...x].length), total = w.reduce((a, b) => a + b, 0) / AIM.shares.reduce((a, b) => a + b, 0); let worst = 0; // total: the phrase's width in em that changes the words least
  ws.forEach((x, i) => { const want = AIM.shares[i] * total, ls = Math.max(-0.045, Math.min(0.045, (want - w[i]) / n[i])); x.style.letterSpacing = `${ls}em`; x.style.width = `${want}em`; if (i) x.style.marginLeft = `${AIM.gap * total}em`; worst = Math.max(worst, Math.abs(w[i] + ls * n[i] - want) * fs); });
  return worst;
}
// how far the sentence runs out of the picture, in page pixels: [sideways, up or down]
function spill(el, view, k) {
  const ph = el.querySelector(".ph").getBoundingClientRect(), base = el.querySelector(".base").getBoundingClientRect().bottom, x0 = ph.left - (view.x - view.pad) / k, x1 = ph.left + (view.W - view.pad - view.x) / k, y0 = base - (view.y - view.pad) / k, y1 = base + (view.H - view.pad - view.y) / k;
  const g = document.createRange(); g.selectNodeContents(el.querySelector(".T")); let sx = 0, sy = 0; for (const q of g.getClientRects()) { sx = Math.max(sx, x0 - q.left, q.right - x1); sy = Math.max(sy, y0 - q.top, q.bottom - y1); } return [sx, sy];
}
const put = (el, view, k) => { const ph = el.querySelector(".ph").getBoundingClientRect(), b = el.querySelector(".base").getBoundingClientRect().bottom, o = el.getBoundingClientRect(); el.style.transformOrigin = "0 0"; el.style.transform = `translate(${view.x - (ph.left - o.left) * k}px, ${view.y - (b - o.top) * k}px) scale(${k})`; };

window.pages = {
  async init({ words, bank, zh, faces, photo, text, loop }) {
    WORDS = words; BANK = bank; ZH = zh; LOOP = loop; if (zh) { document.body.lang = "zh"; const st = document.createElement("style"); st.textContent = faces; document.head.append(st); }
    if (photo) { PHOTO = new Image(); PHOTO.src = photo; await PHOTO.decode(); }
    const want = zh ? ["song", "songb", "heib"].map((f) => document.fonts.load(`40px ${f}`, text)) : [...document.fonts].map((f) => f.load()); await Promise.all(want);
    return zh ? want.length > 0 : [...document.fonts].every((f) => f.status === "loaded");
  },
  aim(list) { const m = list.map((c) => measure(c)), avg = (f) => m.reduce((a, x) => a + f(x), 0) / m.length; AIM = { shares: WORDS.map((_, i) => avg((x) => x.shares[i])), gap: avg((x) => x.gap), em: avg((x) => x.em) }; return AIM; },
  /** Sets one page with the phrase at view.x, its baseline at view.y, view.w wide. Returns what the check needs to know. */
  show(c, view) {
    const full = c.kind === "banner" && !c.sheet, px = full ? Math.max(48, Math.min(66, (view.w * 1180) / (view.W * 1.06 * AIM.em))) : c.px; // a long phrase is set smaller on the page, so the page itself comes out larger
    const lay = (brk, wide, up) => { const el = build({ ...c, px, up }, brk); el.style.transform = "none"; const T = el.querySelector(".T"), pw = el.querySelector(".ph").getBoundingClientRect().width; if (wide) T.style.maxWidth = `${wide * pw}px`; const off = track(el), w = el.querySelector(".ph").getBoundingClientRect().width; return { el, off, k: view.w / w, w }; };
    let best = null; const tries = []; if (DISPLAY.includes(c.kind) && !c.sheet) { const cuts = c.text.includes("|") ? [0] : view.H > view.W ? [3, 0, 1, 2] : [0, 1, 2, 3]; for (const wide of [0, 2, 1.6, 1.35, 1.18]) for (const b of cuts) tries.push([b, wide]); }
    else if (!c.sheet) for (const up of [1, 1.15, 1.3, 1.5, 1.7, 1.95, 2.2, 2.5, 2.8]) for (const b of [0, 1]) tries.push([b, 0, up]); // small print: larger type in the same column makes shorter lines, until the sentence is in the picture
    else tries.push([0, 0]);
    for (const [b, wide, up] of tries) { const t = lay(b, wide, up), s = spill(t.el, view, t.k), bad = (Math.max(0, s[0]) + Math.max(0, s[1])) * t.k; if (!best || bad < best.bad - 1) best = { bad, b, wide, up }; if (bad <= 0) break; }
    const t = lay(best.b, best.wide, best.up), { el, k, off } = t;
    if (full) { const T = el.querySelector(".T"), ph = el.querySelector(".ph").getBoundingClientRect(), o = el.getBoundingClientRect(), aside = Math.abs(ph.left + ph.width / 2 - (o.left + o.width / 2)), need = Math.ceil(view.W / k + 2 * aside + 60); if (need > 1180) { T.style.width = `${T.getBoundingClientRect().width}px`; T.style.maxWidth = "none"; el.style.width = `${need}px`; } } // and whatever is still missing is made up by a wider sheet
    if (full) { const base = el.querySelector(".base").getBoundingClientRect().bottom - el.getBoundingClientRect().top; el.lift(view.y / k - base); } // no empty paper above the masthead
    fillColumns(el, c.seed); const cv = el.querySelector("canvas"); if (cv && PHOTO) print(cv);
    put(el, view, k); const s = spill(el, { ...view, pad: 0 }, 1), ph = el.querySelector(".ph").getBoundingClientRect(), fs = parseFloat(getComputedStyle(el.querySelector(".ph")).fontSize) * k, box = el.getBoundingClientRect(), seen = [...el.querySelectorAll(".w")].every((x) => { const b = x.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return Boolean(hit?.closest(".ph")); }); // really there, not cut off by its own column
    const fig = el.querySelector("figure"); return { seen, foot: fig ? fig.getBoundingClientRect().bottom - box.top : 0, k, fs, off: off * k, x: ph.left, y: el.querySelector(".base").getBoundingClientRect().bottom, w: ph.width, cut: Math.max(0, s[0], s[1]), page: [box.left, box.top, box.width, box.height] };
  },
  /** The largest headline that keeps every chosen line on the sheet, and the sheet wider than the picture when the film lands on it. */
  size(c, max, room, phraseRoom) { for (let px = max; px > 30; px -= 2) { const el = build({ ...c, px }); el.style.transform = "none"; const T = el.querySelector(".T"), h = T.getBoundingClientRect(), lh = parseFloat(getComputedStyle(T).lineHeight), lines = c.text.split("|").length; if (h.width <= room + 1 && h.height <= lh * (lines + 0.45) && T.scrollWidth <= room + 1 && el.querySelector(".ph").offsetWidth <= phraseRoom) return px; } return 30; },
  /** A plain page to lie under a cutting. */
  under(seed, W, H) { const el = build({ kind: "banner", set: 6, seed, text: "{}", date: "" }); for (const x of [...el.querySelectorAll(".banner,.deck.big,header,.date,.inside,#lift")]) x.remove(); fillColumns(el, seed); const k = Math.max(W / 1180, H / el.offsetHeight) * 1.25; el.style.transformOrigin = "50% 0"; el.style.transform = `translate(${(W - 1180) / 2}px, ${-H * 0.06}px) scale(${k})`; return k; },
};
