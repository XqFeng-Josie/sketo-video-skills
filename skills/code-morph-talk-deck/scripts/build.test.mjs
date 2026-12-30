import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BUILD = join(dirname(fileURLToPath(import.meta.url)), "build.mjs");
// A deck that uses every layout, steps, an aside with every chip tone, a morph and a diagram.
const FIXTURE = {
 "title": "Calm retries",
 "footer": "Maya Chen · PyCon 2026",
 "slides": [
  {
   "layout": "title",
   "kicker": "PyCon 2026",
   "title": "Retries that don't make it worse.",
   "stroke": "worse.",
   "subtitle": "A walk through one `backoff` function.",
   "command": "calm-retries --help",
   "meta": [
    "Maya Chen",
    "pycon 2026"
   ]
  },
  {
   "layout": "terminal",
   "kicker": "The symptom",
   "title": "Every client retried at once.",
   "note": "Real log, *hashes shortened*.",
   "session": [
    {
     "cmd": "pytest -q"
    },
    {
     "out": "3 passed",
     "tone": "ok"
    },
    {
     "out": "1 failed",
     "tone": "err"
    },
    {
     "out": "slow",
     "tone": "warn"
    },
    {
     "out": "dim line",
     "tone": "dim"
    },
    {
     "comment": "# hashes shortened"
    }
   ],
   "side": {
    "title": "What we saw",
    "items": [
     "A spike every second",
     "Retries in lockstep"
    ]
   }
  },
  {
   "layout": "diagram",
   "kicker": "Shape",
   "title": "One call, three outcomes.",
   "lanes": [
    {
     "label": "Client",
     "nodes": [
      {
       "title": "Call",
       "detail": [
        "call()"
       ]
      },
      {
       "title": "Retry",
       "detail": [
        "sleep(jitter)"
       ],
       "accent": true,
       "fail": [
        "tries exhausted"
       ]
      }
     ]
    },
    {
     "label": "Server",
     "emphasis": true,
     "note": "may be overloaded",
     "nodes": [
      {
       "title": "Handle",
       "detail": [
        "200 OK"
       ]
      }
     ]
    }
   ]
  },
  {
   "layout": "code",
   "kicker": "backoff.py",
   "title": "Every retry waits longer than the last.",
   "source": {
    "file": "src/backoff.py",
    "lines": "9-20"
   },
   "steps": [
    {
     "focus": "11-13",
     "note": "The delay *doubles* each attempt."
    },
    {
     "focus": "18-19",
     "note": "Jitter spreads clients apart."
    }
   ],
   "aside": {
    "label": "Test line",
    "sample": "wait ==0.4s== then ==0.8s==",
    "chips": [
     {
      "tag": "WARN",
      "text": "lockstep",
      "tone": "warn"
     },
     {
      "tag": "OK",
      "text": "jittered",
      "tone": "ok",
      "from": 2
     },
     {
      "tag": "ACC",
      "text": "accent chip",
      "tone": "accent"
     }
    ],
    "foot": "Full jitter beats equal jitter."
   }
  },
  {
   "layout": "code",
   "morph": true,
   "kicker": "backoff.py",
   "title": "And it gives up on purpose.",
   "source": {
    "file": "src/backoff.py",
    "lines": "14-20"
   },
   "focus": "16-17",
   "note": "After five tries the error goes to the caller."
  },
  {
   "layout": "points",
   "kicker": "Takeaways",
   "title": "Three habits.",
   "items": [
    {
     "title": "Cap the delay",
     "body": "Never wait forever."
    },
    {
     "title": "Add jitter",
     "body": "Spread clients apart with `random`."
    }
   ]
  },
  {
   "layout": "statement",
   "kicker": "In short",
   "text": "Back off, *then* back off more.",
   "note": "It costs nothing."
  },
  {
   "layout": "closing",
   "title": "Thank you.",
   "subtitle": "Back off. Then back off more.",
   "command": "calm-retries --help",
   "links": [
    "github.com/maya/calm-retries"
   ]
  }
 ]
};
const SOURCE = "import random\nimport time\n\n\nclass GiveUp(Exception):\n    \"\"\"Raised when every retry has failed.\"\"\"\n\n\ndef backoff(call, tries=5, base=0.2, cap=8.0):\n    # Retry `call` with exponential backoff and full jitter.\n    attempt = 0\n    while True:\n        try:\n            return call()\n        except ConnectionError as err:\n            attempt += 1\n            if attempt >= tries:\n                raise GiveUp(f\"gave up after {tries} tries\") from err\n            delay = min(cap, base * 2 ** attempt)\n            time.sleep(random.uniform(0, delay))\n";
// sha256 of deck.html built by the skill before custom palettes existed (no accent, and accent #C8553D).
const BASELINE = {
  default: "822779f112b8761704386f7d885a0e357b046059b527dda2d45149ddce766bbe",
  accent: "e4253b1a5ee911b2736f56369fe773fadc14c5ad0b1f505c4c8826839bd10017",
};

function build(deck) {
  const dir = mkdtempSync(join(tmpdir(), "code-morph-"));
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src", "backoff.py"), SOURCE);
  writeFileSync(join(dir, "deck.json"), JSON.stringify(deck));
  const r = spawnSync(process.execPath, [BUILD, join(dir, "deck.json"), join(dir, "out"), "--no-export"], { encoding: "utf8" });
  let html = null;
  try { html = readFileSync(join(dir, "out", "deck.html"), "utf8"); } catch {}
  rmSync(dir, { recursive: true, force: true });
  return { code: r.status, stderr: r.stderr, html };
}
const sha = (s) => createHash("sha256").update(s).digest("hex");

test("no accent and no palette: deck.html is byte-for-byte what it was", () => {
  const r = build(FIXTURE);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(sha(r.html), BASELINE.default);
});

test("accent only: deck.html is byte-for-byte what it was", () => {
  const r = build({ ...FIXTURE, accent: "#C8553D" });
  assert.equal(r.code, 0, r.stderr);
  assert.equal(sha(r.html), BASELINE.accent);
});

test("a light custom palette builds and drives the colours", () => {
  const r = build({ ...FIXTURE, palette: { bg: "#F7F3EC", ink: "#1F1B16", accent: "#C8553D", accent2: "#2B5D8A" } });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.html, /:root\{--bg:#f7f3ec;/);
  assert.match(r.html, /--fg:#1f1b16;/);
  assert.match(r.html, /--stroke:#c8553d;/);
  assert.doesNotMatch(r.html, /--str:#d9b27a/);
  assert.doesNotMatch(r.html, /background: #0b0a08/);
});

test("a dark custom palette builds", () => {
  const r = build({ ...FIXTURE, palette: { bg: "#0F1A1C", ink: "#E6EFEA", accent: "#E0A458" } });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.html, /:root\{--bg:#0f1a1c;/);
});

test("bad palettes exit 1 with the problem named", () => {
  const unknown = build({ ...FIXTURE, palette: { bg: "#F7F3EC", ink: "#1F1B16", paper: "#FFFFFF" } });
  assert.equal(unknown.code, 1);
  assert.match(unknown.stderr, /palette\.paper is not a palette role/);
  const low = build({ ...FIXTURE, palette: { bg: "#F7F3EC", ink: "#B5AFA6" } });
  assert.equal(low.code, 1);
  assert.match(low.stderr, /contrast \d\.\d+:1/);
});

test("soft ink builds with a warning", () => {
  const r = build({ ...FIXTURE, palette: { bg: "#F7F3EC", ink: "#5E5850", accent: "#C8553D" } });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stderr, /warning: .*7:1/);
});
