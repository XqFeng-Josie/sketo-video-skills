---
name: year-in-numbers
description: Two modes, rendered locally, no API keys. Recap - turns a person's own year (or month) of data (books read, km run, subscribers, a top-5, a monthly series, active days, a line of the year) into a 9:16 story video of cards with counting numerals and real charts, plus 3:4 and 4:5 carousels and a 1:1 summary; English or Chinese. Race - an animated bar chart race (or line race) from a CSV of values over time (monthly sales by region, population by country, points by team) as 16:9 and 9:16 MP4s with poster frames, every frame checked against the data. Palettes - editorial paper, mixtape, two-ink forest and blush, ink and champagne, or custom. Every number comes from the user's data. Use for a year-end recap, "my year in numbers", a monthly recap, a stats carousel, a "bar chart race", "racing bars", an animated ranking over time, or "animate this CSV so they race".
---

# Year in numbers

Two modes:
- **Recap** (sections 1-6): a person's year or month as cards, a story video and carousels.
- **Race** (section 7): a bar chart race or line race from a CSV of values over time. Pick it whenever the user asks for a "bar chart race", "racing bars", an animated ranking, or wants values for several things (regions, countries, products, teams) over many dates animated. Go straight to section 7.

Make a recap of the user's year (or month) from their own numbers:

| Output | File (in `out/` next to recap.json) |
|---|---|
| Story video, 1080×1920, H.264, silent unless they give music | `story-9x16.mp4` |
| Its poster frame (the cover) | `poster-9x16.jpg` |
| Xiaohongshu carousel, 1080×1440 (3:4), one image per card | `carousel-3x4/01-cover.jpg` … |
| Instagram carousel, 1080×1350 (4:5) | `carousel-4x5/01-cover.jpg` … |
| Summary card, 1080×1080 | `summary-1x1.jpg` |
| Overview for checking | `contact-sheet.jpg` |

Every frame is drawn in code (canvas in headless Chrome, encoded by FFmpeg): exact, repeatable, private.

**The one rule: never invent a number.** Every value on a card comes from the user's data, or is added up, counted or ranked from it by the scripts. If a card has no data, leave the card out; never fill it with an estimate, a round guess or an example value. Don't add comparisons ("+20% vs last year") unless the user gave both numbers.

## 1. Check the tools first

```bash
node --version      # 22 or newer
ffmpeg -version
```

- **Node.js 22+**: if missing or older, ask the user to install the current LTS from https://nodejs.org and stop.
- **FFmpeg**: macOS `brew install ffmpeg`, Windows `winget install ffmpeg`, Linux the package manager.
- **Google Chrome, Chromium or Edge** must be installed (or `CHROME_PATH` set). The script finds it.
- No API keys are used. Music is optional: only a file the user provides (mp3, m4a, wav…), which they must have the rights to.

## 2. Gather the data

Ask in one message for anything missing:

- **Period** shown on the cover: `2026`, `October 2026`, `2026年10月`… and a **title** in their words ("A year on foot", "我的阅读年"), optional **subtitle** and **name/handle**.
- **The data**: a CSV/spreadsheet export, or pasted notes. Use their exact labels, names and units.
- **Language** (`en` or `zh`), **palette** (below) and whether to add a **music file**.

If they give a CSV or a long log, add it up with the script instead of doing arithmetic yourself:

```bash
node <this skill's folder>/scripts/aggregate.mjs runs.csv --date=Date --value="Distance (km)" --category=Type --name=Title
node <this skill's folder>/scripts/aggregate.mjs books.csv --date=Finished --count --category=Genre
```

It prints JSON: `sum`, `months` (12 monthly totals), `days` (date → value, for a calendar), `activeDays`, `longestStreak`, `bestDay`, `bestMonth`, `categories` (count and sum each) and the `top` 5 rows. Copy numbers from that output into recap.json; never retype or round them by hand. Dates must be YYYY-MM-DD, YYYY/M/D or YYYY.M.D.

## 3. Choose cards from the shape of the data

The cover (period + title) and the summary (the headline numbers, also the 1:1 card) are added automatically. Pick 2-8 cards; 5-7 make the best 20-30 s story. Use only cards the data supports:

| The data | Card | Fields |
|---|---|---|
| One big total ("52 books", "2,040.6 km") | `stat` | `label`, `value`, `unit`, `note` (one short line, their words) |
| 2-4 smaller totals | `stats` | `label` (optional), `items: [{ label, value, unit }]` |
| A value per month / week / day (3-31 points) | `series` | `label`, `unit`, `points: [{ label, value }]`, `headline`: `total` (default) · `last` (for levels like followers; the caption then gives the starting point) · `average` · `peak` · `none`, and `headlineLabel` to word it yourself ("End of November"); `chart`: `auto` (bars up to 16 points, a line above) · `bars` · `line` |
| A ranked list of 3-5 | `top` | `label`, `items: [{ name, detail, value }]` in rank order (values for all or none), `unit` |
| Shares of a whole (2-4 parts) | `ratio` | `label`, `parts: [{ name, value }]`, `unit`; shares are worked out to add to 100% |
| One part of a total (212 of 365 days, an open rate) | `ratio` | `label`, `value`, `of`, `unit` |
| Dates something happened (or a value per date) in one year | `calendar` | `label`, `days`: `["2026-01-03", …]` or `{ "2026-01-03": 5.2, … }`; one month draws a month grid, more draw 12 month strips; the count of active days and the longest streak are worked out |
| Their line of the year | `quote` | `text`, `source` (optional) |

Number options on any card or item: `decimals` (0-2; default: as written), `compact: true` (12.8K / 1.3万). Any card can take `"inSummary": false` to keep it off the summary, and `seconds` (2-7) to change its length.

The summary reads best with 3-6 numbers: it takes each `stat`, each `stats` item, a series headline, the calendar's active days and a ratio's leading share (repeats are skipped). If the data has only one big number, a `stats` card with two or three more of the user's totals makes a fuller summary. In a top list where every value is the same (all five stars), leave the values out.

Writing tips: a `\n` in the title, a label or the quote sets your own line break; labels are 1-5 words ("Kilometres run", "读完的书"); a note is one short sentence; top-list names up to about 40 characters (18 in Chinese). Month labels: "Jan"… or "1月"…; day labels: "1"… "31".

## 4. Write recap.json

Default location `./year-in-numbers/recap.json`; a music path is relative to it.

```json
{
  "lang": "en",
  "period": "2026",
  "title": "A year on foot",
  "name": "@lena.runs",
  "palette": "paper",
  "cards": [
    { "type": "stat", "label": "Kilometres run", "value": 2040.6, "unit": "km", "note": "Up from 1,610 km in 2025" },
    { "type": "series", "label": "Every month", "unit": "km", "points": [{ "label": "Jan", "value": 120 }, { "label": "Feb", "value": 98 }, { "label": "Mar", "value": 150 }] },
    { "type": "top", "label": "Longest runs", "unit": "km", "items": [{ "name": "Lakeshore loop", "value": 32 }, { "name": "Hill repeats", "value": 21.1 }, { "name": "Bridge to bridge", "value": 18 }] },
    { "type": "quote", "text": "The first kilometre lies to you.", "source": "my training log" }
  ]
}
```

Palettes (`palette`), each with its own type voice (override with `"type"`: `editorial`, `elegant`, `grotesk`, `poster`):

| id | Look | Type |
|---|---|---|
| `paper` | Editorial paper: warm newsprint, vermilion and deep green; data-journalism | Newsreader numerals, Fraunces titles |
| `ink` | Ink and champagne (dark): near-black, champagne numerals; quiet and premium | Instrument Serif |
| `mixtape` | Mixtape: cassette cream, burnt orange and teal; warm and a little retro | Archivo condensed |
| `duo` | Two-ink forest and blush: two inks only; bold and graphic | Archivo expanded |

Chinese uses bundled Noto Serif SC (paper, ink) or Noto Sans SC (mixtape, duo). Custom colours: `"palette": "custom", "colors": { "ground": "#…", "ink": "#…", "accent": "#…" }` (the rest is derived, including the inverse scheme of the cover and quote), or keep a palette and override one token, e.g. `"colors": { "accent": "#1f5fa8" }`. The script warns when a colour is too faint for its job; pass the warning on and suggest a fix.

`music`: optional path to the user's own audio file; it is trimmed to the story with a fade in and out.

## 5. Look first, then render

```bash
node <this skill's folder>/scripts/render.mjs ./year-in-numbers/recap.json --stills
```

In about 15 seconds this checks every card at every format, writes the carousels, the summary and `contact-sheet.jpg`, and `story-stills/` (each 9:16 card). **Open the contact sheet and two or three story stills and look at them:**

- Every number matches the user's data exactly (spot-check against the CSV/aggregate output).
- Nothing touches an edge or overlaps; labels read as intended; Chinese shows no missing-glyph boxes.
- The summary shows the numbers the user cares most about (use `inSummary: false` to drop one).

Fix by changing recap.json, never the scripts. Then render the video:

```bash
node <this skill's folder>/scripts/render.mjs ./year-in-numbers/recap.json
```

About 2 minutes (`--draft` makes a half-size 15 fps video for a quick motion check; `--out=<folder>` changes where files go). Exit codes:

- `0`: done; it lists the files and the story length.
- `1`: recap.json has problems (all are listed, with the card) or the music file is missing.
- `2`: FFmpeg or Chrome is missing (see step 1).
- `3`: something doesn't fit; the message names the card (`card 5 (top: "Longest runs") at 4:5 carousel: …`). Shorten that text or drop an item.
- `4`: the render failed; show the user the message.

## 6. Check the video before finishing

```bash
ffmpeg -v error -i ./year-in-numbers/out/story-9x16.mp4 -vf fps=0.5,scale=360:-1,tile=8x2 -frames:v 1 ./year-in-numbers/check.png
```

Look at it (numbers counting up, every card present, the summary last), then delete `check.png`. Tell the user, briefly:

- where the files are: the story for Stories/Reels/Douyin/Channels, `carousel-3x4/` for Xiaohongshu, `carousel-4x5/` for Instagram, `summary-1x1.jpg` for a single post;
- which numbers were worked out from their data (totals, shares, active days, streaks), so they can check them;
- that the story is silent unless they gave music, and that any word, number, palette or card can be changed in recap.json and rendered again.

## 7. Race mode: a bar chart race or line race from a CSV

Outputs (in `out/` next to race.json): `race-16x9.mp4` (1920×1080) and `race-9x16.mp4` (1080×1920), 30 fps H.264, silent unless they give music; `poster-16x9.jpg` / `poster-9x16.jpg` (the last frame); `check-16x9.jpg` / `check-9x16.jpg` (8 frames across the film, for you to look at); `race-data.json` (the table that was drawn).

**Data in, never invented.** The script reads the user's CSV itself; never copy numbers into race.json or make up rows. Values between dates are drawn on a straight line; the script says where it filled a gap.

1. Check the tools (section 1). Look at the CSV's header and first rows (`head -5 file.csv`) to find the columns:
   - **Long** (a row per date and name: `Month,Region,Sales`): `"columns": { "date": "Month", "name": "Region", "value": "Sales" }`.
   - **Wide** (a column per name: `Year,Oslo,Bergen,…`): `"columns": { "date": "Year" }`.
   - Raw transactions (several rows per name in a period, daily dates): add `"period": "month"` (or `quarter`, `year`) and `"combine": "sum"`. Running totals: `"cumulative": true`.
   - Dates: `2024`, `2024-Q3`, `2024-03`, `Mar 2024`, `2024-03-15`; for `3/15/2024` set `"dateOrder": "mdy"` (or `"dmy"`).
2. Write `race.json` next to the CSV (or in `./race/` with `"data": "../sales.csv"`). Only `data`, `columns`, `title` and `source` are required; don't ask about anything else unless the user cares. Don't ask the user for a title or source if they gave none: write a plain title from the data ("Monthly sales by region") and use the file name as the source ("sales.csv"), and tell them.

```json
{
  "data": "sales.csv",
  "columns": { "date": "Month", "name": "Region", "value": "Sales" },
  "title": "Monthly sales by region",
  "subtitle": "Net sales per month, US dollars",
  "source": "Company sales export, 2023-2025",
  "value": { "prefix": "$" },
  "notes": [{ "date": "2024-03", "text": "Coastal opens two new stores", "pause": 1 }]
}
```

Main options (defaults in brackets; all of them in `references/race.md`): `chart` (`bars`; `line` draws up to 8 lines with labels at their ends), `top` (bars shown: 10 on 16:9 and 8 on 9:16, the most that stay legible on a phone; a number sets both, `{ "16:9": 12, "9:16": 8 }` sets each; for "top 10" just leave it out), `others` (false; true adds an "Others (n)" bar with the rest added up), `value`: `prefix`, `suffix`, `decimals`, `compact` (1.2M), `currency` ("EUR"), `locale` ("en-US"; "de-DE" writes 1.234,5), `duration` (seconds; default about 28 s) or `secondsPerStep`, `formats` (both), `palette` (`paper`; also `mixtape`, `duo` (two inks: a line race shows at most 4 lines), `ink` (dark), or `custom` with `colors` as in section 4), `colorBy: "group"` with `columns.group` (one colour per continent/category, with a legend), `entityColors` ({ "North": "#2f5f57" }), `labels` (shorter display names: { "Congo, Dem. Rep.": "DR Congo" }), `notes` (a caption at a date; `pause` holds the race there for that many seconds), `name` (a handle top right), `music`.

3. Look first, then render:

```bash
node <this skill's folder>/scripts/race.mjs race.json --stills   # about 10 s: checks, posters, check sheets
node <this skill's folder>/scripts/race.mjs race.json            # the videos: about 2-4 min (--draft: half size, quick)
```

Open `check-16x9.jpg` (and `check-9x16.jpg`) before rendering the videos: names read, numbers look right against the CSV, the counter shows the dates.

What the checks do (exit 3 lists every problem; fix race.json, never the scripts):

| Problem | Fix |
|---|---|
| a name is too long for the label column | `"labels": { "Long name": "Short" }` |
| name/value labels too small at phone size (9:16 or 16:9) | fewer bars (`top`), or one format |
| two bars on screen together in (nearly) the same colour, or neighbours colour-blind viewers can't tell apart | the message says: change `entityColors`, or use `paper`/`mixtape` or fewer bars |
| an empty band in the frame | fewer notes lines, or one format |
| a note is on screen too briefly to read | `"pause": 1.5` on it, shorten it, or slow the race (`duration`) |
| a frame doesn't match the data, or labels overlap | report it to the user; it is a bug, not a data problem |

Also exit 1 (race.json or the CSV has problems: every one is listed with its row), 2 (missing Chrome/FFmpeg), 4 (render failed).

4. Tell the user where the files are (16:9 for YouTube/LinkedIn/slides, 9:16 for Reels/Shorts/TikTok), what the script reported about the data (gaps filled, rows combined, running totals), and that title, colours, notes, length and which bars show can all be changed in race.json.
