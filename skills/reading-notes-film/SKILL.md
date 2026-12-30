---
name: reading-notes-film
description: Turns a reader's book highlights into a short film of their own copy, filmed from above - real typeset pages, a pencil or highlighter marking each passage with uneven pressure, handwritten margin notes, paper flags and page turns, ending on a colophon that credits the book. Reads Kindle "My Clippings.txt", Readwise and Glasp CSV exports, Apple Books (on a Mac), WeChat Read (微信读书) exports and pasted quotes; picks the strongest 3-7 passages and lets the user swap them. Templates - a one-book recommendation (30-60 s), a year in reading (a contents page of the year's books, then a passage from each), a one-line vertical short, a book-club teaser with a library card and the meeting stamped on it, and study notes; Chinese in vertical 竖排 with 圈点 or modern horizontal setting. Five light palettes plus custom, 16:9, 9:16, 4:5 and 1:1 MP4 with soft paper sounds, optional narration and music. Copyright guards built in (quote caps, focus mode for in-copyright books, credit always). Use for "make a video of my Kindle highlights", "BookTok annotation video", "book recommendation video", "my year in books", "book club promo", "quote video from a book", 读书笔记视频, 书摘视频, 年度阅读.
---

# Reading notes film

The film is the reader's own copy lying open on a desk, filmed from straight above: a pencil underlines a passage, a note is written in the margin, a paper flag goes on, the page turns, and the film ends on a colophon page crediting the book. You gather the highlights, pick the passages with the user, write `film.json`, preview, render and look. Layout, timing, the camera, sound and every check are built in.

## 1. Tools

`node --version` (22+), Chrome/Chromium/Edge (or `CHROME_PATH`), `ffmpeg` for the video (`--preview` works without it). Apple Books import uses the system `sqlite3` (macOS has it). No keys needed. Below, `$S` is this skill's `scripts/` folder; work in the user's folder, never inside the skill.

## 2. Get the highlights

```bash
node $S/import.mjs "My Clippings.txt" --out notes.json        # Kindle (any language), Readwise/Glasp CSV, 微信读书 export: detected
node $S/import.mjs --apple-books --out notes.json             # Apple Books on this Mac (read-only)
node $S/import.mjs quotes.txt --title "Walden" --author "Henry David Thoreau" --out notes.json   # pasted quotes
node $S/pick.mjs notes.json                                   # list the books
node $S/pick.mjs notes.json --book "Walden"                   # scored shortlist with ids (notes first, whole sentences, spread through the book)
node $S/pick.mjs notes.json --choose b1-p3,b1-p7,b1-p9 --into film.json   # put them in the spec (over-long ones are trimmed, and it says so)
node $S/pick.mjs notes.json --swap b1-p7=b1-p12 --into film.json          # the user wants a different passage
```

Kindle duplicates (a highlight extended later) and bookmarks are dropped, notes attach to their highlight, and a book that hit Kindle's export limit is flagged. Web articles from Readwise/Glasp are flagged: ask before using one. With no file, the user can paste quotes: save them as text (blank line between quotes, `— my note` under a quote) and import that. Show the user the passages you picked, their notes, and offer swaps. Never invent a quote or change its words; a note is the reader's own words (you may shorten it for the margin if they agree).

## 3. Copyright guards (always on)

- At most **60 words (100 字) per passage**, **7 passages per book**, **300 words (500 字) per film**; the book's title and author are always credited (colophon, or in frame on a one-line film). Over a cap → exit 1 naming the passage. `pick.mjs --choose` trims at a sentence end with "…": tell the user.
- **Focus mode** (default for any book not known to be public domain): only the passage is real text; the rest of the page is soft, unreadable word shapes. **Full-page mode** (the book's own text around the passage) only for public-domain books: on the bundled list (`assets/public-domain.json`: published before 1930 and the author died before 1955; a translation must be the listed one) or when the user says their edition is public domain (`"publicDomain": true` on the book). Full mode needs the text: for a listed book get the plain text (e.g. `curl -L -o book.txt https://www.gutenberg.org/ebooks/<gutenberg id>.txt.utf-8`) and run `node $S/context.mjs film.json --text book.txt`. Without it the film is in focus mode, which is fine.
- No cover images or publisher logos. Never show a hand or a pen: only the marks.

## 4. film.json

```json
{
  "template": "one-book",
  "format": "16:9",
  "book": { "title": "Walden", "subtitle": "or, Life in the Woods", "author": "Henry David Thoreau", "year": 1854 },
  "reader": { "name": "Ines Varga", "when": "January 2027" },
  "passages": [
    { "text": "I went to the woods because I wished to live deliberately, to front only the essential facts of life, and see if I could not learn what it had to teach, and not, when I came to die, discover that I had not lived.", "note": "the whole book in one line", "page": 113 },
    { "text": "Our life is frittered away by detail. An honest man has hardly need to count more than his ten fingers, or in extreme cases he may add his ten toes, and lump the rest. Simplicity, simplicity, simplicity!", "note": "Tues. 6am - yes!", "word": "Simplicity, simplicity, simplicity!" },
    { "text": "If a man does not keep pace with his companions, perhaps it is because he hears a different drummer.", "note": "for Theo" }
  ]
}
```

| field | values (default first) |
|---|---|
| `template` | `one-book` (title page → each passage marked, noted, page turns → colophon; 3–7 passages, about 7–10 s each: five passages make about a minute), `year` (needs `year` and `books`, below), `one-line` (one passage, big type, 8–15 s, vertical), `book-club` (1–3 passages, needs `club` and `questions`), `study` (one-book with brackets and numbered notes) |
| `format` / `formats` | `16:9` (one-book, book-club, study), `9:16` (one-line), `4:5` (year), `1:1`; `"formats": ["16:9","9:16"]` renders both |
| `palette` | default by template: one-book `pencil`, study and year `redpencil`, one-line `paperback`, book-club `lamplight`, Chinese `vermilion`; pick another to suit the book's mood. `pencil` (cream paper, graphite, linen desk), `redpencil` (white paper, editor's red pencil, grey felt), `paperback` (pulp paper, yellow highlighter, wood), `lamplight` (warm cream, apricot highlighter, brown ink, warm light), `vermilion` (rice paper, 朱笔; the Chinese default), or custom `{ "paper","desk","ink","mark","highlight","pen" }` (contrast checked: type 7:1 on paper and under the highlighter) |
| `tool` | `pencil`; `highlighter` (the one-line default); `pen` |
| per passage | `text` (exact), `note` (margin note ≤ 90 characters / 30 字, in the reader's voice), `word` (a word or phrase inside the passage to circle), `mark` (`underline`, `highlight`, `bracket`, `circle`, `wavy`, `dots`, `sideline`), `page`, `chapter` (running head), `context` (from context.mjs), `say` (what the narrator reads instead of the passage) |
| `reader` | `{ "name", "when" }`: written on the title page and the colophon, initials signed. Optional |
| `lang`, `setting` | detected; Chinese is `vertical` (竖排, ruled columns, 圈点 and wavy sidelines in vermilion, 眉批 in the head margin) for public-domain classics and `horizontal` otherwise; set either |
| `face` | `garamond` (EB Garamond); `newsreader` |
| `mode` | `auto`, `focus`, `full` (section 3) |
| `typeSize` | book units, 24–90, to override the size (larger is better on phones) |
| `pace` | `normal`, `slow`, `brisk` |
| `sound` | `paper` (soft pencil, page, flag and stamp sounds made locally) or `none` |
| `music` | a music file in the user's folder that they have the rights to; mixed under, ducked under narration |
| `narration` | `{ "consent": true, "voice": "…" }` (section 6) |
| `name` | file name (Latin letters); defaults from the title |

Year: `"year": 2026, "reader": {…}, "favouriteNote": "the one I'd save from a fire", "books": [{ "title", "author", "month": "Jan", "favourite": true, "passage": { "text", "note" } }]` (2–12 books; a book without `passage` is listed and ticked only). It opens on the year as a contents page (ticks land, the favourite is circled), then one chapter-opening page per book with a passage, then a colophon crediting every book.

Book club: `"club": { "name": "The Larkhill Reading Circle", "when": "Thursday 8 January · 7 pm", "where": "Larkhill Free Library", "library": "Larkhill Free Library", "stamps": ["NOV 20 2026"], "stamp": "Reading circle · Thu 8 Jan · 7 pm" }, "questions": ["Why a letter and not a word?", …]` (one question per passage, written in ink in the margin; the card's stamp carries the meeting; the colophon says "Read it with us" with the details).

Chinese notes are written in LXGW WenKai, which has about 1,100 common characters; English notes in Caveat (accents are written; ★, emoji and rare symbols are not). A character the hand can't write stops the build with a list: reword the note.

## 5. Preview, render, look

```bash
node $S/render.mjs film.json --preview      # checks + contact sheet (<name>-<format>-sheet.jpg) + last frame, fast
node $S/render.mjs film.json --preview --at 12.5,30   # also full-size stills at those times, in check/
node $S/render.mjs film.json                # the MP4 (1080p, 30 fps) with sound, plus a quality report
```

Exit codes: 0 ok; 1 bad input (every problem listed: caps, credit, unknown fields, characters the hand can't write, palette contrast, full mode on a book that isn't public domain); 2 Chrome or FFmpeg missing; 3 a check failed: a quote not on its page or **running off the page** (shorten it or lower `typeSize`), a passage ending on a **widow** (one word, or two characters, on its last line: shorten or extend the passage by a word), **margin notes colliding** with the type, a flag, the card, another note or the page edge (shorten the note), the passage out of frame or its type under 2.6% of the frame on its shot, two renders of one frame differing.

The render also writes `quality-report.md` from the shared lint (loudness, still stretches, platform ratios); it only reports. Never re-encode or patch the MP4 afterwards (no ffmpeg on the output): change `film.json` and render again.

Always open the contact sheet and two or three stills at full size before the final render: the passage reads, the note sits beside it, nothing is cut by the frame. `<name>-<format>.plan.json` lists each shot's time, zoom and type size, and which mode each book used and why. Stills from `--at` go in `check/`; tell the user they can delete that folder.

## 6. Narration (optional, ask first)

Narration reads each passage aloud while it is marked (`"say"` to read something else). It uses the user's own account and costs a little, so ask, then set `"narration": { "consent": true }` and run before rendering:

```bash
node $S/voice.mjs film.json        # writes audio/p1.mp3 … and audio/voice.json; render.mjs then times each passage to its clip
```

English: ElevenLabs (`ELEVENLABS_API_KEY`; default voice George `JBFqnCBsd6RMkjVDRZzb`, or `"voice"` any ElevenLabs voice id the user owns). Chinese: **only** MiniMax's native Mandarin voices (`MINIMAX_API_KEY`; default `Chinese (Mandarin)_Gentleman`; a mainland key is found automatically). Never have an English voice read Chinese: without a MiniMax key, a Chinese film has no narration. Never ask the user to paste a key into the chat. Without narration the film has paper sounds (and their music, if given).

## 7. Tell the user

Where the MP4, contact sheet and end frame are; the length; the passages used (and any trimmed); which mode each book used and why (focus or full page); the sound (paper sounds, their music, narration and its service). Mention they can swap a passage (`pick.mjs --swap`), change a note, palette, template or format in `film.json` and render again.

## Limits

- Notes are written in a font's hand (Caveat, LXGW WenKai), never the user's own handwriting. Chinese stroke order is plausible, not verified.
- One book open at a time; the year template treats the year as one book whose chapters are the books read.
- Full-page mode needs the book's plain text; scanned PDFs and EPUB files are not read.
- Apple Books' emailed "Notes from…" export is not read; use `--apple-books` on the Mac instead.
