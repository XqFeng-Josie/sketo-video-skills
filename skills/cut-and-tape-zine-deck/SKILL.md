---
name: cut-and-tape-zine-deck
description: Builds an indie-zine, cut-and-paste slide deck (paper cards taped onto newsprint or kraft, crêpe masking tape and printed washi tape, torn paper, kraft scraps, a photocopied halftone band, a heavy condensed headline face with a flat off-register second colour, typewriter labels and a ransom-note kicker) as one self-contained HTML file that presents offline, plus a vector PDF, slide PNGs and a contact sheet. Its signature taped-cards slide tapes 3–5 cards, each a title and a short line, at slight angles. Use for zine launches, collective and community reports, workshop recaps, DIY music and arts talks, and grassroots project updates, e.g. "slides for our zine launch", "a cut-and-paste deck for the community meeting", "make it look like a photocopied zine".
---

# Cut-and-tape zine deck

A deck that looks made at the kitchen table with scissors, tape and a borrowed photocopier. Paper and kraft cards are taped onto a newsprint, kraft or pale-blue ground at small angles (never more than 3°). Headlines are a heavy condensed face printed with a flat, slightly off-register second colour. Labels are typewriter mono. Short kickers on the title, section and taped-cards slides become a ransom-note label cut from scraps.

The ornaments are drawn in code:
- crêpe masking tape with torn, fibrous ends;
- printed washi tape (stripes, dots, grid or gingham);
- torn paper edges with a pale fibre core;
- kraft scraps;
- a photocopied halftone band.

The signature **taped-cards** slide tapes 3–5 cards to the ground, each with a title and a short line.

The output is:
- `deck.html`: one file with the fonts inlined. It works offline, moves with the arrow keys and has a presenter view.
- `deck.pdf`
- `slides/slide-NN.png`
- `contact-sheet.jpg`
- `quality-report.md`

Your job is the story and the words. Shapes, sizes, tape and colours are set by the style; pick the right layout for each slide and keep the text short. Type is sized to the content, so short text is set large.

## 1. Check the tools

```bash
node --version
```

You need Node.js 22 or newer. The PDF, the PNGs and the checks use Google Chrome or Chromium, which the build finds by itself (or set `CHROME_PATH`). Without Chrome the build still writes `deck.html` and exits 2; tell the user to install Chrome to get the PDF and images. No accounts or API keys are needed.

## 2. Gather the material

Ask in one message for anything that is missing:
- what the deck is for and who will see it;
- whether it is **presented** (`speaker`, the default: few words, big type) or **sent to be read** (`reading`: fuller text and an optional `body` paragraph on each slide);
- the content: notes, numbers, quotes, an old deck;
- optional: palette, font pairing, accent colour or brand.json, and a footer line.

Never invent numbers, quotes or names. Charts, stats and big numbers use only what the user gave. If a slide needs a number you don't have, ask for it or drop the slide.

## 3. Plan the story

Start from one of the story templates in `templates/` and adapt it:

- `launch-a-zine.json`: the zine's promise, why now, what's inside (taped cards), how it gets made, the print run, a reader's words, the first year, where to get it.
- `community-report.json` (reading density): the year in one line, the numbers, a chart, who came (taped cards), the cost, next year, the ask.
- `workshop-recap.json`: the plan, what people made (taped cards), what was learned, before and after, a quote, who ran it, the next one.

Keep to one idea per slide. Headlines are claims ("Four issues sold out at the first fair"), not labels. Use taped cards once or twice per deck.

## 4. Write deck.json

The default location is `./deck/deck.json`.

Top-level fields:
- `title`: the deck's name, shown in the running head;
- `lang`;
- `footer` (optional);
- `style`: `palette`, `fonts` and `density`;
- `accent` (optional): a hex that replaces the accent;
- `brand` (optional): a brand.json path, or `false`.

Each slide has:
- a `layout` and its fields;
- optional `notes`, shown in the presenter view;
- optional `footnote`, at most 20 words;
- optional `body`, reading density only, at most 60 words.

| layout | fields | limits (speaker / reading) |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`? | title ≤ 12 words (it sets in at most 3 lines), subtitle ≤ 24; the subtitle is typed on a taped card |
| `agenda` | `items` (strings) | ≤ 6 items, ≤ 8 words each; set as numbered paper strips beside "In this issue" |
| `section` | `title`, `number`?, `kicker`? | title ≤ 8 words; the number is printed big on a taped kraft card |
| `statement` | `text`, `kicker`? | ≤ 25 / 45 words, set in display capitals on a big card |
| `bullets` | `title`, `items` | ≤ 6 items, ≤ 14 / 24 words |
| `columns` | `title`, `items`: `{ title, body }` | ≤ 4 items; title ≤ 6 words, body ≤ 30 / 50 |
| `bignumber` | `number`, `label`, `kicker`? | number ≤ 8 characters, label ≤ 12 words |
| `stats` | `items`: `{ value, label }`, `title`? | ≤ 4 items; value ≤ 8 characters, label ≤ 10 words |
| `bars` / `line` | `title`, `data`: `{ label, value }`, `unit`? | bars 2–8 points, line 2–12 points; labels ≤ 16 characters |
| `timeline` | `title`, `items`: `{ when, what }` | 2–6 items, hung under a strip of washi tape; what ≤ 12 words |
| `process` | `title`, `items`: `{ title, body }` | ≤ 4 items, joined by cut-paper arrows; body ≤ 25 / 40 |
| `comparison` | `title`, `left` and `right`: `{ title, items }` | ≤ 5 items a side, ≤ 12 words each; left is kraft, right is paper |
| `quote` | `text`, `who`? | ≤ 40 / 70 words, the speaker's exact words |
| `image` | `src`, `alt`?, `caption`? | caption ≤ 20 words, typed on a label; the image (jpg, png, webp, gif or svg) sits next to deck.json |
| `team` | `items`: `{ name, role, photo? }`, `title`? | ≤ 6 people; without a photo, the initials are printed on an accent square |
| `closing` | `title`, `subtitle`?, `contact`? | title ≤ 10 words, contact ≤ 60 characters, typed on a kraft card (an address breaks only after @ or a dot) |
| `taped-cards` | `title`, `kicker`?, `items`, `extra`? | 3–5 cards in all: `items` (1–4) plus `extra` |

**Kickers.** A `kicker` is at most 6 words. On `title`, `section` and `taped-cards`, a kicker of 18 characters or fewer ("Issue 04", "House rules") becomes the ransom-note label; a longer one is set in typewriter mono. The ransom label is only ever used for these short kickers, never for body text.

**Steps.** `steps: true` on bullets, columns, process, stats, timeline or taped-cards reveals the items one at a time.

**Emphasis.** In any text, `**word**` is set heavier and `*word*` in italic.

**taped-cards** is this style's signature. Each card has a `title` and a `body`, the short line.

Limits by number of cards:
- 3 or 4 cards: title ≤ 5 words, line ≤ 14 / 22 words.
- 5 cards: title ≤ 4 words, line ≤ 10 / 16 words.

How the cards are laid out:
- Three cards sit in a row.
- Four cards form two rows of two.
- Five cards form a row of three over a row of two.
- Cards tilt 0.9–2.5° in alternating directions, each held by masking or washi tape. One card in three has a torn bottom edge.

Over the limits, or if the cards cannot fit at 32 px in speaker density, the build stops with an error that names the slide. In other Sketo deck styles, taped cards render as `columns` (their `items` only), with one warning.

```json
{ "layout": "taped-cards", "kicker": "House rules", "title": "The rules on the door",
  "items": [
    { "title": "Nobody turned away", "body": "If you can't pay five pounds, pay what you can and come in." },
    { "title": "No drink downstairs", "body": "Keeps it all-ages and keeps the landlord happy." },
    { "title": "Bands load out", "body": "Everyone carries their own gear up the stairs, headliners too." } ] }
```

### Look options

- **Palettes** (`style.palette`):
  - `newsprint` (the default): newsprint grey-cream, black and riso red;
  - `kraft`: kraft brown, ink and navy;
  - `bluebook`: pale blue, brown and sienna;
  - `mimeo`: cream, green-black and riso teal;
  - `backroom`: dark charcoal with light paper cards and red.

  An object works too: `{ "name": "kraft", "accent": "#7A2E1F" }`.
- **Fonts** (`style.fonts`):
  - `cutup` (the default): Anton display, Archivo body, Courier Prime labels;
  - `broadsheet`: Big Shoulders Display, Work Sans, Space Mono;
  - `pressroom`: Archivo condensed on its width axis, Work Sans, Courier Prime.
- **Brand**: put a `brand.json` next to deck.json (or pass `--brand path|name`). Its colours map to the ground, ink, accent and accent2; the card stocks, tape, scraps and ransom scraps are derived from them, and text on every stock stays readable. Brand fonts that come with a file replace the display, body and mono faces. `--brand none` turns the brand off.

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck [--palette kraft] [--fonts broadsheet] [--brand none]
```

Exit codes:

- `0`: everything is written and every check passed.
- `1`: deck.json has a problem. The message names the slide and the limit, including the taped cards' own limits. Fix it and run again.
- `2`: Chrome was not found. `deck.html` is written, but there is no PDF and there are no PNGs.
- `3`: a check failed. `quality-report.md` names the slide and the problem:
  - text leaving its card;
  - text overlapping other text;
  - tape or the halftone over text;
  - low contrast;
  - type below 24 px;
  - placeholder text.

  Shorten or rephrase that slide and run again. Don't stop at exit 3.

## 6. Check your own work

Open `contact-sheet.jpg`, then any slide PNG that looks off. Fix and rebuild if:
- a headline leaves one word alone on a line;
- two slides make the same point;
- a number isn't one the user gave;
- a slide feels empty (merge it with its neighbour).

Then tell the user where the files are and how to present:
- Open `deck.html`.
- Use the arrow keys to move.
- F is full screen.
- P opens the presenter view, with notes and a timer.
- O shows every slide.

Send `deck.pdf` to people who only need to read it.
