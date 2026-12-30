// Deck runtime: stage scaling, navigation, steps, token morph, terminal typing, fit check.
// Inlined into deck.html by build.mjs. Reads window.__DECK (written by the build).
(() => {
  const D = window.__DECK;
  const Q = new URLSearchParams(location.search);
  const STILL = Q.has("still") || Q.has("fit");
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ANIM = !STILL && !RM;
  if (ANIM) document.documentElement.classList.add("anim");

  const stage = document.getElementById("stage");
  const ghosts = document.getElementById("ghosts");
  const counter = document.getElementById("counter");
  const slides = [...document.querySelectorAll(".slide")];
  const N = slides.length;
  const CFG = D.slides;
  const stepsOf = (n) => (CFG[n - 1].steps ? CFG[n - 1].steps.length : 1);
  let scale = 1;

  /* ---------- code states ---------- */
  function renderCode(slide, step) {
    const cfg = CFG[+slide.dataset.n - 1];
    const panel = slide.querySelector(".panel");
    const code = panel.querySelector(".code");
    const st = cfg.steps[step];
    if (code.dataset.cid !== st.state) {
      const tpl = document.getElementById(st.state);
      code.innerHTML = tpl.innerHTML;
      code.dataset.cid = st.state;
      panel.querySelector(".range").textContent = tpl.dataset.range || "";
      panel.querySelector(".file").textContent = tpl.dataset.label || "";
      code.classList.toggle("wrap", !!tpl.dataset.wrap);
      [...code.children].forEach((row, i) => row.style.setProperty("--i", i));
    }
    const f = new Set(st.focus || []);
    code.classList.toggle("focusing", f.size > 0);
    [...code.children].forEach((row, i) => row.classList.toggle("on", f.has(i + 1)));
    slide.querySelectorAll(".chip[data-from]").forEach((c) => c.classList.toggle("off", step + 1 < +c.dataset.from));
  }

  function setNote(slide, step, animate) {
    const note = slide.querySelector(".note");
    const cfg = CFG[+slide.dataset.n - 1];
    if (!note || !cfg.steps) return;
    const html = cfg.steps[step].note || "";
    const cur = note.querySelector("span:not(.out)");
    if (cur && cur.innerHTML === html) return;
    const s = document.createElement("span");
    s.innerHTML = html;
    if (!animate || !cur) { note.innerHTML = ""; note.appendChild(s); return; }
    s.className = "pre";
    note.appendChild(s);
    cur.classList.add("out");
    setTimeout(() => cur.remove(), 400);
    requestAnimationFrame(() => requestAnimationFrame(() => s.classList.remove("pre")));
  }

  /* ---------- token FLIP morph ---------- */
  function snap(slide) {
    const sr = stage.getBoundingClientRect();
    return [...slide.querySelectorAll(".code .t")].map((el) => {
      const r = el.getBoundingClientRect();
      return { el, t: el.textContent, c: el.dataset.c, cls: el.className, l: +el.closest(".ln").style.getPropertyValue("--i"),
        x: (r.left - sr.left) / scale, y: (r.top - sr.top) / scale, op: parseFloat(getComputedStyle(el.closest(".ln")).opacity) };
    });
  }
  function lcs(a, b, eq) {
    const n = a.length, m = b.length;
    if (n * m > 400000) return [];
    const d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = eq(a[i], b[j]) ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
    const pairs = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (eq(a[i], b[j])) { pairs.push([i, j]); i++; j++; }
      else if (d[i + 1][j] >= d[i][j + 1]) i++;
      else j++;
    }
    return pairs;
  }
  function groupLines(toks) {
    const g = new Map();
    toks.forEach((t) => { if (!g.has(t.l)) g.set(t.l, []); g.get(t.l).push(t); });
    return [...g.values()].map((ts) => ({ ts, key: ts.map((t) => t.t).join("\u0001") }));
  }
  function matchTokens(oldT, newT) {
    const A = groupLines(oldT), B = groupLines(newT), map = new Map();
    const lp = lcs(A, B, (x, y) => x.key === y.key);
    lp.forEach(([i, j]) => A[i].ts.forEach((t, k) => map.set(B[j].ts[k].el, t)));
    const bounds = [[-1, -1], ...lp, [A.length, B.length]];
    for (let k = 0; k < bounds.length - 1; k++) {
      const [a0, b0] = bounds[k], [a1, b1] = bounds[k + 1];
      const ga = A.slice(a0 + 1, a1).flatMap((x) => x.ts).filter((t) => t.c !== "p");
      const gb = B.slice(b0 + 1, b1).flatMap((x) => x.ts).filter((t) => t.c !== "p");
      if (!ga.length || !gb.length) continue;
      lcs(ga, gb, (x, y) => x.t === y.t).forEach(([i, j]) => map.set(gb[j].el, ga[i]));
    }
    return map;
  }
  function morph(oldT, toSlide) {
    const newT = snap(toSlide);
    const map = matchTokens(oldT, newT);
    const used = new Set(map.values());
    const cs = getComputedStyle(toSlide.querySelector(".code"));
    ghosts.style.fontSize = cs.fontSize;
    ghosts.style.lineHeight = cs.lineHeight;
    newT.forEach((n) => {
      const o = map.get(n.el);
      n.el.style.transition = "none";
      if (o) n.el.style.transform = `translate(${o.x - n.x}px,${o.y - n.y}px)`;
      else n.el.style.opacity = "0";
    });
    oldT.filter((o) => !used.has(o)).forEach((o) => {
      const g = document.createElement("span");
      g.className = o.cls;
      g.textContent = o.t;
      g.style.left = o.x + "px";
      g.style.top = o.y + "px";
      g.style.opacity = o.op;
      g.style.transition = "opacity 280ms ease, transform 380ms ease";
      ghosts.appendChild(g);
      requestAnimationFrame(() => requestAnimationFrame(() => { g.style.opacity = "0"; g.style.transform = "translateY(-6px)"; }));
      setTimeout(() => g.remove(), 520);
    });
    void toSlide.offsetWidth;
    requestAnimationFrame(() => {
      newT.forEach((n) => {
        if (map.get(n.el)) { n.el.style.transition = "transform 780ms cubic-bezier(.66,0,.24,1)"; n.el.style.transform = ""; }
        else { n.el.style.transition = "opacity 420ms ease 430ms"; n.el.style.opacity = ""; }
      });
    });
    const code = toSlide.querySelector(".code");
    code.classList.remove("fresh");
    void code.offsetWidth;
    code.classList.add("fresh");
  }

  /* ---------- terminal ---------- */
  const timers = [];
  const termHtml = (rows, prompt) => rows.map((r) => (r.k === "cmd" ? `<span class="pr">${prompt}</span> ` + r.h : r.h)).join("\n");
  function termRun(slide) {
    const cfg = CFG[+slide.dataset.n - 1];
    const pre = slide.querySelector(".term pre");
    timers.splice(0).forEach(clearTimeout);
    if (!ANIM) { pre.innerHTML = termHtml(cfg.term, cfg.prompt); return; }
    const pr = `<span class="pr">${cfg.prompt}</span> `;
    let done = "", t = 450;
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    cfg.term.forEach((r) => {
      if (r.k === "cmd") {
        const txt = r.raw;
        const step = Math.max(1, Math.ceil(txt.length / 70));
        for (let c = 0; c <= txt.length; c += step) {
          const part = txt.slice(0, c).replace(/[&<>]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[x]);
          const base = done;
          at(t, () => (pre.innerHTML = base + pr + part + '<span class="caret"></span>'));
          t += 24;
        }
        done += pr + r.h + "\n";
        t += 360;
        const d = done;
        at(t, () => (pre.innerHTML = d));
        t += 240;
      } else {
        done += r.h + "\n";
        const d = done;
        at(t, () => (pre.innerHTML = d));
        t += r.k === "gap" ? 260 : 200;
      }
    });
    const d = done;
    at(t, () => (pre.innerHTML = d + pr + '<span class="caret"></span>'));
  }

  /* ---------- navigation ---------- */
  let cur = -1, step = 0;
  slides.forEach((s, i) => (s.dataset.n = i + 1));
  const isCode = (n) => CFG[n - 1] && CFG[n - 1].layout === "code";

  function enter(slide, n, st, morphing) {
    if (isCode(n)) { renderCode(slide, st); setNote(slide, st, false); }
    slide.classList.toggle("morphing", !!morphing);
    slide.classList.remove("in");
    void slide.offsetWidth;
    slide.classList.add("in");
    const code = slide.querySelector(".code");
    if (code) code.classList.toggle("lines-in", !morphing);
    if (CFG[n - 1].layout === "terminal") termRun(slide);
  }

  function go(n, st) {
    n = Math.max(1, Math.min(N, n));
    st = Math.max(0, Math.min(stepsOf(n) - 1, st));
    const slide = slides[n - 1];
    if (n - 1 === cur) {
      if (st === step) return;
      const changed = isCode(n) && CFG[n - 1].steps[step].state !== CFG[n - 1].steps[st].state;
      const code = slide.querySelector(".code");
      if (code) code.classList.remove("lines-in");
      if (changed && ANIM) { const oldT = snap(slide); step = st; renderCode(slide, st); morph(oldT, slide); }
      else { step = st; if (isCode(n)) renderCode(slide, st); }
      setNote(slide, st, ANIM);
      updateUI();
      return;
    }
    const old = slides[cur];
    const lo = Math.min(cur + 1, n), hi = Math.max(cur + 1, n);
    const doMorph = ANIM && old && hi - lo === 1 && isCode(lo) && isCode(hi) && CFG[hi - 1].morph;
    const oldT = doMorph ? snap(old) : null;
    if (old) {
      old.classList.toggle("instant", !ANIM);
      old.classList.remove("active", "in");
      if (doMorph) {
        const oc = old.querySelector(".code");
        oc.style.visibility = "hidden";
        setTimeout(() => (oc.style.visibility = ""), 500);
      }
    }
    cur = n - 1;
    step = st;
    slide.classList.toggle("instant", !ANIM || !!doMorph);
    enter(slide, n, st, doMorph);
    slide.classList.add("active");
    if (doMorph) morph(oldT, slide);
    if (CFG[n - 1].layout !== "terminal") timers.splice(0).forEach(clearTimeout);
    updateUI();
  }
  function updateUI() {
    const total = stepsOf(cur + 1);
    counter.innerHTML = `<b>${String(cur + 1).padStart(2, "0")}</b> / ${String(N).padStart(2, "0")}` +
      (total > 1 ? `<span class="dots">${"•".repeat(step + 1)}<span>${"•".repeat(total - step - 1)}</span></span>` : "");
    const h = "#" + (cur + 1);
    if (location.hash !== h) history.replaceState(null, "", location.pathname + location.search + h);
  }
  const next = () => { const n = cur + 1; if (step < stepsOf(n) - 1) go(n, step + 1); else if (n < N) go(n + 1, 0); };
  const prev = () => { const n = cur + 1; if (step > 0) go(n, step - 1); else if (n > 1) go(n - 1, stepsOf(n - 1) - 1); };

  addEventListener("keydown", (e) => {
    if (["ArrowRight", "ArrowDown", " ", "PageDown", "Enter"].includes(e.key)) { e.preventDefault(); next(); }
    else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) { e.preventDefault(); prev(); }
    else if (e.key === "Home") go(1, 0);
    else if (e.key === "End") go(N, stepsOf(N) - 1);
  });
  stage.addEventListener("click", (e) => (e.clientX < innerWidth * 0.25 ? prev : next)());
  let tx = null;
  document.addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; }, { passive: true });
  document.addEventListener("touchend", (e) => { if (tx === null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 40) (dx < 0 ? next : prev)(); tx = null; });
  addEventListener("hashchange", () => { const n = parseInt(location.hash.slice(1)) || 1; if (n !== cur + 1) go(n, STILL ? stepsOf(n) - 1 : 0); });

  function fit() {
    scale = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = `translate(${(innerWidth - 1920 * scale) / 2}px,${(innerHeight - 1080 * scale) / 2}px) scale(${scale})`;
  }
  addEventListener("resize", fit);
  fit();

  /* ---------- fit check: shrink to fit, report what still doesn't ---------- */
  const over = [];
  const fitsBox = (el) => el.scrollWidth <= el.clientWidth + 2 && el.scrollHeight <= el.clientHeight + 2;
  function shrink(el, test, what, n) {
    let size = +el.dataset.max;
    const min = +el.dataset.min;
    el.style.fontSize = size + "px";
    while (!test() && size > min) { size -= 2; el.style.fontSize = size + "px"; }
    if (!test()) over.push(`slide ${n}: ${what}`);
    return size;
  }
  function fitAll() {
    slides.forEach((sl, i) => {
      const n = i + 1, cfg = CFG[i];
      sl.style.visibility = "visible";
      for (const el of sl.querySelectorAll("[data-fit]")) {
        const box = el.closest("[data-box]");
        shrink(el, () => el.scrollWidth <= el.clientWidth + 1 && (!box || box.scrollWidth <= box.clientWidth + 1) && (!box || [...box.children].reduce((h, c) => h + c.offsetHeight + parseFloat(getComputedStyle(c).marginTop), 0) <= box.clientHeight + 1), el.dataset.fit, n);
      }
      const note = sl.querySelector(".note[data-max]");
      if (note) {
        const list = cfg.steps ? cfg.steps.map((s) => s.note || "") : [note.querySelector("span") ? note.querySelector("span").innerHTML : ""];
        const fits = (h) => { note.innerHTML = `<span>${h}</span>`; return note.firstChild.scrollWidth <= note.clientWidth + 1; };
        let size = +note.dataset.max;
        const min = +note.dataset.min;
        note.style.fontSize = size + "px";
        while (!list.every(fits) && size > min) { size -= 2; note.style.fontSize = size + "px"; }
        list.forEach((h, k) => { if (!fits(h)) over.push(`slide ${n}: note${cfg.steps && list.length > 1 ? " of step " + (k + 1) : ""} (shorten it to one line)`); });
        note.innerHTML = cfg.steps || !list[0] ? "" : `<span>${list[0]}</span>`;
      }
      const pre = sl.querySelector(".term pre");
      if (pre) {
        pre.innerHTML = termHtml(cfg.term, cfg.prompt);
        // Prefer a size at which no row wraps (down to 19 px); below that, wrapping is fine.
        const tall = () => pre.scrollHeight <= pre.parentNode.clientHeight - 56 + 1;
        const nowrap = () => { pre.style.whiteSpace = "pre"; const ok = pre.scrollWidth <= pre.clientWidth + 1; pre.style.whiteSpace = ""; return ok; };
        let size = +pre.dataset.max;
        pre.style.fontSize = size + "px";
        while (!(tall() && nowrap()) && size > 19) { size -= 1; pre.style.fontSize = size + "px"; }
        while (!tall() && size > +pre.dataset.min) { size -= 1; pre.style.fontSize = size + "px"; }
        if (!tall()) over.push(`slide ${n}: terminal session (fewer or shorter rows)`);
      }
      for (const el of sl.querySelectorAll("[data-check]")) if (!fitsBox(el)) over.push(`slide ${n}: ${el.dataset.check}`);
      sl.style.visibility = "";
    });
    // Code: one size per morph chain, so tokens keep their size while they glide.
    const chains = [];
    CFG.forEach((c, i) => {
      if (c.layout !== "code") return;
      if (c.morph && chains.length && chains.at(-1).at(-1) === i - 1) chains.at(-1).push(i);
      else chains.push([i]);
    });
    for (const chain of chains) {
      let size = 24, ok = false, bad = "";
      for (; size >= 18; size -= 1) {
        bad = "";
        for (const i of chain) {
          const sl = slides[i];
          sl.style.visibility = "visible";
          const panel = sl.querySelector(".panel");
          panel.style.setProperty("--code", size + "px");
          panel.style.setProperty("--lh", Math.round(size * 1.66) + "px");
          const area = panel.querySelector(".codearea");
          CFG[i].steps.forEach((s, k) => {
            renderCode(sl, k);
            const code = panel.querySelector(".code");
            if (!bad && code.scrollWidth > area.clientWidth + 1) bad = `slide ${i + 1}: a code line is too long (step ${k + 1}; pick shorter lines or split the excerpt)`;
            const pad = parseFloat(getComputedStyle(area).paddingTop) + parseFloat(getComputedStyle(area).paddingBottom);
            if (!bad && code.scrollHeight > area.clientHeight - pad + 1) bad = `slide ${i + 1}: too many code lines (step ${k + 1})`;
          });
          sl.style.visibility = "";
        }
        if (!bad) { ok = true; break; }
      }
      if (!ok) over.push(bad);
    }
    document.body.dataset.overflow = over.join("|");
    document.body.dataset.ready = "1";
  }

  addEventListener("beforeprint", () => {
    slides.forEach((s, i) => {
      const n = i + 1;
      if (isCode(n)) { renderCode(s, stepsOf(n) - 1); setNote(s, stepsOf(n) - 1, false); }
      if (CFG[i].layout === "terminal") s.querySelector(".term pre").innerHTML = termHtml(CFG[i].term, CFG[i].prompt);
    });
  });

  const start = () => {
    fitAll();
    slides.forEach((s, i) => {
      const n = i + 1;
      if (isCode(n)) { const st = STILL ? stepsOf(n) - 1 : 0; renderCode(s, st); setNote(s, st, false); }
      if (CFG[i].layout === "terminal") s.querySelector(".term pre").innerHTML = termHtml(CFG[i].term, CFG[i].prompt);
    });
    const n = Math.max(1, Math.min(N, parseInt(location.hash.slice(1)) || 1));
    go(n, STILL ? stepsOf(n) - 1 : 0);
  };
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(start);
})();
