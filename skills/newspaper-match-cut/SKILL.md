---
name: newspaper-match-cut
description: Makes the newspaper highlight match cut, the edit where one short phrase stays locked in the middle under a yellow marker while the newspaper around it changes fifteen times a second. You give a phrase ("she said yes", "it works on my machine"); it writes 40-56 sentences around it, sets each on an invented newspaper's page (headlines, small print, classifieds, stars, crossword clues, corrections), lines the words up to the pixel, and ends on a front page with the user's photo, a scissored clipping, a dead stop or a seamless loop. Six looks plus custom colors, paper sounds or cuts on the beat of the user's song, 16:9, 9:16, 4:5 and 1:1 MP4, in English (any Latin-letter language) and Chinese. Use when someone asks for a newspaper match cut, highlighted word edit, "that trend where the same words stay in the middle and the newspapers change", newspaper headline video, article highlight intro, a playful newspaper announcement film, or 报纸高亮匹配剪辑, 报纸快切, 荧光笔划重点视频, 报纸头条视频.
---

# Newspaper match cut

One phrase holds still. Everything else is a different newspaper, fifteen times a second. You write the lines; `scripts/build.mjs` lays out every page, locks the phrase in place, cuts, draws and checks the film.

The lines are the film. Anyone pausing it reads one of your sentences, so each has to be a good one.

## 1. Check the tools

```bash
node --version && ffmpeg -version | head -1
```

- Node.js 22 or newer (https://nodejs.org).
- FFmpeg: `brew install ffmpeg` (macOS), `winget install ffmpeg` (Windows) or the system's package manager.
- Google Chrome, Chromium or Edge. Set `CHROME_PATH` if it isn't found.

No keys, no network, nothing to pay for. Run everything outside a sandbox that blocks Chrome.

## 2. Settle the brief

- **The phrase.** If they gave one, keep their words. If they gave only an occasion, choose one and say so. Best: 3 to 5 plain words, 10 to 22 letters, that can sit inside a sentence ("she said yes", "I’ll start on Monday"). Chinese: 3 to 6 characters. It's printed the same way on every page, so give it the capitals it needs mid-sentence and no full stop.
- **What the film rests on** (section 5), and their photo if they have one. Never fetch a photo or a song yourself.
- **The facts**, if it's real news of theirs: names, date, place. Use only what they told you. Don't invent an address, a price or a time; leave it out.

Don't ask about looks, papers or kinds of page. Choose, say what you chose, and let them change it.

## 3. Write cut.json

```json
{
  "name": "start-on-monday",
  "phrase": "I’ll start on Monday",
  "format": "16:9",
  "look": "newsprint",
  "ending": "front",
  "desk": "sport",
  "lines": [
    { "as": "body", "text": "He bought the shoes, the bottle and the small towel, said {} and sat down to admire them." },
    { "as": "head", "text": "Treadmill hears ‘{}’, folds itself" },
    { "as": "banner", "text": "Man who said|‘{}’|asked which one", "hold": true }
  ],
  "last": {
    "headline": "‘{}’|enters its 40th year",
    "deck": "Sunday unavailable for comment",
    "date": "Monday, January 4, 2027",
    "photo": "cat.jpg",
    "caption": "A supporter, on Sunday."
  }
}
```

| Field | Default | What it does |
|---|---|---|
| `phrase` | required | The words in the middle: up to 6 words and 26 characters (Chinese: 2 to 9). |
| `lines` | required | 24 to 120, best **44 to 56**. Each is `{ "as": kind, "text": "…{}…" }`; `{}` is where the phrase goes, exactly once. `|` forces a line break. |
| `lines[].hold` | none | `true` on 2 or 3 of the best headlines: the film stops on them for a second so they can be read. Only `banner`, `head`, `deck` or `quote`, at least 5 lines apart, and not among the last 8. |
| `last` | required, except for a loop | The page it ends on: `headline` (with `{}`, up to 3 lines split by `|`, **the phrase alone on its line**), `deck` (the line below), `date`, `photo`, `caption`, and `name` for an invented paper of their own. |
| `ending` | `"front"` | `front`, `clipping`, `stop` or `loop` (section 5). |
| `look` | `"newsprint"` | Section 6. |
| `format` | `"16:9"` | `16:9`, `9:16`, `4:5`, `1:1`. |
| `desk` | `"town"` | What the stories around yours are about, and the papers' names: `town`, `work`, `love`, `sport`, `home` (kitchens and shops). A Chinese phrase uses its own Chinese papers. |
| `neighbors` | the desk's | Your own headlines for the stories around it, when the film has a subject the desks don't cover. Give 8 or more to replace the desk's. |
| `years` | none | `[1926, 2026]`: the papers run through the years in the order of your lines, from yellowed to fresh. |
| `music` | none | `{ "file": "song.m4a" }`: their song. Every hold, every restart and the landing fall on a beat, and the landing meets the song's strongest bar. `start` (seconds) sets where it begins. |
| `seconds` | about 13 (stop 8, loop 4) | Roughly how long to run. Fewer lines than it needs come round again in another paper. |
| `pace` | `2` | Frames a page: 2 is the classic, 3 or 4 is calmer. |

**Kinds of page** (`as`). The build sizes the type so that the whole sentence fits in the picture around the phrase; one much longer than this gets cropped (in Chinese: up to about 16 characters around the phrase in a headline, 30 in small print). Use at least 6, none for more than a third of the lines, and never the same kind twice running:

| Kind | What it is | Length | Example, for "she said yes" |
|---|---|---|---|
| `banner` | the front page's main headline, under the masthead | 3–9 words | `Whole bus finds out {}` |
| `head` | a headline inside the paper | 3–9 words | `Waiter: ‘{}, so I brought two spoons’` |
| `deck` | the slanted line under a headline | 6–12 words | `Nobody had heard the question, but {}` |
| `quote` | a pulled quote; write the quote marks | 5–12 words | `“I dropped the ring, the box and my hat, and {} anyway.”` |
| `body` | a sentence in a column of small print | 10–20 words | `The band stopped, the kitchen came out to look, {} and somebody’s uncle burst into tears.` |
| `letter` | a letter to the editor | 8–16 words | `Sir, Regarding the noise on Elm Street last night: {}. Carry on.` |
| `fix` | a correction | 8–16 words | `Yesterday we reported that she would think about it. In fact {}. We are delighted.` |
| `ad` | a classified; first word or two in capitals | 6–14 words | `FREE: one speech, eleven pages, not needed. {} on page two.` |
| `stars` | a horoscope, starting with the sign | 6–14 words | `Libra. Someone will ask. Remember that {}, and bring a coat.` |
| `weather` | a line of the forecast | 4–12 words | `Evening: clear over the lake, where {}.` |
| `review` | a short notice with stars | 6–14 words | `Dinner: the soup was cold and {}. Five stars.` |
| `tv` | a programme title | 1–6 words | `{} (new series)` |
| `clue` | a crossword clue with its letter count | 2–8 words | `What happened on the bridge: {} (3,4,3)` |

## 4. Write lines worth pausing on

Say each line aloud with the phrase in it. It has to be a sentence someone could print.

- **The phrase must fit the grammar.** "Man says ‘she said yes’", "after {} the band played on". Never drop it between words where it doesn't belong. In `head`, `banner` and speech, put it in quote marks when it's something said.
- **Move it around:** at the start, in the middle, at the end. Under a third may begin with it.
- **One small, exact thing per line.** A named object, a number, a small consequence: the treadmill, the second spoon, the 7.42. "People are excited that {}" is nothing; cut it.
- **One spelling.** The user's own; American if you can't tell, like the small print that is already there.
- **Play it straight.** The paper is serious; the news is tiny. No exclamation marks, no winking, no puns explained.
- **A different joke each time.** Don't write "Dog says", "Cat says", "Neighbor says". If two lines could swap nouns, drop one.
- **Let it build.** Start in the small print with one person; by the holds the whole town knows; the last 6 lines run slower and are read, so end on `head`, `banner` or `quote` lines that lead into the last page.
- **Held lines** are the three best jokes, complete in one glance: under 9 words besides the phrase, the phrase alone on its line with `|`.
- **Real news** (an opening, a launch, a wedding): the jokes go around it, the facts in the last page and one or two lines, exactly as given.

Four shapes that work:

| Shape | For | How it runs |
|---|---|---|
| Everyone says it | a saying, a mood, a joke | one person, then the street, then experts, then the whole country |
| Word gets out | an engagement, a birthday, an opening, a launch | the first witness, the rumor, the confirmation, the front page with the facts |
| Through the years (`years`) | an anniversary, "the future is here", "never been done" | one claim, printed again every few years about a different thing of its time; lines in order of date |
| The case against | a product, a habit | everybody's objections, each one ending in the phrase all the same |

**Never:**
- real newspapers, broadcasters or their names (the build refuses the well-known ones);
- made-up news about real people, companies, politics, crime, health or disasters. This looks like print, and it will be passed on without its caption. A private person appears only for their own happy news, at the user's request;
- a claim the user hasn't made ("voted best bakery").

If they ask for a fake article meant to be believed, say no and offer the invented paper.

## 5. Endings

| `ending` | What happens | For |
|---|---|---|
| `front` | The marker is pulled across the first page, the cuts run up to speed and pause on the held lines, then slow down. The front page lands, stays close for a second, and the camera draws back until the whole page lies on the table, with the photo in halftone. | Most films: it has a story and somewhere to land |
| `clipping` | The same, but the last page is one story cut out with scissors, lying on another newspaper. | Keepsakes: engagements, birthdays, a review, a team |
| `stop` | Full speed from the first frame, then dead still on `last.headline` for over a second while the camera leans in. No marker stroke, no holds, no photo. | The original trend; shortest and hardest |
| `loop` | Full speed only; the last frame meets the first. No `last`. | A background, an intro, a channel loop |

`front` works without a photo (the page fills with columns), but a photo makes it theirs. A portrait or square photo is cropped to landscape, keeping the upper middle. No face needed: a pet, a shopfront, a cake, a pair of hands.

## 6. Looks

| Look | Paper and stroke | Suits |
|---|---|---|
| `newsprint` | pale grey, yellow marker | the classic; when in doubt |
| `salmon` | financial pink, mint marker | business, launches, shops |
| `morning` | cool white, sky-blue marker | tech, work, clean brands |
| `blush` | warm white, pink marker | love, birthdays, Valentine's |
| `archive` | yellowed, amber marker | history, anniversaries, nostalgia |
| `pencil` | white, a red pencil ring instead of a marker | clippings, deadlines, "look at this" |

Their colours: `"look": { "base": "newsprint", "mark": "#B7E36A" }`, with any of `paper`, `ink`, `mark`, `desk` (hex) and `stroke` (`marker` or `ring`). The paper stays pale and the marker light enough to read through; the build refuses others.

## 7. Build, look, fix

```bash
node scripts/build.mjs cut.json --out out/ --preview    # every page once, and the ending: about a minute
node scripts/build.mjs cut.json --out out/              # the film: one to two minutes
```

**Always preview, and open every sheet** (`…-pages-1.jpg` and so on, then `…-ending.jpg`). Read the pages as a reader would:

- Does each sentence read properly with the phrase in it? Rewrite any that stumble.
- Are two jokes the same? Is one weak? Replace it. This is the time.
- Do held lines and the last page read at a glance, with no odd line breaks? Place them yourself with `|`.
- Is the photo cropped well, and do its caption and date make sense?

Then build the film and look at the poster and the sheet. You can't hear the sound, so say so.

The outputs are `<name>-<format>.mp4` (1920×1080, 1080×1920, 1080×1350 or 1080×1080, 30 fps), `-poster.jpg`, `-sheet.jpg` (two frames a second), `cut.resolved.json` (what is on screen when) and `quality-report.md`.

Exit codes:

- **1, cut.json needs fixing:** every problem is listed with its line. Fix them all, then run again.
- **2, a tool is missing:** install it (section 1).
- **3, a check failed:**
  - `readable`: a held line or the last page runs out of the picture. Shorten it or break it with `|`.
  - `flashing`: too much of the picture flashes. Set `"pace": 3`, or spread the `banner` and `head` lines out. Never post a film that fails this.
  - `beats`, `music`: the song has no steady pulse or is too short. Set `music.start`, or use another song.
  - `phrase-lock`, `film`: a bug in the skill, not in your lines. Report it.
- A `warn` on `phrase-size` means the phrase is long and small on a phone; on `phrase-lock`, that one word sits slightly off.

## 8. Hand over

Give them the film and the poster. Say in a few lines: the phrase, the shape and the ending, the look, the sound (made for the film, or which part of their song), and that the newspapers are invented. Mention that it cuts fast: the film stays under the usual flashing limit, but a short warning is kind where they post it. Offer the easy changes: the lines they don't like, another look, another ending, another format. All of it is one edit to `cut.json`.
