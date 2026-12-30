---
name: capsule-tag-deck
description: Builds a soft, modern-UI slide deck where content sits in pills, capsules and rounded cards (tag chips, capsule progress bars, toggle and slider ornaments, calm palettes) as one self-contained HTML file that presents offline, plus a vector PDF, slide PNGs and a contact sheet. Its signature tag-cloud slide sets 5–12 tag pills of varied weight around a short headline. Use for research readouts, survey and community reports, product and design talks, and friendly team updates, e.g. "turn my interview notes into a readout", "slides for my meetup talk", "a calm, friendly deck", "show what people said as a tag cloud".
---

# Capsule tag deck

A calm, friendly deck in the language of a good app: rounded cards with a soft pressed shadow, numbers and labels in pill chips, capsule bars and tracks, and a few UI ornaments (a toggle, a slider, skeleton chips) on the title, section and closing slides. The signature **tag-cloud** slide sets 5–12 short tags as pills of three weights around a headline, for "what people said" moments. The output is one `deck.html` (fonts inlined, works offline, arrow keys, presenter view) plus `deck.pdf`, `slides/slide-NN.png`, `contact-sheet.jpg` and `quality-report.md`.

Your job is the story and the words. Shapes, sizes and colours are set by the style; pick the right layout for each slide and keep text short. Type is sized to the content, so short text is set large.

## 1. Check the tools

```bash
node --version
```

Needs Node.js 22 or newer. The PDF, PNGs and checks use Google Chrome or Chromium, found automatically (or set `CHROME_PATH`). Without Chrome the build still writes `deck.html` and exits 2; tell the user to install Chrome for the PDF and images. No accounts or API keys.

## 2. Gather the material

Ask in one message for anything missing:

- what the deck is for, who sees it, and whether it is **presented** (`speaker`, the default: few words, big type) or **sent to be read** (`reading`: fuller text and an optional `body` paragraph per slide);
- the content: notes, interview findings, survey results, an old deck;
- optional: palette, font pairing, accent colour or brand.json, and a footer line.

Never invent numbers, quotes, names or tags. Charts, stats, big numbers and tag clouds use only what the user gave. If a slide needs a number you don't have, ask or drop the slide. A tag cloud's tags are words people actually used (or the user's own list); its weights reflect how often they came up only if the user said so; otherwise leave the default weights.

## 3. Plan the story

Start from one of the story templates in `templates/` and adapt it:

- `research-readout.json`: the finding, the number behind it, how people talk about it (tag cloud), where they get stuck, the new flow, test results, rollout, the decision.
- `board-report.json` (reading density): the conclusion, four numbers, a trend, what people asked for (tag cloud), themes, priorities, plan, who did it.
- `meetup-talk.json`: the idea, a striking number, the words people use (tag cloud), a chart, three rules, before and after, a quote, a case study.

One idea per slide. Headlines are claims ("Half of everyone stops at the bank screen"), not labels. Use the tag cloud once or twice per deck.

## 4. Write deck.json

Default location `./deck/deck.json`. Top level: `title` (the deck's name), `lang`, `footer` (optional), `style` (`palette`, `fonts`, `density`), optional `accent` (a hex that replaces the accent) and `brand` (a brand.json path, or `false`). Each slide has a `layout`, its fields, and optional `notes` (presenter view), `footnote` (≤ 20 words) and `body` (reading only, ≤ 60 words).

| layout | fields | limits (speaker / reading) |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`? | title ≤ 12 words, subtitle ≤ 24 |
| `agenda` | `items` (strings) | ≤ 6 items, ≤ 8 words each |
| `section` | `title`, `number`?, `kicker`? | title ≤ 8 words; the number sits in an accent capsule |
| `statement` | `text`, `kicker`? | ≤ 25 / 45 words |
| `bullets` | `title`, `items` | ≤ 6 items, ≤ 14 / 24 words |
| `columns` | `title`, `items`: `{ title, body }` | ≤ 4; title ≤ 6 words, body ≤ 30 / 50 |
| `bignumber` | `number`, `label`, `kicker`? | number ≤ 8 characters, label ≤ 12 words |
| `stats` | `items`: `{ value, label }`, `title`? | ≤ 4; value ≤ 8 characters, label ≤ 10 words; a value like `78%` also gets a capsule meter |
| `bars` / `line` | `title`, `data`: `{ label, value }`, `unit`? | bars 2–8, line 2–12 points; labels ≤ 16 characters |
| `timeline` | `title`, `items`: `{ when, what }` | 2–6; what ≤ 12 words |
| `process` | `title`, `items`: `{ title, body }` | ≤ 4; body ≤ 25 / 40 |
| `comparison` | `title`, `left` and `right`: `{ title, items }` | ≤ 5 items a side, ≤ 12 words each; the right side is the one you recommend |
| `quote` | `text`, `who`? | ≤ 40 / 70 words, the speaker's exact words |
| `image` | `src`, `alt`?, `caption`? | caption ≤ 20 words; jpg, png, webp, gif or svg next to deck.json |
| `team` | `items`: `{ name, role, photo? }`, `title`? | ≤ 6 people; without a photo the initials sit in a tinted circle |
| `closing` | `title`, `subtitle`?, `contact`? | title ≤ 10 words, contact ≤ 60 characters |
| `tag-cloud` | `title`, `kicker`?, `items`, `extra`?, `weights`? | 5–12 tags in all: `items` (1–6) plus `extra`; each tag ≤ 4 words and ≤ 24 characters; the headline ≤ 10 words; `weights` lists 1, 2 or 3 per tag (at most three 3s) |

`kicker` (≤ 6 words) is a pill label. `steps: true` on bullets, columns, process, stats, timeline or tag-cloud reveals the items one at a time. In any text, `**word**` is set heavier (and in the accent, in headlines and statements) and `*word*` gets a soft highlighter chip.

**tag-cloud** is this style's signature. Without `weights`, the first item is a heavy accent pill, the other items are medium tinted pills and `extra` tags are light outlined pills. Pills are split above and below the headline, at most two balanced rows each, with a slight tilt. In other Sketo deck styles a tag cloud renders as `bullets` (its `items` only), with one warning.

```json
{ "layout": "tag-cloud", "kicker": "24 first-week interviews", "title": "How new users talk about money",
  "items": ["Anxious", "Behind", "Overwhelmed", "Avoiding it"],
  "extra": ["Curious", "Hopeful", "Starting over"],
  "weights": [3, 3, 2, 2, 1, 2, 1] }
```

### Look options

- **Palettes** (`style.palette`): `oat` (default: warm oat, sage and apricot), `mist` (cool grey-blue and slate), `blush` (rose clay and sage), `evening` (dark charcoal-green with soft amber), `sherbet` (loud: cream with coral, candy pills and ink outlines, after the source template). An object works too: `{ "name": "oat", "accent": "#2F5A4C" }`.
- **Fonts** (`style.fonts`): `soft` (Fraunces, soft optical serif + Figtree, default), `rounded` (Nunito throughout), `clean` (Outfit + DM Sans).
- **Brand**: a `brand.json` next to deck.json (or `--brand path|name`) maps ground, ink, accent and accent2; cards, pill tints and chips are derived from them, and text on every tint and on the accent is kept readable. Brand fonts with a file replace the display and body faces. `--brand none` turns it off.

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck [--palette evening] [--fonts rounded] [--brand none]
```

Exit codes:

- `0`: everything is written and every check passed.
- `1`: deck.json has problems (it names the slide and the limit, including the tag cloud's own limits). Fix and run again.
- `2`: no Chrome; `deck.html` is written, but no PDF or PNGs.
- `3`: a check failed; `quality-report.md` names the slide (text leaving its card or pill, overlap, contrast, type below 24 px, placeholders). Shorten or rephrase that slide and run again. Don't stop at exit 3.

## 6. Check your own work

Open `contact-sheet.jpg`, then any slide PNG that looks off. Fix and rebuild if a headline leaves one word alone on a line, two slides make the same point, a number or tag isn't one the user gave, or a slide feels empty (merge it with its neighbour).

Then tell the user where the files are and how to present: open `deck.html`, arrow keys to move, F for full screen, P for the presenter view with notes and a timer, O for the overview. Send `deck.pdf` to people who only need to read it.
