#!/usr/bin/env node
// Build a beat-cut photo montage from montage.json.
//   node scripts/build.mjs <montage.json> [--preview] [--format 16:9] [--out dir] [--brand x]
// --preview renders one still per shot as a contact sheet instead of the film.
// --format may repeat (or take a comma list); it replaces the formats in montage.json.
// After each film is rendered (not in --preview) the checks run: cuts on the beat, one shared line,
// readable words, text on the beat, what the page drew (dim, text colour, plate, the logo's version and plate,
// read back from the DOM) against the contrast decision and reading at its ratio, text inside the safe area, plus the shared lint. quality-report.md/.json are written in the out dir.
// Exit codes: 0 ok; 1 bad input or a refused request; 130 / 143 stopped by SIGINT / SIGTERM
// (Chrome, the encoder, the temp work dir and any half-written film are removed first);
// 3 a check failed (every format is still rendered and the reports written; warnings never change the code).
import { accessSync, constants, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { MontageError, readMontage } from "./spec.mjs";
import { BrandError, loadBrand, logoFor, withBrand } from "./brand.mjs";
import { BRAND_SUPPORT, fromBrand } from "./brand-map.mjs";
import { PALETTES } from "./palettes.mjs";
import { STYLES } from "./styles.mjs";
import { darkerOf, dimColour } from "./contrast.mjs";
import { prepare, render, toneMeter, logoMeter, formatTag, onSignals, paletteOf, FPS, PLATFORM } from "./render.mjs";
import { stageFor } from "./geometry.mjs";
import { checkFilm } from "./checks.mjs";
import { lint, exitCode } from "./sketo-lint/lint.mjs";

// No taste.allow: lint raised no taste note on a film with a flash run (checked on a 20 s, two-format film).

const USAGE = "usage: node scripts/build.mjs <montage.json> [--preview] [--format 16:9] [--out dir] [--brand x]";

function parseArgs(argv) {
  const a = { file: null, preview: false, formats: [], out: null, brand: null };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const val = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith("--")) throw new MontageError(`${k} needs a value. ${USAGE}`);
      return v;
    };
    if (k === "--preview") a.preview = true;
    else if (k === "--format") a.formats.push(...val().split(",").map((s) => s.trim()).filter(Boolean));
    else if (k === "--out") a.out = val();
    else if (k === "--brand") a.brand = val();
    else if (k === "-h" || k === "--help") { console.log(USAGE); process.exit(0); }
    else if (k.startsWith("-")) throw new MontageError(`Unknown option ${k}. ${USAGE}`);
    else if (!a.file) a.file = k;
    else throw new MontageError(`One montage.json at a time (got ${a.file} and ${k}). ${USAGE}`);
  }
  if (!a.file) throw new MontageError(USAGE);
  return a;
}

/** Add the film's own checks to the shared lint report, in both files. */
function appendMontageChecks(out, own, ownFiles) {
  const jsonFile = join(out, "quality-report.json");
  const j = JSON.parse(readFileSync(jsonFile, "utf8"));
  j.montageChecks = own;
  if (own.length) j.verdict = "fail";
  for (const o of j.outputs) if (ownFiles.has(o.file)) o.verdict = "fail";
  writeFileSync(jsonFile, JSON.stringify(j, null, 2) + "\n");
  const mdFile = join(out, "quality-report.md");
  const bad = j.outputs.filter((o) => o.verdict === "fail").length;
  const md = readFileSync(mdFile, "utf8").replace(/^Passed: \d+ · Needs a fix: \d+/m, `Passed: ${j.outputs.length - bad} · Needs a fix: ${bad}`);
  const lines = ["", "## Montage checks (cuts on the beat, the shared line, the words, text timing, text contrast, text safe area)"];
  if (own.length) for (const e of own) lines.push(`- ${e.where}: ${e.message} (${e.check})`);
  else lines.push("All passed.");
  writeFileSync(mdFile, md + lines.join("\n") + "\n");
}

const say = (list, label) => { for (const m of list) console.error(`${label}: ${m}`); };

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { spec, dir, raw } = readMontage(args.file);
  // The brand fills what montage.json leaves out (a palette, the font, the logo); what the user typed wins.
  let brand = null;
  const logoVariants = [];
  try {
    brand = await loadBrand({ spec: raw, specDir: dir, flag: args.brand, skill: { paper: PALETTES.chalk.ground, lightOnly: false } });
    if (brand && BRAND_SUPPORT !== "none") {
      const mapped = fromBrand(brand);
      const merged = withBrand(raw, mapped);
      for (const k of Object.keys(mapped)) spec[k] = merged[k]; // only the brand-filled keys; the rest stays as read
      if (brand.fonts?.display && !mapped.font) {
        const f = brand.fonts.display;
        console.error(`warning: the brand font ${f.family} is not used (${f.file ? "its licence is unknown or does not allow embedding" : "no font file is given"}); the words use ${STYLES[spec.style ?? "editorial"]?.display.family ?? "the style serif"}.`);
      }
      // The logo file is chosen for the ground it lands on.
      if (spec.logo === mapped.logo) {
        const dark = paletteOf(spec).dark;
        const pick = logoFor(brand, { onDark: dark });
        if (pick) spec.logo = pick.file;
        // the other version, tried when the end shot shows a picture under the logo that the first cannot read on
        const other = logoFor(brand, { onDark: !dark });
        if (other && other.file !== spec.logo) logoVariants.push(other.file);
      }
    }
  } catch (e) {
    if (e instanceof BrandError) throw new MontageError(e.message, e.code);
    throw e;
  }
  if (args.formats.length) spec.formats = args.formats; // the command line wins over everything
  const logoMinPx = brand?.logo?.minSize?.px ?? null;
  const out = resolve(args.out ?? join(dir, "out"));
  // A read-only montage folder (a mounted card, a shared drive) is an input problem, not a crash.
  try {
    mkdirSync(out, { recursive: true });
    accessSync(out, constants.W_OK);
  } catch (e) {
    if (["EACCES", "EPERM", "EROFS"].includes(e.code)) throw new MontageError(`Cannot write the films to ${out} (${e.code === "EROFS" ? "read-only file system" : "permission denied"}). Pass --out with a folder you can write to.`);
    throw e;
  }

  const work = mkdtempSync(join(tmpdir(), "bcpm-"));
  const cleanup = () => rmSync(work, { recursive: true, force: true });
  process.once("exit", cleanup);
  const offSignals = onSignals(cleanup); // before any Chrome starts, so chrome.mjs defers to it
  try {
    const ctx = await prepare(spec, dir, { work, formats: spec.formats, logoMinPx, logoVariants });
    say(ctx.warnings, "warning");
    if (ctx.errors.length) {
      say(ctx.errors, "error");
      return 1;
    }
    const shown = ctx.warnings.length;
    const { plan } = ctx;
    console.log(`plan: ${plan.shots.length} shots, ${(plan.totalFrames / FPS).toFixed(2)} s at ${ctx.beats.bpm.toFixed(1)} BPM (${ctx.audio.bed ? `${ctx.audio.bed} bed` : relative(dir, ctx.audio.file)}), style ${ctx.styleName}`);
    console.log(`sections: ${ctx.sections.map((s) => `${s.name} ${(s.startFrame / FPS).toFixed(1)}-${(s.endFrame / FPS).toFixed(1)} s ${s.layout}`).join(" · ")}`);

    const results = {};
    const tones = {}; // format -> one tone per text span
    const shotDims = {}; // format -> the dim over each shot's picture
    const placed = {}; // format -> where each text span sits
    const own = []; // [{ format, check, where, message }]
    const lintOutputs = [];
    for (const format of spec.formats) {
      const t0 = Date.now();
      const onFrame = (f, n) => {
        if (f === 0 || (f + 1) % Math.ceil(n / 4) === 0) console.log(`${format}: frame ${f + 1}/${n}`);
      };
      const r = await render(spec, dir, { format, out, preview: args.preview, prepared: ctx, onFrame });
      const tag = formatTag(format);
      writeFileSync(join(out, `cuts-${tag}.json`), JSON.stringify({ fps: FPS, totalFrames: r.totalFrames, cutFrames: r.cutFrames }, null, 2) + "\n");
      results[format] = { mp4: r.mp4 && relative(out, r.mp4), sheet: relative(out, r.contactSheet), sizes: r.sizes, logo: r.logo };
      tones[format] = r.logoTone ? [...r.tones, r.logoTone] : r.tones; // one per text, then the logo's (role "logo")
      shotDims[format] = r.shotDims;
      placed[format] = r.texts.map(({ face, size, lines, rect, glyph }) => ({ face, size, lines, rect, glyph }));
      if (r.mp4) {
        const logo = r.logoTone ? { tone: r.logoTone, url: r.logoUrl, colours: r.logoColours, ratioOf: logoMeter(ctx, format) } : null;
        const contrast = { pal: ctx.pal, layer: darkerOf(ctx.pal), dimFill: dimColour(ctx.pal), ratioOf: toneMeter(ctx, format), logo };
        const timing = { downbeats: ctx.beats.downbeats, beatsPerBar: ctx.beats.beatsPerBar ?? 4 };
        for (const e of await checkFilm({ r, stage: stageFor(format, spec.frame), groundHex: ctx.pal.ground, beats: ctx.beats.beats, format, timing, contrast })) own.push({ format, ...e });
        lintOutputs.push({
          file: relative(out, r.mp4), kind: "video", platform: PLATFORM[format],
          probes: r.probes.map(({ t, items, style, bg }) => ({ t, items, style, ...(bg ? { bg } : {}) })),
          finalHold: (plan.shots.at(-1).endFrame - plan.shots.at(-1).startFrame) / FPS,
        });
      }
      const secs = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(`${format}: ${r.mp4 ?? "(preview)"}  sheet ${r.contactSheet}  (${secs} s)`);
    }
    say(ctx.warnings.slice(shown), "warning");

    const resolved = {
      topic: spec.topic ?? null,
      formats: spec.formats,
      frame: spec.frame,
      palette: ctx.pal,
      font: ctx.font,
      length: ctx.length,
      audio: ctx.audio.bed ? { bed: ctx.audio.bed } : { song: relative(dir, ctx.audio.file), clip: ctx.audio.clip },
      sfx: ctx.sfx,
      beats: ctx.beats,
      plan: { totalFrames: plan.totalFrames, cutFrames: plan.cutFrames, shots: plan.shots },
      style: ctx.styleName,
      layouts: ctx.layouts,
      layoutNotes: ctx.layoutNotes,
      sections: ctx.sections,
      texts: ctx.texts.map((t, i) => ({ ...t, placed: Object.fromEntries(Object.entries(placed).map(([f, list]) => [f, list[i]])) })),
      tones,
      shotDims,
      sources: ctx.sources.map((s, i) => ({
        shot: i,
        kind: s.kind,
        ...(s.kind === "motif" ? { motif: s.id, seed: s.seed } : { file: relative(dir, s.file), focus: s.focus, zoom: s.zoom }),
        ...(s.kind === "frames" ? { in: s.in } : {}),
        edge: s.edge,
        repeat: s.repeat,
      })),
      outputs: results,
      warnings: ctx.warnings,
    };
    let failed = 0;
    if (!args.preview) {
      const facts = [...new Set([...(spec.words ?? []), spec.title, spec.endLine, spec.cta, spec.topic, ...ctx.texts.map((t) => t.text)].filter(Boolean))];
      const report = await lint({ outDir: out, brand, title: spec.topic ?? "Beat-cut photo montage", facts, outputs: lintOutputs });
      for (const o of report.outputs) for (const c of o.checks) if (c.status === "fail") { console.error(`check failed: ${c.message} (${c.id})`); failed++; }
      for (const e of own) { console.error(`check failed: ${e.where}: ${e.message} (${e.check})`); failed++; }
      appendMontageChecks(out, own, new Set(own.map((e) => results[e.format].mp4)));
      if (exitCode(report) || own.length) failed ||= 1;
      if (!failed) console.log(`checks: passed (${report.verdict}${report.taste.length ? `, ${report.taste.length} taste notes` : ""}); quality-report.md written`);
    }
    writeFileSync(join(out, "montage.resolved.json"), JSON.stringify(resolved, null, 2) + "\n");
    return failed ? 3 : 0;
  } finally {
    cleanup();
    offSignals();
  }
}

try {
  process.exitCode = await main();
} catch (e) {
  if (e instanceof MontageError) {
    for (const line of e.message.split("\n")) console.error(`error: ${line}`);
    process.exitCode = e.code;
  } else {
    console.error(e?.stack ?? String(e));
    process.exitCode = 1;
  }
}
