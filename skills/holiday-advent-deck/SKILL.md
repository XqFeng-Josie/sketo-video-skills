---
name: holiday-advent-deck
description: Builds a refined holiday or year-end deck (1-12 slides) as a fine paper advent calendar - cream paper, evergreen and brick doors with gold-foil numerals, engraved holly and fir, a cut-paper forest and slow seeded snow - where each slide sits behind a numbered door that swings open in 3D and the camera moves inside, as one self-contained HTML file, plus a PNG of every slide, the calendar, a PDF and (with FFmpeg) a walkthrough video. Use for a team's year in review, an end-of-year meeting, a company holiday party, a shop's or studio's season's greetings or holiday thank-you to customers, or a family or friends' Christmas slideshow, including plain asks like "make something festive for our end of year meeting" or "a holiday thank you for our regulars".
---

# Holiday advent deck

Make a holiday deck that looks like a studio's letterpress card: cream paper, evergreen and a muted brick red, Bodoni with gold-foil italics that catch a slow sheen, engraved botanicals (holly, fir, juniper, a foil ribbon) and quiet snow. In the default **advent** mode the deck opens on a calendar of 24 doors; each slide is behind one of them. Clicking a door swings it open on a 3D hinge (cream back with a foil edge) and the camera moves into it. → skips straight to the next slide with a feathered wipe, Esc returns to the calendar. `"mode": "deck"` gives the same slides without the calendar.

Your job is the words and the photos. The layouts, the calendar, the art and the motion are fixed; choose a layout per slide, keep text short, and never make things up.

## 1. Check the tools first

```bash
node --version
```

Needs Node.js 18 or newer; if it's missing, tell the user to install the LTS from https://nodejs.org and stop. The fit check, PNGs and PDF need Google Chrome or Chromium, which the script finds itself (or set `CHROME_PATH`). The walkthrough video also needs FFmpeg (`ffmpeg -version`); without it, everything else still builds and the script says it skipped the video. No accounts or keys.

## 2. Gather the material

Ask in one message for anything missing:

- **What it's for and who sees it**: a team's year in review, a holiday party, a family slideshow, season's greetings to clients.
- **The content**: notes, highlights, names to thank, real numbers, dates. Use only what the user gives you.
- **Photos** (optional, for `photo` and `photos` slides): the user's own files. Never use pictures you weren't given.
- **A name or wordmark** (optional `mark`, e.g. "Larkin & Co." or "The Okafors") and a footer line (optional).

Never invent numbers, names, awards, quotes or dates. A `bignumber` or `list` value must be a figure the user gave you. A `quote` must be someone's actual words. If the user wants a slide you have no facts for, ask or leave it out. For a fictional or sample deck, say so in the footer (e.g. "Fictional company").

Text must be in a Latin-script language (English, French, German, Spanish, Polish, Vietnamese...). Greek and Cyrillic also work. Chinese, Japanese, Korean, Arabic, Hebrew, Indic and Thai aren't supported; tell the user and stop.

## 3. Plan the deck

1-12 slides in advent mode (2-20 in deck mode). Usually 5-9: a title, the year in a number or a list, a photo or two, the people, a quote or a moment, and a closing wish. One idea per slide; headlines are warm claims, not labels ("Seventeen skills, every one made in-house", not "Our skills"). The last slide sits behind door 24 by default and should be the closing wish.

## 4. Write deck.json

Default location `./deck/deck.json`; put the user's photos next to it (paths are relative to deck.json).

Deck fields: `title` (≤ 8 words, the calendar heading; required), `kicker` (≤ 8 words, above the heading), `mark` (≤ 3 words, a name set as a wordmark on the calendar, title and closing), `footer` (≤ 8 words, small line on inner slides), `mode` (`"advent"` default or `"deck"`), `seed` (whole number; a different seed gives a different calendar arrangement), `snow` (`false` to start with snow off), `lang` (e.g. `"en"`), `hint` (≤ 16 words, replaces the calendar's instruction line, e.g. in the deck's language), `slides`.

Every slide may also have:

- `ground`: `"cream"`, `"evergreen"` or `"brick"` (defaults below). Keep most slides cream; use evergreen or brick for 1-3 slides as accents (the title and closing are good places).
- `art`: which engraved art preset to draw (first one listed is the default). `"none"` leaves it out.
- `door`: the door number (1-24) for this slide; otherwise numbers are spread out and the last slide gets 24.
- `label`: ≤ 3 words printed on its door ("The year", "The team").

| layout | fields | limits | art presets | default ground |
|---|---|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`?, `sign`? | title ≤ 8 words, subtitle ≤ 24, sign ≤ 6 | `spray-right`, `spray-low`, `none` | evergreen |
| `bignumber` | `number`, `headline`, `kicker`?, `note`? | number ≤ 5 characters, headline ≤ 12 words, note ≤ 24 | `sprig-under`, `holly-top-right`, `none` | cream |
| `list` | `title`, `items`: 2-7 × `{ label, value? }`, `kicker`? | title ≤ 10, label ≤ 6 words, value ≤ 14 characters | `sprig-left`, `holly-top-right`, `none` | cream |
| `photo` | `image`, `title`, `kicker`?, `text`?, `caption`?, `credit`?, `fit`? | title ≤ 10, text ≤ 32, caption ≤ 8, credit ≤ 6; `fit`: `cover` (default) or `contain` for drawings and screenshots | `holly-corner`, `none` | cream |
| `photos` | `title`, `photos`: 2-4 × `{ image, caption?, credit? }`, `kicker`? | title ≤ 10, caption ≤ 6, credit ≤ 5 | `holly-top-right`, `none` | cream |
| `quote` | `text`, `who`?, `kicker`? | text ≤ 32 words, the person's exact words | `corners`, `holly-top-left`, `none` | evergreen |
| `thanks` | `title`, `names`: 2-24 × (`"Name"` or `{ name, role? }`), `kicker`? | title ≤ 8, name ≤ 4 words, role ≤ 4 | `corners`, `holly-top-right`, `none` | cream |
| `timeline` | `title`, `items`: 2-6 × `{ when, what }`, `kicker`? | when ≤ 3 words, what ≤ 10 | `corners`, `holly-top-right`, `none` | cream |
| `closing` | `title`, `wish`?, `sign`? | title ≤ 6 words, wish ≤ 20, sign ≤ 6 | `star` (the folded paper star), `wreath` (title inside a wreath; use a short title), `corners`, `none` | cream |

In `title`, `headline` and the deck `title`, wrap one or two words in `*asterisks*` to set them in gold-foil italic: `"Happy *holidays*"`. Use it once per slide, on the warm word.

`list` doubles as an awards or menu slide: `{ "label": "Calmest under a deadline", "value": "Mei" }` sets the value at the end of a dotted leader.

```json
{
  "title": "A year of *recipes*",
  "kicker": "An advent calendar · 2026",
  "mark": "sketo",
  "slides": [
    { "layout": "title", "title": "2026, a year of *recipes*", "subtitle": "See great work. Take the recipe. Make your own.", "label": "The year" },
    { "layout": "bignumber", "number": "17", "headline": "Seventeen skills, every one made *in-house.*", "label": "The count" },
    { "layout": "closing", "title": "Happy *holidays*", "wish": "With warm wishes for a well-made new year." }
  ]
}
```

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck --video
```

Leave out `--video` if the user doesn't want the walkthrough video. Give the command up to 10 minutes: the fit check and PNGs take about 30-60 seconds, and the video renders about 460 frames from the deck's own clock (2-5 minutes). Don't write your own exporter or screenshot script; if Chrome fails, run the same command again.

Exit codes:

- `0`: `deck.html`, `slides/slide-NN.png`, `calendar.png` (advent mode), `deck.pdf` and, with `--video` and FFmpeg, `walkthrough.mp4` are ready.
- `1`: deck.json has problems; it lists them. Fix and run again.
- `2`: no Chrome (or Chrome couldn't start): `deck.html` is ready but nothing else. See step 1.
- `3`: some text doesn't fit at the smallest readable size, or touches the engraved art. The message names the slide and field. Shorten that text, or set that slide's `art` to another preset from the table, and run again. Don't stop at exit 3.

The script also prints which door each slide is behind.

## 6. Check your own work before finishing

Look at `calendar.png` and every PNG in `slides/`. Fix and rebuild if:

- a headline breaks with one word alone on the last line (rephrase);
- a photo is cropped badly (try `"fit": "contain"`, or put it on a `photos` slide);
- two slides make the same point, or a slide is half empty (merge or cut);
- any number, name or quote isn't from the user's material.

Then tell the user where the files are and how to use them:

- Open `deck.html` in a browser (it works offline) and go full screen. Click a lit door to open it; → or Space skips to the next slide; ← goes back; Esc returns to the calendar; S turns the snow on or off. `deck.html#3` opens slide 3 directly.
- `walkthrough.mp4` (if made) is a 15-second film of the calendar, a door opening and the slides, for sharing.
- `deck.pdf` has the calendar and every slide, for people who just want to read it.
