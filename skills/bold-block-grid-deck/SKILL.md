---
name: bold-block-grid-deck
description: Builds a bold, poster-like slide deck on a hard-edged block grid (thick rules, one field colour per slide, heavy grotesk capitals, mono labels, huge numbers, flat charts drawn from your data) as one self-contained HTML file that presents offline, plus a vector PDF, slide PNGs and a contact sheet. Use for product launches, workshop or design-sprint readouts, quarterly and operations reviews, and talks that should look designed, e.g. "make a launch deck", "turn our sprint notes into a readout", "slides for the Q3 review", "a bold grid presentation".
---

# Bold block grid deck

Every slide is a grid of flat panels on thick rules: paper panels, ink panels and one panel in the field colour. Headlines are heavy grotesk capitals, labels are mono, numbers are set huge, and a signature **mosaic** slide mixes big numbers, short statements and labels in one block grid. The output is one `deck.html` (fonts inlined, works offline, arrow keys, presenter view) plus `deck.pdf`, `slides/slide-NN.png`, `contact-sheet.jpg` and `quality-report.md`.

Your job is the story and the words. The grid, the type sizes and the colours are fixed by the style; pick the right layout for each slide and keep text short.

## 1. Check the tools

```bash
node --version
```

Needs Node.js 22 or newer. The PDF, PNGs and checks use Google Chrome or Chromium, found automatically (or set `CHROME_PATH`). Without Chrome the build still writes `deck.html` and exits 2; tell the user to install Chrome for the PDF and images. No accounts or API keys.

## 2. Gather the material

Ask in one message for anything missing:

- what the deck is for, who sees it, and whether it is **presented** (`speaker`, the default: few words, big type) or **sent to be read** (`reading`: fuller text and an optional `body` paragraph per slide);
- the content: notes, a doc, an old deck, metrics;
- optional: palette, font pairing, accent colour or brand.json, and a footer line.

Never invent numbers, customers or quotes. Charts, stats, big numbers and mosaic values use only figures the user gave. If a slide needs a number you don't have, ask or drop the slide.

## 3. Plan the story

Start from one of the story templates in `templates/` and adapt it:

- `launch.json`: promise, problem, proof number, how it works, pilot mosaic, usage chart, customer quote, rollout, the ask.
- `workshop-readout.json` (reading density): the question, what we heard, ideas, prototype flow, test results, what we ask for.
- `quarterly-review.json`: the quarter in a mosaic, themes as sections, trend and site charts, what changed, next quarter.

One idea per slide. Headlines are claims ("Volume grew, headcount did not"), not labels. Use the mosaic once or twice per deck, for the slide with the most numbers.

## 4. Write deck.json

Default location `./deck/deck.json`. Top level: `title` (the running head), `lang`, `footer` (optional), `style` (`palette`, `fonts`, `density`), optional `accent` (a hex that replaces the field colour) and `brand` (a brand.json path, or `false`). Each slide has a `layout`, its fields, and optional `notes` (presenter view), `footnote` (≤ 20 words) and `body` (reading only, ≤ 60 words).

| layout | fields | limits (speaker / reading) |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`? | title ≤ 12 words, subtitle ≤ 24 |
| `agenda` | `items` (strings) | ≤ 6 items, ≤ 8 words each |
| `section` | `title`, `number`?, `kicker`? | title ≤ 8 words |
| `statement` | `text`, `kicker`? | ≤ 25 / 45 words |
| `bullets` | `title`, `items` | ≤ 6 items, ≤ 14 / 24 words |
| `columns` | `title`, `items`: `{ title, body }` | ≤ 4; title ≤ 6 words, body ≤ 30 / 50 |
| `bignumber` | `number`, `label`, `kicker`? | number ≤ 8 characters, label ≤ 12 words |
| `stats` | `items`: `{ value, label }`, `title`? | ≤ 4; value ≤ 8 characters, label ≤ 10 words |
| `bars` / `line` | `title`, `data`: `{ label, value }`, `unit`? | bars 2–8, line 2–12 points; labels ≤ 16 characters |
| `timeline` | `title`, `items`: `{ when, what }` | 2–6; what ≤ 12 words |
| `process` | `title`, `items`: `{ title, body }` | ≤ 4; body ≤ 25 / 40 |
| `comparison` | `title`, `left` and `right`: `{ title, items }` | ≤ 5 items a side, ≤ 12 words each |
| `quote` | `text`, `who`? | ≤ 40 / 70 words, the speaker's exact words |
| `image` | `src`, `alt`?, `caption`? | caption ≤ 20 words; jpg, png, webp, gif or svg next to deck.json |
| `team` | `items`: `{ name, role, photo? }`, `title`? | ≤ 6 people; without a photo the initials are set in a block |
| `closing` | `title`, `subtitle`?, `contact`? | title ≤ 10 words, contact ≤ 60 characters |
| `mosaic` | `title`, `kicker`?, `items`: `{ title, body, value? }`, `statement`? | 3–6 tiles in all: the title (≤ 10 words), 1–4 items (title ≤ 6 words, body ≤ 16 / 24 words) and the optional statement (≤ 16 words); value ≤ 8 characters |

`kicker` (≤ 6 words) is a mono label. `steps: true` on bullets, columns, process, stats, timeline or mosaic reveals the items one at a time. In any text, `**word**` is the field-colour highlight and `*word*` an underline.

**mosaic** is this style's signature: the first item with a `value` becomes the big number in the field-colour tile; other items with a value are number tiles; items without one are short statement tiles; `statement` is a one-line ink tile. In other Sketo deck styles a mosaic renders as `columns`, with one warning.

```json
{ "layout": "mosaic", "kicker": "Pilot: six weeks, 1,140 users", "title": "The pilot in four numbers",
  "items": [
    { "title": "Median payout time", "value": "8 sec", "body": "From client payment to the bank." },
    { "title": "Adoption", "value": "47%", "body": "Turned it on for every invoice." }
  ],
  "statement": "Not one payout failed to land." }
```

### Look options

- **Palettes** (`style.palette`): `bone` (default: bone, ink and a muted signal orange), `concrete` (grey with a steel-blue field), `sage` (green-grey with an ochre field), `night` (dark, with a muted gold field), `acid` (putty, black and lemon, after the source template). An object works too: `{ "name": "bone", "accent": "#2F5A4C" }`.
- **Fonts** (`style.fonts`): `grotesk` (Space Grotesk + JetBrains Mono, default), `archivo` (Archivo Extra Bold + IBM Plex Mono), `tight` (Inter Tight + JetBrains Mono).
- **Brand**: a `brand.json` next to deck.json (or `--brand path|name`) maps ground, ink, accent and accent2 onto the grid. Brand fonts are not used: the grid keeps its own type, which every block is fitted to, and the build says so in a warning. Text on the field and on ink panels switches between light and dark so it always reads. `--brand none` turns it off.

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck [--palette night] [--fonts archivo] [--brand none]
```

Exit codes:

- `0`: everything is written and every check passed.
- `1`: deck.json has problems (it names the slide and the limit). Fix and run again.
- `2`: no Chrome; `deck.html` is written, but no PDF or PNGs.
- `3`: a check failed; `quality-report.md` names the slide (overflow, overlap, contrast, type below 24 px, placeholders). Shorten or rephrase that slide and run again. Don't stop at exit 3.

## 6. Check your own work

Open `contact-sheet.jpg`, then any slide PNG that looks off. Fix and rebuild if a headline leaves one word alone on a line, two slides make the same point, a number isn't one the user gave, or a slide feels empty (merge it with its neighbour).

Then tell the user where the files are and how to present: open `deck.html`, arrow keys to move, F for full screen, P for the presenter view with notes and a timer, O for the overview. Send `deck.pdf` to people who only need to read it.
