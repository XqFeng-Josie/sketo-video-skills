---
name: gallery-essay-deck
description: Builds a calm slide deck that reads like an essay pinned to a gallery wall (one flat dark field that never changes, a large light italic serif as the only display voice, a quiet grotesque for the text, hairlines as the only structure and a typed pin note in the corner like a tag beside a work) as one self-contained HTML file that presents offline, plus a vector PDF, slide PNGs and a contact sheet. Its signature wall-label slide is a hairline-framed excerpt beside a typed museum label (the object's name, date and medium, its provenance and the curator's one-line comment). Use for talks and essays that should feel quiet and considered, such as curator and artist talks, readings, local history and research lectures, a founder's letter or year-in-review, a memorial or anniversary talk, e.g. "slides for my gallery talk on the potter's retrospective", "turn this founder's letter into a calm deck", "a quiet essay deck for the archive lecture".
---

# Gallery essay deck

A deck that reads like an essay pinned to a gallery wall. Every slide is the same flat dark field (walnut by default) with one warm ink. Headlines, numbers and quotations are set in a large, light italic serif, the only display voice; text is a quiet grotesque; the only structure is 2 px hairlines in the ink mixed into the field. In the bottom-left corner of every content slide a typed pin note (the deck's title and footer, in a typewriter mono) sits like a tag pinned beside a work. There are no panels, no cards, no gradients and no ornaments: a quiet slide is filled with type size, not decoration.

The signature **wall-label** slide is the gallery wall itself: a hairline frame holding an "object" (an excerpt, a line from a letter, the words on a lid or a receipt) set large in the italic, beside a typed museum label with the object's name, up to three typed lines (date, medium, size), its provenance in the accent, and the curator's one-line comment in the italic under a hairline.

The output is:
- `deck.html`: one file with the fonts inlined. It works offline, moves with the arrow keys and has a presenter view.
- `deck.pdf`: vector, one page per slide.
- `slides/slide-NN.png` and `contact-sheet.jpg`.
- `quality-report.md`: what the checks found, slide by slide.

Your job is the story and the words. Sizes and colours are set by the style; pick the right layout for each slide and keep the text short. Type is sized to the content, so short text is set very large.

## 1. Check the tools

```bash
node --version
```

You need Node.js 22 or newer. The PDF, the PNGs and the checks use Google Chrome or Chromium, which the build finds by itself (or set `CHROME_PATH`). Without Chrome the build still writes `deck.html` and exits 2; tell the user to install Chrome to get the PDF and images. No accounts or API keys are needed.

## 2. Gather the material

Ask in one message for anything that is missing:
- what the deck is for and who will see it;
- whether it is **presented** (`speaker`, the default: few words, big type) or **sent to be read** (`reading`: fuller text and an optional `body` paragraph on each slide);
- the content: notes, the essay or letter, numbers, dates, quotes, the objects or documents to show, an old deck;
- optional: palette, font pairing, accent colour or brand.json, and a footer line.

Never invent numbers, quotes, dates, names, objects or provenance. Charts, stats, big numbers, quotes and wall labels use only what the user gave. If a slide needs something you don't have, ask for it or drop the slide. When a date carries a weekday, check that the weekday is right for that year.

## 3. Plan the story

Start from one of the story templates in `templates/` and adapt it. Their figures, dates and names are examples: replace every one with the user's own, or drop the slide.

- `curator-talk.json`: an exhibition or collection talk: the show in a few words, where the work was made, one object on a wall label, the career as a timeline, what the work teaches, a witness's words, what visitors can see and where.
- `founder-reflection.json` (reading density): a founder's letter or year-in-review: how it started, the first object kept, sales over the years, what went wrong, who runs it, three promises for the next years.
- `research-reading.json` (navy palette): a research or local history lecture: the archive, the source passage on a wall label, the archive in numbers, records by decade, how the work was done, the finding.

Keep to one idea per slide. Headlines are claims or quiet statements ("Every pot in this room was fired in one kiln"), not labels. Use the wall label for the one to three objects or documents the talk rests on, not on every slide.

## 4. Write deck.json

The default location is `./deck/deck.json`.

Top-level fields:
- `title`: the deck's name; it is typed as the first line of the pin note;
- `lang`;
- `footer` (optional): the second line of the pin note (the organisation, the series);
- `style`: `palette`, `fonts` and `density`;
- `accent` (optional): a hex that replaces the accent (typed labels, numerals, dots, the highlighted bar);
- `brand` (optional): a brand.json path, or `false`.

Each slide has:
- a `layout` and its fields;
- optional `notes`, shown in the presenter view;
- optional `footnote`, at most 20 words;
- optional `body`, reading density only, at most 60 words.

| layout | fields | limits (speaker / reading) |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`? | title ≤ 12 words (at most 3 lines, centred, up to 300 px), subtitle ≤ 24; the kicker is typed above |
| `agenda` | `items` (strings) | ≤ 6 items, ≤ 8 words each; ruled rows of accent roman numerals and italic items under a typed "Contents" |
| `section` | `title`, `number`?, `kicker`? | title ≤ 8 words; a huge accent numeral (the number you give, else a roman numeral), a hairline, the title |
| `statement` | `text`, `kicker`? | ≤ 25 / 45 words, set large in the italic under a typed kicker and a short hairline |
| `bullets` | `title`, `items` | ≤ 6 items, ≤ 14 / 24 words; ruled rows with accent roman numerals |
| `columns` | `title`, `items`: `{ title, body }` | ≤ 4 items; title ≤ 6 words, body ≤ 30 / 50; hairline-ruled columns, each with a large accent numeral, an italic title and the text |
| `bignumber` | `number`, `label`, `kicker`? | number ≤ 8 characters, centred as large as the width allows; label ≤ 12 words |
| `stats` | `items`: `{ value, label }`, `title`? | ≤ 4 items; value ≤ 8 characters; label ≤ 10 words; hairline-ruled cells with italic figures (four sit two by two when that sets them larger) |
| `bars` | `title`, `data`: `{ label, value, highlight? }`, `unit`? | 2–8 points, labels ≤ 16 characters; quiet ink bars with one in the accent (the highlighted point, else the largest) |
| `line` | `title`, `data`: `{ label, value }`, `unit`? | 2–12 points, labels ≤ 16 characters; the line in the accent |
| `timeline` | `title`, `items`: `{ when, what }` | 2–6 items; italic dates over a hairline with accent dots; what ≤ 12 words |
| `process` | `title`, `items`: `{ title, body }` | ≤ 4 steps; each numeral is followed by a hairline arrow to the next step; body ≤ 25 / 40 |
| `comparison` | `title`, `left` and `right`: `{ title, items }` | ≤ 5 items a side, ≤ 12 words each; two halves divided by a hairline, the right title in the accent |
| `quote` | `text`, `who`? | ≤ 40 / 70 words, the speaker's exact words, centred under an accent quotation mark; `who` is typed |
| `image` | `src`, `alt`?, `caption`? | caption ≤ 20 words, in the italic beside the photo, which hangs in a hairline frame with a mat; the image (jpg, png, webp, gif or svg) sits next to deck.json |
| `team` | `items`: `{ name, role, photo? }`, `title`? | ≤ 6 people; each in a hairline portrait frame (the photo, or initials in the italic) |
| `closing` | `title`, `subtitle`?, `contact`? | title ≤ 10 words, contact ≤ 60 characters, typed under a short hairline (an address breaks only after @, / or a comma) |
| `wall-label` | `text`, `kicker`?, `who`?, `lines`?, `provenance`?, `comment`? | see below |

**wall-label**, the signature:

| field | what | limit (speaker / reading) |
|---|---|---|
| `text` | the object: an excerpt, a line from a letter, the words on a lid, set large in the frame | ≤ 40 / 70 words (the quote limit) |
| `kicker` | a typed line in the frame above it ("From the front page, 1931") | ≤ 6 words |
| `who` | the object's name, the first line of the label | ≤ 8 words |
| `lines` | up to 3 typed lines: date, medium, size, credit | each ≤ 8 words |
| `provenance` | where the object has been, typed in the accent | ≤ 20 / 30 words |
| `comment` | the curator's one line, in the italic under a hairline | ≤ 20 words |

Without `who`, `lines`, `provenance` and `comment`, the frame spans the stage on its own. The wall label carries no pin note: it is the pin note's large form. Over a limit, the build stops with exit 1 and names the slide (`slide 5: wall-label: line 2 at most 8 words, got 9`). Shorten the text; never move words into another field to dodge a limit. In other Sketo deck styles `wall-label` renders as `quote` (the text, with `who` as the speaker), with one warning; the label's other lines are dropped.

```json
{ "layout": "wall-label", "kicker": "Written on her glaze tin",
  "text": "Ash from the orchard, a cup of the lane's own clay, rainwater from the butt. Never the same twice, and never meant to be.",
  "who": "Tall jar with orchard-ash glaze", "lines": ["1983, stoneware, wood-fired", "Height 46 cm", "Gift of the artist, 2019"],
  "provenance": "Fired in the kiln's ninth season and kept in the workshop window until the artist gave it to us.",
  "comment": "The jar she called her best mistake: the ash ran further than she meant." }
```

**Kickers.** A `kicker` is at most 6 words, typed in the mono in the accent.

**Steps.** `steps: true` on bullets, columns, process, stats or timeline reveals the items one at a time.

**Emphasis.** In headlines and display text, `*word*` or `**word**` is set in the accent (the display face is already italic). In body text, `*word*` is set in the display italic (a title of a book or a newspaper) and `**word**` heavier.

### Look options

- **Palettes** (`style.palette`), muted first; every one is a single dark field:
  - `walnut` (the default): deep walnut brown, wheat ink, a terracotta pin;
  - `damson`: damson plum, straw ink, a sage pin;
  - `slate`: slate, chalk ink, an old-gold pin;
  - `navy`: the original deep periwinkle navy with primrose ink and a sea-green pin;
  - `vermilion`: the loud one, a vermilion field with cream ink and an apricot pin.

  An object works too: `{ "name": "slate", "accent": "#8FB3A0" }`. The accent is lifted along its own hue until it reads on the field (typed labels at 4.6:1, numerals and chart marks at 3:1 or more).
- **Fonts** (`style.fonts`); the display face is always a real italic file:
  - `gallery` (the default): Newsreader Italic, light and bookish, with DM Sans and Courier Prime;
  - `salon`: Fraunces Italic, softer and warmer (craft, food, personal essays), with Instrument Sans and Courier Prime;
  - `atelier`: Bodoni Moda Italic, a sharp Didone (fashion, art and design talks), with Work Sans and IBM Plex Mono.
- **Brand**: put a `brand.json` next to deck.json (or pass `--brand path|name`). Its ground becomes the field, its ink the type, its accent the typed labels, numerals and marks; quiet text and hairlines are mixed from the ink. Brand fonts that come with a file replace the headline and text faces (a brand headline face is set upright, as drawn, and measured in Chrome so it fits); the typed mono stays. `--brand none` turns the brand off; an explicit palette beats the brand's colours.

Type is sized to the content, between floors: 32 px for single-column text, item titles, names, figures and every typed content label (kickers, the quote's speaker, the contact, the wall label); 26 px for the bodies of columns, process, comparison and timeline items and chart labels; 24 px for team roles (24 px everywhere in reading density). Long words (URLs, long compounds) in narrow columns force smaller type; keep them for `contact` or the footnote.

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck [--palette slate] [--fonts atelier] [--brand none]
```

Exit codes:

- `0`: everything is written and every check passed.
- `1`: deck.json has a problem. The message names the slide and the limit, including the wall label's own limits. Fix it and run again.
- `2`: Chrome was not found. `deck.html` is written, but there is no PDF and there are no PNGs.
- `3`: a check failed. `quality-report.md` names the slide and the problem:
  - text leaving its frame;
  - text overlapping other text;
  - low contrast;
  - type below 24 px;
  - placeholder text.

  Shorten or rephrase that slide and run again. Don't stop at exit 3.

## 6. Check your own work

Open `contact-sheet.jpg`, then any slide PNG that looks off. Fix and rebuild if:
- a headline leaves one word alone on a line;
- two slides make the same point;
- the agenda lists a part the deck does not have;
- a number, date, quote, name or provenance isn't one the user gave;
- a slide feels empty (merge it with its neighbour).

Then tell the user where the files are and how to present:
- Open `deck.html`.
- Use the arrow keys to move.
- F is full screen.
- P opens the presenter view, with notes and a timer.
- O shows every slide.

Send `deck.pdf` to people who only need to read it.
