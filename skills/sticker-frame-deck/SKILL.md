---
name: sticker-frame-deck
description: Builds a friendly, flat-colour slide deck where every slide sits inside a thick coloured frame and die-cut stickers are slapped on top (star bursts, wavy badges, labels, speech bubbles, arrows, hearts, bolts, icon dots, with a white kiss-cut edge and a soft lift shadow), as one self-contained HTML file plus a vector PDF, a PNG of every slide and a contact sheet. Use for kickoffs and all-hands, school and community evenings, team updates and quarterly reviews that should feel warm and clear, e.g. "make a fun kickoff deck from these notes", "slides for our parents' evening", "turn this review into a deck the leadership team can read".
---

# Sticker frame deck

A deck that looks like a well-made zine page: each slide is a cream page inside a thick coloured frame, the type is big and confident, cards are paper with an ink keyline and a flat offset block in the frame colour, and a few die-cut stickers sit on top: a star burst, a wavy badge, a label, a speech bubble, an arrow, numbered dots. The palettes are muted (sage, clay, harbour navy, a dark cocoa) with one louder option. The output is one `deck.html` (fonts embedded, offline, presenter view), `deck.pdf`, `slides/slide-NN.png`, `contact-sheet.jpg` and `cover.png`. Every build is checked: text that overflows its card, low contrast, a sticker over words, too-small type, a broken PDF or runtime all fail the build with the slide named.

Your job is the story and the words. The look is fixed; pick the right layout per slide and keep text short.

## 1. Check the tools

`node --version` must be 22 or newer (else ask the user to install the LTS from https://nodejs.org). Export and checks need Google Chrome, Chromium or Edge, found automatically (or set `CHROME_PATH`). No accounts or keys.

## 2. Gather the material

Ask in one message for anything missing: what the deck is for and who sees it; the notes, doc or old deck; the real numbers for any chart, stat or big number; whether it will be presented (`speaker`) or sent to read (`reading`); a footer line and a palette if they care (the frame colour comes with the palette).

Never invent numbers, quotes, names or results. If a slide needs a figure the user didn't give, ask or drop the slide. Sticker words are the user's words too: a sticker that says "3x faster" needs a 3x the user gave you.

## 3. Pick a story template

- **Kickoff or all-hands**: title, agenda, `sticker-card` (the one sentence), stats (where we start), columns (what ships, with `steps`), bars, section, process (how the weeks run), timeline, quote, team (who owns what), bignumber (how we'll know), closing.
- **School, club or community evening**: title, `sticker-card` (the one rule), stats (last time), process (how it works), comparison (try this / skip this), bullets (safety, with `steps`), timeline (key dates), bignumber, quote, team (who to ask), closing.
- **Review sent to read** (`reading`): title, agenda, stats (the period in numbers), `sticker-card` (the change that mattered), line, bars, comparison (before / now), section, bullets (still open), timeline (the plan), team, closing. Use `body` for the one paragraph a reader needs under each slide.

One idea per slide. Headlines are claims ("Median first reply fell every month"), not labels ("Data").

## 4. Write deck.json

Default location `./deck/deck.json`. Common fields: `kicker` (≤ 6 words, any layout), `footnote` (≤ 20 words), `notes` (speaker notes, any length), `steps: true` (reveal items one by one on bullets, columns, stats, process and timeline), `body` (reading density only, ≤ 60 words, a paragraph under the slide).

| layout | fields | limits (speaker / reading) |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`? | title ≤ 12 words, subtitle ≤ 24; a sticker cluster beside it |
| `agenda` | `items`, `title`? (default "Agenda") | ≤ 6 items, ≤ 8 words each; numbered dot stickers |
| `section` | `title`, `number`? (on a big wavy badge), `kicker`? | title ≤ 8 words |
| `statement` | `text`, `kicker`? | ≤ 25 / 45 words |
| `sticker-card` | `text`, `kicker`?, `stickers`? (1–3, below) | text as statement |
| `bullets` | `title`, `items` | ≤ 6 items, ≤ 14 / 24 words; check-mark stickers |
| `columns` | `title`, `items: [{ title, body }]` | ≤ 4 items, title ≤ 6 words, body ≤ 30 / 50 |
| `bignumber` | `number`, `label`, `kicker`? | number ≤ 8 characters, label ≤ 12 words |
| `stats` | `title`?, `items: [{ value, label }]` | ≤ 4 items, value ≤ 8 characters, label ≤ 10 words |
| `bars` / `line` | `title`, `data: [{ label, value }]`, `unit`? | bars 2–8, line 2–12 points, labels ≤ 16 characters; the largest bar is highlighted |
| `timeline` | `title`, `items: [{ when, what }]` | 2–6 items, `what` ≤ 12 words |
| `process` | `title`, `items: [{ title, body }]` | ≤ 4 steps, body ≤ 25 / 40; arrow stickers between steps |
| `comparison` | `title`, `left` and `right`: `{ title, items }` | ≤ 5 items a side, ≤ 12 words each; the right side is the one you recommend; a small "vs" burst sits between the two cards |
| `quote` | `text`, `who`? | ≤ 40 / 70 words, the speaker's exact words |
| `image` | `src` (file next to deck.json), `caption`?, `alt`? | caption ≤ 20 words; the photo is framed like a sticker |
| `team` | `title`?, `items: [{ name, role, photo? }]` | ≤ 6 people; initials on a dot sticker when there's no photo |
| `closing` | `title`, `subtitle`?, `contact`? | title ≤ 10 words, contact ≤ 60 characters |

**`sticker-card`**, this style's signature: one big statement on a card, with 1–3 stickers on its corners (top right, then bottom left, then bottom right). Each sticker is `{ "shape": …, "word": … }` or `{ "shape": …, "icon": … }`:

- `shape`: `burst` (default), `badge`, `dot`, `label`, `bubble`, `arrow`, `heart`, `bolt`.
- `word`: at most 2 words and 12 characters. On a `burst` or `badge` each word sits on its own line, at most 9 characters; a `dot` holds at most 5 characters ("-20%", "Q3"); a `label` needs a word; an `arrow` may carry a word ("Routing") or none; `heart` and `bolt` take none. Use the label, bubble or arrow for longer words. A line break inside a word is read as a space; the style decides where a round sticker breaks.
- `icon` (instead of a word, on burst, badge, dot or bubble): `check`, `smile`, `sparkle`, `heart`, `dots`, `quote`, `arrowUp`, `star`.
- Without `stickers` the card gets one star burst.

Anything outside these limits stops the build (exit 1) and names the slide. Elsewhere the stickers are chosen by the style (icons and numbers only, never invented words).

```json
{
  "title": "Pocket summer launch kickoff",
  "lang": "en",
  "style": { "palette": "sage", "fonts": "bricolage", "density": "speaker" },
  "footer": "Pocket · Summer launch kickoff",
  "slides": [
    { "layout": "title", "kicker": "Launch kickoff · June", "title": "Shared budgets ship on July 14", "subtitle": "Six weeks, three teams, one rule." },
    { "layout": "sticker-card", "kicker": "The one sentence", "text": "Couples asked for it more than anything else: one budget, two phones, no spreadsheets.",
      "stickers": [{ "shape": "burst", "word": "Top ask" }, { "shape": "bubble", "word": "1,240 votes" }, { "shape": "dot", "icon": "heart" }] },
    { "layout": "closing", "title": "See you at Friday demo", "contact": "amara@pocket.example" }
  ]
}
```

`footer` runs along the bottom band of the frame on every slide, with the page number. `**bold**` and `*italic*` work in prose fields. Over a limit, the build stops (exit 1) and names the slide; shorten, never split text across fields to dodge a limit.

**Palettes** (`style.palette`): `sage` (default: sage frame, cream page, terracotta, ochre and dusty-blue stickers), `clay` (terracotta frame, teal, butter and blush stickers), `harbour` (navy frame, coral, pale blue and mustard), `cocoa` (dark page in a mustard frame), `pop` (the loud one: tomato frame, cobalt, sunflower and pink). A top-level `"accent": "#hex"` changes one of the three sticker inks and the accent type (kickers, big numbers); it does not change the frame. The frame colour comes from the palette, or from a brand's second colour (`accent2`), or a deeper tone of its accent when it has none. **Fonts** (`style.fonts`): `bricolage` (Bricolage Grotesque + Instrument Sans, default), `archivo` (Archivo throughout, wider and plainer), `serif` (Young Serif + Instrument Sans, warmer). **Brand**: a `brand.json` (`--brand path` or `"brand": "brand.json"`) maps its background to the page, ink to the type, accent to the stickers and its second colour to the frame, and uses its fonts when they may be embedded. An explicit palette wins over the brand.

`sticker-card` falls back to `statement` in other Sketo deck styles, so the same deck.json still builds there (the stickers are dropped).

Type is sized to the content: short text is set large, long text steps down to the 24 px floor. You don't pick sizes; you keep text within the limits.

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck
```

Options: `--palette name`, `--fonts name`, `--brand none|path|name` (`none` turns a project brand off; a name is one saved in your brand library), `--no-export` (deck.html only).

Exit codes: `0` everything written and checked; `1` deck.json problem (listed; fix and rerun); `2` no Chrome (deck.html is written; ask the user to install Chrome for the PDF and images); `3` a check failed (`quality-report.md` names the slide: usually text too long for its card; shorten it and rerun; don't stop at 3).

## 6. Check your own work

Open `contact-sheet.jpg`, then any slide that looks crowded at full size in `slides/`. Fix and rebuild if a headline leaves one word alone on a line, two slides make the same point, one card is much fuller than its neighbours, or a number or sticker word isn't one the user gave you.

Then tell the user where the files are, list the slides in one line each, and how to present: open `deck.html`, arrow keys to move, P for the presenter view (notes and timer), O for the overview, F for full screen; send `deck.pdf` to people who only read.
