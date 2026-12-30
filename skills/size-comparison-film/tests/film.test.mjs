import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { findRenderer } from "../scripts/blend/render.mjs";
import { load } from "../scripts/load.mjs";
import { plan } from "../scripts/plan.mjs";
import { room } from "../scripts/room.mjs";
import { knock, MATERIALS, same, soundtrack } from "../scripts/sound.mjs";
import { readSpec } from "../scripts/spec.mjs";
import { LISTS } from "./lists.mjs";

const dir = mkdtempSync(join(tmpdir(), "size-film-")), FILM = new URL("../scripts/film.mjs", import.meta.url).pathname, THING = new URL("../scripts/thing.mjs", import.meta.url).pathname, run = (f, ...a) => { const r = spawnSync(process.execPath, [f, ...a], { encoding: "utf8", env: { ...process.env, XDG_CONFIG_HOME: dir } }); return { code: r.status, text: r.stdout + r.stderr }; }, put = (name, v) => { const f = join(dir, name); writeFileSync(f, typeof v === "string" ? v : JSON.stringify(v)); return f; };
after(() => rmSync(dir, { recursive: true, force: true })); const ff = !spawnSync("ffmpeg", ["-version"]).error, blender = !!findRenderer();

test("exit 1 for a wrong file, with every problem", () => { assert.equal(run(FILM).code, 1); assert.equal(run(FILM, join(dir, "none.json")).code, 1); let r = run(FILM, put("a.json", "{ things: ")); assert.equal(r.code, 1); assert.match(r.text, /not valid JSON/); r = run(FILM, put("b.json", { look: "wood", things: [{ name: "Cat", model: "kat" }, { name: "Dog" }] })); assert.equal(r.code, 1); assert.match(r.text, /3 problems|4 problems/); assert.doesNotMatch(r.text, /at .*\.mjs:/); r = run(FILM, put("c.json", { ...LISTS.three, title: "How 😀" })); assert.equal(r.code, 1); assert.match(r.text, /none of the skill's fonts/); });
test("--check says what the film will be: story, sizes with their sources, how each is drawn, how long it takes", () => { const r = run(FILM, put("d.json", LISTS.climb), "--check"); assert.equal(r.code, 0, r.text); for (const x of [/Story: Climb/, /Giraffe: 5\.5 m \(18 ft\), tall; from the set; test figure/, /The plan is clean/, /The cover is the picture at [\d.]+ s/, /Drawing it takes about/]) assert.match(r.text, x); });
test("exit 3 when the plan has a fault nobody should draw", () => { const r = run(FILM, put("e.json", { ...LISTS.fourteen, things: LISTS.fourteen.things.map((t) => ({ ...t, hold: 3 })) }), "--check"); assert.equal(r.code, 3, r.text); assert.match(r.text, /to put right/); });
test("exit 2 without Blender or FFmpeg, with the way to get them", () => { const r = spawnSync(process.execPath, [FILM, "--tools"], { encoding: "utf8", env: { HOME: dir, PATH: dir, TMPDIR: dir } }); assert.equal(r.status, 2); assert.match(r.stdout, /missing: FFmpeg/); });
test("a new model: exit 1 when it can't be read, 3 when something hangs in the air", () => { assert.equal(run(THING, put("t1.json", { name: "X", parts: [{ paint: "red" }] }), "--check").code, 1); const r = run(THING, put("t2.json", { name: "X", parts: [{ paint: "red", shapes: [{ kind: "ball", c: [0, 0, 0.2], r: 0.2 }] }, { paint: "blue", shapes: [{ kind: "ball", c: [0, 0, 1], r: 0.1 }] }] }), "--check"); assert.equal(r.code, 3); assert.match(r.text, /hangs in the air/); });
test("a brand.json paints the wall and is named in the report", () => { put("brand.json", { schema: "sketo.brand/1", name: "Tidal", colours: [{ name: "Blue", hex: "#1F4FD8" }, { name: "Sun", hex: "#F4B400" }] }); const r = run(FILM, put("f.json", LISTS.three), "--check", "--brand", join(dir, "brand.json")); assert.equal(r.code, 0, r.text); assert.match(r.text, /Brand: .*Tidal/); });

test("the sound: loud enough, never clipped, a knock for each material", { skip: !ff }, async () => { const q = readSpec(LISTS.row), { items } = await load(q), { type } = room(q.film), p = plan(q.film, items, type, null), f = join(dir, "s.wav"), h = soundtrack(f, p, { music: "felt", of: "wood" }); assert.ok(Math.abs(h.I + 16) < 1, `${h.I} LUFS`); assert.ok(h.peak < -1); for (const of of MATERIALS) { const out = [new Float32Array(48000), new Float32Array(48000)]; knock(out, () => 0.5, { t: 0.1, big: 0.5, of }); assert.ok(out[0].some((v) => Math.abs(v) > 0.01), of); }
  const m4 = join(dir, "s.mp4"), bad = join(dir, "bad.mp4"); spawnSync("ffmpeg", ["-v", "error", "-y", "-i", f, "-c:a", "aac", "-aac_coder", "fast", "-b:a", "320k", m4]); assert.ok(same(f, m4).margin > 12); spawnSync("ffmpeg", ["-v", "error", "-y", "-i", f, "-f", "lavfi", "-i", "sine=f=9000:d=0.02,volume=-6dB,adelay=2500", "-filter_complex", "[0][1]amix=inputs=2:normalize=0", "-c:a", "aac", "-aac_coder", "fast", "-b:a", "320k", bad]); const b = same(f, bad); assert.ok(b.margin < 10, `a foreign click is only ${b.margin} dB below`); assert.ok(Math.abs(b.at - 2.5) < 0.1, `${b.at}`); });
test("one still and a model's picture, drawn for real", { skip: !(ff && blender) }, () => { const r = run(FILM, put("g.json", { ...LISTS.three, format: "1:1" }), "--at", "2.0", "--out", join(dir, "out")); assert.equal(r.code, 0, r.text); const f = join(dir, "out", "still-2.00.jpg"); assert.ok(existsSync(f) && readFileSync(f).length > 40000); assert.ok(!existsSync(join(dir, "out", ".work", "stills"))); });
