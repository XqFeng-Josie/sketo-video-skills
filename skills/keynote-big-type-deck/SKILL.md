---
name: keynote-big-type-deck
description: Builds a conference-keynote talk deck in a big-type style (one short phrase per slide set enormous in a tight bold sans, an occasional italic serif or accent word, mostly near-black slides with a few paper ones for rhythm, snappy word-by-word reveals) as one self-contained HTML file with a presenter view (speaker notes, current and next slide, timer, clock; P for an overlay, W for a synced second window), plus a PNG of every slide and a PDF. Use when someone is giving a talk, keynote, meetup session or lightning talk and wants slides an audience remembers, with the detail in speaker notes.
---

# Keynote big-type deck

Make the kind of deck a good keynote uses: one phrase per slide, set as large as the slide allows, with the talk's detail living in speaker notes instead of on screen. The look is fixed: Geist bold with tight tracking, one word per slide picked out in an Instrument Serif italic or the accent colour (with a painted underline), near-black slides with paper-white ones mixed in, words snapping in one by one. The build script chooses the line breaks and the type size for every phrase, so you never set sizes yourself.

Outputs: `deck.html` (one file: fonts and images embedded, works offline, arrow keys to present, scales to any screen), `slides/slide-NN.png`, `presenter.png` (the presenter view) and `deck.pdf`.

Your job is the talk: the arc, the phrases and the speaker notes. You write `deck.json`; the script makes the deck. Never write or edit the HTML yourself.

## 1. Check the tools first

```bash
node --version
```

Needs Node.js 18 or newer. If it's missing or older, tell the user to install the current LTS from https://nodejs.org and stop.

The fit check, PNGs and PDF use Google Chrome or Chromium, which the build script finds by itself. Without it the script still writes `deck.html` and exits with code 2; tell the user to install Chrome from https://www.google.com/chrome/ (or set `CHROME_PATH`). No accounts or API keys are needed.

## 2. Gather the material

Ask in one message for anything missing:

- **The talk**: an outline, a draft script, notes, a blog post or a transcript. Who it's for and how long the slot is (minutes).
- **Images** (optional): only ones the user gives you, as files. Screenshots, photos or illustrations, cropped to the part that matters (between 1:2 and 4:1).
- **Accent colour** (optional hex; default cobalt `#1444DF`) or a **custom palette** (see below), and a small **mark** for the top-left corner (optional: their name, company or event, at most 4 words).

Use only facts, numbers, names and quotes from the user's material. Never invent statistics, quotes, customers or results. A `number` slide needs a number the user gave you; a `quote` slide needs words someone actually said, attributed as the user attributes them. If the material marks people or companies as fictional, keep that in the `who` or `source` line.

This style covers Latin-script languages (English, Spanish, French, German and so on). For Chinese, Japanese, Korean, Arabic or similar, say this skill can't set them and stop.

## 3. Plan the talk

- 8 to 16 slides for a 10-30 minute talk; roughly one slide per 1-2 minutes. Lightning talks: 6-8.
- **One idea per slide, as a claim**: "A prompt is a wish.", not "Prompts". Short beats long: most phrases should be 2-8 words. The detail goes in `notes`.
- **Rhythm is the design.** Mostly `dark` slides. Put a `paper` slide every 3-4 slides, typically for the idea that turns the talk, an image, a command or the ending. Never more than two paper slides in a row. Vary the layouts: don't use the same layout more than three times in a row.
- A common arc: title, the problem (2-3 statements), the turn (paper), proof (image, number or quote), how it works (stack or statement), how to try it (command), the line to remember, closing.
- To end on a phrase ("Write it down."), make the last slide a paper `statement`; `closing` is for one big word, name, handle or URL.

## 4. Write deck.json

Default location `./deck/deck.json`. Image paths are relative to deck.json.

Deck fields: `title` (the talk's name, required), `mark`? (top-left corner on every slide, at most 4 words), `accent`? (hex), `palette`? (custom colours, below), `minutes`? (talk length, for the presenter's pace bar), `lang`? (e.g. `"en"`), `slides`.

Every slide may have: `ground` (`"dark"` or `"paper"`; defaults below), `section` (top-right label, at most 4 words, e.g. `"02 — The idea"`), `notes` (what the speaker says, at most 170 words; blank lines between paragraphs), `cue` (a stage direction for the speaker, at most 24 words, e.g. "Pause. Let it land.").

| layout | fields | limits | default ground |
|---|---|---|---|
| `title` | `text`, `kicker`?, `byline`?, `aside`? | text ≤ 10 words; kicker ≤ 8; byline ≤ 10 (speaker or event); aside ≤ 12 | dark |
| `statement` | `text`, `detail`?, `align`? (`top`, `middle`, `bottom`) | text ≤ 14 words (best ≤ 8); detail ≤ 16 words, one mono line under the phrase | dark |
| `stack` | `items`: 2-4 short phrases, `note`?, `tag`? | each item ≤ 3 words; note ≤ 32 words; tag ≤ 4 words (needs a note) | dark |
| `number` | `number`, `text`, `source`? | number ≤ 7 characters ("42%", "3.2×", "$4M"); text ≤ 12 words; source ≤ 14 | dark |
| `quote` | `text`, `who`? | ≤ 32 words, the speaker's exact words; who ≤ 10 | paper |
| `image` | `text`, `image`, `caption`?, `credit`? | text ≤ 10 words; caption ≤ 30 words; credit ≤ 8 | paper |
| `photo` | `image`, `text`?, `credit`? | a landscape image that fills the slide; text ≤ 8 words | dark |
| `command` | `text`, `lines`: 1-4, `note`? | text ≤ 8 words; each line ≤ 72 characters, shown verbatim; note ≤ 14 words | paper |
| `closing` | `big`, `text`?, `left`?, `right`? | big: one word, name, handle or URL, ≤ 14 characters; text ≤ 10 words; left/right ≤ 8 words | paper |

**Phrase markup** in `text` (and stack `items`):

- `*words*`: the contrast words, in an italic serif. Use it on one word or a short ending per slide ("A prompt is a *wish.*").
- `{words}`: the accent colour, italic, with a painted underline on paper slides. At most once per slide, and only on 3-4 slides in the whole deck.
- `~words~`: muted, for the set-up half of a phrase ("~Share~ *recipes.*", "~See great work.~").
- `\n`: a forced line break, only where the meaning needs one (between two sentences). Otherwise let the script break lines; it avoids lone words and weak line endings.

In `stack`, if you use no markup, the last item is set in the italic serif and the others muted (the "Pass. Warn. *Block.*" look).

```json
{
  "title": "Stop sharing prompts. Share recipes.",
  "mark": "sketo",
  "minutes": 20,
  "slides": [
    { "layout": "title", "kicker": "A talk on agent skills", "text": "Stop sharing prompts.\n~Share~ *recipes.*", "byline": "Maya Chen", "notes": "Morning. A confession to start…", "cue": "Hold on the title." },
    { "layout": "statement", "section": "01 — The problem", "text": "A prompt is a *wish.*", "align": "bottom", "notes": "Think of the last prompt someone sent you…" },
    { "layout": "statement", "ground": "paper", "text": "A recipe ships the whole {kitchen.}", "detail": "SKILL.md — the method · scripts/ — the heavy lifting", "notes": "…" },
    { "layout": "stack", "items": ["Pass.", "Warn.", "Block."], "tag": "Block never publishes", "note": "No override.", "notes": "…" },
    { "layout": "closing", "big": "sketo", "text": "~Then~ {share it back.}", "left": "npx sketo login", "notes": "Thank you…" }
  ]
}
```

**Custom palette** (optional). By default the look is fixed: near-black dark slides, paper-white paper slides, one accent. To use the user's own colours, add a `palette` object instead (only when they ask for colours beyond an accent; for a tested palette from a brand colour or a mood, use the palette-advisor skill and copy its `bg`, `ink` and `accent`):

```json
"palette": { "bg": "#F7F3EC", "ink": "#1F1B16", "accent": "#C8553D" }
```

`bg` and `ink` are required; `accent` falls back to the deck's `accent`. Optional: `muted` (secondary text), `accent2` (the accent on the other ground), `surface`, `rule`, `onAccent` (accepted, unused here: these slides have no cards, hairlines or text on the accent). A light `bg` becomes the paper slides and the dark slides are derived from the ink; a dark `bg` becomes the dark slides and the paper slides are derived from the ink. Muted text is tuned to at least 4.5:1 and the accent to at least 3:1 on each ground. Ink on bg under 4.5:1 stops the build (exit 1) with the measured ratio; under 7:1, or a colour that had to be adjusted, prints a warning. The film grain and the presenter view's own interface keep their fixed neutral colours.

**Speaker notes** are half the deliverable. Write them for every slide, in the speaker's voice, from the user's material: what to say (40-120 words), not a repeat of the slide. Put timing or delivery hints in `cue`, not in `notes`. If the user gave a full script, divide it across slides; if they gave only an outline, write notes that expand only what the outline says.

Plain quotes and dashes are fine in deck.json; the script sets curly quotes, em dashes and ellipses.

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck
```

The build takes about 20-60 seconds (longer on a busy machine); give the command a timeout of at least 5 minutes rather than stopping it. Run one build at a time.

Exit codes:

- `0`: `deck.html`, `slides/slide-NN.png`, `presenter.png` and `deck.pdf` are ready.
- `1`: deck.json has problems; it lists them (word limits, markup, unknown fields, image shape). Fix deck.json and run again.
- `2`: no Chrome, or Chrome failed while exporting; `deck.html` is ready but nothing was checked or exported. If Chrome is installed, run the same command once more; if it fails again, tell the user (see step 1). Don't write your own export script.
- `3`: some text only fits below the readable minimum; it names the slide and field. Shorten that text (move detail into notes) and run again. Don't stop at exit code 3.

The script copies and downscales images into `./deck/images/` and embeds them, so `deck.html` stays one file.

## 6. Check your own work before finishing

Look at every PNG in `slides/` and at `presenter.png`. Fix deck.json and rebuild (never edit deck.html) if:

- a phrase is long enough that it sets small (under about a third of the slide height in total); cut words and move them to notes;
- two slides in a row look the same (same layout and ground), or more than two paper slides sit together;
- the accent `{…}` or italic `*…*` is on a word that doesn't carry the point;
- an image is hard to read at slide size (crop tighter or drop it);
- any number, name or quote isn't from the user's material.

Then tell the user where the files are, list the slides in one line each, and explain how to present:

- Open `deck.html` in Chrome, Edge, Safari or Firefox. Arrow keys, space or click to move; F for full screen.
- **P** toggles the presenter view in the same window (notes, current and next slide, elapsed time, clock). Good for rehearsing.
- **W** opens the presenter view in a second window that stays in sync with the deck: put the deck on the projector and the presenter window on your laptop screen. Either window can move the slides. If the browser blocks the pop-up, the presenter view opens in the same window instead and says so; allow pop-ups for the file and press W again. T resets the timer; click the timer to pause it.
- Send `deck.pdf` (or the PNGs) to people who just need to read it; the speaker notes are not in the PDF.
