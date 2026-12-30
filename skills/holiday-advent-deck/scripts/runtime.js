// Holiday advent deck runtime (inlined into deck.html by build.mjs).
// One view function draws every state: the calendar, a door at progress p, a slide, and the
// feathered wipe between slides. Live presenting, ?still screenshots and the ?t= video clock all
// go through it, so what the video shows is exactly what the deck does.
(function () {
  "use strict";
  var D = window.DECK, W = 1920, H = 1080;
  var Q = new URLSearchParams(location.search);
  var STILL = Q.has("still"), TMODE = Q.has("t");
  var RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var ADVENT = D.mode === "advent";
  var $ = function (id) { return document.getElementById(id); };
  var stage = $("stage"), board = $("board"), panes = $("panes"), dim = $("dim");
  var S = [].slice.call(document.querySelectorAll("#panes > .slide"));
  var root = document.documentElement, foilGrad = document.getElementById("foil");
  var cells = ADVENT ? D.doors.map(function (d, i) {
    var el = document.querySelector('.cell[data-i="' + i + '"]');
    return { d: d, el: el, door: el.querySelector(".door"), well: el.querySelector(".well") };
  }) : [];
  var slideCell = [];
  cells.forEach(function (c) { if (c.d.slide >= 0) slideCell[c.d.slide] = c; });

  function fit() {
    var s = Math.min(innerWidth / W, innerHeight / H);
    stage.style.transform = "scale(" + s + ")";
    stage.style.left = (innerWidth - W * s) / 2 + "px";
    stage.style.top = (innerHeight - H * s) / 2 + "px";
  }
  addEventListener("resize", fit);
  fit();

  /* ---------- clock: sheen and snow are pure functions of T ---------- */
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  var cv = $("snow"), cx = cv.getContext("2d");
  var snowOn = D.snow !== false && Q.get("snow") !== "0", snowLevel = 1;
  var rs = mulberry(D.seed || 2026), flakes = [];
  for (var i = 0; i < 90; i++) { var z = rs(); flakes.push({ x: rs() * W, y: rs() * 1100, r: 1.6 + z * 3.2, v: 14 + z * 26, amp: 6 + rs() * 16, w: 0.15 + rs() * 0.35, ph: rs() * 6.28, a: 0.55 + z * 0.4 }); }
  // Snow never covers text: every visible .nosnow block is cleared out of the snow layer.
  function textHoles() {
    var sr = stage.getBoundingClientRect(), k = sr.width / W, out = [];
    var scopes = [];
    if (ADVENT && board.style.visibility !== "hidden" && +board.style.opacity !== 0) scopes.push(board);
    S.forEach(function (s) { if (s.classList.contains("show") || s.parentNode !== panes) scopes.push(s); });
    scopes.forEach(function (sc) {
      [].forEach.call(sc.querySelectorAll(".nosnow"), function (el) {
        var r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) return;
        out.push([(r.left - sr.left) / k - 12, (r.top - sr.top) / k - 10, r.width / k + 24, r.height / k + 20]);
      });
    });
    return out;
  }
  function drawSnow(T) {
    cx.clearRect(0, 0, W, H);
    if (!snowOn || snowLevel <= 0) return;
    cx.save(); cx.shadowColor = "rgba(70,60,40,.22)"; cx.shadowBlur = 5; cx.shadowOffsetY = 1.5; cx.fillStyle = "#fffdf7";
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i], y = ((f.y + f.v * T) % 1120) - 20, x = f.x + f.amp * Math.sin(T * f.w + f.ph);
      cx.globalAlpha = f.a * snowLevel; cx.beginPath(); cx.arc(x, y, f.r, 0, 6.283); cx.fill();
    }
    cx.restore();
    textHoles().forEach(function (h) { cx.clearRect(h[0], h[1], h[2], h[3]); });
  }
  function applyClock(T) {
    var u = 0.5 - 0.5 * Math.cos(T * 2 * Math.PI / 14); // one slow sheen sweep every 14 s
    root.style.setProperty("--sh", (8 + u * 84).toFixed(2) + "%");
    if (foilGrad) foilGrad.setAttribute("gradientTransform", "translate(" + (-0.45 + u * 0.9).toFixed(4) + " " + (-0.45 + u * 0.9).toFixed(4) + ")");
  }

  /* ---------- views ---------- */
  var clamp = function (v) { return Math.max(0, Math.min(1, v)); };
  var ease = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var REST = -6, OPENED = -30;
  function toPane(s) { if (s.parentNode !== panes) panes.appendChild(s); s.style.transform = "none"; }
  function resetAll(opened) {
    cells.forEach(function (c) {
      var o = c.d.slide >= 0 && opened.has(c.d.slide);
      c.door.style.setProperty("--a", (c.d.slide >= 0 ? (o ? OPENED : REST) : 0) + "deg");
      c.el.style.zIndex = ""; c.el.style.setProperty("--glow", 0); c.el.style.setProperty("--q", 0);
    });
    S.forEach(function (s) {
      toPane(s); s.classList.remove("show"); s.style.opacity = 1;
      s.style.webkitMaskImage = s.style.maskImage = "";
      var w = s.querySelector(":scope > .wash"); if (w) w.style.opacity = 0;
    });
    if (ADVENT) { board.style.transform = "none"; board.style.visibility = "visible"; board.style.opacity = 1; dim.style.opacity = 0; }
  }
  function doorAt(k, p, opened) {
    var c = slideCell[k], R = c.d.px, s = S[k];
    var rest = opened.has(k) ? OPENED : REST;
    c.door.style.setProperty("--a", lerp(rest, -116, ease(clamp(p / 0.52))).toFixed(3) + "deg");
    c.el.style.setProperty("--glow", clamp(p / 0.4).toFixed(3)); c.el.style.zIndex = p > 0 ? 5 : "";
    var q = ease(clamp((p - 0.36) / 0.64));
    var end = Math.max(W / R.w, H / R.h), sc = lerp(1, end, q);
    var ccx = R.x + R.w / 2, ccy = R.y + R.h / 2;
    var tx = lerp(ccx, W / 2, q) - ccx * sc, ty = lerp(ccy, H / 2, q) - ccy * sc;
    c.el.style.setProperty("--q", q.toFixed(3));
    dim.style.opacity = (Math.sin(Math.PI * q) * 0.07).toFixed(3);
    var wash = s.querySelector(":scope > .wash");
    if (q >= 0.999) { toPane(s); s.classList.add("show"); board.style.visibility = "hidden"; if (wash) wash.style.opacity = 0; return k; }
    board.style.transform = q > 0 ? "translate(" + tx.toFixed(3) + "px," + ty.toFixed(3) + "px) scale(" + sc.toFixed(6) + ")" : "none";
    if (p > 0) {
      // the one real slide sits inside the door's aperture, contained and centred, so the push-in lands on it exactly
      var sig = 1 / end;
      if (s.parentNode !== c.well) c.well.insertBefore(s, c.well.firstChild);
      s.classList.add("show");
      s.style.transform = "translate(" + ((R.w - W * sig) / 2).toFixed(3) + "px," + ((R.h - H * sig) / 2).toFixed(3) + "px) scale(" + sig.toFixed(6) + ")";
      if (wash) wash.style.opacity = (1 - q).toFixed(3);
    }
    return q > 0.5 ? k : -1;
  }
  function applyView(v) {
    var opened = v.opened || new Set();
    resetAll(opened);
    var cur = -1;
    if (v.door !== undefined) cur = doorAt(v.door, v.p, opened);
    else if (v.slide !== undefined) { if (ADVENT) board.style.visibility = "hidden"; S[v.slide].classList.add("show"); cur = v.slide; }
    else if (v.fade) {
      var a = v.fade[0], b = v.fade[1], f = v.f;
      if (a >= 0) { S[a].classList.add("show"); if (ADVENT) board.style.visibility = "hidden"; }
      S[b].classList.add("show");
      // a feathered wipe, like a sheet slid across, with no muddy mid-point between grounds
      var e = -12 + f * 124, m = "linear-gradient(100deg,#000 " + e.toFixed(2) + "%,transparent " + (e + 12).toFixed(2) + "%)";
      S[b].style.webkitMaskImage = S[b].style.maskImage = f >= 1 ? "" : m;
      cur = f > 0.5 ? b : (a >= 0 ? a : -1);
    }
    else if (!ADVENT) { S[0].classList.add("show"); cur = 0; }
    snowLevel = cur < 0 ? 1 : (S[cur].classList.contains("g-cream") ? 0.55 : 1);
    document.body.classList.toggle("inslide", cur >= 0);
    $("count").textContent = cur >= 0 ? (cur + 1) + " / " + S.length : "";
    // the counter takes the colour made for this slide's ground, and moves to the top when the art covers the bottom right
    var g = cur >= 0 ? (/\bg-(\w+)/.exec(S[cur].className) || [])[1] : "";
    $("count").className = (g ? "on-" + g : "") + (cur >= 0 && S[cur].dataset.count === "top" ? " top" : "");
    return cur;
  }

  /* ---------- scripted timeline for the video: ?t=SECONDS ---------- */
  function script() {
    var n = S.length, sc = [];
    if (ADVENT) {
      sc.push(["grid", 2.4], ["open", 0, 2.5], ["slide", 0, 1.8]);
      if (n > 1) sc.push(["fade", 0, 1, 0.7], ["slide", 1, 1.6], ["close", 1, 1.4], ["grid", 0.8]);
      else sc.push(["close", 0, 1.4], ["grid", 1.2]);
      if (n > 2) sc.push(["open", n - 1, 2.5], ["slide", n - 1, 1.6]);
    } else {
      var m = Math.min(n, 6);
      sc.push(["slide", 0, 2.0]);
      for (var i = 1; i < m; i++) sc.push(["fade", i - 1, i, 0.7], ["slide", i, 1.6]);
    }
    return sc;
  }
  var SCRIPT = script();
  function scriptLength() { return SCRIPT.reduce(function (a, s) { return a + s[s.length - 1]; }, 0); }
  function scriptView(t) {
    var acc = 0, opened = new Set();
    for (var i = 0; i < SCRIPT.length; i++) {
      var seg = SCRIPT[i], dur = seg[seg.length - 1], u = clamp((t - acc) / dur);
      if (t < acc + dur || i === SCRIPT.length - 1) {
        var o = new Set(opened);
        if (seg[0] === "grid") return { grid: true, opened: o };
        if (seg[0] === "open") return { door: seg[1], p: u, opened: o };
        if (seg[0] === "close") return { door: seg[1], p: 1 - u, opened: o };
        if (seg[0] === "slide") return { slide: seg[1], opened: o };
        return { fade: [seg[1], seg[2]], f: ease(u), opened: o };
      }
      if (seg[0] === "open" || seg[0] === "close") opened.add(seg[1]);
      acc += dur;
    }
  }
  window.seek = function (t) { applyClock(t); applyView(scriptView(t)); drawSnow(t); };
  window.scriptLength = scriptLength;

  /* ---------- fit check: shrink text to fit its box; record what can't fit or touches art ---------- */
  function measure() {
    var over = [], touch = [];
    function fitRegion(reg) {
      var els = [].slice.call(reg.querySelectorAll("[data-max]"));
      if (!els.length) return true;
      // measure the laid-out boxes, not scrollHeight: an italic glyph's ink overhang isn't overflow
      var ok = function () {
        var kids = [].slice.call(reg.children), top = Infinity, bottom = -Infinity;
        kids.forEach(function (c) { var cs = getComputedStyle(c); top = Math.min(top, c.offsetTop - parseFloat(cs.marginTop)); bottom = Math.max(bottom, c.offsetTop + c.offsetHeight + parseFloat(cs.marginBottom)); });
        if (bottom - top > reg.clientHeight + 1) return false;
        return kids.every(function (c) { return c.offsetWidth <= reg.clientWidth + 1; }) && els.every(function (e) { return e.scrollWidth <= e.clientWidth + 2; });
      };
      for (var f = 1; f >= 0.3; f -= 0.02) {
        var floor = false;
        els.forEach(function (e) { var px = Math.max(+e.dataset.min, Math.round(+e.dataset.max * f)); if (px === +e.dataset.min) floor = true; e.style.fontSize = px + "px"; });
        if (ok()) return true;
        if (floor && els.every(function (e) { return parseFloat(e.style.fontSize) <= +e.dataset.min; })) break;
      }
      return ok();
    }
    var groups = [[board, -1]].concat(S.map(function (s, i) { return [s, i]; }));
    groups.forEach(function (g) {
      var el = g[0], i = g[1];
      if (!el) return;
      [].forEach.call(el.querySelectorAll(".fit"), function (reg) {
        if (!fitRegion(reg)) over.push((i < 0 ? "calendar title" : "slide " + (i + 1)) + ": " + (reg.dataset.field || "text"));
      });
      if (i < 0) return;
      // engraved art must never touch text
      var art = el.querySelector("svg.art"), boxes = art && art.dataset.boxes ? JSON.parse(art.dataset.boxes) : [], ring = art && art.dataset.ring ? JSON.parse(art.dataset.ring) : null;
      if (!boxes.length && !ring) return;
      var sr = el.getBoundingClientRect(), k = sr.width / W;
      [].forEach.call(el.querySelectorAll(".ink"), function (t) {
        var rg = document.createRange(); rg.selectNodeContents(t);
        var lh = parseFloat(getComputedStyle(t).lineHeight) || 0;
        [].forEach.call(rg.getClientRects(), function (r) {
          if (r.width < 2) return;
          var x = (r.left - sr.left) / k, y = (r.top - sr.top) / k, w = r.width / k, h = r.height / k;
          // a text run's box is the font's full content area; trim it to the line it sits on
          if (lh && h > lh) { y += (h - lh) / 2; h = lh; }
          var hit = boxes.some(function (b) { return x < b[0] + b[2] - 4 && x + w > b[0] + 4 && y < b[1] + b[3] - 4 && y + h > b[1] + 4; });
          if (ring) {
            // the wreath: its title must sit inside the ring, everything else clear of it
            var cx0 = ring[0], cy0 = ring[1];
            if (t.dataset.field === "title") [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].forEach(function (p) { if (Math.hypot(p[0] - cx0, p[1] - cy0) > ring[2] - 64) hit = true; });
            else { var nx = Math.max(x, Math.min(cx0, x + w)), ny = Math.max(y, Math.min(cy0, y + h)); if (Math.hypot(nx - cx0, ny - cy0) < ring[2] + 64) hit = true; }
          }
          if (hit) touch.push("slide " + (i + 1) + ": " + (t.dataset.field || "text") + " touches the " + (art.dataset.preset || "art"));
        });
      });
    });
    var uniq = function (a) { return a.filter(function (v, j) { return a.indexOf(v) === j; }); };
    document.body.dataset.overflow = uniq(over).join("|");
    document.body.dataset.collide = uniq(touch).join("|");
  }

  /* ---------- live deck ---------- */
  var st = { view: ADVENT ? { grid: true } : { slide: 0 }, opened: new Set(), anim: null, last: -1 };
  var now = function () { return performance.now() / 1000 + 6; };
  function curSlide() { return st.view.slide !== undefined ? st.view.slide : -1; }
  function setHash() { history.replaceState(null, "", "#" + (curSlide() + 1)); }
  function run(a) { if (st.anim) return; a.t0 = now(); if (RM) a.dur = 0.01; st.anim = a; }
  function openDoor(i) { if (ADVENT && st.view.grid) run({ kind: "open", k: i, dur: 2.4, then: { slide: i } }); }
  function skip(d) {
    var from = curSlide(), to;
    if (from < 0) to = d > 0 ? Math.min(st.last + 1, S.length - 1) : -1; else to = from + d;
    if (to < 0 || to >= S.length || to === from) return;
    run({ kind: "fade", a: from, b: to, dur: 0.6, then: { slide: to } });
  }
  function back() {
    var i = curSlide(); if (i < 0) return;
    if (ADVENT) run({ kind: "close", k: i, dur: 1.3, then: { grid: true } });
    else if (i > 0) run({ kind: "fade", a: i, b: 0, dur: 0.6, then: { slide: 0 } });
  }
  function liveView(T) {
    if (!st.anim) return { grid: st.view.grid, slide: st.view.slide, opened: st.opened };
    var a = st.anim, u = clamp((T - a.t0) / a.dur);
    if (u >= 1) {
      if (a.kind === "open" || a.kind === "close") st.opened.add(a.k);
      st.view = a.then; st.anim = null;
      if (st.view.slide !== undefined) st.last = st.view.slide;
      setHash();
      return { grid: st.view.grid, slide: st.view.slide, opened: st.opened };
    }
    if (a.kind === "open") return { door: a.k, p: u, opened: st.opened };
    if (a.kind === "close") return { door: a.k, p: 1 - u, opened: st.opened };
    return { fade: [a.a, a.b], f: ease(u), opened: st.opened };
  }
  function fromHash() {
    var n = parseInt(location.hash.slice(1), 10);
    if (!(n >= 0)) n = ADVENT ? 0 : 1;
    if (n > S.length) n = S.length;
    st.view = n === 0 && ADVENT ? { grid: true } : { slide: Math.max(0, n - 1) };
    if (st.view.slide !== undefined) st.last = st.view.slide;
  }
  addEventListener("keydown", function (e) {
    if (TMODE) return;
    if (["ArrowRight", "PageDown", " ", "Enter"].indexOf(e.key) >= 0) { e.preventDefault(); skip(1); }
    else if (["ArrowLeft", "PageUp", "Backspace"].indexOf(e.key) >= 0) { e.preventDefault(); skip(-1); }
    else if (e.key === "Escape") back();
    else if (e.key === "s" || e.key === "S") { snowOn = !snowOn; document.body.dataset.snow = snowOn ? "on" : "off"; }
  });
  cells.forEach(function (c) { if (c.d.slide >= 0) c.el.addEventListener("click", function (e) { e.stopPropagation(); openDoor(c.d.slide); }); });
  stage.addEventListener("click", function (e) { if (curSlide() >= 0 && !st.anim) skip(e.clientX < innerWidth * 0.25 ? -1 : 1); });
  addEventListener("hashchange", function () { if (!st.anim) { fromHash(); if (STILL) paintStill(); } });
  window.__state = function () { return { view: curSlide() < 0 ? "calendar" : "slide " + (curSlide() + 1), anim: st.anim ? st.anim.kind : null, snow: snowOn, opened: [...st.opened] }; };

  function paintStill() {
    var fd = Q.get("door"), fp = Q.get("p");
    applyClock(6);
    if (fd !== null && fp !== null) applyView({ door: +fd - 1, p: +fp, opened: new Set() });
    else applyView({ grid: st.view.grid, slide: st.view.slide, opened: new Set() });
    drawSnow(6);
  }
  document.body.dataset.snow = snowOn ? "on" : "off";
  document.fonts.ready.then(function () {
    resetAll(new Set());
    S.forEach(function (s) { s.classList.add("show"); s.style.visibility = "hidden"; });
    measure();
    S.forEach(function (s) { s.classList.remove("show"); s.style.visibility = ""; });
    if (TMODE) { window.seek(+Q.get("t") || 0); }
    else {
      fromHash();
      if (STILL) paintStill();
      else {
        setHash();
        (function loop() { var T = now(); applyClock(RM ? 6 : T); applyView(liveView(T)); drawSnow(RM ? 6 : T); requestAnimationFrame(loop); })();
      }
    }
    document.body.dataset.ready = "1";
  });
})();
