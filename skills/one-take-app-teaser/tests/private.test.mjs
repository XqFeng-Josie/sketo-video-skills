import { test } from "node:test";
import assert from "node:assert/strict";
import { findPrivate, settle } from "../scripts/private.mjs";
import { privateIn } from "../scripts/make.mjs";
const at = (...t) => t.map((s, i) => ({ t: s, x: 10, y: 20 * i, w: 100, h: 16 })), kinds = (...t) => findPrivate(at(...t)).map((f) => `${f.level} ${f.kind}`);

test("emails, keys, addresses inside a company, phones and cards must be dealt with", () => {
  assert.deepEqual(kinds("Sent to mara@larkfield.example"), ["must email"]);
  assert.deepEqual(kinds("sk-proj-abcdEFGH1234567890abcd"), ["must key or token"]); assert.deepEqual(kinds("AKIAIOSFODNN7EXAMPLE"), ["must key or token"]); assert.deepEqual(kinds("ghp_1234567890abcdefghijABCDEFGHIJ"), ["must key or token"]);
  for (const h of ["http://localhost:3000/orders", "grafana.prod.internal", "10.0.12.7", "192.168.1.20"]) assert.deepEqual(kinds(h), ["must internal address"], h);
  assert.deepEqual(kinds("4242 4242 4242 4242"), ["must card number"]); for (const p of ["+44 20 7946 0958", "(415) 555-0132", "138 0013 8000"]) assert.deepEqual(kinds(p), ["must phone number"], p);
  assert.deepEqual(kinds("https://x.example/cb?token=abcdef123456"), ["must address with a secret in it"]);
});
test("ordinary interface words and numbers are left alone", () => {
  assert.deepEqual(kinds("Best time to leave", "14:10", "Thu 13 May", "28 ft sloop, 1.7 m", "Recent Orders", "1,234,567", "2026-12-22", "v10.2.4", "Export route", "3 of 12", "16.4 nm", "Order 100248819"), []);
});
test("names are asked about, more surely when their initials are on screen", () => {
  assert.deepEqual(kinds("MQ", "Mara Quill"), ["ask a person's name"]); assert.deepEqual(kinds("Mara Quill"), ["ask maybe a person's name"]); assert.deepEqual(kinds("林", "林小满"), ["ask maybe a person's name"]);
});
test("allowing: one value, all names, everything", () => {
  const f = findPrivate(at("a@b.example", "Mara Quill")); assert.equal(settle(f, ["a@b.example"]).open.length, 1); assert.equal(settle(f, ["names"]).open[0].kind, "email"); assert.equal(settle(f, ["all"]).open.length, 0);
});
test("a key never appears whole in what we print", () => { assert.ok(!findPrivate(at("sk-proj-abcdEFGH1234567890abcd"))[0].value.includes("1234567890")); });
test("findings are reported per screen", () => { assert.equal(privateIn([{ id: "a", texts: at("a@b.example") }, { id: "b", texts: at("ok") }], [])[0].shot, "a"); });
