// sketo-shared lint 1.1.2 sha256:7489c5bf4ef04fe36c5a25000015e8fd97b89b18b7a4a5ba236c57943e811faf: copied from skills/_shared; edit there and re-sync
// C11 file facts in plain Node: image pixel size from the header, MP4 "faststart" from the atom
// order, and the comparison against a platform profile. Video duration, fps and codec come from
// media.mjs (ffprobe) and are passed in.
import { closeSync, openSync, readSync, statSync } from "node:fs";
import { imageSize } from "./png.mjs";

/** Top-level MP4/MOV atoms in file order: [{ type, size, offset }]. */
export function mp4Atoms(path) {
  const fd = openSync(path, "r");
  const out = [];
  try {
    const size = statSync(path).size, head = Buffer.alloc(16);
    let pos = 0;
    while (pos + 8 <= size && out.length < 64) {
      readSync(fd, head, 0, 16, pos);
      let len = head.readUInt32BE(0);
      const type = head.toString("latin1", 4, 8);
      if (len === 1) len = Number(head.readBigUInt64BE(8));
      else if (len === 0) len = size - pos;
      if (len < 8) break;
      out.push({ type, size: len, offset: pos });
      pos += len;
    }
  } finally { closeSync(fd); }
  return out;
}
/** True when the moov atom comes before mdat, so playback can start before the whole file arrives. */
export function isFaststart(path) {
  const a = mp4Atoms(path).map((x) => x.type);
  const m = a.indexOf("moov"), d = a.indexOf("mdat");
  return m >= 0 && (d < 0 || m < d);
}

const ratioOf = (s) => { const [a, b] = String(s).split(":").map(Number); return a / b; };

/**
 * Compare file facts with the platform profile and the skill's own expectations.
 * facts: { kind, bytes, width, height, format?, duration?, fps?, codec?, faststart? }
 * expect: { width?, height?, fps?, duration?, maxBytes?, codec? } from the skill.
 */
export function checkFileFacts({ facts, profile, expect = {}, where }) {
  const out = [];
  const fail = (message, extra = {}) => out.push({ id: "C11", status: "fail", where, message: `${where}: ${message}`, ...extra });
  const spec = facts.kind === "video" ? profile?.video : profile?.image;
  if (expect.width && facts.width !== expect.width) fail(`is ${facts.width} px wide, expected ${expect.width}`, { value: facts.width, limit: expect.width, fix: "render at the expected size" });
  if (expect.height && facts.height !== expect.height) fail(`is ${facts.height} px high, expected ${expect.height}`, { value: facts.height, limit: expect.height, fix: "render at the expected size" });
  if (expect.fps && facts.fps && Math.abs(facts.fps - expect.fps) > 0.01) fail(`runs at ${facts.fps} fps, expected ${expect.fps}`, { value: facts.fps, limit: expect.fps });
  if (expect.duration && facts.duration && Math.abs(facts.duration - expect.duration) > 0.1) fail(`lasts ${facts.duration.toFixed(2)} s, expected ${expect.duration} s`, { value: facts.duration, limit: expect.duration });
  if (expect.codec && facts.codec && facts.codec !== expect.codec) fail(`is encoded as ${facts.codec}, expected ${expect.codec}`);
  const maxBytes = expect.maxBytes ?? spec?.maxBytes;
  if (maxBytes && facts.bytes > maxBytes) fail(`is ${(facts.bytes / 1048576).toFixed(1)} MB, over the ${(maxBytes / 1048576).toFixed(0)} MB limit${spec?.maxBytes === maxBytes ? ` for ${profile.label}` : ""}`, { value: facts.bytes, limit: maxBytes, fix: "lower the bitrate or the size" });
  if (spec) {
    if (spec.formats && facts.format && !spec.formats.includes(facts.format)) fail(`is ${facts.format.toUpperCase()}, which ${profile.label} doesn't take (${spec.formats.join(", ")})`);
    if (spec.minWidth && facts.width && facts.width < spec.minWidth) fail(`is ${facts.width} px wide, below ${profile.label}'s minimum of ${spec.minWidth} px`, { value: facts.width, limit: spec.minWidth });
    if (spec.ratios && facts.width && facts.height) {
      const r = facts.width / facts.height, tol = spec.ratioTolerance ?? 0.01;
      if (!spec.ratios.some((s) => Math.abs(r / ratioOf(s) - 1) <= tol)) fail(`has a ${r.toFixed(3)}:1 frame, which isn't one of ${profile.label}'s ratios (${spec.ratios.join(", ")})`, { value: +r.toFixed(3), fix: "render one of the platform's sizes" });
    }
    if (facts.kind === "video") {
      if (spec.codecs && facts.codec && !spec.codecs.includes(facts.codec)) fail(`is encoded as ${facts.codec}; ${profile.label} takes ${spec.codecs.join(", ")}`);
      if (spec.minDuration && facts.duration != null && facts.duration < spec.minDuration) fail(`lasts ${facts.duration.toFixed(1)} s, below ${profile.label}'s minimum of ${spec.minDuration} s`);
      if (spec.maxDuration && facts.duration != null && facts.duration > spec.maxDuration) fail(`lasts ${facts.duration.toFixed(0)} s, over ${profile.label}'s maximum of ${spec.maxDuration} s`);
      if (spec.maxFps && facts.fps && facts.fps > spec.maxFps) fail(`runs at ${facts.fps} fps; ${profile.label} needs under ${Math.ceil(spec.maxFps)} fps`, { value: facts.fps, limit: spec.maxFps, fix: "re-encode at 25 fps" });
    }
  }
  if (facts.kind === "video" && facts.container === "mp4" && facts.faststart === false && (spec?.faststart ?? true)) fail("is not faststart (the index sits at the end), so it can't start playing while it downloads", { fix: "encode with -movflags +faststart" });
  return out.length ? out : [{ id: "C11", status: "pass", where, value: `${facts.width}x${facts.height}${facts.fps ? ` ${facts.fps} fps` : ""}${facts.duration ? ` ${facts.duration.toFixed(1)} s` : ""}` }];
}

/** Facts of an image file, read from its header in Node (no ffmpeg needed). */
export function imageFacts(path) {
  const s = imageSize(path);
  return { kind: "image", bytes: statSync(path).size, width: s?.width ?? null, height: s?.height ?? null, format: s?.format ?? null };
}
