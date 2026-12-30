import test from "node:test";
import assert from "node:assert/strict";
import { ENDLINE, FORMATS, stageFor, WORD_FIT } from "../scripts/geometry.mjs";

test("16:9 arc matches the spec", () => {
  const s = stageFor("16:9", "arc");
  assert.ok(Math.abs(s.R - 2092.8) < 0.01);
  assert.equal(s.crestY, 648);
  assert.equal(s.edgeAt(960), 648);
  assert.ok(s.edgeAt(0) > 648);
  assert.equal(s.edgeAt(0), s.edgeAt(1920));
});

test("every format and shape keeps the baseline above the crest and inside safe", () => {
  for (const f of Object.keys(FORMATS)) {
    for (const shape of ["arc", "porthole", "horizon"]) {
      const s = stageFor(f, shape);
      const [W, H] = FORMATS[f];
      assert.equal(s.W, W);
      assert.equal(s.H, H);
      assert.equal(s.shape, shape);
      assert.ok(s.baselineY < s.crestY, `${f} ${shape}: baseline above crest`);
      assert.ok(s.baselineY <= s.safe.y1 && s.baselineY >= s.safe.y0, `${f} ${shape}: baseline in safe`);
      // the longest two-word phrase at 0.70 W must fit between safe.y0 and the crest
      assert.ok(s.baselineY - s.safe.y0 >= WORD_FIT.emPerW * W * WORD_FIT.lineHeight, `${f} ${shape}: words fit`);
      // the shot region stays inside the frame
      assert.ok(s.crestY < H && s.edgeAt(W / 2) !== undefined);
      assert.match(s.belowPath, /^M/);
    }
  }
});

test("porthole edgeAt is null outside the circle", () => {
  const s = stageFor("16:9", "porthole");
  assert.equal(s.edgeAt(s.cx - s.R - 1), null);
  assert.equal(s.edgeAt(s.cx + s.R + 1), null);
  assert.equal(s.edgeAt(s.cx), s.crestY);
  assert.ok(s.cy + s.R <= s.safe.y1 + 1e-6);
});

test("a porthole keeps room for the endLine above the phrase in every format", () => {
  for (const f of Object.keys(FORMATS)) {
    const s = stageFor(f, "porthole");
    const size = WORD_FIT.emPerW * s.W;
    // the endLine's baseline sits ENDLINE.rise sizes up; its ink reaches at most one eyebrow em above that
    assert.ok(s.baselineY - (ENDLINE.rise + ENDLINE.share) * size >= s.safe.y0, `${f}: endLine top ${(s.baselineY - (ENDLINE.rise + ENDLINE.share) * size).toFixed(1)} vs safe ${s.safe.y0}`);
    assert.ok(s.cy + s.R <= s.safe.y1 + 1e-6, `${f}: circle inside safe`);
  }
});

test("horizon is a straight line at 62% of the height", () => {
  const s = stageFor("16:9", "horizon");
  assert.equal(s.crestY, Math.round(0.62 * 1080));
  assert.equal(s.edgeAt(0), s.crestY);
  assert.equal(s.edgeAt(1920), s.crestY);
});

test("unknown format or shape throws", () => {
  assert.throws(() => stageFor("1:1", "arc"));
  assert.throws(() => stageFor("16:9", "star"));
});
