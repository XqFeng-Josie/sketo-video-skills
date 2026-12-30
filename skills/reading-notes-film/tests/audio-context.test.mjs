import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eventSound, foleyTrack, wavBytes, peak, SR } from "../scripts/foley.mjs";
import { makeVoice, minimaxTts } from "../scripts/voice.mjs";
import { findContext, foldText } from "../scripts/context.mjs";
import { validate } from "../scripts/spec.mjs";

const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

test("paper sounds: each event makes sound of the right length; a page turn is louder than a pencil", () => {
  const write = eventSound({ kind: "write", t0: 0, t1: 1 }), turn = eventSound({ kind: "turn", t0: 0, t1: 1.5 });
  assert.ok(Math.abs(write.length / SR - 1.08) < 0.01);
  assert.ok(rms(write) > 0.001 && rms(turn) > 0.001);
  for (const k of ["felt", "tick", "tab", "slide", "stamp"]) assert.ok(rms(eventSound({ kind: k, t0: 0, t1: 0.5 })) > 0.0005, k);
  const tr = foleyTrack([{ kind: "write", t0: 1, t1: 2 }, { kind: "turn", t0: 3, t1: 4.5 }], 6);
  assert.equal(tr.L.length, 6 * SR);
  assert.ok(peak(tr) > 0.01 && peak(tr) < 4);
  const wav = wavBytes(tr, 0.5 / peak(tr));
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.length, 44 + 6 * SR * 4);
});

const fakeFetch = (log, reply) => async (url, init) => { log.push({ url, body: init?.body ? JSON.parse(init.body) : null }); return reply(url); };
const ok = (body) => ({ ok: true, status: 200, json: async () => body, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer, text: async () => "" });

test("narration needs the user's consent and the right key; Chinese never goes to ElevenLabs", async () => {
  const dir = mkdtempSync(join(tmpdir(), "rnf-voice-"));
  try {
    const en = validate({ book: { title: "Walden", author: "Henry David Thoreau" }, passages: [{ text: "To be awake is to be alive." }], narration: {} }).spec;
    await assert.rejects(makeVoice({ spec: en, outDir: dir, env: {}, duration: () => 2, log: () => {} }), /Ask the user first/);
    en.narration.consent = true;
    await assert.rejects(makeVoice({ spec: en, outDir: dir, env: {}, duration: () => 2, log: () => {} }), /ELEVENLABS_API_KEY/);
    const log = [];
    const r = await makeVoice({ spec: en, outDir: dir, env: { ELEVENLABS_API_KEY: "k" }, fetch: fakeFetch(log, () => ok({})), duration: () => 2.4, log: () => {} });
    assert.equal(r.provider, "elevenlabs");
    assert.match(log[0].url, /api\.elevenlabs\.io/);
    assert.equal(log[0].body.text, "To be awake is to be alive.");
    assert.ok(existsSync(join(dir, "audio", "p1.mp3")));
    assert.equal(JSON.parse(readFileSync(join(dir, "audio", "voice.json"), "utf8")).clips[0].duration, 2.4);

    const zh = validate({ book: { title: "浮生六记", author: "沈复" }, passages: [{ text: "神游其中，怡然自得。" }], narration: { consent: true } }).spec;
    await assert.rejects(makeVoice({ spec: zh, outDir: dir, env: { ELEVENLABS_API_KEY: "k" }, duration: () => 2, log: () => {} }), /MINIMAX_API_KEY .* never read by an English voice/);
    const zlog = [];
    const zr = await makeVoice({ spec: zh, outDir: dir, env: { MINIMAX_API_KEY: "m" }, fetch: fakeFetch(zlog, () => ok({ base_resp: { status_code: 0 }, data: { audio: "fff3" } })), duration: () => 1.8, log: () => {} });
    assert.equal(zr.provider, "minimax");
    assert.ok(zlog.every((c) => /minimax/.test(c.url)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("MiniMax: a mainland key refused abroad (2049) is retried on the mainland host", async () => {
  const log = [];
  const audio = await minimaxTts({ text: "你好", key: "m", host: "", fetch: fakeFetch(log, (u) => ok(u.includes("minimaxi.com") ? { base_resp: { status_code: 0 }, data: { audio: "abcd" } } : { base_resp: { status_code: 2049 } })) });
  assert.equal(log.length, 2);
  assert.match(log[1].url, /api\.minimaxi\.com/);
  assert.deepEqual([...audio], [0xab, 0xcd]);
});

test("context: finds a passage across hard line breaks, curly quotes and _italics_, and keeps whole paragraphs", () => {
  const book = "CHAPTER II\n\nThe first paragraph sits here. It has two sentences.\n\nI went to the woods because I\nwished to live _deliberately_, to front only the\nessential facts of life. Then more text follows here.\n\nAnother paragraph.\n";
  const r = findContext(book, "I went to the woods because I wished to live deliberately, to front only the essential facts of life.", { before: 60, after: 30 });
  assert.equal(r.text, "I went to the woods because I wished to live deliberately, to front only the essential facts of life.");
  assert.match(r.context, /^The first paragraph sits here\./);
  assert.match(r.context, /_deliberately_/);
  assert.ok(r.context.includes("\n\n"));
  assert.equal(findContext(book, "Not in this book at all."), null);
  assert.equal(foldText("“Don’t”").out, "\"don't\"");
  const s = validate({ book: { title: "Walden", author: "Henry David Thoreau" }, passages: [{ text: r.text, context: r.context }] });
  assert.equal(s.spec.books[0].mode, "full");
});
