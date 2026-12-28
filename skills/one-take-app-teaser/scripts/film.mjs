// Draws the plan with WebGL in headless Chrome and hands the raw pictures to FFmpeg.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createReadStream, existsSync } from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { findChrome, launch, removeProfileSync } from "./chrome.mjs";
import { apply, inv, matrix, shotAt } from "./camera.mjs";
import { ToolError } from "./image.mjs";
import { MIME } from "./page.mjs";

const ASSETS = resolve(dirname(fileURLToPath(import.meta.url)), "..", "assets");
const ff = (args) => { const p = spawn("ffmpeg", ["-v", "error", "-y", ...args], { stdio: ["pipe", "inherit", "pipe"] }); p.stderr.on("data", (d) => { for (const l of String(d).split("\n")) if (l.trim() && !/Truncating packet/.test(l)) console.error(l); }); p.stdin.on("error", () => {}); const done = new Promise((r, j) => { p.on("error", () => j(new ToolError("ffmpeg was not found. Install FFmpeg (with ffprobe) and run this again."))); p.on("close", (q) => (q ? j(new Error(`ffmpeg stopped with code ${q}`)) : r())); }); done.catch(() => {}); return { p, done }; };

/** Opens the stage for a plan. Returns {words, still(f, file), film(file, wav), close()}. */
export async function openStage(made, shots, { profile, fontFile = null } = {}) {
  const { st, spec, look, band, end, stage: { W, H } } = made, files = new Map(), name = (f) => { const k = `/f/${files.size}`; for (const [u, g] of files) if (g === f) return u; files.set(k, f); return k; };
  let sink = null;
  const srv = createServer((q, r) => {
    if (q.method === "POST") { const b = []; q.on("data", (d) => b.push(d)); q.on("end", () => sink(Buffer.concat(b), () => r.writeHead(200).end())); return; }
    const u = decodeURIComponent(q.url.split("?")[0]), f = files.get(u) ?? resolve(ASSETS, "." + u); if ((!files.has(u) && !f.startsWith(ASSETS + sep)) || !existsSync(f)) return r.writeHead(404).end();
    r.writeHead(200, { "content-type": MIME[extname(f).toLowerCase()] ?? "application/octet-stream" }); createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const chrome = findChrome(); if (!chrome) { srv.close(); throw new ToolError("Google Chrome, Chromium or Edge was not found. Install one, or set CHROME_PATH."); }
  const c = await launch({ chrome, profile, width: 800, height: 600, scale: 1, url: `http://127.0.0.1:${srv.address().port}/stage.html`, extraArgs: ["--force-color-profile=srgb", "--disable-background-timer-throttling"] }), ev = (s) => c.session.evaluate(s), J = JSON.stringify;
  const close = () => { c.close(); srv.close(); removeProfileSync(c.proc, profile); };
  try {
    for (let i = 0; !(await ev("document.body?.dataset.ready==='1' && !!window.stage").catch(() => false)); i++) { if (i > 100) throw new Error("the browser could not start WebGL 2"); await new Promise((r) => setTimeout(r, 100)); }
    await ev(`stage.size(${W},${H})`);
    const last = st.shots.length - 1, lastF = st.N - 1, U = Math.min(W, H), Hv = st.H, cjk = /[⺀-￯]/.test(spec.name + (spec.line ?? "")), fonts = [`"${look.face.family}"`];
    if (fontFile) { await ev(`stage.font("Brand face", ${J(name(fontFile))}, {weight:"100 900"})`); fonts.unshift('"Brand face"'); }
    if (cjk) { const dir = join(ASSETS, "fonts", "sans-sc-700"), { readFileSync } = await import("node:fs"), need = new Set([...(spec.name + (spec.line ?? ""))].map((x) => x.codePointAt(0))); for (const ch of JSON.parse(readFileSync(join(dir, "manifest.json")))) if (ch.cps.some((x) => need.has(x))) await ev(`stage.font("Sans SC", ${J("fonts/sans-sc-700/" + ch.file)}, {unicodeRange:${J(ch.cps.filter((x) => x > 255).map((x) => "U+" + x.toString(16)).join(","))}})`); fonts.push('"Sans SC"'); }
    const face = { ...look.face, stack: `${fonts.join(", ")}, "PingFang SC", "Noto Sans CJK SC", sans-serif` }, bandH = end.bandH;
    const words = (await ev(`stage.words(${J({ w: W, h: bandH, U, name: spec.name, line: spec.line ?? null, face, ground: band.ground, ink: band.ink, wide: W > H })})`)).map((w) => ({ ...w, box: [w.box[0], w.box[1] + H - bandH, w.box[2], w.box[3] + H - bandH] }));
    // the words lie on the plane where the last camera position puts them, so the pull-back uncovers them
    let card = null; if (!end.always) { const m = inv(matrix(st, lastF, last)), a = apply(m, 0, H - bandH), b = apply(m, W, H); card = [a[0], a[1], b[0] - a[0], b[1] - a[1]]; }
    const loaded = new Set(), url = (k, f) => { const s = shots[k]; if (!s.clip) return name(s.file); const i = Math.max(0, Math.min(s.clip.count - 1, Math.floor((f / st.fps - st.shots[k].from) * s.clip.fps + 1e-6))); return name(join(s.clip.folder, String(i + 1).padStart(4, "0") + ".jpg")); };
    const draw = async (f) => {
      const k = shotAt(st, f), s = st.shots[k], u = url(k, f), keep = new Set([u, ...(k < last && !shots[k + 1].clip ? [name(shots[k + 1].file)] : [])]);
      for (const id of [...loaded]) if (!keep.has(id)) { await ev(`stage.drop(${J(id)})`); loaded.delete(id); }
      if (!loaded.has(u)) { await ev(`stage.load(${J(u)},${J(u)})`); loaded.add(u); }
      // the shutter is centred on the frame and never reaches across a cut
      const half = made.film.shutter / 2, lo = Math.max(f - half, s.from * st.fps - 0.5, 0), hi = Math.min(f + half, s.to * st.fps - 0.5, lastF), ma = matrix(st, lo, k), mi = inv(matrix(st, f, k)), mb = matrix(st, hi, k); let mv = 0;
      for (const [x, y] of [[0, 0], [W, 0], [W, Hv], [0, Hv], [W / 2, Hv / 2]]) { const p = apply(mi, x, y), a = apply(ma, ...p), b = apply(mb, ...p); mv = Math.max(mv, Math.hypot(a[0] - b[0], a[1] - b[1])); }
      const n = Math.max(8, Math.min(64, Math.ceil(mv / 0.6))), m = Array.from({ length: n }, (_, i) => inv(matrix(st, lo + ((hi - lo) * (i + 0.5)) / n, k)));
      const phone = W > H && shots[k].size[1] > shots[k].size[0] * 1.3;
      await ev(`stage.frame(${J({ shot: u, m, size: s.size, full: shots[k].size, radius: phone ? shots[k].size[0] * 0.09 : 0, ground: band.ground, card: end.always || k === last ? card ?? [0, 0, 1, 1] : null, bandTop: end.always ? H - bandH : 1e6 })})`);
    };
    const raw = ["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`];
    return {
      words, close,
      async still(f, file, scale = 1) { await draw(Math.min(lastF, f)); const { p, done } = ff([...raw, "-i", "-", "-vf", `vflip${scale === 1 ? "" : `,scale=${Math.round(W * scale)}:-2:flags=area`}`, "-frames:v", "1", ...(/jpg$/.test(file) ? ["-q:v", "2"] : []), file]); sink = (b, go) => { p.stdin.end(b); go(); }; await ev(`stage.send("/x")`); await done; },
      async film(file, wav, tick = () => {}) {
        const { p, done } = ff([...raw, "-r", String(st.fps), "-i", "-", ...(wav ? ["-i", wav] : []), "-map", "0:v", ...(wav ? ["-map", "1:a"] : []), "-map_metadata", "-1", "-vf", "vflip,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:v", "libx264", "-preset", "slow", "-crf", "15", "-threads", "4", "-flags:v", "+bitexact", ...(wav ? ["-c:a", "aac", "-b:a", "192k", "-flags:a", "+bitexact", "-shortest"] : []), "-fflags", "+bitexact", "-movflags", "+faststart", file]);
        sink = (b, go) => { if (p.stdin.write(b)) go(); else p.stdin.once("drain", go); };
        for (let f = 0; f < st.N - 1; f++) { await draw(f); await ev(`stage.send("/x")`); if (f % 60 === 0) tick(f / (st.N - 1)); }
        p.stdin.end(); await done;
      },
    };
  } catch (e) { close(); throw e; }
}
