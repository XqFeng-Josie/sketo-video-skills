---
name: organic-shapes-deck
description: Builds a warm, playful slide deck of hand-tuned grained blobs, pebbles, sprouts and pen-drawn squiggles on soft paper, with a friendly rounded display face. The output is one self-contained HTML file, plus a vector PDF, a PNG of every slide and a contact sheet. Use it for community and charity meetings, friendly research readouts, family, education or wellbeing proposals, workshops and team updates, e.g. "slides for our garden's annual meeting", "a friendly deck for the research readout", "pitch our kids' room to the board", "warm slides, nothing corporate".
---

# Organic shapes deck

A deck that feels warm and human. Grained blobs and pebbles carry the numbers and the key lines, and a pen line traces a second outline around the big shapes. Little sprouts, pebble cairns, squiggles and sparks sit in the spare corners, and a friendly rounded face (Fredoka, soft Fraunces or Baloo 2) sets the headlines.

The output is:
- one `deck.html`, with fonts embedded, working offline, with a presenter view;
- `deck.pdf`;
- `slides/slide-NN.png`;
- `contact-sheet.jpg`;
- `cover.png`.

Every build is checked, and the build fails with the slide named for any of these:
- text that overflows its card or blob;
- low contrast;
- a shape over words;
- type that is too small;
- a broken PDF or runtime.

Your job is the story and the words. The look is fixed: pick the right layout for each slide and keep the text short.

## 1. Check the tools

`node --version` must be 22 or newer. If it isn't, ask the user to install the LTS from https://nodejs.org.

Export and checks need Google Chrome, Chromium or Edge. The build finds it automatically, or you can set `CHROME_PATH`. No accounts or keys are needed.

## 2. Gather the material

Ask in one message for anything missing:
- what the deck is for and who it is for;
- the notes, doc or old deck;
- the real numbers for any chart, stat or big number;
- whether it will be presented (`speaker`) or sent to be read (`reading`);
- a footer line and a palette, if they care.

Never invent numbers, quotes, names or results. If a slide needs a figure the user didn't give, ask for it or drop the slide.

## 3. Pick a story template

- **Annual meeting or community update**: title, agenda, `blob-feature` (the one number), stats, section, process (how it runs), columns, bars, comparison (last year / this year), quote, timeline, statement (the asks), closing.
- **Friendly research readout** (usually `reading`): title, agenda, statement (the finding in one line), process (how we ran it), line or bars, `blob-feature` (the insight), columns (what worked), comparison (today / next), quote, timeline, team, closing.
- **Proposal or pitch to a board**: title, bignumber (the gap), `blob-feature` (the idea), section, columns (what it is), bullets (how it's built), stats (cost), bars (what we expect), quote, timeline, statement (the ask), closing.

One idea per slide. Headlines are claims ("Daily opens fall fast after day three"), not labels ("Data").

## 4. Write deck.json

The default location is `./deck/deck.json`. Common fields:
- `kicker`: ≤ 6 words, any layout.
- `footnote`: ≤ 20 words.
- `notes`: speaker notes, any length.
- `steps: true`: reveals items one by one on bullets, columns, stats, process and timeline.
- `body`: reading density only, ≤ 60 words. A paragraph under the slide.

| layout | fields | limits (speaker / reading) |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`? | title ≤ 12 words, subtitle ≤ 24; shapes cluster on the right |
| `agenda` | `items` | ≤ 6 items, ≤ 8 words each; numbered pebbles |
| `section` | `title`, `number`? (set in a big blob), `kicker`? | title ≤ 8 words; a sprout instead of a number |
| `statement` | `text`, `kicker`? | ≤ 25 / 45 words |
| `blob-feature` | `text` (the key message), `support`? (the supporting line, beside the blob), `kicker`? | text ≤ 16 / 22 words, support ≤ 24 / 32 words; the message sits inside one big blob |
| `bullets` | `title`, `items` | ≤ 6 items, ≤ 14 / 24 words |
| `columns` | `title`, `items: [{ title, body }]` | ≤ 4 items, title ≤ 6 words, body ≤ 30 / 50 |
| `bignumber` | `number`, `label`, `kicker`? | number ≤ 8 characters (set in a big blob), label ≤ 12 words |
| `stats` | `title`?, `items: [{ value, label }]` | ≤ 4 items, value ≤ 8 characters (each in its own blob), label ≤ 10 words |
| `bars` / `line` | `title`, `data: [{ label, value, highlight? }]`, `unit`? | bars 2–8, line 2–12 points, labels ≤ 16 characters; `highlight: true` on one bar colours it |
| `timeline` | `title`, `items: [{ when, what }]` | 2–6 items, `what` ≤ 12 words |
| `process` | `title`, `items: [{ title, body }]` | ≤ 4 steps, body ≤ 25 / 40 |
| `comparison` | `title`, `left` and `right`: `{ title, items }` | ≤ 5 items a side, ≤ 12 words each |
| `quote` | `text`, `who`? | ≤ 40 / 70 words, the speaker's exact words |
| `image` | `src` (file next to deck.json), `caption`?, `alt`? | caption ≤ 20 words; the photo is cut to a blob |
| `team` | `title`?, `items: [{ name, role, photo? }]` | ≤ 6 people; initials in a pebble when there's no photo |
| `closing` | `title`, `subtitle`?, `contact`? | title ≤ 10 words (set in a blob), contact ≤ 60 characters |

```json
{
  "title": "Common Ground Gardens: our second year",
  "lang": "en",
  "style": { "palette": "clay", "fonts": "pebble", "density": "speaker" },
  "footer": "Common Ground Gardens · Annual meeting 2027",
  "slides": [
    { "layout": "title", "kicker": "Annual meeting", "title": "Our second year in the ground", "subtitle": "Twelve plots, one shared shed and a lot of Saturday mornings." },
    { "layout": "blob-feature", "kicker": "The headline", "text": "Small gardens fed **412 families** this year.", "support": "Every Saturday box went to the food bank on Mill Lane." },
    { "layout": "closing", "title": "See you on Saturday", "contact": "hello@commongroundgardens.org" }
  ]
}
```

- `**bold**` and `*italic*` work in prose fields. Inside a blob, bold words take the accent colour.
- Over a limit, the build stops with exit 1 and names the slide. Shorten the text; never split it across fields to dodge a limit.

**Palettes** (`style.palette`), muted first:
- `clay` (the default): apricot paper, terracotta, mustard and sage;
- `sage`: pale green paper, apricot and moss;
- `oat`: oat paper, brick, dusty blue and mustard;
- `blush`: dusty rose paper, red clay and green;
- `cocoa`: a dark chocolate ground for projectors;
- `marigold`: loud, for posters and kids' events only.

A top-level `"accent": "#hex"` changes the main shape colour.

**Fonts** (`style.fonts`):
- `pebble`: Fredoka with Nunito;
- `soft`: Fraunces with its soft, rounded serifs, with Nunito; calmer, good for reading decks;
- `bouncy`: Baloo 2 with Nunito.

**Brand**: a `brand.json` (`--brand path`, or `"brand": "brand.json"` in deck.json) maps onto the deck:
- its background becomes the paper;
- its ink becomes the type and pen lines;
- its accent becomes the main shape colour.

An explicit palette wins over the brand.

The signature layout `blob-feature` falls back to `statement` in other Sketo deck styles, so the same deck.json still builds there; the `support` line is dropped.

Type is sized to the content: short text is set large, and long text steps down to a floor: 32 px for single-column text and labels, 26 px for the bodies of columns, process, comparison and timeline items (24 px in reading density). You don't pick sizes; you keep the text within the limits.

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck
```

Options:
- `--palette name`
- `--fonts name`
- `--brand none|path|name`: `none` turns a project brand off; a name is one saved in your brand library.
- `--no-export`: deck.html only.

Exit codes:
- `0`: everything written and checked.
- `1`: a deck.json problem. The problems are listed; fix them and rerun.
- `2`: no Chrome. deck.html is written; ask the user to install Chrome for the PDF and images.
- `3`: a check failed. `quality-report.md` names the slide. It is usually text too long for its card or blob; shorten it and rerun. Don't stop at 3.

## 6. Check your own work

Open `contact-sheet.jpg`, then any slide in `slides/` that looks crowded at full size. Fix and rebuild if:
- a headline leaves one word alone on a line;
- two slides make the same point;
- a blob holds a long sentence where a short one would land harder;
- a number isn't one the user gave you.

Then tell the user where the files are and list the slides, one line each. Explain how to present:
- open `deck.html` and use the arrow keys to move;
- P for the presenter view (notes and timer), O for the overview, F for full screen;
- send `deck.pdf` to people who only read.
