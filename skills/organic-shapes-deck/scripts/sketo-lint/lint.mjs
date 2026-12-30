// sketo-shared lint 1.1.2 sha256:2506d021e8d888eba500ef58be3ab10238a74ef31ce40d04092668c4b119e464: copied from skills/_shared; edit there and re-sync
// sketo-lint: one quality pass after a skill renders. It never renders and never launches a browser.
//
//   import { lint, exitCode } from "./sketo-lint/lint.mjs";
//   const r = await lint({
//     outDir, title: "Larkfield spring ads", brand: b, facts: spec.facts, year: spec.year,
//     outputs: [
//       { file: "post-4x5.png", kind: "image", platform: "instagram-feed", uses: ["ads"], probe: items, style },
//       { file: "film-9x16.mp4", kind: "video", platform: "tiktok", probes: [{ t: 3.2, items, bg? }], finalHold: 2.0 },
//     ],
//     minType: { headline: 0.072, label: 0.026 },
//     taste: { allow: [{ rule: "T4", why: "the closing dot's bounce is the story" }], defaultGround: "#F6F2EA" },
//   });
//   // r.verdict: "pass" | "warn" | "fail"; quality-report.md and quality-report.json are written in outDir
//   process.exitCode = exitCode(r);   // 3 when a hard check failed
//
// Hard checks C1-C12 fail the verdict; taste rules T1-T8 only warn. Node built-ins only; video and
// audio outputs load media.mjs, which runs ffmpeg/ffprobe from PATH.
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, resolve } from "node:path";
import { decodePng, isPng } from "./png.mjs";
import {
  checkBrand, checkCollisions, checkContrast, checkDates, checkFonts, checkFrozen, checkLoudness, checkMinType,
  checkNumbers, checkOverflow, checkSafeArea, platformProfile, stillRuns,
} from "./checks.mjs";
import { checkFileFacts, imageFacts, isFaststart } from "./filefacts.mjs";
import { tasteHits, TASTE_RULES } from "./taste.mjs";
import { buildReport, writeReports } from "./report.mjs";

export const LINT_VERSION = "1.0.0";
const HERE = new URL(".", import.meta.url);
const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);
const VIDEO_EXT = new Set([".mp4", ".m4v", ".mov", ".webm", ".mkv"]);
const AUDIO_EXT = new Set([".mp3", ".m4a", ".wav", ".aac", ".ogg", ".flac"]);
const SOCIAL = new Set(["social"]);
const LAYOUT_IDS = ["C1", "C2", "C3", "C4", "C5", "C8", "C9", "C10", "C12"];

/** The page-side probe's source, to send with the skill's own CDP Runtime.evaluate. */
export const probeSource = () => readFileSync(new URL("probe.js", HERE), "utf8");
/** Platform and print-margin profiles (platforms.json). */
export const loadPlatforms = () => JSON.parse(readFileSync(new URL("platforms.json", HERE), "utf8"));
/** The exit code for a lint result: 3 when a hard check failed, else 0. */
export const exitCode = (r) => (r.verdict === "fail" ? 3 : 0);

const kindOf = (o) => o.kind ?? (IMAGE_EXT.has(extname(o.file).toLowerCase()) ? "image" : VIDEO_EXT.has(extname(o.file).toLowerCase()) ? "video" : AUDIO_EXT.has(extname(o.file).toLowerCase()) ? "audio" : "image");
const probeItems = (p) => (Array.isArray(p) ? p : p?.items ?? []);

/** Keep every failure (deduplicated); otherwise one pass (with the worst measured value) or one skip per check. */
export function mergeChecks(list) {
  const out = [];
  const ids = [...new Set(list.map((c) => c.id))];
  for (const id of ids) {
    const mine = list.filter((c) => c.id === id);
    const fails = mine.filter((c) => c.status === "fail");
    if (fails.length) { const seen = new Set(); for (const f of fails) if (!seen.has(f.message)) { seen.add(f.message); out.push(f); } continue; }
    const passes = mine.filter((c) => c.status === "pass");
    if (passes.length) {
      const num = passes.filter((p) => p.value != null && !Number.isNaN(parseFloat(p.value)));
      const worst = id === "C1" || id === "C5" ? num.sort((a, b) => parseFloat(a.value) - parseFloat(b.value))[0] : null;
      const pick = worst ?? passes[0], noted = passes.find((p) => p.note); // a note (e.g. an unused bg) survives the merge
      out.push({ ...pick, ...(noted && !pick.note ? { note: noted.note } : {}) });
      continue;
    }
    out.push(mine[0]);
  }
  return out;
}

export async function lint(opts) {
  const { outDir, title, brand = null, facts, year = null, outputs = [], minType = {}, lineLimits, taste = {}, write = true, allowNumbers = [] } = opts;
  if (!outDir) throw new Error("lint: outDir is required");
  const platforms = opts.platforms ?? loadPlatforms();
  let media = opts.media ?? null, mediaOk = null;
  const needMedia = async () => {
    if (mediaOk === null) {
      try { media = media ?? (await import(new URL("media.mjs", HERE).href)); mediaOk = await media.hasFfmpeg(); } catch { mediaOk = false; }
    }
    return mediaOk;
  };
  const results = [], tasteAll = [];
  let firstOutput = true;

  for (const o of outputs) {
    const path = resolve(outDir, o.file), kind = kindOf(o), where = o.file;
    const profile = platformProfile(platforms, o.platform);
    const checks = [];
    const layout = (items, W, H, img, bg, scale, at) => {
      const w = at ?? where;
      if (!items.length) return LAYOUT_IDS.map((id) => ({ id, status: "skip", note: "no probe items were passed" }));
      const floor = kind === "video" || SOCIAL.has(profile.category) ? 0.026 : 0;
      return [
        ...checkContrast({ items, img, bgImg: bg?.img ?? null, bgNote: bg?.note ?? null, scale, W, H, where: w }),
        ...checkOverflow({ items, where: w, ...(lineLimits ? { lineLimits } : {}) }),
        ...checkCollisions({ items, where: w }),
        ...checkSafeArea({ items, W, H, profile, dpi: o.dpi, where: w }),
        ...checkMinType({ items, W, H, minType, floor, printDpi: profile.category === "print" ? o.dpi ?? null : null, where: w }),
        ...checkNumbers({ items, facts, brand, allow: allowNumbers, where: w }),
        ...checkDates({ items, year, where: w }),
        ...checkFonts({ items, where: w }),
        ...checkBrand({ items, brand, uses: o.uses ?? [], scale, where: w }),
      ];
    };
    let tasteImg = null, tasteItems = [], tasteStyle = o.style ?? (Array.isArray(o.probe) ? null : o.probe?.style) ?? null;

    // A still image (PNG, else through ffmpeg): an image output, or a text-free background (`bg`).
    const decode = async (p) => {
      const buf = readFileSync(p);
      if (isPng(buf)) { try { return decodePng(buf); } catch { /* interlaced: try ffmpeg */ } }
      return (await needMedia()) ? media.frameAt(p, null) : null;
    };
    // A text-free background (`bg`, relative to outDir): { img } or, when it is missing or cannot be decoded,
    // { img: null, note } so C1 measures by colour as without one and says why.
    const decodeBg = async (rel) => {
      if (!rel) return null;
      const p = resolve(outDir, rel);
      try {
        if (!existsSync(p)) throw new Error("no such file");
        const img = await decode(p);
        if (!img) throw new Error("it could not be decoded");
        return { img };
      } catch (e) {
        return { img: null, note: `the text-free background (bg) ${rel} could not be read (${String(e?.message ?? e).split("\n")[0]}), so it was not used; glyphs were left out by colour` };
      }
    };
    if (!existsSync(path)) {
      checks.push({ id: "C11", status: "fail", where, message: `${where}: the file is missing from ${outDir}`, fix: "render it again" });
    } else if (kind === "image") {
      const ff = imageFacts(path);
      let img = null;
      img = await decode(path);
      const bgImg = await decodeBg(o.bg);
      const scale = o.scale ?? (o.frame?.w && ff.width ? ff.width / o.frame.w : 1);
      const W = o.frame?.w ?? (ff.width ? ff.width / scale : null), H = o.frame?.h ?? (ff.height ? ff.height / scale : null);
      const items = probeItems(o.probe);
      checks.push(...layout(items, W, H, img, bgImg, scale));
      checks.push(...checkFileFacts({ facts: ff, profile, expect: o.expect, where }));
      tasteImg = img; tasteItems = items;
    } else {
      const ok = await needMedia();
      if (!ok) {
        for (const id of ["C6", "C7", "C11"]) checks.push({ id, status: "skip", note: "ffmpeg/ffprobe not found on PATH" });
      } else {
        const mf = await media.probeMedia(path);
        const ff = { ...mf, bytes: statSync(path).size, faststart: mf.container === "mp4" ? isFaststart(path) : null };
        if (kind === "video" && mf.kind === "video") {
          const scale = o.scale ?? (o.frame?.w ? mf.width / o.frame.w : 1);
          const W = o.frame?.w ?? mf.width / scale, H = o.frame?.h ?? mf.height / scale;
          for (const p of o.probes ?? []) {
            const items = probeItems(p);
            let img = null;
            try { img = await media.frameAt(path, p.t, { width: mf.width, height: mf.height }); } catch { img = null; }
            // p.bg: the same frame rendered without text (relative to outDir), which makes C1 exact as for images
            const bgImg = await decodeBg(p.bg);
            checks.push(...layout(items, W, H, img, bgImg, scale, `${where} at ${p.t} s`));
            tasteItems.push(...items);
            tasteImg = tasteImg ?? img;
            tasteStyle = tasteStyle ?? p.style ?? null;
          }
          if (!(o.probes ?? []).length) checks.push(...LAYOUT_IDS.map((id) => ({ id, status: "skip", note: "no probe items were passed" })));
          const thumbs = await media.grayThumbs(path);
          const runs = [...stillRuns(thumbs), ...(await media.freezeRuns(path))];
          checks.push(...checkFrozen({ runs: unionRuns(runs), duration: mf.duration, finalHold: o.finalHold ?? 0, where }));
        }
        if (mf.hasAudio) checks.push(...checkLoudness({ ...(await media.loudness(path)), where }));
        else checks.push({ id: "C7", status: "skip", note: "no audio track" });
        checks.push(...checkFileFacts({ facts: ff, profile, expect: o.expect, where }));
      }
    }
    results.push({ file: o.file, kind, platform: profile.unknown ? o.platform : profile.id, checks: mergeChecks(checks) });
    for (const h of tasteHits({ style: tasteStyle, items: tasteItems, img: tasteImg, motion: o.motion ?? taste.motion, bundledFonts: taste.bundledFonts ?? true, defaultGround: firstOutput ? taste.defaultGround : null })) tasteAll.push({ file: o.file, ...h });
    firstOutput = false;
  }

  // exemptions: a rule the skill allows, with its reason
  const allow = new Map((taste.allow ?? []).map((a) => [a.rule, a.why]));
  for (const rule of allow.keys()) if (!TASTE_RULES[rule]) throw new Error(`lint: taste.allow names an unknown rule "${rule}" (T1-T8)`);
  for (const [rule, why] of allow) if (!str(why)) throw new Error(`lint: taste.allow ${rule} needs a reason ("why")`);
  const exemptions = [...allow].map(([rule, why]) => ({ rule, why, hits: tasteAll.filter((t) => t.rule === rule) }));
  const tasteShown = tasteAll.filter((t) => !allow.has(t.rule));
  const report = buildReport({ title, brand, outputs: results, taste: tasteShown, exemptions });
  if (write) writeReports(outDir, report);
  return report;
}

const str = (v) => typeof v === "string" && v.trim().length > 0;
/** Merge overlapping [a, b] runs. */
export function unionRuns(runs) {
  const s = runs.filter((r) => r && r[0] != null).map(([a, b]) => [a, b ?? Infinity]).sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const r of s) { const last = out.at(-1); if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else out.push([...r]); }
  return out.map(([a, b]) => [a, b === Infinity ? null : b]);
}
