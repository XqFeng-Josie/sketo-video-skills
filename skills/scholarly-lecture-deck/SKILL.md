---
name: scholarly-lecture-deck
description: Builds a 6-20 slide academic lecture or research talk in a restrained, Tufte-inspired scholarly style (EB Garamond with old-style figures, cream paper, sidenotes in a margin column, numbered figures, tables and equations, theorem blocks, KaTeX math, numbered citations linked to a formatted references slide) as one self-contained HTML file that works offline, plus a PNG of every slide and a PDF. Use for lectures, seminar and conference talks, thesis defences, reading-group and journal-club presentations, and technical deep dives.
---

# Scholarly lecture deck

Make a talk that looks like a well-set book page projected on a wall: a book serif with old-style figures, small-caps section labels, generous margins, **sidenotes** beside the line they annotate, numbered figures, tables and equations with captions, theorem and definition blocks, math typeset with KaTeX, and citation markers [1] that jump to a properly formatted references slide. One quiet accent colour (cobalt by default).

The output is `deck.html` (one file, fonts and math embedded, works offline, arrow keys to present), `slides/slide-NN.png` for every slide and `deck.pdf`.

Your job is the argument and the words. The layout system is fixed: you write `deck.json`, the build script renders it. **Never write or edit the HTML yourself**; change `deck.json` and rebuild.

## 1. Check the tools first

```bash
node --version
```

Needs Node.js 18 or newer. If it's missing or older, tell the user to install the current LTS from https://nodejs.org and stop.

The fit check, PNGs and PDF use Google Chrome or Chromium, which the build finds by itself (or set `CHROME_PATH`). Without Chrome the script still writes `deck.html` and exits with code 2; tell the user to install Chrome from https://www.google.com/chrome/ to get the images and PDF. `pyftsubset` (from the Python `fonttools` package) is optional: if it's there, the embedded fonts are trimmed to the characters the deck uses, which makes `deck.html` smaller. No accounts, keys or network are needed. (Sketo's security scan lists network access for this skill because of strings inside the bundled KaTeX library: a parser method named `fetch`, TeX command names containing "curl" such as `\curlyvee`, and w3.org namespace URIs. Neither the build nor the deck contacts the network.)

## 2. Gather the material

Ask in one message for anything missing:

- **The talk**: topic, audience (students, a seminar, a conference), length in minutes or slides (default 10-14 slides), and the speaker line for the footer (name, or a team).
- **The content**: lecture notes, a paper or draft, an abstract, an outline. Use only claims, numbers and results the user gives you.
- **References**: a `.bib` file, or a list of works with authors, title, venue and year.
- **Figures**: image files (PNG, JPEG, WebP, SVG) the user wants shown, with what each shows.
- Optional: accent colour (hex), `white` paper instead of cream, or a full custom palette (see below), date and venue for the title slide.

### Citations: never invent references

- Cite **only** works the user supplied (in a `.bib` file, a reference list in their notes, or a paper they gave you). Copy authors, titles, venues and years exactly as given; don't "complete" a reference from memory.
- If the user gave **no references**, the deck has **no citations and no references slide**. Do not add any, and do not cite "well-known" papers on your own. You may tell the user that citations can be added if they provide a reference list or `.bib` file.
- If a claim in the notes needs a source that isn't in their references, either leave the claim uncited and phrase it as the speaker's claim, or ask. Never attach a citation to a work you are unsure says that.
- The build refuses to run if the deck cites `[@key]` without references, or a key that isn't in them.

Likewise, never invent numbers, results, quotes or datasets. Quotes must be the source's exact words. Equations must be ones from the user's material (you may typeset and lightly normalise notation, not change the mathematics).

## 3. Plan the talk

One idea per slide. Headlines are claims, not labels: "Adding files can only make the verdict worse", not "Monotonicity". A research talk usually runs: title, problem (why it matters), section dividers for each part, background or threat model, the method (definition, equation, figure), results (table or figure), limitations, references, closing. A lecture runs: title, motivation, definitions, theorems with proof sketches, worked examples, summary, references.

**Use section slides.** For a talk of 8 or more slides, divide it into 2-6 parts with a `section` slide at the start of each. The sections drive the deck's book-like furniture: each section slide becomes a chapter opener (large numeral plus the lecture's contents with the current part marked), every content slide carries a small contents list at the foot of its margin, the first paragraph of each part gets a drop cap, and a faint section numeral fills empty margin space. Without section slides, the slide `label`s stand in for the outline when they form 3-12 runs; otherwise there is no contents list. Give sections short `name`s (≤ 4 words); they appear in the contents. To get a drop cap, start the first paragraph of a part with a plain word, not with math, code, a quote or a citation.

The build handles the rest of the layout. Text starts large and shrinks only when a slide is full. A short body block sits a little lower, nearer the optical centre, while the headline stays in place. When a slide's sidenotes need the space, the margin contents list shortens or drops out. Figures get an engraved double border.

Use sidenotes for asides, sources and caveats that would clutter the main column (at most 4 per slide); put the claim itself in the main column. Speaker notes for the presenter go in `notes` (not shown on slides).

## 4. Write deck.json

Default location `./deck/deck.json`; put figures and the `.bib` file next to it (paths are relative to deck.json).

Deck fields: `title` (talk title, required), `short` (≤ 8 words, running footer; needed if the title is over 10 words), `speaker`, `date`, `lang` (e.g. `"en"`, default en), `accent` (hex, default `#1444DF`), `paper` (`"cream"` default, or `"white"`), `palette` (a custom palette, below), `references` (list, see below), `bibtex` (path or list of paths to `.bib` files), `slides`.

Every slide takes `layout`, and optionally `label` (≤ 5 words, small caps at top right) and `notes` (speaker notes). Word limits are hard: the build rejects longer text.

| layout | fields | limits |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`?, `speaker`? (defaults to the deck's), `affiliation`?, `date`?, `venue`?, `abstract`? (set in the margin column) | title ≤ 14 words, subtitle ≤ 32, abstract ≤ 90 |
| `section` | `name` (short, runs in the header of the following slides), `title` (the section's claim), `lede`? | name ≤ 4 words, title ≤ 16, lede ≤ 40 |
| `text` | `title`, `body` (a string or 1-4 paragraphs), `sidenotes`?, `marginnote`? | title ≤ 16, body ≤ 110 words in total |
| `figure` | `title`, `image`, `alt`, `caption`, `id`?, `body`?, `sidenotes`?, `wide`? | caption ≤ 45, body ≤ 50; `wide: true` spans the margin (caption below, no sidenotes) |
| `equation` | `title`, `equations`: 1-3 × `{ tex, id?, number? }`, `intro`?, `where`?, `sidenotes`?, `marginnote`? | intro ≤ 50, where ≤ 60; `number: false` leaves an equation unnumbered |
| `table` | `title`, `columns` (2-5), `rows` (1-8 rows of cells), `caption`, `id`?, `align`? (`"l"`/`"c"`/`"r"` per column), `highlight`? (row index from 0), `note`?, `sidenotes`? | cell ≤ 14 words, caption ≤ 45; numeric columns right-align by themselves |
| `theorem` | `title`, `kind`, `statement`, `name`?, `proof`?, `proofLabel`? (default "Proof"; e.g. "Proof sketch"), `id`?, `sidenotes`?, `marginnote`? | statement ≤ 60, proof ≤ 70; kind: definition, theorem, lemma, proposition, corollary, claim, conjecture, example, remark, axiom |
| `list` | `title`, `items`: 2-6 × string or `{ term, text }`, `intro`?, `numbered`? (default true: i. ii. iii.), `sidenotes`?, `marginnote`? | item ≤ 30 words, term ≤ 5 |
| `quote` | `text` (exact words), `source`, `title`?, `context`? (margin) | text ≤ 55, source ≤ 16 |
| `references` | `title`? (default "References"), `perSlide`? (default 7) | only when there are references; long lists continue on extra slides by themselves |
| `closing` | `title`, `text`?, `contact`? | title ≤ 10, text ≤ 35 |

`sidenotes` is a list of 1-4 notes (≤ 45 words each), numbered per slide; each note **must** be anchored by a marker `[^1]`, `[^2]` … in that slide's text. The build places each note in the margin beside its marker. `marginnote` is one unnumbered margin note (≤ 45 words). Figure and table captions sit in the margin beside the figure or table, Tufte style.

### Custom palette

Instead of `accent` and `paper` you can give the deck its own colours:

```json
"palette": { "bg": "#F7F3EC", "ink": "#1F1B16", "accent": "#8A3B2A" }
```

`bg` (the paper) and `ink` are required; `accent` falls back to the deck's `accent`, then cobalt. Optional: `surface` (figure backing), `muted` (captions, sidenotes, footer), `rule` (hairlines); `accent2` and `onAccent` are accepted but unused, since this design has one accent and never sets text on it. Whatever is missing is derived; light or dark comes from `bg` (dark papers drop the paper grain). When `palette` is set, `paper` is ignored. The build stops (exit 1) if ink on bg is under 4.5:1 and warns under 7:1; muted text is tuned to at least 4.5:1, and an accent too faint to read as text is darkened (or lightened) to 4.5:1 with a warning. For a tested palette, use the **palette-advisor** skill and paste its `bg`, `ink`, `accent` (and any other roles) here.

### Inline markup (in any text field)

- `*italic*`, `**bold**`, `` `code` ``
- `$...$` inline math (KaTeX syntax). Display math goes in an `equation` slide. In JSON, backslashes are doubled: `"$\\lambda(P)$"`. Write a literal dollar sign as `\\$`.
- `[@key]` or `[@a; @b]` citations → [1], [1, 3], numbered in order of first citation, linked to the references slide.
- `[^1]` sidenote markers.
- `{eq:id}` → (2), `{fig:id}` → Figure 3, `{tab:id}` → Table 1, `{thm:id}` → Theorem 2: cross-references to slides or equations that have that `id`.
- Straight quotes and `--` / `---` become curly quotes and en / em dashes by themselves.

### References

Either point `bibtex` at the user's `.bib` file(s), or write them into `references` (or both). Each reference needs `id`, `author` (string `"Last, First and Last, First"` or a list; an organisation is fine), `title`, `year`; plus what applies: `type` (`article`, `inproceedings`, `book`, `techreport`, `phdthesis`, `misc`, `software`, `online`), `journal`, `booktitle`, `volume`, `number`, `pages`, `publisher`, `institution`, `school`, `howpublished`, `doi`, `url`, `note`. They are formatted in an ACM-like style. Only include what the user's source says; leave fields out rather than guess (pages especially).

### Example

```json
{
  "title": "Static risk scanning for agent skills",
  "speaker": "Sketo team",
  "date": "November 2026",
  "bibtex": "refs.bib",
  "slides": [
    { "layout": "title", "kicker": "A research talk", "title": "Static risk scanning for agent skills", "abstract": "Every skill is read by a static scanner before it is listed. We state its threat model and write its verdict as a formal rule." },
    { "layout": "section", "name": "The problem", "title": "A skill is code that arrives dressed as prose" },
    { "layout": "text", "title": "People install skills like dependencies but read them like READMEs", "body": "An agent reads the instructions, then acts with the user's own shell and keys.[^1] Static analysers live or die by their false-positive rate [@bessey2010].", "sidenotes": ["One package may run in several different agents."] },
    { "layout": "equation", "title": "The verdict is the single worst finding", "intro": "Let $F(P)$ be the findings for package $P$.", "equations": [{ "tex": "\\lambda(P)=\\max_{\\preceq}\\{\\rho(s(f)) : f\\in F(P)\\}", "id": "verdict" }], "where": "{eq:verdict} has no weights and no threshold." },
    { "layout": "references" },
    { "layout": "closing", "title": "Questions?" }
  ]
}
```

Write the deck in the language of the user's material and set `lang` to match.

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck
```

Exit codes:

- `0`: `deck.html`, `deck.pdf` and `slides/slide-NN.png` are ready.
- `1`: deck.json has problems (unknown field, word limit, missing marker, bad TeX, unknown citation key, unreadable palette); it lists them. Fix deck.json and run again.
- `2`: Chrome is missing, or installed but couldn't start; `deck.html` is ready but there are no PNGs or PDF and the fit check didn't run. If Chrome is missing, see step 1. If the message says Chrome couldn't start and your commands run in a sandbox, run the same build command again with Chrome allowed to start (outside the sandbox); the fit check matters, so don't skip it.
- `3`: some slides only fit with text below the readable minimum; it names each slide and what doesn't fit (main column, margin notes, an equation or table that is too wide). Shorten those slides or split them in two and run again. Don't stop at exit code 3. Slide numbers here count the slides as rendered (a long reference list adds slides).

Text shrinks a little to fit when needed, but never below a size that reads when projected; that is what exit code 3 protects.

## 6. Check your own work before finishing

Look at every PNG in `slides/`. Fix deck.json and rebuild if:

- a headline wraps with a single word alone on its last line (rephrase it);
- a slide is crowded: the main column fills to the footer, or the margin is a wall of notes (move text to `notes`, or split the slide);
- a sidenote sits far from its marker, or a figure caption is far from its figure;
- an equation looks wrong (check it against the user's source);
- two slides make the same point;
- any number, quote, citation or reference isn't one the user gave you.

Then tell the user where the files are, list the slides in one line each, and explain: open `deck.html` in a browser and press F11 (or full screen) to present; arrow keys, Space or click to move; `#5` at the end of the address opens slide 5; clicking a citation jumps to its reference. `deck.pdf` is for reading and sending. If you left anything out (no references given, so no citations; a figure you couldn't use), say so.
