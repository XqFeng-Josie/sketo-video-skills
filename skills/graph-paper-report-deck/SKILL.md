---
name: graph-paper-report-deck
description: Builds a slide deck that looks like a research or trend report printed in one ink on cream graph paper. The 40 px grid shows behind every slide and is the layout system; headlines are a light serif with one phrase highlighted in a solid ink block, labels are a typewriter mono, and colour comes only as solid ink blocks, a pale tint of the ink and outlined boxes. Data is counted in squares on the page's own grid, and a stair-stepped scanline column is the one ornament. Its signature slide is a ranked index whose values are counted in grid squares. The output is one self-contained HTML file, plus a vector PDF, a PNG of every slide and a contact sheet. Use it for research summaries, trend reports, survey results, policy briefings and member organisations' annual reviews, e.g. "turn our study into a deck for the council", "a trend report deck", "our annual review on graph paper", "a calm one-colour data deck".
---

# Graph-paper report deck

A report printed in one ink on cream paper. The graph-paper grid (40 px squares, the ink at low opacity) is behind every slide, and everything sits on it: margins, blocks, cards, table rows and chart cells. Pine green is the default ink; there are four more.

Headlines are a light display serif. A phrase you mark with `*asterisks*` sits in a solid ink block, like a riso highlight ("Cooler streets, *one street* at a time"). Text is a plain grotesque, and labels, running heads and page numbers are a typewriter mono. Colour comes in three kinds of block only: solid ink with paper-coloured type, a pale tint of the ink, and a 2 px outlined box. The one ornament is a stair-stepped column of vertical scanlines.

Data is counted on the page's own grid where it can be:
- a percentage big number gets a 10 × 10 waffle of squares (one square is 1%);
- bar charts are cut into grid cells;
- the timeline is a row of grid cells with one filled square per stop;
- the signature slide, `square-index`, is a ranked list whose values are counted in grid squares, filled for "on" and outlined for "off".

The output is:
- one `deck.html`, with fonts embedded, working offline, with a presenter view;
- `deck.pdf`;
- `slides/slide-NN.png`;
- `contact-sheet.jpg`;
- `cover.png`.

Every build is checked, and the build fails with the slide named for any of these:
- text that runs out of its block, card or table;
- text over the ornament or over other text;
- low contrast;
- type that is too small;
- a broken PDF or runtime.

Your job is the story and the words. The look is fixed: pick the right layout for each slide and keep the text short.

## 1. Check the tools

`node --version` must be 22 or newer. If it isn't, ask the user to install the LTS from https://nodejs.org.

Export and checks need Google Chrome, Chromium or Edge. The build finds it automatically, or you can set `CHROME_PATH`. No accounts or keys are needed.

## 2. Gather the material

Ask in one message for anything missing:
- what the deck is for and who it is for;
- the notes, report or old deck;
- the real numbers for any chart, stat, index or big number;
- whether it will be presented (`speaker`) or sent to be read (`reading`);
- a footer line (the publication or organisation works well) and a palette, if they care.

Never invent numbers, quotes, names or results. If a slide needs a figure the user didn't give, ask for it or drop the slide.

## 3. Pick a story template

The three templates are in `templates/`:
- **Research summary** (`research-summary.json`; a study, survey or evaluation for decision-makers): title, agenda, section, stats (the study in numbers), section, bignumber (a percentage, drawn as a waffle), bars, `square-index` (what worked, counted by place), comparison (before and after), section, timeline (the recommendations), closing (the ask).
- **Trend index** (`trend-index.json`; usually `reading`): title, statement (how a trend is counted), `square-index` (the signals and their momentum), columns (the forces behind them), line, stats, process (how a signal is scored), bullets (what practitioners said), timeline (what to watch), closing.
- **Annual review** (`annual-review.json`; a co-op, club, charity or small organisation): title, quote, section, stats, bignumber, `square-index` (what members do most), process (how a session works), section, timeline (how we got here), team, closing.

One idea per slide. Headlines are claims ("Bare asphalt runs *18 °C* hotter"), not labels ("Temperatures"). Highlight one short phrase (one to three words) in most headlines; it never breaks across lines, so keep it short.

## 4. Write deck.json

The default location is `./deck/deck.json`. Common fields:
- `kicker`: ≤ 6 words. A mono label above the headline.
- `footnote`: ≤ 20 words. A quiet line above the foot rule (a source, a definition).
- `notes`: speaker notes, any length.
- `steps: true`: reveals items one by one on bullets, columns, stats, process and timeline.
- `body`: reading density only, ≤ 60 words. A paragraph beside or under the slide's main content.

| layout | fields | limits (speaker / reading) |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`? | title ≤ 12 words, subtitle ≤ 24; the ink block counts the deck's parts (agenda items or sections; with neither, the cover has no numeral), and 2–4 of them become a contents strip |
| `agenda` | `items` | ≤ 6 items, ≤ 8 words each; numbered ruled rows beside an ink block |
| `section` | `title`, `number`?, `kicker`? | title ≤ 8 words; a big numeral in an ink block, and one grid cell per section, filled up to this one |
| `statement` | `text`, `kicker`? | ≤ 25 / 45 words, set large in the serif |
| `bullets` | `title`, `items` | ≤ 6 items, ≤ 14 / 24 words; ruled rows with ink number chips |
| `columns` | `title`, `items: [{ title, body }]` | ≤ 4 items, title ≤ 6 words, body ≤ 30 / 50; an ink card, outlined cards and a tint card |
| `bignumber` | `number`, `label`, `kicker`? | number ≤ 8 characters, label ≤ 12 words; a percentage such as `37%` is drawn as a 10 × 10 waffle |
| `stats` | `title`?, `items: [{ value, label }]` | ≤ 4 items, value ≤ 8 characters, label ≤ 10 words; four make a 2 × 2 grid |
| `bars` / `line` | `title`, `data: [{ label, value, highlight? }]`, `unit`? | bars 2–8, line 2–12 points, labels ≤ 16 characters; bars are cut into grid cells, the line has square points |
| `timeline` | `title`, `items: [{ when, what }]` | 2–6 items, `what` ≤ 12 words; a row of grid cells with a filled square at each stop |
| `process` | `title`, `items: [{ title, body }]` | ≤ 4 steps, body ≤ 25 / 40; numbered boxes, the last one in ink |
| `comparison` | `title`, `left` and `right`: `{ title, items }` | ≤ 5 items a side, ≤ 12 words each; a tint column against an ink column, row by row |
| `quote` | `text`, `who`? | ≤ 40 / 70 words, the speaker's exact words; `who` as "Name, role" fills a "Said by" box |
| `image` | `src` (file next to deck.json), `caption`?, `alt`? | caption ≤ 20 words; the photo framed on the grid, the caption in the serif beside it |
| `team` | `title`?, `items: [{ name, role, photo? }]` | ≤ 6 people; initials in an ink square when there's no photo |
| `closing` | `title`, `subtitle`?, `contact`? | title ≤ 10 words, contact ≤ 60 characters, set in an ink strip |

**`square-index`**, the signature: a ranked list whose values are counted in grid squares on the page's own grid, with a stair-stepped scanline column at the right.

| field | what | limit (speaker / reading) |
|---|---|---|
| `title` | the headline; `*phrase*` is highlighted | ≤ 10 words; one line reads best |
| `data` | `{ label, value, note?, highlight? }`, in rank order | 2–6 / 2–5 rows; label ≤ 16 characters (a short name), note ≤ 6 words, value 0 or more |
| `of` | the number of squares, when each square is one of something ("cities, out of 12") | a whole number from 2 to 16; every value at most `of` |
| `unit` | the unit of the values (`%`, `£k`, `cities`) | as for bars |
| `kicker` | a mono label above the headline | ≤ 6 words |

Without `of`, whole numbers up to 16 are counted one square each; anything else takes a round step (1, 2 or 5 times a power of ten) so the largest value fits in 16 squares, and the column head says what a square is worth ("Each square = 5%"). A fraction fills part of a square. Over a limit, the build stops with exit 1 and names the slide (`slide 7: square-index: 2 to 6 rows in speaker density, got 7`). In other Sketo deck styles `square-index` falls back to `bars`, so the same deck.json still builds there.

```json
{
  "title": "Cooler streets: urban heat summary 2026",
  "lang": "en",
  "footer": "Field Notes Lab · Urban heat report",
  "style": { "palette": "pine", "fonts": "report", "density": "speaker" },
  "slides": [
    { "layout": "title", "kicker": "Report / six cities, one summer", "title": "Cooler streets, *one street* at a time", "subtitle": "What 212 measured streets tell us about shade and surfaces." },
    { "layout": "bignumber", "kicker": "Shade at the hottest hour", "number": "14%", "label": "of the 212 streets had half their pavement shaded at 2 pm." },
    { "layout": "square-index", "kicker": "What cooled a street", "title": "Five fixes, counted by *city*", "of": 6,
      "data": [
        { "label": "Street trees", "value": 6, "note": "Worked in every city." },
        { "label": "Shade sails", "value": 5, "note": "Fast to fit over bus stops." },
        { "label": "Pale paving", "value": 4, "note": "Cooler, but more glare." }
      ] },
    { "layout": "closing", "title": "Shade is *infrastructure*", "contact": "fieldnoteslab.example/heat" }
  ]
}
```

- `*phrase*` in a headline, card title or quote sits in an ink block; in body text it is underlined. `**bold**` is bold.

**Palettes** (`style.palette`), each one ink on paper plus a pale tint of it, muted first:
- `pine` (the default): deep pine green on cream;
- `indigo` (Indigo Riso): indigo on newsprint;
- `oxide` (Oxide Red): oxide red on warm paper;
- `graphite`: near-black on grey paper;
- `cobalt` (Electric Cobalt): the loud original electric blue; for posters and launches.

A top-level `"accent": "#hex"` changes the ink of the blocks, cells, bars and scanlines (lifted to 3:1 on the paper if it is too light); the type stays in the palette's ink.

**Fonts** (`style.fonts`):
- `report` (the default): Source Serif 4 (light, display optical size) for headlines and numbers, Work Sans for text, IBM Plex Mono for labels;
- `drafting`: Space Grotesk throughout, with JetBrains Mono; an engineering-notebook feel.

**Brand**: a `brand.json` (`--brand path`, or `"brand": "brand.json"` in deck.json) gives the paper (its background), the type (its ink) and the blocks (its accent). Brand fonts with a file replace the headline and text faces; the mono stays. An explicit palette wins over the brand.

Type is sized to the content: short text is set large, and long text steps down to a floor: 32 px for single-column text and for labels that are content (card titles, dates, values, row names), 26 px for the bodies of columns, process, comparison and timeline items (index notes stay at 32), 24 px for team roles (24 px in reading density). You don't pick sizes; you keep the text within the limits.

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
- `3`: a check failed. `quality-report.md` names the slide. It is usually text too long for its card or row; shorten it and rerun. Don't stop at 3.

## 6. Check your own work

Open `contact-sheet.jpg`, then any slide in `slides/` that looks crowded at full size. Fix and rebuild if:
- a highlighted phrase is more than three words, or every headline has one (use it where it lands the point);
- a headline leaves one word alone on a line;
- two slides make the same point;
- a `square-index` has an `of` that is not a real total, or values that are not ranked;
- a number isn't one the user gave you.

Then tell the user where the files are and list the slides, one line each. Explain how to present:
- open `deck.html` and use the arrow keys to move;
- P for the presenter view (notes and timer), O for the overview, F for full screen;
- send `deck.pdf` to people who only read.
