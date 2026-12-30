// sketo-shared deck 1.4.1 sha256:4d991613fb6d90fe083276519f9cfdc562ed6c8cda2c65e7277b1edd80ac35b9: copied from skills/_shared; edit there and re-sync
// Sketo deck runtime: plain ES2020, no dependencies, inlined at the end of <body>; works from file://.
// Contract: <main class="deck" data-transition="none|fade|slide"> holding <section class="slide"
// data-layout data-index> slides, each with a hidden <aside class="notes">, and elements with
// data-step="k" (k = 1..n per slide). API: window.deck = { go(n), next(), prev(), state(),
// finalState(), onchange(fn) }. Deep link #/N. ?presenter opens the presenter view, synced with the
// audience window through BroadcastChannel('deck-' + document.title).
(function () {
  "use strict";
  var W = 1920, H = 1080;
  var root = document.documentElement;
  var stage = document.querySelector("main.deck") || document.querySelector(".deck");
  if (!stage) return;
  var slides = Array.prototype.slice.call(stage.querySelectorAll(":scope > .slide"));
  var total = slides.length;
  if (!total) return;
  var presenter = /[?&]presenter(?:[=&]|$)/.test(location.search);
  var cur = 0, step = 0, final = false, moved = false, listeners = [], buffer = "", bufferTimer = 0;
  var maxSteps = slides.map(function (s) {
    var m = 0;
    s.querySelectorAll("[data-step]").forEach(function (e) { m = Math.max(m, parseInt(e.getAttribute("data-step"), 10) || 0); });
    return m;
  });

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function revealTo(slide, k) {
    slide.querySelectorAll("[data-step]").forEach(function (e) {
      e.classList.toggle("is-revealed", (parseInt(e.getAttribute("data-step"), 10) || 0) <= k);
    });
  }

  // ---- state ----
  function state() { return { slide: cur + 1, step: step, total: total }; }
  function render() {
    slides.forEach(function (s, i) {
      s.classList.toggle("is-current", i === cur);
      s.classList.toggle("is-past", i < cur);
      s.setAttribute("aria-hidden", i === cur ? "false" : "true");
      revealTo(s, final ? Infinity : i === cur ? step : i < cur ? maxSteps[i] : 0);
    });
  }
  // set(slideIndex0, step, why): "remote" is a move made in the other window (not sent back); "sync"
  // is the state handed to a newly opened presenter window (does not start its timer)
  function set(i, k, why) {
    i = clamp(i, 0, total - 1);
    k = final ? maxSteps[i] : clamp(k, 0, maxSteps[i]);
    var moves = i !== cur;
    if (i === cur && k === step && why !== "init") return syncHash();
    cur = i; step = k;
    render();
    syncHash();
    if (moves || why === "init") live.textContent = "Slide " + (cur + 1) + " of " + total;
    if (!why) moved = true;
    if (!why) send({ type: "state", slide: cur + 1, step: step });
    if (why !== "init" && why !== "sync") startTimer();
    var st = state();
    listeners.slice().forEach(function (fn) { try { fn(st); } catch (e) { setTimeout(function () { throw e; }); } });
    updatePresenter();
    updateOverview();
  }
  function next() {
    if (step < maxSteps[cur] && !final) set(cur, step + 1);
    else if (cur < total - 1) set(cur + 1, 0);
    return state();
  }
  function prev() {
    if (step > 0 && !final) set(cur, step - 1);
    else if (cur > 0) set(cur - 1, maxSteps[cur - 1]);
    return state();
  }
  function go(n, k) {
    n = parseInt(n, 10);
    if (isNaN(n)) return state();
    set(n - 1, k ? parseInt(k, 10) || 0 : 0);
    return state();
  }
  function finalState() {
    final = true;
    root.classList.add("deck-final");
    step = maxSteps[cur];
    render();
    return state();
  }
  function fromHash() {
    var m = /^#\/(\d+)/.exec(location.hash);
    return m ? parseInt(m[1], 10) : null;
  }
  function syncHash() {
    var hash = "#/" + (cur + 1);
    if (location.hash === hash) return;
    try { history.replaceState(null, "", hash); } catch (e) { location.hash = hash; }
  }

  // ---- stage fit: one transform, letterboxed ----
  function fit() {
    var box = presenter ? pvCurrent.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
    var s = Math.min(box.width / W, box.height / H);
    if (!(s > 0)) return;
    var x = Math.round((box.width - W * s) / 2), y = Math.round((box.height - H * s) / 2);
    stage.style.transform = "translate(" + x + "px," + y + "px) scale(" + s + ")";
    if (presenter) fitMini();
  }

  // ---- mini copies (overview thumbnails, presenter's next slide) ----
  function mini(i, k) {
    var wrap = stage.cloneNode(false);
    wrap.removeAttribute("id");
    wrap.classList.add("deck-mini");
    wrap.setAttribute("aria-hidden", "true");
    wrap.style.transform = "";
    var c = slides[i].cloneNode(true);
    c.classList.remove("is-past");
    c.classList.add("is-current");
    c.querySelectorAll("[id]").forEach(function (e) { e.removeAttribute("id"); });
    c.removeAttribute("id");
    revealTo(c, k);
    wrap.appendChild(c);
    return wrap;
  }

  // ---- overlays ----
  var black = el("div", "deck-ui deck-black");
  var KEYS = [
    ["<kbd>→</kbd><kbd>↓</kbd><kbd>Space</kbd><kbd>PageDown</kbd>", "Next step or slide"],
    ["<kbd>←</kbd><kbd>↑</kbd><kbd>PageUp</kbd>", "Previous step or slide"],
    ["<kbd>Home</kbd><kbd>End</kbd>", "First or last slide"],
    ["number, then <kbd>Enter</kbd>", "Go to that slide"],
    ["Click right or left third, swipe", "Next or previous"],
    ["<kbd>P</kbd>", "Presenter view (second window)"],
    ["<kbd>O</kbd>", "Overview of every slide"],
    ["<kbd>F</kbd>", "Full screen"],
    ["<kbd>B</kbd>", "Black screen"],
    ["<kbd>R</kbd>", "Reset the presenter timer"],
    ["<kbd>?</kbd>", "This help"],
    ["<kbd>Esc</kbd>", "Close overview or help"],
  ];
  var help = el("div", "deck-ui deck-help", '<div class="deck-help-card" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" tabindex="-1"><h2>Keys</h2><table>' +
    KEYS.map(function (r) { return "<tr><td>" + r[0] + "</td><td>" + r[1] + "</td></tr>"; }).join("") + "</table></div>");
  var live = el("div", "deck-ui deck-live");
  live.setAttribute("role", "status");
  live.setAttribute("aria-live", "polite");
  var overview = el("div", "deck-ui deck-overview");
  overview.setAttribute("role", "dialog");
  overview.setAttribute("aria-modal", "true");
  overview.setAttribute("aria-label", "All slides");
  var grid = el("div", "deck-grid");
  overview.appendChild(grid);
  var built = false;
  function buildOverview() {
    if (built) return;
    built = true;
    slides.forEach(function (s, i) {
      var b = el("button", "deck-thumb");
      b.type = "button";
      b.setAttribute("aria-label", "Slide " + (i + 1));
      b.setAttribute("data-go", String(i + 1));
      var m = mini(i, Infinity);
      m.style.transform = "scale(" + 288 / W + ")";
      b.appendChild(m);
      b.appendChild(el("span", "deck-thumb-n", String(i + 1)));
      grid.appendChild(b);
    });
  }
  function updateOverview() {
    if (!built) return;
    Array.prototype.forEach.call(grid.children, function (b, i) { b.classList.toggle("is-current", i === cur); });
  }
  var lastFocus = null;
  function toggle(o, on) {
    var was = o.classList.contains("is-open"), open = on == null ? !was : on;
    if (open === was) return;
    if (open && o === overview) { buildOverview(); updateOverview(); }
    if (open && o !== black && !isOpen(overview) && !isOpen(help)) lastFocus = document.activeElement;
    o.classList.toggle("is-open", open);
    if (o !== black) modal();
    if (open && o === overview) focusThumb(cur);
    else if (open && o === help) help.firstChild.focus();
    else if (!open && o !== black && o.contains(document.activeElement)) {
      if (isOpen(overview)) focusThumb(cur);
      else if (lastFocus && lastFocus !== document.body && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus();
      else document.activeElement.blur();
    }
  }
  // an open dialog is modal: everything else on the page is inert (no focus, no clicks, hidden from
  // assistive tech) until it closes; help opened over the overview makes the overview inert too
  var inerted = [];
  function topDialog() { return isOpen(help) ? help : isOpen(overview) ? overview : null; }
  function modal() {
    inerted.forEach(function (n) { n.inert = false; n.removeAttribute("inert"); });
    inerted = [];
    var d = topDialog();
    if (!d) return;
    Array.prototype.forEach.call(document.body.children, function (n) {
      if (n === d || n === live || n.inert || n.tagName === "SCRIPT" || n.tagName === "STYLE") return;
      n.inert = true;
      n.setAttribute("inert", "");
      inerted.push(n);
    });
  }
  // Tab and Shift+Tab stay inside the open dialog
  function trapTab(e) {
    var d = topDialog();
    if (!d) return false;
    var f = d === help ? [help.firstChild] : Array.prototype.slice.call(grid.children);
    if (!f.length) return false;
    var i = f.indexOf(document.activeElement);
    var n = i < 0 ? (e.shiftKey ? f.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + f.length) % f.length;
    f[n].focus();
    return true;
  }
  function focusThumb(i) {
    var c = grid.children[clamp(i, 0, total - 1)];
    if (!c) return;
    c.focus();
    if (c.scrollIntoView) c.scrollIntoView({ block: "nearest" });
  }
  // keys inside the open overview: arrows move the selection, Enter or Space opens it, Esc closes
  function overviewKey(k) {
    var kids = Array.prototype.slice.call(grid.children);
    var i = kids.indexOf(document.activeElement);
    if (i < 0) i = cur;
    var cols = 1;
    while (cols < kids.length && kids[cols].offsetTop === kids[0].offsetTop) cols++;
    if (k === "ArrowRight") focusThumb(i + 1);
    else if (k === "ArrowLeft") focusThumb(i - 1);
    else if (k === "ArrowDown") focusThumb(i + cols);
    else if (k === "ArrowUp") focusThumb(i - cols);
    else if (k === "Home") focusThumb(0);
    else if (k === "End") focusThumb(total - 1);
    else if ((k === "Enter" && !buffer) || k === " ") { toggle(overview, false); go(i + 1); }
    else if (k === "Escape") toggle(overview, false);
    else return false;
    return true;
  }
  overview.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-go]");
    if (!b) return;
    e.stopPropagation();
    toggle(overview, false);
    go(b.getAttribute("data-go"));
  });
  help.addEventListener("click", function (e) { e.stopPropagation(); toggle(help, false); });
  black.addEventListener("click", function (e) { e.stopPropagation(); toggle(black, false); });

  // ---- presenter view ----
  var pv, pvCurrent, pvNext, pvNotes, pvTimer, pvCount, nextMini = null;
  var t0 = 0, timerOn = false;
  function fmt(ms) {
    var t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
    return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }
  function tick() { if (pvTimer) pvTimer.textContent = fmt(timerOn ? Date.now() - t0 : 0); }
  function startTimer() { if (!timerOn) { timerOn = true; t0 = Date.now(); tick(); } }
  function resetTimer() { timerOn = false; tick(); }
  function fitMini() {
    if (!nextMini) return;
    var r = pvNext.getBoundingClientRect();
    nextMini.style.transform = "scale(" + Math.min(r.width / W, r.height / H) + ")";
  }
  function updatePresenter() {
    if (!presenter || !pv) return;
    var ni = cur, nk = step + 1;
    if (step >= maxSteps[cur]) { ni = cur + 1; nk = 0; }
    pvNext.textContent = "";
    nextMini = null;
    if (ni < total) {
      nextMini = mini(ni, nk);
      pvNext.appendChild(nextMini);
      fitMini();
    } else pvNext.appendChild(el("div", "deck-pv-end", "End of deck"));
    pvNotes.textContent = "";
    var notes = slides[cur].querySelector("aside.notes");
    if (notes) Array.prototype.forEach.call(notes.childNodes, function (n) { pvNotes.appendChild(n.cloneNode(true)); });
    pvCount.textContent = (cur + 1) + " / " + total;
  }
  function buildPresenter() {
    root.classList.add("deck-presenter");
    pv = el("div", "deck-pv");
    var bar = el("div", "deck-ui deck-pv-bar");
    pvTimer = el("span", "deck-pv-timer", "0:00");
    pvCount = el("span", "deck-pv-count");
    bar.appendChild(pvTimer);
    bar.appendChild(pvCount);
    bar.appendChild(el("span", "deck-pv-hint", "R resets the timer · ? for keys"));
    pvCurrent = el("div", "deck-pv-current");
    var side = el("div", "deck-ui deck-pv-side");
    pvNext = el("div", "deck-pv-next");
    pvNotes = el("div", "deck-pv-notes");
    side.appendChild(el("div", "deck-pv-label", "Next"));
    side.appendChild(pvNext);
    side.appendChild(pvNotes);
    stage.parentNode.insertBefore(pv, stage);
    pvCurrent.appendChild(stage);
    pv.appendChild(bar);
    pv.appendChild(pvCurrent);
    pv.appendChild(side);
    setInterval(tick, 250);
  }

  // ---- sync between windows ----
  var channel = null;
  try { channel = new BroadcastChannel("deck-" + document.title + "-" + total); } catch (e) { channel = null; }
  function send(msg) { msg.total = total; if (channel) { try { channel.postMessage(msg); } catch (e) {} } }
  function num(v) { return typeof v === "number" && isFinite(v); }
  if (channel) channel.onmessage = function (e) {
    var d = e.data;
    if (!d || typeof d !== "object" || d.total !== total) return;
    if ((d.type === "state" || d.type === "sync") && !(num(d.slide) && num(d.step))) return;
    if (d.type === "sync" && moved) return; // a late answer to "hello" after this window already moved
    if (d.type === "state" || d.type === "sync") set(d.slide - 1, d.step, d.type === "sync" ? "sync" : "remote");
    else if (d.type === "hello" && !presenter) send({ type: "sync", slide: cur + 1, step: step });
  };

  // ---- input ----
  function fullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
      else if (root.requestFullscreen) root.requestFullscreen().catch(function () {});
    } catch (e) {}
  }
  function openPresenter() {
    var base = location.href.split("#")[0].split("?")[0];
    window.open(base + "?presenter#/" + (cur + 1), "deck-presenter-" + document.title, "width=1280,height=800");
  }
  function isOpen(o) { return o.classList.contains("is-open"); }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey && trapTab(e)) { e.preventDefault(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    var t = e.target;
    if (t && t.closest && t.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])")) return;
    var k = e.key, handled = true;
    if (e.shiftKey && (k === " " || /^Arrow/.test(k))) return;
    if (isOpen(overview) && !isOpen(help) && overviewKey(k)) { e.preventDefault(); return; }
    if ((k === " " || k === "Spacebar" || (k === "Enter" && !buffer)) && t && t.closest && t.closest("a, button, .deck-thumb")) return;
    if (/^[0-9]$/.test(k)) {
      buffer = (buffer + k).slice(-4);
      clearTimeout(bufferTimer);
      bufferTimer = setTimeout(function () { buffer = ""; }, 2500);
    } else if (k === "Enter" && buffer) { go(buffer); buffer = ""; toggle(overview, false); }
    else if (k === "Escape") { toggle(overview, false); toggle(help, false); toggle(black, false); }
    else if (k === "?") toggle(help);
    else if (isOpen(help)) handled = false;
    else if (k === "ArrowRight" || k === "ArrowDown" || k === " " || k === "Spacebar" || k === "PageDown") { toggle(black, false); next(); }
    else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp") { toggle(black, false); prev(); }
    else if (k === "Home") go(1);
    else if (k === "End") go(total);
    else if (k === "o" || k === "O") { toggle(help, false); toggle(overview); }
    else if (k === "b" || k === "B" || k === ".") toggle(black);
    else if (k === "f" || k === "F") fullscreen();
    else if (k === "p" || k === "P") { if (!presenter) openPresenter(); }
    else if (k === "r" || k === "R") resetTimer();
    else handled = false;
    if (handled) e.preventDefault();
  });
  document.addEventListener("click", function (e) {
    if (presenter || e.defaultPrevented || e.button !== 0) return;
    var t = e.target;
    if (t && t.closest && t.closest("a, button, input, textarea, select, label, [contenteditable], .deck-ui")) return;
    var sel = window.getSelection && window.getSelection();
    if (sel && String(sel).length) return;
    var x = e.clientX / window.innerWidth;
    if (x < 1 / 3) prev();
    else if (x > 2 / 3) next();
  });
  var touch = null;
  document.addEventListener("touchstart", function (e) {
    touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive: true });
  document.addEventListener("touchend", function (e) {
    if (!touch || presenter) return;
    var c = e.changedTouches[0], dx = c.clientX - touch.x, dy = c.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx < 0) next(); else prev(); }
  }, { passive: true });
  window.addEventListener("hashchange", function () {
    var n = fromHash();
    if (n == null) return;
    if (clamp(n - 1, 0, total - 1) !== cur) go(n);
    else syncHash(); // #/0 or #/99 on the slide it clamps to
  });
  window.addEventListener("resize", fit);

  // ---- start ----
  root.classList.add("deck-still");
  if (presenter) buildPresenter();
  [black, help, overview, live].forEach(function (o) { document.body.appendChild(o); });
  cur = clamp((fromHash() == null ? 1 : fromHash()) - 1, 0, total - 1);
  set(cur, 0, "init");
  fit();
  if (presenter) send({ type: "hello" });
  requestAnimationFrame(function () {
    fit();
    requestAnimationFrame(function () { root.classList.remove("deck-still"); });
  });
  var ready = function () { fit(); document.body.setAttribute("data-ready", "1"); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ready, ready);
  else ready();

  window.deck = {
    go: go,
    next: next,
    prev: prev,
    state: state,
    finalState: finalState,
    onchange: function (fn) {
      listeners.push(fn);
      return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
    },
  };
})();
