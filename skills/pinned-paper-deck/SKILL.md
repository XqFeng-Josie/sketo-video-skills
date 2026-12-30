---
name: pinned-paper-deck
description: Builds a warm, handmade-looking slide deck of paper cards pinned to a flat coloured board (drawn safety pins, pushpins, paperclips and tape, handwritten margin notes, a strong grotesk, mono labels) as one self-contained HTML file, plus a vector PDF, a PNG of every slide and a contact sheet. Use for workshop and offsite readouts, research or discovery syntheses, community and classroom sessions, retros, e.g. "make slides from our offsite notes", "turn this research synthesis into a deck", "slides for our volunteer evening", "a friendly deck for the workshop".
---

# Pinned paper deck

A deck that looks like a well-kept pinboard: cream paper cards held by safety pins, pushpins, clips and tape on a muted board, a handwritten note in the margin where it helps, Space Grotesk headlines and mono labels. The output is one `deck.html` (fonts embedded, offline, presenter view), `deck.pdf`, `slides/slide-NN.png`, `contact-sheet.jpg` and `cover.png`. Every build is checked: text that overflows, low contrast, pins or tape over words, too-small type, a broken PDF or runtime all fail the build with the slide named.

Your job is the story and the words. The look is fixed; pick the right layout per slide and keep text short.

## 1. Check the tools

`node --version` must be 22 or newer (else ask the user to install the LTS from https://nodejs.org). Export and checks need Google Chrome, Chromium or Edge, found automatically (or set `CHROME_PATH`). No accounts or keys.

## 2. Gather the material

Ask in one message for anything missing: what the deck is for and who reads it; the notes, doc or old deck; the real numbers for any chart or big number; whether it will be presented (`speaker`) or sent to read (`reading`); a footer line and a board colour if they care.

Never invent numbers, quotes, names or results. If a slide needs a figure the user didn't give, ask or drop the slide.

## 3. Pick a story template

- **Workshop or offsite readout**: title, agenda, `pinned-card` (the one sentence), `note-wall` (what we heard), bignumber, section, columns (the agreements, with `steps`), comparison (until now / from Monday), timeline, quote, closing.
- **Community or classroom session**: title, stats (what we did), bars, `pinned-card` (the one rule), section, bullets (safety or rules, with `steps`), process, `note-wall` (stations or tools), comparison (do / don't), team, quote, closing.
- **Research or discovery synthesis** (usually `reading`): title, agenda, stats (who we talked to), `note-wall` (patterns), `pinned-card` (the insight), bignumber, line or bars, quote, comparison (options), timeline (what we test next), closing.

One idea per slide. Headlines are claims ("Late shipments cluster at the end of the week"), not labels ("Data").

## 4. Write deck.json

Default location `./deck/deck.json`. Common fields: `kicker` (≤ 6 words, any layout), `footnote` (≤ 20 words), `notes` (speaker notes, any length), `steps: true` (reveal items one by one on bullets, columns, stats, process, timeline and note-wall), `body` (reading density only, ≤ 60 words, a paragraph under the slide).

| layout | fields | limits (speaker / reading) |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`? | title ≤ 12 words, subtitle ≤ 24 (shown on a pinned card) |
| `agenda` | `items` | ≤ 6 items, ≤ 8 words each |
| `section` | `title`, `number`? (big handwritten numeral), `kicker`? | title ≤ 8 words |
| `statement` | `text`, `kicker`? | ≤ 25 / 45 words |
| `pinned-card` | `text`, `kicker`?, `margin`? (handwritten note beside it, ≤ 14 words) | text as statement |
| `bullets` | `title`, `items` | ≤ 6 items, ≤ 14 / 24 words |
| `columns` | `title`, `items: [{ title, body }]` | ≤ 4 items, title ≤ 6 words, body ≤ 30 / 50 |
| `note-wall` | `title`, `items: [{ title, body }]` (1–4), `extra: [{ title, body }]`? (up to 2 more), `margin`? | 3–6 cards in all; titles ≤ 6 words, bodies ≤ 30 / 40 words; with 5–6 cards titles ≤ 4 words, bodies ≤ 12 words and the margin note ≤ 8 words. Cards get mixed fixings, stocks and tilts, titles in handwriting |
| `bignumber` | `number`, `label`, `kicker`? | number ≤ 8 characters, label ≤ 12 words |
| `stats` | `title`?, `items: [{ value, label }]` | ≤ 4 items, value ≤ 8 characters, label ≤ 10 words |
| `bars` / `line` | `title`, `data: [{ label, value }]`, `unit`? | bars 2–8, line 2–12 points, labels ≤ 16 characters |
| `timeline` | `title`, `items: [{ when, what }]` | 2–6 items, `what` ≤ 12 words |
| `process` | `title`, `items: [{ title, body }]` | ≤ 4 steps, body ≤ 25 / 40 |
| `comparison` | `title`, `left` and `right`: `{ title, items }` | ≤ 5 items a side, ≤ 12 words each |
| `quote` | `text`, `who`? | ≤ 40 / 70 words, the speaker's exact words |
| `image` | `src` (file next to deck.json), `caption`?, `alt`? | caption ≤ 20 words; shown as a taped print |
| `team` | `title`?, `items: [{ name, role, photo? }]` | ≤ 6 people; initials when there's no photo |
| `closing` | `title`, `subtitle`?, `contact`? | title ≤ 10 words, contact ≤ 60 characters |

```json
{
  "title": "How we work, after the offsite",
  "lang": "en",
  "style": { "palette": "butter", "fonts": "field", "density": "speaker" },
  "footer": "Platform team · Offsite readout",
  "slides": [
    { "layout": "title", "kicker": "Offsite readout", "title": "How we work, after two days in Lisbon", "subtitle": "Eleven people, one long table, six agreements." },
    { "layout": "pinned-card", "kicker": "The one sentence", "text": "We ship slower when we wait for each other, not when we write code.", "margin": "Everyone wrote some version of this." },
    { "layout": "closing", "title": "Try it for eight weeks, then decide", "contact": "ines@platform.example" }
  ]
}
```

`title` is the running head on every slide; keep it short. `**bold**` and `*italic*` work in prose fields. Over a limit, the build stops (exit 1) and names the slide; shorten, never split text across fields to dodge a limit.

**Palettes** (`style.palette`): `butter` (default: butter-yellow board, navy ink, rust pens), `kraft` (kraft board, forest ink, brass pins), `sky` (pale blue board, charcoal ink, rust pens), `charcoal` (dark board, cream cards, mustard pens). A top-level `"accent": "#hex"` changes the pens and pins. **Fonts** (`style.fonts`): `field` (Space Grotesk, Caveat hand, DM Mono) or `marker` (Archivo, Kalam hand, JetBrains Mono). The handwriting face is a fourth font beside the display, body and mono faces: the style embeds it itself (OFL, its licence text is in `assets/fonts/`), and a brand font never replaces it. **Brand**: a `brand.json` (`--brand path` or `"brand": "brand.json"`) maps its background to the board, ink to the type, accent to the pins; the cards stay paper. An explicit palette wins over the brand.

The signature layouts `note-wall` and `pinned-card` fall back to `columns` and `statement` in other Sketo deck styles, so the same deck.json still builds there (the wall's `extra` cards and the `margin` notes are dropped there).

Type is sized to the content: short text is set large and fills the cards, long text steps down to the 24 px floor. You don't pick sizes; you keep text within the limits.

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck
```

Options: `--palette name`, `--fonts name`, `--brand none|path|name` (`none` turns a project brand off; a name is one saved in your brand library), `--no-export` (deck.html only).

Exit codes: `0` everything written and checked; `1` deck.json problem (listed; fix and rerun); `2` no Chrome (deck.html is written; ask the user to install Chrome for the PDF and images); `3` a check failed (`quality-report.md` names the slide: usually text too long for its card; shorten it and rerun; don't stop at 3).

## 6. Check your own work

Open `contact-sheet.jpg`, then any slide that looks crowded at full size in `slides/`. Fix and rebuild if a headline leaves one word alone on a line, two slides make the same point, a card is much fuller than its neighbours, or a number isn't one the user gave you.

Then tell the user where the files are, list the slides in one line each, and how to present: open `deck.html`, arrow keys to move, P for the presenter view (notes and timer), O for the overview, F for full screen; send `deck.pdf` to people who only read.
