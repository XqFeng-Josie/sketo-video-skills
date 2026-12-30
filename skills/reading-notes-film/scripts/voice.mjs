#!/usr/bin/env node
// Optional narration: a voice reads each passage while the mark is drawn.
//   node voice.mjs film.json [--out DIR] [--redo]
// English is read by ElevenLabs, Chinese only by MiniMax (native Mandarin voices; never an English voice
// reading Chinese). Both use the user's own key and bill their account, so film.json must say
// "narration": { "consent": true } once the user has agreed. Writes audio/p1.mp3 … and audio/voice.json.
// Contacts only api.elevenlabs.io, or api.minimax.io / api.minimaxi.com, with the user's key.
// Exit codes: 0 ok, 1 bad input (no consent, no key), 2 missing tool (ffprobe), 4 the service failed.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { validate } from "./spec.mjs";

export const ELEVEN_DEFAULT = "JBFqnCBsd6RMkjVDRZzb"; // George: a warm, unhurried British reader
export const MINIMAX_DEFAULT = "Chinese (Mandarin)_Gentleman";
const INTL = "https://api.minimax.io", CN = "https://api.minimaxi.com";

export async function elevenTts({ text, voice = ELEVEN_DEFAULT, key, fetch = globalThis.fetch }) {
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
    method: "POST", headers: { "xi-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ text, model_id: "eleven_multilingual_v2", voice_settings: { stability: 0.6, similarity_boost: 0.75, style: 0.15 } }),
  });
  if (!r.ok) throw Object.assign(new Error(`ElevenLabs returned ${r.status}: ${String(await r.text()).slice(0, 300)}`), { code: 4 });
  return Buffer.from(await r.arrayBuffer());
}

export async function minimaxTts({ text, voice = MINIMAX_DEFAULT, key, host = process.env.MINIMAX_API_HOST, speed = 0.92, fetch = globalThis.fetch }) {
  const body = { model: "speech-2.8-hd", text, stream: false, language_boost: "Chinese", output_format: "hex", voice_setting: { voice_id: voice, speed, vol: 1, pitch: 0 }, audio_setting: { sample_rate: 32000, bitrate: 128000, format: "mp3", channel: 1 } };
  const post = async (h) => { const r = await fetch(`${h}/v1/t2a_v2`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body) }); if (!r.ok) throw Object.assign(new Error(`MiniMax returned HTTP ${r.status}`), { code: 4 }); return r.json(); };
  let base = (host || INTL).replace(/\/+$/, "");
  let j = await post(base);
  // a mainland key is refused on the international host with 2049: try the mainland host
  if (j.base_resp?.status_code === 2049 && !host) { base = CN; j = await post(base); }
  const code = j.base_resp?.status_code ?? 0;
  if (code !== 0 || !j.data?.audio) throw Object.assign(new Error(`MiniMax returned ${code}: ${j.base_resp?.status_msg ?? "no audio"}`), { code: 4 });
  return Buffer.from(j.data.audio, "hex");
}

/** What each clip says: the passage itself, or the passage's own "say" line. */
export function lines(spec) {
  const ps = spec.books.flatMap((b) => b.passages);
  return ps.map((p, i) => ({ id: `p${i + 1}`, text: String(p.say ?? p.text).trim() }));
}

export async function makeVoice({ spec, outDir, env = { ELEVENLABS_API_KEY: process.env.ELEVENLABS_API_KEY, MINIMAX_API_KEY: process.env.MINIMAX_API_KEY }, fetch = globalThis.fetch, duration, redo = false, log = console.log }) {
  const n = spec.narration;
  if (!n) throw Object.assign(new Error("film.json has no \"narration\"; the film is silent or uses paper sounds and music"), { code: 1 });
  if (n.consent !== true) throw Object.assign(new Error("Narration uses the user's own ElevenLabs (English) or MiniMax (Chinese) account and costs a little. Ask the user first, then set \"narration\": { \"consent\": true }."), { code: 1 });
  const zh = spec.lang === "zh";
  const key = zh ? env.MINIMAX_API_KEY : env.ELEVENLABS_API_KEY;
  if (!key) throw Object.assign(new Error(zh ? "Chinese narration needs MINIMAX_API_KEY (native Mandarin voices). It is never read by an English voice. Without the key, render without narration." : "English narration needs ELEVENLABS_API_KEY. Without it, render without narration."), { code: 1 });
  mkdirSync(join(outDir, "audio"), { recursive: true });
  const clips = [];
  const old = existsSync(join(outDir, "audio", "voice.json")) ? JSON.parse(readFileSync(join(outDir, "audio", "voice.json"), "utf8")) : { clips: [] };
  let chars = 0;
  for (const l of lines(spec)) {
    const file = `audio/${l.id}.mp3`, path = join(outDir, file);
    const prev = old.clips.find((c) => c.id === l.id);
    if (!redo && prev && prev.text === l.text && existsSync(path)) { clips.push(prev); continue; }
    const audio = zh ? await minimaxTts({ text: l.text, voice: n.voice ?? MINIMAX_DEFAULT, key, fetch }) : await elevenTts({ text: l.text, voice: n.voice ?? ELEVEN_DEFAULT, key, fetch });
    writeFileSync(path, audio);
    chars += [...l.text].length;
    clips.push({ id: l.id, file, text: l.text, duration: duration(path) });
    log(`spoke ${l.id} (${clips.at(-1).duration.toFixed(1)} s)`);
  }
  const out = { provider: zh ? "minimax" : "elevenlabs", voice: n.voice ?? (zh ? MINIMAX_DEFAULT : ELEVEN_DEFAULT), clips };
  writeFileSync(join(outDir, "audio", "voice.json"), JSON.stringify(out, null, 1));
  return { ...out, chars };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const args = process.argv.slice(2);
  const file = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--out");
  const oi = args.indexOf("--out");
  if (!file || !existsSync(file)) { console.error("Usage: node voice.mjs film.json [--out DIR] [--redo]"); process.exit(1); }
  const { spec, problems } = validate(JSON.parse(readFileSync(file, "utf8")));
  if (problems.length) { console.error(`film.json needs fixing:\n- ${problems.join("\n- ")}`); process.exit(1); }
  if (spawnSync("ffprobe", ["-version"]).status !== 0) { console.error("FFmpeg (ffprobe) is needed."); process.exit(2); }
  const duration = (f) => Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8" }).stdout.trim());
  try {
    const r = await makeVoice({ spec, outDir: resolve(oi >= 0 ? args[oi + 1] : dirname(resolve(file))), duration, redo: args.includes("--redo") });
    console.log(`narration by ${r.provider === "minimax" ? "MiniMax" : "ElevenLabs"} (${r.voice}): ${r.clips.length} clips, ${r.chars} characters spoken now.`);
  } catch (e) { console.error(e.message); process.exit(e.code ?? 4); }
}
