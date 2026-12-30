import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check } from "../scripts/spec.mjs";
import { contrast, LOOKS, resolveLook } from "../scripts/looks.mjs";
import { plan, clipTime } from "../scripts/plan.mjs";

const dir = mkdtempSync(join(tmpdir(), "fly-spec-")); for (const f of ["a.jpg", "b.jpg", "c.mp4", "d.png"]) writeFileSync(join(dir, f), "x");
const probe = (f) => (/mp4$/.test(f) ? { w: 1920, h: 1080, seconds: 12, fps: 25, sound: true } : { w: 3000, h: 2000, seconds: 0 });
const go = (o) => check({ name: "Trip", ...o }, dir, probe), at = (x = 0.5, y = 0.5) => ({ at: [x, y] });
const three = [{ file: "a.jpg", out: at() }, { file: "c.mp4", from: 1, to: 4, out: { ellipse: [0.5, 0.5, 0.1, 0.2] } }, { file: "b.jpg" }];

test("a plain list of shots is enough", () => { const { errors, S } = go({ shots: three }); assert.deepEqual(errors, []); assert.equal(S.format, "16:9"); assert.equal(S.shots.length, 3); assert.equal(S.shots[1].kind, "clip"); assert.equal(S.slug, "trip"); });
test("every problem is listed at once, in plain words", () => {
  const { errors } = go({ format: "2:1", look: "nope", shots: [{ file: "zz.jpg", out: at() }, { file: "a.jpg", out: { at: [2, 0.5] } }, { file: "b.jpg", colour: 1 }, { file: "a.jpg" }] }); const all = errors.join("\n");
  for (const w of [/format/, /look "nope"/, /zz\.jpg/, /between 0 and 1/, /"colour"/, /shots\[2\].*opening/]) assert.match(all, w);
});
test("a word with a closed letter is its own opening", () => {
  const { errors, S } = go({ shots: [{ file: "a.jpg", word: "Lisbon" }, { file: "b.jpg", word: "Porto", out: { letter: "o", nth: 2 } }, { file: "d.png" }] }); assert.deepEqual(errors, []); assert.deepEqual(S.shots[0].out, { letter: "o", nth: 1 }); assert.equal(S.shots[1].out.nth, 2);
  assert.match(go({ shots: [{ file: "a.jpg", word: "Kit" }, { file: "b.jpg" }] }).errors.join(), /no closed letter/); assert.match(go({ shots: [{ file: "a.jpg", word: "Porto", out: { letter: "a" } }, { file: "b.jpg" }] }).errors.join(), /no "a" in/);
});
test("backing out: the opening is in the next picture", () => { const { errors, S } = go({ shots: [{ file: "a.jpg" }, { file: "b.jpg", in: { box: [0.4, 0.4, 0.6, 0.6] } }] }); assert.deepEqual(errors, []); assert.equal(plan(S, 14).moves[0].kind, "back"); });
test("a loop needs a way out of the last shot", () => { assert.match(go({ loop: true, shots: three }).errors.join(), /last shot/); assert.deepEqual(go({ loop: true, shots: [...three.slice(0, 2), { file: "b.jpg", out: at() }] }).errors, []); });
test("a clip can't be asked for seconds it doesn't have", () => { assert.match(go({ shots: [{ file: "c.mp4", from: 3, to: 20, out: at() }, { file: "a.jpg" }] }).errors.join(), /12(\.0)? s long/); });

test("landings fall on whole beats and the flight ends on them", () => {
  const P = plan(go({ shots: three }).S, 14); assert.deepEqual(P.shots.map((s) => s.land), [0, P.shots[0].beats, P.shots[0].beats + P.shots[1].beats]); for (const m of P.moves) { assert.ok(Number.isInteger(m.land)); assert.ok(m.from < m.land && m.land - m.from <= 2); } assert.equal(P.beats, P.shots.reduce((n, s) => n + s.beats, 0));
});
test("a clip plays at about its own speed when no beats are given", () => { const { S } = go({ shots: three }), P = plan(S, 14), f = clipTime(P, 1, (b) => (b * 14) / 30); assert.ok(f.speed > 0.8 && f.speed < 1.25, `${f.speed}`); });
test("a clip shows its `from` when it is first seen and its `to` when the camera leaves", () => {
  const { S } = go({ shots: three }), P = plan(S, 14), t = (b) => (b * 14) / 30, f = clipTime(P, 1, t), a = P.moves[0], z = P.moves[1]; assert.ok(Math.abs(f(t(a.from)) - 1) < 1e-9); assert.ok(Math.abs(f(t(z.land)) - 4) < 1e-9); assert.ok(f(t(z.from)) < 4 && f(t(z.from)) > 3);
});
test("a loop ends exactly where it began", () => {
  const { S } = go({ loop: true, shots: [{ file: "c.mp4", from: 1, to: 4, out: at() }, { file: "b.jpg", out: at() }] }), P = plan(S, 14), t = (b) => (b * 14) / 30, f = clipTime(P, 0, t); assert.equal(P.moves.length, 2); assert.equal(P.moves[1].to, 0); assert.equal(P.moves[1].land, P.beats); assert.ok(Math.abs(f(0) - f.seen(t(P.beats))) < 1e-9);
});
test("every look that ships passes its own check", () => { for (const k of Object.keys(LOOKS)) { const { look, errors } = resolveLook(k); assert.deepEqual(errors, [], k); assert.ok(contrast(look.paper, look.ink) > 10, k); } });

test("name tabs can be made larger, within reason", () => {
  assert.equal(resolveLook("plain").look.label.size, 1); const { look, errors } = resolveLook({ base: "plain", labelSize: 1.5 }); assert.deepEqual(errors, []); assert.equal(look.label.size, 1.5);
  assert.match(resolveLook({ labelSize: 9 }).errors.join(), /labelSize/); assert.match(resolveLook({ labelSize: "big" }).errors.join(), /labelSize/);
});
