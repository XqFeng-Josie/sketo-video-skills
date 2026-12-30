---
name: ruled-table-deck
description: Builds a ruled, tabular slide deck in an editorial-catalogue style (heavy and hairline rules, index numbers, mono metadata columns, a large display face against small mono labels, on muted paper and ink) as one self-contained HTML file that presents offline, plus a vector PDF and a PNG of every slide. Its signature is the index table, a ruled table of 3 to 8 numbered rows with a term, a description and a metadata column. Use for catalogue and range launches, spec and design reviews, annual and committee reports, product and parts overviews, e.g. "make a catalogue-style deck", "a deck that looks like a spec sheet", "ruled table slides", "an editorial deck with an index of our products", "turn this report into a clean, tabular presentation".
---

# Ruled table deck

A deck that looks like a well-set index or spec sheet. Every slide is a ruled sheet: a mono running head over a hairline, the content between heavy rules with hairlines between rows, and a mono foot with the page number. Titles are set large in a display face; numbers, references and page numbers are set small in mono. Index numbers and one accent mark what matters. Palettes are muted paper and ink.

The running head knows where it is: tables, charts and images are numbered as in a printed catalogue (Table 2, Fig. 1, Plate 1), other slides name the section they belong to, the cover lists the sections with their pages, and each section slide gives its page range.

The output is one `deck.html` (fonts and images inside, works offline, arrow keys to present, P for the presenter view, O for the overview), plus `deck.pdf` (vector, one page per slide), `slides/slide-NN.png`, `contact-sheet.jpg` and `cover.png`.

Your job is the story and the words. The look is fixed: pick the right layout for each slide and keep the text short.

## 1. Check the tools

```bash
node --version
```

Needs Node.js 22 or newer; if it is missing or older, ask the user to install the current LTS from nodejs.org and stop. The PDF, PNGs and checks use Google Chrome or Chromium, which the build finds by itself (or set `CHROME_PATH`). Without Chrome the build still writes `deck.html` and exits with code 2. No accounts or API keys.

## 2. Gather the material

Ask in one message for anything missing:

- **What the deck is for and who sees it** (stockists at a trade preview, a council committee, an engineering review) and roughly how many slides (default 10 to 14).
- **The content**: notes, a report, a parts list, a price list, metrics. Use only facts and numbers the user gives you.
- **Presented or read?** Presented decks use `speaker` density (the default). Decks people read alone use `reading`, which allows longer text and a `body` paragraph per slide.
- **Look** (optional): a palette, a font pairing, an accent colour, or their `brand.json`.

Never invent metrics, prices, quotes, names or dates. If a slide needs a number the user didn't give, ask for it or leave the slide out.

## 3. Plan the story

One idea per slide. Headlines are claims ("Six lamps join the range"), not labels ("Products"). Use `section` slides to split the deck into two to four parts: the cover then lists them as contents with page numbers, and the running head names the section on every slide after it. An `agenda` whose items are the section titles word for word shows the page of each.

Three story templates that suit this style:

**Range or catalogue launch** (stockists, buyers, a sales team): `title`, `agenda` of the sections, `section`, `index-table` of the new products with prices or codes in the metadata column, `image` of one product drawing or photo, `section`, `bars` of last year's sales by region or channel, `bignumber` for the headline figure, `quote` from a customer, `section`, `comparison` of old and new terms, `timeline` of the dates that matter, `closing` with how to order.

**Annual or committee report** (read alone, `reading` density): `title` with a `body` on scope and sources, `statement` of the year in one sentence, `section`, `stats` at a glance, `index-table` of the main categories with counts, `line` of the trend, `section`, `process` of how the work gets done, `bars` by area, `columns` of causes or findings, `timeline` of next year, `bullets` of what you ask to be approved, `closing` with contacts.

**Design or spec review** (engineers and leadership): `title`, `agenda`, `section`, `index-table` of the parts or requirements with the spec in the metadata column and the open one marked, `stats` against targets, `image` of the drawing, `section`, `line` of a test result, `comparison` of two options tested, `quote` from a tester, `section`, `bullets` of open items, `team` of owners, `closing` with the decision date.

## 4. Write deck.json

Default location `./deck/deck.json`.

```json
{
  "title": "Hollis & Vane spring 2027 trade preview",
  "lang": "en",
  "footer": "Hollis & Vane · Trade preview",
  "style": { "palette": "paper", "fonts": "index", "density": "speaker" },
  "slides": [
    { "layout": "title", "kicker": "Spring 2027 trade preview", "title": "Six new lamps, and an easier way to stock them", "subtitle": "What joins the catalogue in March and how ordering changes." },
    { "layout": "section", "number": "01", "title": "The new collection" },
    { "layout": "index-table", "title": "Six lamps join the range", "labels": { "title": "Lamp", "body": "What it is", "meta": "Trade price" }, "mark": 4,
      "items": [
        { "no": "201", "title": "Ferrule desk lamp", "body": "Spun-steel shade on a weighted brass base.", "meta": "£148" },
        { "no": "202", "title": "Wren pendant", "body": "A small opal-glass globe for low ceilings.", "meta": "£96" },
        { "no": "203", "title": "Callow floor lamp", "body": "Linen drum on an oak column.", "meta": "£212" },
        { "no": "204", "title": "Pike wall light", "body": "Swing-arm sconce with a plug-in cord.", "meta": "£118" } ],
      "extra": [
        { "no": "205", "title": "Tallis table lamp", "body": "Pleated paper shade on a ceramic base.", "meta": "£134" } ] },
    { "layout": "closing", "title": "Orders open on 1 March", "contact": "trade@hollisvane.example" }
  ]
}
```

Every slide may also have `notes` (speaker notes, shown in the presenter view), `footnote` (a source or caveat, 20 words at most) and, in `reading` density only, `body` (60 words at most). `steps: true` reveals the items one at a time on bullets, columns, process, stats, timeline and `index-table`.

Layouts (limits are speaker / reading; the build stops with exit 1 and names the slide when one is over):

| layout | fields | limits |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`? | title 12 words, subtitle 24 |
| `agenda` | `items` (strings) | 6 items, 8 words each |
| `section` | `title`, `number`?, `kicker`? | title 8 words |
| `statement` | `text`, `kicker`? | 25 / 45 words |
| `bullets` | `title`, `items` | 6 items, 14 / 24 words each |
| `columns` | `title`, `items`: `{ title, body }` | 4 items, title 6 words, body 30 / 50 |
| `bignumber` | `number`, `label`, `kicker`? | number 8 characters, label 12 words |
| `stats` | `items`: `{ value, label }`, `title`? | 4 items, value 8 characters, label 10 words |
| `bars` | `title`, `data`: `{ label, value }`, `unit`? | 2 to 8 points, labels 16 characters |
| `line` | `title`, `data`, `unit`? | 2 to 12 points, labels 16 characters |
| `timeline` | `title`, `items`: `{ when, what }` | 2 to 6 items, what 12 words |
| `process` | `title`, `items`: `{ title, body }` | 4 items, body 25 / 40 |
| `comparison` | `title`, `left` and `right`: `{ title, items }` | 5 items a side, 12 words each |
| `quote` | `text`, `who`? | 40 / 70 words, the speaker's exact words |
| `image` | `src`, `caption`?, `alt`? | caption 20 words; jpg, png, webp, gif or svg next to deck.json |
| `team` | `items`: `{ name, role, photo? }`, `title`? | 6 people, name 4 words, role 6 |
| `closing` | `title`, `subtitle`?, `contact`? | title 10 words, contact 60 characters |
| `index-table` | `title`, `kicker`?, `items` and `extra`?: `{ title, body, meta?, no? }`, `labels`?, `mark`? | 3 to 7 rows (speaker) or 3 to 8 (reading); see below |

### The index table

`index-table` is this style's own layout: a ruled table with a number, a term, a description and an optional metadata column, under mono column heads.

- **Rows**: `items` holds the first 1 to 4 rows and `extra` the rest: 3 to 7 rows in `speaker` density, 3 to 8 in `reading`. Each row needs `title` (the term) and `body` (the description); `meta` (24 characters: a price, a code, a count, a spec) and `no` (4 characters: a code like `A3` or `204`; rows are numbered 01, 02 … otherwise) are optional.
- **Words per row**, by density and row count. A presented table keeps its terms at 40 px or more and its descriptions at 32 px or more, so speaker rows are short:

  | density | rows | title | body | type at the limits |
  |---|---|---|---|---|
  | speaker | 3 to 4 | 6 words | 12 words | terms ≥ 40 px, descriptions ≥ 32 px |
  | speaker | 5 to 7 | 3 words | 6 words | terms ≥ 40 px, descriptions ≥ 32 px |
  | reading | 3 to 4 | 6 words | 24 words | 24 px or more |
  | reading | 5 to 6 | 6 words | 16 words | 24 px or more |
  | reading | 7 to 8 | 4 words | 10 words | 24 px or more |

  Fewer, shorter rows are set larger (up to 60 px terms and 44 px descriptions). For a longer list, split it over two slides or use `reading` density.
- **`labels`**: the column heads, `{ "no": "Ref.", "title": "Part", "body": "Choice and why", "meta": "Spec" }`, 18 characters each; the defaults are No., Entry, Description and Note.
- **`mark`**: a row number (1 to 8) to set off on a tint, for the row the audience should look at.
- In another Sketo deck style the slide renders as `columns` with the `items` only; put the rows that matter most in `items`.

In `speaker` density a `comparison` keeps its items at 26 px or more; if twelve-word items on five rows a side cannot fit, the build stops (exit 1) naming the slide: shorten the longest items. `bars` draws a ruled bar table, longest bar in the accent; negative values switch to a column chart. `unit` is a currency (`"$"`, `"£"`, `"€"`, `"¥"`), optionally with a scale (`"£k"`, `"$M"`, `"k"`, `"bn"`) so values read `£65k`, `"%"`, or a word (`"min"`, `"trees"`); values are numbers. `title` is the deck's name (the running head and presenter view use it; past 56 characters it is shortened in the running head). `footer` runs along every slide's foot with the page number. Write in the language of the user's material and set `lang`; the faces cover Latin script.

### Look options

- **Palettes** (`style.palette`): `paper` (warm paper, black ink and an oxide red, the default), `ledger` (pale green-grey ledger paper with bottle green), `slate` (cool grey with ink blue), `carbon` (dark: warm black with amber), `manila` (a manila-folder yellow with deep red; the loudest).
- **Fonts** (`style.fonts`): `index` (Newsreader, a book serif, with Instrument Sans and IBM Plex Mono; the default), `grotesk` (Archivo at heavy weight with Geist Mono: a technical, catalogue-of-tools feel), `modern` (Bodoni Moda, a high-contrast Didone, with Geist and Geist Mono: fashion and luxury catalogues; best on `carbon` or `paper`).
- **Accent**: a top-level `"accent": "#2F6F5E"` recolours index numbers, the marked row and the highlighted bar. Small accent text is lifted automatically until it reads.
- **Brand**: `--brand path/to/brand.json` (or a `brand.json` in the project) maps the brand's ground, ink and accents and any brand fonts with a file the licence lets the deck embed (brand support: full).

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck
```

Options: `--palette carbon`, `--fonts grotesk`, `--brand path|name|none`, `--no-export` (deck.html only).

Exit codes:

- `0`: `deck.html`, `deck.pdf`, `slides/`, `contact-sheet.jpg` and `cover.png` are ready, and every check passed.
- `1`: deck.json has problems; each message names the slide. Fix them and build again.
- `2`: Chrome is missing or would not start; `deck.html` is ready, but there is no PDF or PNGs (see step 1).
- `3`: a check failed (text overflow, contrast, overlap, type size, a placeholder left in, a missing font or image); `quality-report.md` names the slide. Shorten or change that slide and build again. Don't stop at exit 3.

## 6. Check your own work

Open `contact-sheet.jpg` and look at every slide. Fix and rebuild if:

- a headline breaks with one word alone on its last line (rephrase it);
- an index table's descriptions are much longer in some rows than others (even them out, so the rows read as a table);
- two slides make the same point;
- a number, price or code on a slide isn't one the user gave you.

Then tell the user where the files are, list the slides in one line each, and explain: open `deck.html`, press F for full screen and the arrow keys to move; P opens the presenter view with notes and a timer; send `deck.pdf` to people who will only read it.
