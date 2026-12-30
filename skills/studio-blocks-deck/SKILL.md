---
name: studio-blocks-deck
description: Builds an art-directed creative-studio slide deck from big overlapping flat colour blocks (heavy display type that runs over the block edges, cards on offset colour slabs, a stacked-blocks slide for the layers of a system, flat charts drawn from your data) as one self-contained HTML file that presents offline, plus a vector PDF, slide PNGs and a contact sheet. Use for studio and agency pitches, project case studies, creative kickoffs and brand rollouts, e.g. "make a pitch deck for our studio", "turn this project into a case study deck", "slides for the creative kickoff", "a bold colour-block presentation".
---

# Studio blocks deck

Every slide is a composition of big flat colour blocks on a warm ground. Some blocks bleed off the page; headlines are set huge in a heavy display face and run across the edge of one block; cards sit on an offset slab of a darker shade, like stacked paper. A signature **stacked-blocks** slide shows 3 to 5 offset layers, each with a label and a short line. The output is one `deck.html` (fonts inlined, works offline, arrow keys, presenter view) plus `deck.pdf`, `slides/slide-NN.png`, `contact-sheet.jpg` and `quality-report.md`.

Your job is the story and the words. The compositions, type sizes and colours are fixed by the style; pick the right layout for each slide and keep text short.

## 1. Check the tools

```bash
node --version
```

Needs Node.js 22 or newer. The PDF, PNGs and checks use Google Chrome or Chromium, found automatically (or set `CHROME_PATH`). Without Chrome the build still writes `deck.html` and exits 2; tell the user to install Chrome for the PDF and images. No accounts or API keys.

## 2. Gather the material

Ask in one message for anything missing:

- what the deck is for, who sees it, and whether it is **presented** (`speaker`, the default: few words, big type) or **sent to be read** (`reading`: fuller text and an optional `body` paragraph per slide);
- the content: notes, a brief, an old deck, numbers, images;
- optional: palette, font pairing, accent colour or brand.json, and a footer line.

Never invent numbers, clients or quotes. Charts, stats and big numbers use only figures the user gave. If a slide needs a number you don't have, ask or drop the slide. The deck is in English unless the user asks otherwise.

## 3. Plan the story

Start from one of the story templates in `templates/` and adapt it:

- `client-pitch.json`: the promise, what the audit found, the idea, the system as stacked blocks, where it shows up, plan, budget, the client's words, the ask.
- `project-case-study.json` (reading density): the brief, the headline result, the principle, the new system as stacked blocks, how it ran, before and after, the result over time, the client's words, the team.
- `team-kickoff.json`: last year's result, this year's idea, the kit as stacked blocks, house rules, how a piece gets made, milestones, who does what.

One idea per slide. Headlines are claims ("Fourteen branches, one name, no family"), not labels. Use stacked-blocks once or twice per deck, for the slide that explains how something is built.

## 4. Write deck.json

Default location `./deck/deck.json`. Top level: `title` (the running head), `lang`, `footer` (optional), `style` (`palette`, `fonts`, `density`), optional `accent` (a hex that replaces the main block colour) and `brand` (a brand.json path, or `false`). Each slide has a `layout`, its fields, and optional `notes` (presenter view), `footnote` (≤ 20 words) and `body` (reading only, ≤ 60 words).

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
| `team` | `items`: `{ name, role, photo? }`, `title`? | ≤ 6 people; without a photo the initials are set in a colour block |
| `closing` | `title`, `subtitle`?, `contact`? | title ≤ 10 words, contact ≤ 60 characters |
| `stacked-blocks` | `title`, `kicker`?, `items`: `{ title, body }`, `extra`? (one more `{ title, body }`) | 3–5 blocks in all (1–4 items plus up to 1 extra); title ≤ 10 words; each label (`title`) ≤ 4 words and line (`body`) ≤ 12 / 18 words (≤ 10 in speaker density with 5 blocks) |

`kicker` (≤ 6 words) is a small ink chip. `steps: true` on bullets, columns, process, stats, timeline or stacked-blocks reveals the items one at a time. In any text, `**word**` is emphasis (a band of the cross-block colour under big type, an underline in cards) and `*word*` is a lighter weight in headlines.

**stacked-blocks** is this style's signature: the blocks step down the right of the slide, offset from each other, each on a slab of its own darker shade; short blocks set the label beside its line, taller ones above it. In other Sketo deck styles it renders as `columns` with one warning, and the `extra` block is dropped there.

```json
{ "layout": "stacked-blocks", "kicker": "The system", "title": "One identity, built up in layers",
  "items": [
    { "title": "The wordmark", "body": "A heavy, friendly wordmark that works on stamps and facades." },
    { "title": "District colours", "body": "Four colours, one per district, never more than two side by side." },
    { "title": "Street signs", "body": "Big type on flat blocks, readable from the far pavement." }
  ],
  "extra": [{ "title": "Opening week kit", "body": "Posters, tote bags and new library cards for every branch." }],
  "steps": true }
```

### Look options

- **Palettes** (`style.palette`): `clay` (default: bone ground, terracotta, sage, ochre and dusty blue), `chalk` (cool grey with slate blue, mustard, blush and moss), `fig` (putty with brick, deep teal, apricot and stone), `night` (dark, with a deep rust cross block), `pop` (the loud one: orange, cobalt, yellow and pink). An object works too: `{ "name": "clay", "accent": "#2F5A4C" }`.
- **Fonts** (`style.fonts`): `studio` (Bricolage Grotesque ExtraBold + Instrument Sans + DM Mono, default), `syne` (Syne Bold + Inter Tight + JetBrains Mono, wider and louder), `serif` (Fraunces ExtraBold + Instrument Sans + DM Mono, editorial).
- **Brand**: a `brand.json` next to deck.json (or `--brand path|name`) maps ground, ink, accent and accent2 onto the blocks; the other blocks and the cross block are mixed from them, and brand fonts with files replace the display and text faces. Text on every block switches between light and dark so it always reads. `--brand none` turns it off.

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck [--palette night] [--fonts syne] [--brand none]
```

Exit codes:

- `0`: everything is written and every check passed.
- `1`: deck.json has problems (it names the slide and the limit). Fix and run again.
- `2`: no Chrome; `deck.html` is written, but no PDF or PNGs.
- `3`: a check failed; `quality-report.md` names the slide (overflow, text leaving its card, overlap, contrast, type below 24 px, placeholders). Shorten or rephrase that slide and run again. Don't stop at exit 3.

## 6. Check your own work

Open `contact-sheet.jpg`, then any slide PNG that looks off. Fix and rebuild if a headline leaves one word alone on a line, two slides make the same point, a number isn't one the user gave, or a slide feels empty (merge it with its neighbour or give it more to say).

Then tell the user where the files are and how to present: open `deck.html`, arrow keys to move, F for full screen, P for the presenter view with notes and a timer, O for the overview. Send `deck.pdf` to people who only need to read it.
