---
name: daisy-classroom-deck
description: Builds a friendly classroom or workshop slide deck on warm paper with hand-drawn daisies, forget-me-nots and lavender, scalloped number badges, ruled lines, a gingham ribbon and pencil underlines, set in a rounded display face with a very readable body face. Warm and cheerful without looking childish. The output is one self-contained HTML file, plus a vector PDF, a PNG of every slide and a contact sheet. Use it for teachers, course leads and community classes, e.g. "slides for parents' evening", "welcome deck for our pottery course", "induction slides for new volunteer tutors", "show the day plan hour by hour".
---

# Daisy classroom deck

A deck for the front of a classroom, a workshop or a community hall. The paper has a light grain. Cards are sheets of paper with a soft pen edge, and list rows sit on ruled lines. Scalloped badges carry the numbers. Hand-drawn daisies with uneven petals, forget-me-nots, lavender, leaves, a doodle star and a pencil underline fill the spare corners. Title, section and closing slides get a gingham ribbon along the top. The signature layout is a **schedule**: a day or a week set out as a lesson plan.

The output is:
- one `deck.html`, with fonts embedded, working offline, with a presenter view;
- `deck.pdf`;
- `slides/slide-NN.png`;
- `contact-sheet.jpg`;
- `cover.png`.

Every build is checked, and the build fails with the slide named for any of these:
- text that overflows its card or badge;
- low contrast;
- a flower over words;
- type that is too small;
- a broken PDF or runtime.

Your job is the story and the words. The look is fixed: pick the right layout for each slide and keep the text short.

## 1. Check the tools

`node --version` must be 22 or newer. If it isn't, ask the user to install the LTS from https://nodejs.org.

Export and checks need Google Chrome, Chromium or Edge. The build finds it automatically, or you can set `CHROME_PATH`. No accounts or keys are needed.

## 2. Gather the material

Ask in one message for anything missing:
- what the deck is for and who it is for;
- the lesson plan, course notes, doc or old deck;
- the times for any schedule, and the real numbers for any chart, stat or big number;
- whether it will be presented (`speaker`) or sent to be read (`reading`);
- a footer line and a palette, if they care.

Never invent numbers, times, quotes, names or results. If a slide needs something the user didn't give, ask for it or drop the slide. Write for the real audience: adult learners and parents are adults, so keep the tone warm but never babyish.

## 3. Pick a story template

- **Course welcome or first session**: title, agenda, `schedule` (how a day runs), section, bullets (house rules), process (how a thing is made), columns (what you'll make), stats, timeline (the weeks of the course), comparison (bring / we provide), quote, statement, closing.
- **Parents' evening or class update**: title, agenda, team (who's who), `schedule` (a typical day), columns (this term's topics), bignumber (the one habit), bars, process (how homework works), statement, timeline (dates for your diary), quote, closing.
- **Volunteer or staff induction** (usually `reading`): title, agenda, `schedule` (the induction day), section, stats, line, bullets (what good looks like), comparison (do / avoid), process (your first session), team (who to call), quote, closing.

One idea per slide. Headlines say something ("Every potter's first hundred pots are practice"), not just a label ("Notes").

## 4. Write deck.json

The default location is `./deck/deck.json`. Common fields:
- `kicker`: ≤ 6 words, on title, section, statement, bignumber and schedule.
- `footnote`: ≤ 20 words.
- `notes`: speaker notes, any length.
- `steps: true`: reveals items one by one on bullets, columns, stats, process, timeline and schedule.
- `body`: reading density only, ≤ 60 words. A paragraph under the slide.

| layout | fields | limits (speaker / reading) |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`? | title ≤ 12 words, subtitle ≤ 24; flowers on the right |
| `agenda` | `items` | ≤ 6 items, ≤ 8 words each; numbered badges on ruled lines |
| `section` | `title`, `number`? (set in a big badge), `kicker`? | title ≤ 8 words; a daisy and lavender instead of a number |
| `statement` | `text`, `kicker`? | ≤ 25 / 45 words |
| `schedule` | `title`, `items: [{ when, what, note?, highlight? }]`, `kicker`? | 3–6 slots; `when` ≤ 12 characters; `what` ≤ 6 / 9 words; `note` ≤ 10 / 16 words; `highlight: true` marks one slot |
| `bullets` | `title`, `items` | ≤ 6 items, ≤ 14 / 24 words; a ruled sheet with daisy bullets |
| `columns` | `title`, `items: [{ title, body }]` | ≤ 4 items, title ≤ 6 words, body ≤ 30 / 50 |
| `bignumber` | `number`, `label`, `kicker`? | number ≤ 8 characters, label ≤ 12 words |
| `stats` | `title`?, `items: [{ value, label }]` | ≤ 4 items, value ≤ 8 characters, label ≤ 10 words |
| `bars` / `line` | `title`, `data: [{ label, value, highlight? }]`, `unit`? | bars 2–8, line 2–12 points, labels ≤ 16 characters |
| `timeline` | `title`, `items: [{ when, what }]` | 2–6 items, `what` ≤ 12 words; a daisy chain across the slide |
| `process` | `title`, `items: [{ title, body }]` | ≤ 4 steps, body ≤ 25 / 40 |
| `comparison` | `title`, `left` and `right`: `{ title, items }` | ≤ 5 items a side, ≤ 12 words each |
| `quote` | `text`, `who`? | ≤ 40 / 70 words, the speaker's exact words |
| `image` | `src` (file next to deck.json), `caption`?, `alt`? | caption ≤ 20 words; the photo is mounted on paper with a gingham tape |
| `team` | `title`?, `items: [{ name, role, photo? }]` | ≤ 6 people; initials in a scalloped badge when there's no photo |
| `closing` | `title`, `subtitle`?, `contact`? | title ≤ 10 words, contact ≤ 60 characters |

```json
{
  "title": "Wheel and Wedge: beginners' pottery",
  "lang": "en",
  "style": { "palette": "buttercup", "fonts": "classroom", "density": "speaker" },
  "footer": "Wheel and Wedge clay studio",
  "slides": [
    { "layout": "title", "kicker": "Six Saturdays, starting today", "title": "Welcome to **beginners'** pottery" },
    { "layout": "schedule", "kicker": "Every Saturday", "title": "A day at the wheel", "items": [
      { "when": "9:30", "what": "Aprons on, kettle on", "note": "Find your shelf and grab a bag of clay" },
      { "when": "10:15", "what": "Your time on the wheel", "note": "Three tries each; we help you centre", "highlight": true },
      { "when": "12:00", "what": "Lunch in the yard" }
    ] },
    { "layout": "closing", "title": "Let's get muddy", "contact": "hello@wheelandwedge.example" }
  ]
}
```

- `**bold**` and `*italic*` work in prose fields. In headlines, bold words take the accent colour.
- Over a limit, the build stops with exit 1 and names the slide. Shorten the text; never split it across fields to dodge a limit.
- A schedule needs at least 3 slots and takes at most 6. For a longer day, split it into a morning and an afternoon slide. Times are short (`9:30`, `10:15-11:00`); put detail in the `note`.

**Palettes** (`style.palette`), soft and muted first:
- `buttercup` (the default): cream paper, sage and buttercup;
- `chalk`: chalk-blue paper, slate blue and butter;
- `blush`: blush paper, rose and sage;
- `meadow`: pale sage paper, terracotta and leaf green;
- `chalkboard`: a dark green board with chalk-yellow type and paper cards; good on projectors;
- `crayon`: bright primary-school red, blue and yellow, for young children's classes only.

A top-level `"accent": "#hex"` changes the accent colour.

**Fonts** (`style.fonts`):
- `classroom`: Fredoka with Lexend, a face designed for easy reading;
- `notebook`: Nunito with Atkinson Hyperlegible Next, the most legible for mixed or low-vision audiences;
- `workshop`: Baloo 2 with Figtree.

**Brand**: a `brand.json` (`--brand path`, or `"brand": "brand.json"` in deck.json) maps onto the deck:
- its background becomes the paper;
- its ink becomes the type and pen lines;
- its accent becomes the badges and big numbers.

The flowers keep their own colours. An explicit palette wins over the brand.

The signature layout `schedule` falls back to `timeline` in other Sketo deck styles, so the same deck.json still builds there: each slot becomes a timeline stop, and the notes are dropped.

Type is sized to the content: short text is set large, and long text steps down to a floor. The floor is 32 px for single-column text, labels and schedule lines, and 26 px for the bodies of columns, process, comparison and timeline items (24 px in reading density). You don't pick sizes; you keep the text within the limits.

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
- `3`: a check failed. `quality-report.md` names the slide. It is usually text too long for its card; shorten it and rerun. Don't stop at 3.

## 6. Check your own work

Open `contact-sheet.jpg`, then any slide in `slides/` that looks crowded at full size. Fix and rebuild if:
- a headline leaves one word alone on a line;
- two slides make the same point;
- a schedule slot carries a paragraph where a few words would do;
- a number or time isn't one the user gave you.

Then tell the user where the files are and list the slides, one line each. Explain how to present:
- open `deck.html` and use the arrow keys to move;
- P for the presenter view (notes and timer), O for the overview, F for full screen;
- send `deck.pdf` to people who only read.
