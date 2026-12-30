---
name: code-morph-talk-deck
description: Builds a 6-14 slide technical talk deck on a warm dark ground, with code excerpts read straight from the user's real files, steps that spotlight a few lines at a time, and Keynote-style code morphs where unchanged tokens glide to their new place. Also a typed terminal slide, an architecture diagram and big-type title slides. One self-contained HTML file plus a PDF and a PNG of every slide. Use when someone wants to present code at a meetup, conference, internal tech talk, lunch-and-learn, brown-bag or code walkthrough, including plain asks like "make me some slides about the code in src/" or "slides for my talk on how our cache works".
---

# Code morph talk deck

Make a technical talk that looks designed: a warm near-black ground, Geist headlines set large, Geist Mono code with a restrained 5-hue palette, and code that *moves*. Between steps and between consecutive code slides, tokens that stay glide to their new positions, removed ones fade out and new ones fade in. Focus steps light up a few lines and dim the rest. The output is one `deck.html` (fonts embedded, works offline, arrow keys to present) plus `deck.pdf` and `slides/slide-NN.png`.

Your job is the story, the choice of excerpts and the words. The layouts are fixed. You write `deck.json` and run the build. **Never write or edit the HTML yourself**; if something looks wrong, change `deck.json` and rebuild.

## 1. Check the tools first

```bash
node --version
```

Needs Node.js 18 or newer. If missing or older, tell the user to install the current LTS from https://nodejs.org and stop.

The fit check, PNGs and PDF use Google Chrome or Chromium, which the build finds by itself. Without it, the build still writes `deck.html` and exits with code 2; tell the user to install Chrome from https://www.google.com/chrome/ (or set `CHROME_PATH`). No accounts or keys are needed.

## 2. Gather the material

Ask in one message for anything missing:

- **The talk**: title, audience, length (default 8-10 slides), and the one thing people should leave with.
- **The code**: the real files (or the repo folder) the talk is about. Code slides read these files directly; you pick line ranges.
- **Terminal output** (optional): a real transcript the user pasted or that you ran yourself. If you run commands to get output, only run safe, read-only ones the user agreed to.
- **Accent colour** (optional hex, default cobalt `#1444DF`) or a **custom palette** (see below), and a **footer** line (optional: speaker name, handle or event).

Rules that keep the deck honest:

- Code comes from the user's files by line range. Never retype, paraphrase or "clean up" code. To leave lines out, use several ranges (`"lines": "40-52, 60-63"`); the slide shows a `⋯` row and the header lists the ranges, so the trimming is visible. For a snippet that isn't in a file (pseudo-code, a config the user pasted), use `"code": { "text": … }` and set `"trimmed": true` if you shortened it.
- Terminal output must be real. If you shorten something (hashes, long paths), say so in a `comment` row, e.g. `# hashes shortened`. Never invent output, timings, benchmarks or numbers.
- Notes and headlines describe what the code actually does. Read the code before you claim anything about it.

## 3. Plan the talk

One idea per slide. Headlines are claims, not labels: "One flipped byte, and nothing is installed", not "Hashing".

A typical arc: `title` → `terminal` (what the user sees) → `diagram` (the shape of the system) → 2-4 `code` slides walking the path (with steps) → `points` or `statement` (the takeaway) → `closing`.

Good code slides:

- 6-12 lines each. Pick the lines that carry the idea; split long functions across slides or steps.
- 2-4 steps per slide, each focusing 1-4 lines with a one-line note.
- Use a morph when the next slide continues the same code: set `"morph": true` on the later slide and keep some lines in common (for example, zoom from a whole function into three of its lines). Or change code inside one slide with a step that has its own `source`: the shared lines glide, the rest fade.
- Lines up to ~110 characters fit at full size (~75 next to an `aside`); the build shrinks code down to 18 px for longer ones. For a long signature or call, set `"wrap": true` on that `source` rather than cutting the line.

## 4. Write deck.json

Default location `./talk/deck.json`. File paths in `source.file` are relative to deck.json.

| layout | fields | limits |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`?, `command`?, `meta`?, `stroke`? | title ≤ 10 words; subtitle ≤ 30 words; command ≤ 44 chars (a mono chip, e.g. an install command); meta: ≤ 2 strings ≤ 48 chars (bottom corners); `stroke` = the word or phrase of the title to underline with a brushstroke (default: last word; `false` for none) |
| `statement` | `text`, `kicker`?, `note`? | text ≤ 18 words, note ≤ 30 words |
| `code` | `title`, `kicker`?, `source` or `code`, `steps`?, `morph`?, `aside`?, `note`? | title ≤ 10 words, one line; ≤ 14 rows; ≤ 6 steps; step note ≤ 18 words, one line |
| `terminal` | `title`, `kicker`?, `note`?, `session`, `window`?, `prompt`?, `side`? | session 1-16 rows; side: `{ title?, items: 1-6 strings ≤ 70 chars }` |
| `diagram` | `title`, `kicker`?, `note`?, `lanes` | 1-3 lanes, 2-8 nodes in all |
| `points` | `title`, `kicker`?, `note`?, `items` | 2-4 × `{ title ≤ 6 words, body ≤ 26 words }` |
| `closing` | `title`, `subtitle`?, `stroke`?, `command`?, `links`? | title ≤ 6 words; subtitle ≤ 20 words; links ≤ 3 strings ≤ 56 chars |

Details:

- **source**: `{ "file": "src/install.ts", "lines": "64-75", "label"?: "packages/cli/src/install.ts", "lang"?: "ts", "wrap"?: true, "trimmed"?: true }`. `lines` takes ranges like `"12-30"` or `"12-20, 40-44"` (ascending). The language comes from the file extension: TypeScript/JavaScript, Python, Go, Rust, shell, JSON and YAML are highlighted; anything else is shown as plain text. `label` is the path shown in the header (default: `file`). Set `trimmed` only if you also cut something inside the lines you show (rare).
- **code** (inline, when there's no file): `{ "text": "…", "lang": "py", "label"?: "example.py", "trimmed"?: true }`.
- **steps**: `[{ "focus"?: "68-71, 74", "note"?: "…", "source"? or "code"? }]`. `focus` uses the line numbers shown on the slide (file line numbers; 1, 2, 3… for inline code). A step with its own `source`/`code` switches the code, with a morph. Without `steps`, the slide shows the code with an optional `focus` and `note`.
- **morph**: `true` on a code slide that directly follows another code slide makes the move between them a token morph.
- **aside** (code slides; narrows the code to ~65 characters per line): `{ "label"?: "Test line · setup.sh:3", "sample"?: "text with ==highlighted== parts", "chips"?: [{ "tag": "BLOCK", "text": "pipe-to-shell", "tone"?: "warn"|"ok"|"accent", "from"?: 2 }], "foot"?: "…" }`. A chip with `from` stays dim until that step.
- **session** rows: `{ "cmd": "npm test" }`, `{ "out": "…", "tone"?: "ok"|"err"|"warn"|"dim" }`, `{ "comment": "# …" }`, `{ "gap": true }`. Commands are typed out when the slide opens.
- **lanes**: `[{ "label": "Your machine · in memory", "note"?: "≤ 70 chars", "emphasis"?: true, "stack"?: true, "nodes": [{ "title": "Verify", "detail"?: ["sha256Hex(bytes)", "=== expected"], "fail"?: ["mismatch"], "accent"?: true }] }]`. Nodes flow left to right with arrows. `detail` ≤ 3 lines of ≤ 26 chars (mono), `fail` ≤ 2 lines ≤ 20 chars (shown under the node with a red arrow: what makes this step refuse). `stack: true` puts a first or last lane's 2 nodes on top of each other (flowing down in the first lane, up in the last). `emphasis` draws a dashed box around the lane. With 7-8 nodes, stack the first or last lane so the row nodes stay wide enough to read, and keep details short (about 16 characters).
- Short text fields accept `*emphasis*` (brighter) and `` `code` ``.

```json
{
  "title": "Calm retries",
  "accent": "#1444DF",
  "footer": "Maya Chen · PyCon 2026",
  "slides": [
    { "layout": "title", "kicker": "PyCon 2026", "title": "Retries that don't make it worse.", "stroke": "worse.", "subtitle": "A walk through one backoff function." },
    { "layout": "code", "kicker": "backoff.py", "title": "Every retry waits longer than the last.",
      "source": { "file": "src/backoff.py", "lines": "12-24" },
      "steps": [ { "focus": "14-16", "note": "The delay *doubles* each attempt." }, { "focus": "18-20", "note": "Jitter spreads clients apart." } ] },
    { "layout": "code", "morph": true, "kicker": "backoff.py", "title": "And it gives up on purpose.",
      "source": { "file": "src/backoff.py", "lines": "18-30" }, "focus": "26-28", "note": "After five tries the error goes to the caller." },
    { "layout": "closing", "title": "Thank you.", "subtitle": "Back off. Then back off more.", "links": ["github.com/maya/calm-retries"] }
  ]
}
```

### Custom palette (optional)

Instead of the warm-dark theme, give the deck its own colours with a `palette` object (if both are set, `palette.accent` wins over `accent`):

```json
"palette": { "bg": "#F7F3EC", "ink": "#1F1B16", "accent": "#C8553D" }
```

`bg` and `ink` are required; `accent` falls back to the deck's `accent`. Optional roles: `surface` (code panels and cards), `muted` (secondary text), `rule` (hairlines), `accent2` (code keywords), `onAccent` (title words over the brushstroke when the ink can't read on the accent). Everything else is derived: panel steps, the terminal, line numbers, comments and the syntax colours (strings, functions, literals, keywords), each tuned to at least 4.5:1 on every panel. A light `bg` gives a light code theme. The build stops if `ink` on `bg` is under 4.5:1 (it says the ratio and what to change) and warns under 7:1, for a faint accent, or when it fades the brushstroke so title words stay readable. Without `palette`, decks look exactly as before. For a tested palette, use the palette-advisor skill and paste its `bg`, `ink` and `accent` here.

The deck's `title` is the browser tab title. Set `lang` to the language of the talk (default `en`). Slides other than title and closing are numbered in the eyebrow; set `"numbers": false` to turn that off.

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./talk/deck.json ./talk
```

Exit codes:

- `0`: `deck.html`, `deck.pdf` and `slides/slide-NN.png` are ready.
- `1`: deck.json has problems (missing file, line range outside the file, focus line not in the excerpt, text over a limit). It lists them; fix and run again.
- `2`: no Chrome; `deck.html` is ready but nothing was checked or exported (see step 1).
- `3`: something only fits below a readable size: it names the slide and the field (a headline that won't stay on one line, a code line that's too long, too many terminal rows, a diagram detail that's too wide). Shorten it, choose fewer lines or set `wrap`, and run again. Don't stop at exit code 3.

## 6. Check your own work before finishing

Look at every PNG in `slides/` (they show each slide's last step). Fix deck.json and rebuild if:

- a headline is a label rather than a claim, or two slides make the same point;
- the focused lines on a code slide aren't the ones the note talks about;
- a code slide is mostly dimmed lines that don't matter (pick a tighter range);
- the diagram reads wrong (arrows in the wrong order, a node whose detail says nothing);
- anything states a fact the code or the user's material doesn't support.

Then tell the user where the files are, list the slides in one line each, and explain: open `deck.html` and press → / Space to step through (each code step, then the next slide), ← to go back, F11 or the browser's full screen to present; `#5` in the URL opens slide 5. Send `deck.pdf` to people who just need to read it (it shows each slide's final step).
