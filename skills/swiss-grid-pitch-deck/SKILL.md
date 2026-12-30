---
name: swiss-grid-pitch-deck
description: Builds an 8-14 slide pitch, product or update deck in a strict Swiss grid style (bold sans, generous white space, one accent colour, big numbers, real charts drawn from your data) as a single self-contained HTML file, plus a PDF and a PNG of every slide. Use when someone needs a clean, modern deck for investors, a launch, a quarterly update or a talk, e.g. "make me a pitch deck", "investor deck", "slides for our Q3 update", "turn these notes into a presentation", "seed round deck".
---

# Swiss grid pitch deck

Make a deck that looks designed: a strict grid, heavy Inter Tight headlines, lots of white, one accent colour (Swiss red by default), numbers set huge, and charts drawn from the user's real data. The output is one `deck.html` file that plays in any browser (fonts embedded, works offline, arrow keys to move, scales to any screen), plus `deck.pdf` and `slides/slide-NN.png` for sharing.

Your job is the story and the words. The layout system is fixed; choose the right layout per slide and keep text short.

## 1. Check the tools first

```bash
node --version
```

Needs Node.js 22 or newer. If missing or older, tell the user to install the current LTS from https://nodejs.org and stop.

PDF and PNG export uses Google Chrome, Chromium or Edge, which the build script finds by itself. If it can't, the script still writes `deck.html` and exits with code 2; tell the user to install Chrome from https://www.google.com/chrome/ (or set `CHROME_PATH`) to get the PDF and images. No accounts or API keys are needed.

## 2. Gather the material

Ask in one message for anything missing:

- **What the deck is for and who sees it** (investors, customers, team, a conference) and roughly how many slides (default 10).
- **The content**: notes, a doc, a previous deck's text, a product page, metrics. Use only facts and numbers the user gives you.
- **Accent colour** (optional hex, e.g. their brand colour) or a full custom palette (see below), and a **footer** line (optional, e.g. "Confidential" or the company name).

Never invent metrics, customers, quotes or traction. If a pitch slide needs a number the user didn't give (market size, revenue), ask for it or leave that slide out. If the user wants placeholders, mark them clearly in the slide text (e.g. "[ARR]") and say so when you finish.

## 3. Plan the story

A pitch usually runs: title, problem, insight or big number, solution or how it works, traction (chart), why now (list), proof (quote), plan or timeline, the ask (closing). Product updates and talks follow their own arc; the same layouts work.

One idea per slide. Headlines are claims, not labels: "Revenue doubled every quarter", not "Revenue".

## 4. Write deck.json

Default location `./deck/deck.json`. Layouts and their fields:

| layout | fields | limits |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`? | title ≤ 8 words, subtitle ≤ 25 words |
| `statement` | `text`, `kicker`?, `note`? | text ≤ 18 words |
| `bignumber` | `number`, `label`, `kicker`?, `note`? | number ≤ 6 characters (e.g. "21%", "3.2×", "$4M"), label ≤ 14 words |
| `columns` | `title`, `items`: 2-4 × `{ title, body }` | item title ≤ 4 words, body ≤ 20 words |
| `bars` | `title`, `data`: 2-12 × `{ label, value }`, `unit`? (`"$"`, `"%"` or a word), `highlight`? (index, default last), `note`? | values are numbers |
| `line` | same as `bars` without `highlight` | |
| `list` | `title`, `items`: 2-6 strings | each ≤ 12 words |
| `quote` | `text`, `who`? | ≤ 30 words, the speaker's exact words |
| `timeline` | `title`, `items`: 2-6 × `{ when, what }` | `what` ≤ 8 words |
| `closing` | `title`, `contact`? | title ≤ 8 words |

```json
{
  "title": "Tidepool · Seed 2026",
  "accent": "#E5322D",
  "footer": "Confidential",
  "lang": "en",
  "slides": [
    { "layout": "title", "kicker": "Seed round, 2026", "title": "Water data for every building", "subtitle": "Find leaks before the bill does." },
    { "layout": "bars", "title": "Revenue doubled every quarter", "unit": "$", "data": [{ "label": "Q1", "value": 12000 }, { "label": "Q2", "value": 25000 }] },
    { "layout": "closing", "title": "Raising $2.5M", "contact": "maria@tidepool.example" }
  ]
}
```

`title` is the running head on every slide (keep it short). Write the deck in the language of the user's material and set `lang` to match.

### Custom palette (optional)

Instead of just `accent`, the deck can take a full palette. `bg` and `ink` are required; everything else is derived when left out:

```json
"palette": { "bg": "#F7F3EC", "ink": "#1F1B16", "accent": "#C8553D", "muted": "#6B635A", "rule": "#1F1B16", "surface": "#D9D3C8" }
```

- `bg` is the slide background, `ink` the headlines, numbers and chart line, `accent` the kickers, big figure, highlighted bar and markers (falls back to the deck's `accent`).
- `muted` is secondary text (raised to 4.5:1 if fainter), `rule` the heavy rules (default: the ink, as Swiss rules are solid), `surface` the plain chart bars (default: a light step from `bg` toward `ink`).
- `accent2` and `onAccent` are accepted so a shared palette plugs in, but this style uses one accent and sets no text on it.
- Dark backgrounds work. Ink under 4.5:1 on `bg` stops the build with the measured ratio; under 7:1, or an accent under 3:1, prints a warning. Unknown keys are errors.

If the palette-advisor skill is installed, its tested palettes plug in here.

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck
```

Exit codes:

- `0`: `deck.html`, `deck.pdf` and `slides/slide-NN.png` are ready.
- `1`: deck.json has problems; it lists them. Fix and run again.
- `2`: no Chrome; `deck.html` is ready but no PDF or PNGs (see step 1).
- `3`: some slides only fit with text below the readable minimum; it names them. Shorten those slides and run again. Don't stop at exit code 3.
- `4`: Chrome failed while exporting (it says why); `deck.html` is ready. Run the same command again.

One Chrome renders every PNG and the PDF in a few seconds; deck.html, the PNGs and the PDF always come from the same build.

## 6. Check your own work before finishing

Look at every PNG in `slides/`. Fix and rebuild if:

- a headline wraps with one word alone on a line (rephrase);
- a chart's labels collide or a value label sits on the headline (fewer points, shorter labels);
- two slides make the same point;
- any number on a slide isn't one the user gave you.

Then tell the user where the files are, list the slides in one line each, and explain: open `deck.html` and press the arrow keys to present (F11 or the browser's full screen for presenting); send `deck.pdf` to people who just need to read it.
