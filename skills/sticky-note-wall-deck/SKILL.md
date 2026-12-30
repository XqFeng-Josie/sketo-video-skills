---
name: sticky-note-wall-deck
description: Builds a workshop-wall slide deck of square sticky notes in muted yellow, pink, blue and green, on a whiteboard, cork, a painted wall or a dark felt board, with marker doodles and dot-vote stickers. Notes are written in a legible marker hand, and headings are a clean sans. The output is one self-contained HTML file, plus a vector PDF, a PNG of every slide and a contact sheet. Use it for workshop readouts, brainstorm and retro summaries, consultation results and team kick-offs, e.g. "turn our workshop wall into slides", "a deck from the retro board", "write up the consultation for the board", "slides that look like our sticky-note session".
---

# Sticky-note wall deck

A deck that looks like the wall after a good workshop. Square sticky notes hold the ideas. Each note has an adhesive strip and a softly curled bottom edge, and the notes sit at slight angles. Marker circles, underlines, arrows, ticks and stars mark the wall, and red dot stickers show the votes. Notes are written in a marker hand (Shantell Sans, Patrick Hand or Excalifont); headings use a clean sans (Figtree, Instrument Sans or DM Sans).

The output is:
- one `deck.html`, with fonts embedded, working offline, with a presenter view;
- `deck.pdf`;
- `slides/slide-NN.png`;
- `contact-sheet.jpg`;
- `cover.png`.

Every build is checked. The build fails, naming the slide, for any of these:
- text that overflows its note;
- low contrast;
- a doodle over words;
- type that is too small;
- a broken PDF or runtime.

Your job is the story and the words. The look is fixed: pick the right layout for each slide and keep the text short.

## 1. Check the tools

`node --version` must be 22 or newer. If it isn't, ask the user to install the LTS from https://nodejs.org.

Export and checks need Google Chrome, Chromium or Edge. The build finds it automatically, or you can set `CHROME_PATH`. No accounts or keys are needed.

## 2. Gather the material

Ask in one message for anything missing:
- what the deck is for and who it is for;
- the notes from the wall: a photo, a typed list or a doc;
- any dot-vote counts;
- the real numbers for any chart, stat or big number;
- whether it will be presented (`speaker`) or sent to be read (`reading`);
- a footer line and a wall, if they care.

Never invent notes, votes, numbers, quotes, names or results. If a slide needs something the user didn't give, ask for it or drop the slide.

## 3. Pick a story template

- **Workshop readout**: title, agenda, process (how we ran it), `note-board` (what the wall said, with votes), statement (the big picture), bignumber, bars or stats, comparison (today / after), columns (what we change first), timeline (the pilot), quote, closing.
- **Retro summary**: title, agenda, stats (the sprint), `note-board` (went well / didn't / try next), bars (the problem in numbers), section, bullets (the actions), process (the new routine), comparison (last time / next time), statement, closing.
- **Consultation or research report** (usually `reading`): title, section, `note-board` (the themes), bullets (what stood out), line (the trend), stats, columns (what we can do), bignumber (the cost), team, quote, timeline (what happens next), closing.

One idea per slide. Headlines are claims ("Most of the wait happens before the visit"), not labels ("Findings").

## 4. Write deck.json

The default location is `./deck/deck.json`. Common fields:
- `kicker`: ≤ 6 words, any layout. It is written in marker above the slide.
- `footnote`: ≤ 20 words.
- `notes`: speaker notes, any length.
- `steps: true`: reveals items one by one on bullets, columns, stats, process, timeline and note-board groups.
- `body`: reading density only, ≤ 60 words. A paragraph under the slide.

| layout | fields | limits (speaker / reading) |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`? | title ≤ 12 words on a big note; subtitle ≤ 24 words on a second note |
| `agenda` | `items`, `title`? | ≤ 6 items, ≤ 8 words each; one numbered note each |
| `section` | `title`, `number`?, `kicker`? | title ≤ 8 words; the number on a note |
| `statement` | `text`, `kicker`? | ≤ 25 / 45 words, on one large note |
| `note-board` | `title`, `items: [{ title, body, notes }]` | 2–3 groups; 1–4 notes a group, 4–9 in all; a note ≤ 8 / 12 words, as text or `{ text, votes }` with 0–5 votes; group `title` (the marker label) ≤ 4 words; group `body` (the takeaway under the notes) ≤ 10 / 14 words |
| `bullets` | `title`, `items` | ≤ 6 items, ≤ 14 / 24 words; on an easel sheet with dot bullets |
| `columns` | `title`, `items: [{ title, body }]` | ≤ 4 notes, title ≤ 6 words, body ≤ 30 / 50 |
| `bignumber` | `number`, `label`, `kicker`? | number ≤ 8 characters on a note; label ≤ 12 words |
| `stats` | `title`?, `items: [{ value, label }]` | ≤ 4 notes, value ≤ 8 characters, label ≤ 10 words |
| `bars` / `line` | `title`, `data: [{ label, value, highlight? }]`, `unit`? | bars 2–8, line 2–12 points, labels ≤ 16 characters; `highlight: true` on one bar colours it red |
| `timeline` | `title`, `items: [{ when, what }]` | 2–6 notes over a marker line, `what` ≤ 12 words |
| `process` | `title`, `items: [{ title, body }]` | ≤ 4 steps with marker arrows, body ≤ 25 / 40 |
| `comparison` | `title`, `left` and `right`: `{ title, items }` | ≤ 5 items a side, ≤ 12 words each |
| `quote` | `text`, `who`? | ≤ 40 / 70 words, the speaker's exact words |
| `image` | `src` (file next to deck.json), `caption`?, `alt`? | caption ≤ 20 words, on a note beside the print |
| `team` | `title`?, `items: [{ name, role, photo? }]` | ≤ 6 people; initials on a dot sticker when there's no photo |
| `closing` | `title`, `subtitle`?, `contact`? | title ≤ 10 words, contact ≤ 60 characters |

```json
{
  "title": "Front desk, rethought",
  "lang": "en",
  "style": { "palette": "whiteboard", "fonts": "marker", "density": "speaker" },
  "footer": "Riverside Family Clinic · Intake workshop",
  "slides": [
    { "layout": "title", "kicker": "Workshop readout", "title": "What slows patients down at the front desk", "subtitle": "Two hours, fourteen staff, one wall of sticky notes." },
    { "layout": "note-board", "title": "What the wall told us", "items": [
      { "title": "Before the visit", "body": "Fix the forms first; they touch everyone.", "notes": [{ "text": "Forms ask for the address twice", "votes": 5 }, "Nobody says how long the wait is"] },
      { "title": "At the desk", "body": "One queue, one sign, one screen.", "notes": [{ "text": "Two queues and only one sign", "votes": 4 }, "Staff re-type every referral"] }
    ] },
    { "layout": "closing", "title": "Fix the forms first, then the wait.", "contact": "ops@riverside-clinic.example" }
  ]
}
```

- `**bold**` and `*italic*` work in prose fields. On a note, bold words take the marker red.
- Over a limit, the build stops with exit 1 and names the slide. Shorten the text; never split it across fields to dodge a limit.
- Copy the wall's own words into the notes. Shorten them if they are too long, but keep their voice.

**Palettes** (`style.palette`), muted first:
- `whiteboard` (the default): a pale board with faint ghosts of erased marker;
- `cork`: a cork board;
- `plaster`: a warm painted wall;
- `slate`: a dark felt board for big screens and projectors;
- `studio`: brighter classic notes on a white wall, for posters and kids' events.

A top-level `"accent": "#hex"` changes the red marker.

**Fonts** (`style.fonts`):
- `marker`: Figtree with Shantell Sans;
- `felt`: Instrument Sans with Patrick Hand, a narrower felt-pen hand;
- `sketch`: DM Sans with Excalifont, the whiteboard-sketch hand.

**Brand**: a `brand.json` (`--brand path`, or `"brand": "brand.json"` in deck.json) maps onto the deck:
- its background becomes the wall;
- its ink becomes the headings and marker lines;
- its accents become the two markers;
- its display font, if it has a file, sets the headings.

The notes keep their muted stocks and the marker hand. An explicit palette wins over the brand.

The signature layout `note-board` falls back to `columns` in other Sketo deck styles, so the same deck.json still builds there: each group becomes a column, with its label as the title and its takeaway as the body.

Type is sized to the content: short text is set large, and long text steps down to a floor. The floors are:
- 32 px for single-column text, labels and note-board notes;
- 26 px for the bodies of columns, process, comparison and timeline notes;
- 24 px in reading density.

You don't pick sizes; you keep the text within the limits.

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
- `3`: a check failed. `quality-report.md` names the slide. It is usually text too long for its note; shorten it and rerun. Don't stop at 3.

## 6. Check your own work

Open `contact-sheet.jpg`, then any slide in `slides/` that looks crowded at full size. Fix and rebuild if:
- a headline leaves one word alone on a line;
- two slides make the same point;
- a note holds a sentence where three words would do;
- a vote count, number or quote isn't one the user gave you.

Then tell the user where the files are and list the slides, one line each. Explain how to present:
- open `deck.html` and use the arrow keys to move;
- P for the presenter view (notes and timer), O for the overview, F for full screen;
- send `deck.pdf` to people who only read.
