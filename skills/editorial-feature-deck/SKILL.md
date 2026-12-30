---
name: editorial-feature-deck
description: Builds a 6-14 slide deck that reads like a print-magazine feature (big high-contrast serif headlines, drop cap, a huge pull quote, numbered figure captions, full-bleed photo spreads with type set over or beside them) as one self-contained HTML file, plus a PDF and a PNG of every slide. Photos of any shape are resized, cropped around a focus point and shaded so text stays readable. Use when someone wants a story-led, image-led deck, such as a feature, a case study, a portfolio piece, a launch story or a talk built around photos or artwork.
---

# Editorial feature deck

Make a deck that looks like a magazine spread: Fraunces display headlines set large, Geist for body and captions, a running head and page numbers, a drop cap on the opening text, one pull quote set huge, and photos given whole spreads with "Fig. N" captions. One accent colour (cobalt by default). The output is one `deck.html` that plays in any browser (fonts and photos embedded, works offline, arrow keys to move, scales to any screen), plus `deck.pdf` and `slides/slide-NN.png`.

Your job is the story, the words and the choice of photo per slide. The layouts are fixed; pick one per slide and keep the text short. Never edit deck.html by hand: change deck.json and rebuild.

## 1. Check the tools first

```bash
node --version
```

Needs Node.js 18 or newer. If missing or older, tell the user to install the current LTS from https://nodejs.org and stop.

Photo resizing, the fit check, the PNGs and the PDF use Google Chrome or Chromium, which the build script finds by itself. Without it the script still writes `deck.html` (photos copied at full size) and exits with code 2; tell the user to install Chrome from https://www.google.com/chrome/ (or set `CHROME_PATH`). No accounts or API keys are needed.

## 2. Gather the material

Ask in one message for anything missing:

- **The story**: notes, an article, a talk, a case study. Use only facts, numbers and quotes the user gives you.
- **The photos or images** (JPEG, PNG, WebP, GIF or AVIF; HEIC must be exported as JPEG first) and, for each, what it shows and who made or took it. One or two images are enough; the deck then leans on its type layouts.
- **Optional**: a publication or brand name for the running head (e.g. "Harbour Weekly"), an issue line (e.g. "Issue 01 · November 2026"), a footer, and an accent colour (hex) or a whole palette (background, ink, accent).

Never invent quotes, numbers, names, dates or photo credits. A pull quote is either someone's exact words from the material or a line from the user's own text. If you don't know who took a photo, leave `credit` out.

## 3. Look at every image before you plan

Open each image (read the file) and note: its shape (landscape, square, portrait, very wide), where the subject is, where the calm areas are (sky, wall, plain background), and whether it already contains text (a screenshot, a poster). Then choose:

- **`focus`**: `{ "x": 0-100, "y": 0-100 }`, the subject's position in percent from the left and the top. Crops keep this point in view, and the slow push-in centres on it. Set it whenever the subject isn't in the middle.
- **The slot**:
  - photos with a calm area → `fullbleed` (type over the photo) or `cover`;
  - landscape photos and screenshots → `spread` (dark page, words beside) or `figure`;
  - screenshots, diagrams, artwork that must not be cropped → `figure` (always shown whole);
  - portrait photos → `cover`, `opening`, `figure`, or `spread` (becomes a full-height panel);
  - two related images → `diptych`.
- Images that contain their own text (screenshots, posters) don't go in `fullbleed`: their text would fight the headline. The `cover` panel is tall and narrow, so a screenshot can still make a striking cover if you set `focus` on a part without text (say a photo area at the left: `{ "x": 0, "y": 50 }`); check the PNG.

The script adapts each layout to the image's shape (a portrait photo in a `fullbleed` slot becomes a tall panel with the words beside it; very wide images become panoramas) and measures the photo under any text to add the shade it needs. Read its warnings: they flag photos too small for their slot or crops that lose a lot.

## 4. Plan the story

A feature usually runs: **cover** (image or type-only) → **opening** (drop-cap text, often with a figure) → image slides alternating with type slides → **pullquote** near the middle → **facts** for the hard details → **closing**. 6-14 slides. One idea per slide; headlines are claims, not labels ("The work goes first", not "Overview").

Rhythm: vary the layouts, as a magazine turns from spread to text page to picture page; don't use the same layout more than twice in a row or put two `fullbleed` slides next to each other; follow a dark `spread` with a light slide; use the pull quote once. With only 1-2 images: put the best one on the cover or a `fullbleed`, the other in a `figure` or the `opening`, and carry the rest with `opening` (no image), `pullquote`, `facts` and `closing`.

Mark emphasis with `*italic*` (headlines set it in italic; in the pull quote it also takes the accent colour) and code or file names with backticks. Use `\n` in a pull quote to break lines where you want them.

## 5. Write deck.json

Default location `./deck/deck.json`; image paths are relative to deck.json. Every image is `{ "src", "caption", "credit"?, "focus"?, "alt"? }`. The caption (≤ 30 words) says what the image shows and, when known, who or what made it; figures are numbered automatically.

| layout | fields | limits |
|---|---|---|
| `cover` | `title`, `kicker`?, `standfirst`?, `byline`?, `label`? (over the photo), `image`? (its caption sits on the paper side, so any image works) | title ≤ 10 words, standfirst ≤ 40, byline ≤ 8, kicker ≤ 5, label ≤ 3 |
| `opening` | `title`, `body` (string or 1-3 paragraphs; first gets the drop cap), `image`? | title ≤ 12 words, body ≤ 160 words in total |
| `spread` | `title`, `image`, `label`?, `note`? (italic: a quote, a prompt, a detail) | title ≤ 14 words, note ≤ 50, label ≤ 5 |
| `fullbleed` | `title`, `image`, `text`?, `textAt`? (`bottom-left`, `bottom-right`, `top-left`, `top-right`; leave out to let the script pick the calmest corner) | title ≤ 10 words, text ≤ 30 |
| `figure` | `title`, `image`, `text`? | title ≤ 12 words, text ≤ 60 |
| `diptych` | `title`, `images`: exactly 2, each may add `note` (italic) | title ≤ 12 words, each note ≤ 25 |
| `pullquote` | `text`, `who`?, `note`? | text ≤ 30 words, who ≤ 10, note ≤ 20 |
| `facts` | `title`, `items`: 2-6 × (string or `{ text, tag? }`), `body`?, `listTitle`?, `terms`?: 2-3 × `{ word, note? }`, `footnote`?: `{ title?, text }` | title ≤ 12 words, item ≤ 8 words, tag ≤ 12 chars, term word ≤ 12 chars, body ≤ 60 words |
| `closing` | `title`, `text`?, `signature`? (a name set large, e.g. the publication), `card`?: `{ title, label?, subtitle?, rows?: ≤3 × { label, value }, steps?: 1-4, foot?: ≤2 }` | title ≤ 8 words, text ≤ 25, signature ≤ 16 chars, card step ≤ 12 words |

Deck fields: `title` (≤ 8 words, shown in the running head), `publication`?, `issue`?, `footer`?, `accent`? (hex, default `#1444DF`), `palette`? (see below), `lang`?.

```json
{
  "title": "The recipe is the product",
  "publication": "Harbour Weekly",
  "issue": "Issue 01 · November 2026",
  "accent": "#1444DF",
  "slides": [
    { "layout": "cover", "kicker": "The cover story", "title": "The recipe is the product.", "standfirst": "The finished work comes first, and the method sits beside it.",
      "image": { "src": "photos/jellyfish.jpg", "focus": { "x": 20, "y": 45 }, "caption": "Jellyfish at the aquarium.", "credit": "Photo: Ana Ribeiro" } },
    { "layout": "pullquote", "text": "See great work.\nTake the recipe.\n*Make your own.*" },
    { "layout": "closing", "title": "Take the *recipe.*", "signature": "Harbour Weekly" }
  ]
}
```

### Custom palette (optional)

By default the deck is warm paper and near-black ink with one accent. To use the user's own colours, add a `palette` instead of (or as well as) `accent`:

```json
"palette": { "bg": "#F7F3EC", "ink": "#1F1B16", "accent": "#C8553D" }
```

`bg` and `ink` are required; `accent` falls back to the deck's `accent`. Optional roles: `surface` (the closing card), `muted` (captions, running head), `rule` (hairlines), plus `accent2` and `onAccent`, which are accepted but unused (this deck sets no text on the accent). Everything else is derived: the photo plate, body text, the dark spreads (ink becomes the page on a light palette; a deeper step of the background on a dark one), the shade and light type over photos, and the paper grain tint. The build stops if ink on bg is under 4.5:1 (it names the ratio), warns under 7:1, and darkens a faint accent or muted colour until it reads. A dark `bg` works: the deck becomes a dark magazine. For a tested palette, run the palette-advisor skill and paste its editorial-feature-deck snippet.

Write the deck in the language of the user's material and set `lang` (the fonts cover Latin-script languages, including Vietnamese; not Cyrillic, Greek, Chinese, Japanese or Korean).

## 6. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck
```

Exit codes:

- `0`: `deck.html`, `deck.pdf`, `slides/slide-NN.png` and the resized photos in `images/` are ready.
- `1`: deck.json or an image has a problem; it lists them. Fix and run again.
- `2`: no Chrome; `deck.html` is ready but photos weren't resized and there are no PNGs or PDF (see step 1).
- `3`: some text only fits below the readable minimum; it names the slide and field. Shorten it and run again. Don't stop at exit code 3.

Building takes about 5-10 seconds per slide (Chrome starts once per slide).

## 7. Check your own work before finishing

Look at every PNG in `slides/`. Fix deck.json and rebuild if:

- a headline wraps with one word alone on its last line (rephrase);
- the crop cuts off the subject (set or move `focus`), or a headline sits on a face or on text inside the photo (`textAt`, another slot, or another photo);
- a photo looks soft (the script warns; move it to a `figure` or `diptych`, or ask for a larger file);
- two slides make the same point, or two `fullbleed` slides sit next to each other;
- a caption, quote, number or credit isn't something the user gave you.

Then tell the user where the files are, list the slides in one line each, and explain: open `deck.html` and press the arrow keys to present (F11 or the browser's full screen); `#3` at the end of the address opens slide 3; send `deck.pdf` to people who just need to read it. Mention any photo you left out and why.
