---
name: showreel-film
description: Turns a folder of finished work or a collection of pictures (posters, slides, screenshots, photos, prints, packaging, video clips) into a 15 to 40 second film, fast or calm, cut to music, in which one small colored shape never leaves the picture. It is the pupil of an eye, the full stop of a sentence, a ticked box, a window into the next piece, a gap on a wall of everything, and at last the dot in the name. Sixteen scenes, six looks plus custom colors and type, music made for the film or cuts on the beat of the user's song, 16:9, 9:16, 4:5 and 1:1 MP4. Use when someone asks for a showreel, portfolio video, design reel, year-in-review of their work, studio or agency reel, photographer's reel, case study film, or a short film or opener made from a set of photos, prints or an exhibition, or 作品集视频, 作品集短片, 年度作品回顾视频, 设计工作室宣传片, 摄影作品短片.
---

# Showreel film

You look through the work, choose a story and write `reel.json`; `scripts/build.mjs` stages it, moves one colored shape (the **mark**) through every scene, cuts on the beat, makes the music, films it and checks it.

The work is the star. Your job is to choose, to order, and to write very few words.

## 1. Check the tools

```bash
node --version && ffmpeg -version | head -1
```

- Node.js 22 or newer (https://nodejs.org).
- FFmpeg: `brew install ffmpeg` (macOS), `winget install ffmpeg` (Windows) or the system's package manager.
- Google Chrome, Chromium or Edge. Set `CHROME_PATH` if it isn't found.

No keys, no network, nothing to pay for. Run everything outside a sandbox that blocks Chrome.

## 2. Settle the brief

You need three things. Ask, in one message, only for what is missing:

- **The work:** a folder of pictures (JPG, PNG, WebP, AVIF, SVG, HEIC, TIFF) and clips (MP4, MOV, WebM, GIF). Twelve pieces make a good reel; with 5 to 8, use the short shape. Files 1600 pixels wide or more stay sharp full screen.
- **The name** at the end: a person, a studio, a brand. 16 letters or fewer, or a shorter form of it.
- **Where to find them:** a site, an address, a handle. Leave it out if they gave none.

Use only the facts they gave: no invented clients, prizes, numbers or dates. Count the pieces yourself if a line needs a number. Never fetch pictures or songs. If the work isn't their own, the film says whose it is (`credit` in the last scene).

Don't ask about looks, scenes or music. Choose, say what you chose, and let them change it.

## 3. Look at everything first

```bash
node scripts/look.mjs work/ --out look/
```

It prints every piece with its size, shape and what it suits, and makes numbered sheets with rulers. **Open every sheet.** Note:

- the three strongest pieces: one opens the film, one gets time to itself, one comes just before the name;
- **round things** the size of a coin or a plate: eyes, wheels, moons, cups, letters o, clocks, lids, lenses. Three or more, from pieces that look nothing like each other, make the opening `match`;
- **clips:** `clips-1.jpg` shows twelve moments of each, with a blue line for how much moves. They play whenever they are on screen, from `start`. Pick a start where something moves and the picture is already worth seeing: not the empty first second, and not the still last ones;
- groups: by kind (posters, sites), by subject (doors, dogs, rain), by project;
- anything weak, unfinished, doubled or private. Leave it out and say so.

For each round thing, read its middle and size off a large view:

```bash
node scripts/look.mjs work/ --out look/ --piece moon-print    # one piece, large, with a grid from 0 to 1
```

`at` is `[across, down]`; `r` is its radius as a share of the picture's **width**. Once they are in reel.json, check them all together: `node scripts/look.mjs reel.json --out look/ --marks` draws each circle on its piece. It should hug the round thing. Fix any that is off; a match only works when it is exact.

## 4. Choose the story

| Shape | For | Scenes, about 25–35 s |
|---|---|---|
| **A year of work** | studios, agencies, anyone with many kinds of work | match → statement → ring → window → two or three of full / pile / columns with one word each → wall → name → end |
| **What we do** | services, a small studio, a freelancer | match or statement → list → ring → scroll or full → columns → name → end |
| **One project** | a rebrand, a launch, a case study | ask (the real brief) → ring or full (the result) → compare (before, after) → scroll → collage → name → end |
| **Pictures** | photographers, illustrators, painters, collections | match → statement → list by subject, or contact → window → columns → name → end |
| **Short** (12–16 s) | few pieces, a channel opener, a story | match → statement → ring → name → end |

These are starting points. Drop scenes the work can't fill; a scene with weak pieces in it is worse than no scene. Never use the same scene twice, except `full`.

**Calm or fast.** Both work. For a calm film (an exhibition, a memorial, a photographer): `drift`, a quiet look (`whitecube` or `gallery`), `match` and `window` with `step` 2, `contact` or `list`, and at most five scenes before the name. Leave out `pile`, `columns` and `collage`.

**Rhythm.** Open on pictures, not on a logo. Follow a full, fast scene with a plain one that rests. Put the biggest scene (`ring` or `wall`) where the music comes in, between a quarter and a half of the way. Show the same piece at most twice before the name.

## 5. Write reel.json

```json
{
  "name": "Studio Kiln",
  "tag": "work, 2026",
  "format": "16:9",
  "look": "gallery",
  "track": "mallets",
  "folder": "work",
  "pieces": {
    "plate-top": { "title": "Plates for Ember", "at": [0.52, 0.48], "r": 0.21 },
    "moon-print": { "title": "Night Market poster", "at": [0.31, 0.13], "r": 0.07 },
    "clock-face": { "title": "Station clock", "at": [0.5, 0.5], "r": 0.34 },
    "opening": { "title": "Shop opening film", "start": 2.5 }
  },
  "scenes": [
    { "scene": "match", "pieces": ["moon-print", "plate-top", "clock-face"] },
    { "scene": "statement", "text": "We make things round", "small": ["studio kiln", "2026"] },
    { "scene": "ring", "text": "Six posters,|one market", "pieces": ["poster-1", "poster-2", "poster-3", "poster-4", "poster-5", "poster-6"] },
    { "scene": "full", "pieces": ["opening"], "word": "Films" },
    { "scene": "columns", "pieces": ["poster-*", "menu-*"], "word": "Print" },
    { "scene": "name", "pieces": ["poster-2", "plate-top", "clock-face", "menu-1", "opening"] },
    { "scene": "end", "text": "Say hello", "link": "studiokiln.example" }
  ]
}
```

| Field | Default | What it does |
|---|---|---|
| `name` | required | Whose reel it is: small in the corner, large at the end. |
| `tag` | none | The other corner: a year, "selected work", "Lisbon". |
| `folder` | none | Every picture and clip in it is a piece, called by its file name without the ending. |
| `pieces` | none | What to say about some of them: `title` (shown small when the piece is on screen), `at` (the point that matters; pictures are cropped around it), `r` (for a match), `start` (the second a clip begins at when it comes on; it can differ from scene to scene: `{ "id": "film", "start": 7 }`), `file` (a piece from outside the folder). |
| `format` | `"16:9"` | `16:9`, `9:16`, `4:5`, `1:1`. |
| `look` | `"signal"` | Section 7. |
| `track` | `"house"` | Section 8. |
| `music` | none | `{ "file": "song.m4a" }`: their own song. The cuts follow its beat, and its strongest bar meets the biggest scene. `start` sets where it begins, in seconds. |
| `notes` | `true` | `false` takes out the small name, tag and titles. |
| `poster` | the name | The beat to use for the still. |

Every scene also takes `beats` (how long it runs, in whole beats; leave it out at first), `ground` (one of the look's grounds or a `#rrggbb`) and `via` (how it is entered). Leave `via` out: big moves are already kept for the turns of the story. In `pieces`, `"poster-*"` means every piece whose name starts like that, and `"all"` means everything.

| Scene | What happens | Give it |
|---|---|---|
| `match` | Close-ups cut on one round thing, which stays in the middle at one size. The mark is its pupil. | 3–8 `pieces` with `at` and `r`. `step`: beats each, 0.5, 1 or 2 |
| `statement` | One plain sentence; the mark is its full stop. | `text`, up to 9 words. `small`: two short notes on either side of the mark first |
| `ask` | The brief, typed. The mark is the caret and presses return. | `text`, up to 64 characters in 4 lines. `who`: "the brief", "Ana, by email" |
| `ring` | Finished pieces on a turning ring. | 3–9 `pieces`, upright or square ones are best. `text`: up to 10 words beside the first piece |
| `window` | The mark opens like a window into the next picture. | 2–7 wide `pieces`; `at` is where the window opens. `step`: 1–3 beats |
| `full` | One piece fills the frame. On a light picture the word gets a flat band below it, and an upright poster on an upright film is shown whole above it. | 1 piece, best a clip or a wide picture. `word` |
| `pile` | Prints thrown one on another. | 3–12 `pieces` of one shape: slides, covers, cards. `word` |
| `columns` | Columns of pieces running up and down. | 6–40 `pieces`. `word` |
| `list` | What you do, line by line; the picture follows. | `text`: 2–7 lines of one or two words, one piece for each, in order |
| `contact` | A contact sheet. The mark goes round the frames like a grease pencil, then the last one opens up. | 8–48 photographs. `picks`: 2–6 of them, the best one last |
| `compare` | Before and after; the mark is the handle. Beside tall pieces the two labels stand large, so make them count: "Cat", "Editor". | 2 `pieces` of the same shape, before first. `labels`: `["Before", "After"]` |
| `scroll` | A long page runs past. | 1–3 long screenshots. `word` |
| `collage` | Cut-outs and prints pop onto a colored table, twelve pictures a second. | `sets`: 1–4 of `{ "text": up to 5 words, "pieces": 2–6 }`. Best with transparent PNGs |
| `wall` | The camera draws back from one empty place on a wall of everything, and the wall opens for a line. | 12–200 `pieces`, usually `"all"`. `text`: up to 2 lines, 8 words. They come one after the other, so each must make sense alone: `"Free entry\|From February 6"` |
| `name` | The name, a letter to a column, with the work behind it. The mark settles in the last round letter, or under the last one. | `pieces`: 4–16 strong, simple ones. `text` if the name needs a shorter form; `\|` splits rows |
| `end` | A last line, typed, and where to find them. Always last. | `text`, up to 60 characters. `link`, `credit` (whose work, licences), `logo` (a piece with a clear background) |

`word` names the kind of work: one word, 14 letters at most. The mark is the box it ticks. Lines break by themselves where they read best and largest; `|` breaks them where you want. Don't write a full stop at the end of a `statement`, `ring`, `wall` or `collage` line: the mark is the full stop.

## 6. Write very little

- **The statement is the reel's one idea**, in 2 to 5 plain words that only this maker could say. Find it in the work: "Two years, one street" for a photographer, "Made by hand, slowly", "Mostly for bakeries". Not "Creativity without limits", "We craft experiences", "Bringing ideas to life".
- **Say what is there.** "Six posters, one market" beats "Bold visual storytelling".
- **The brief in `ask` is a real one**, in the words of whoever asked, or as close as the user can give it. Don't make a client up.
- **Titles** are what the piece is called or who it was for, up to about 30 characters. Give one to every piece shown on its own.
- **The last line** invites: "Say hello", "What should we make next?", "Open for work from March" if they said so.
- One language throughout: the user's. The typefaces cover Latin letters with accents; Chinese and Japanese are set in the computer's own sans, and two signs count as one word.

## 7. Looks

| Look | What it is | Suits |
|---|---|---|
| `signal` | white, cobalt and loud flat colors, a plain grotesque, a cobalt square | digital work, products, mixed studios |
| `gallery` | cool stone, indigo and celadon, a serif, a vermilion dot | painting, prints, books, craft, museums |
| `billboard` | mustard, red, teal and navy, tall capitals, a quarter circle | posters, sport, food, events |
| `afterdark` | bottle green, wine, plum and ink blue, dark in every scene, wide type, a pink leaf | music, nightlife, fashion, film |
| `sorbet` | butter, lilac, mint and sky, a soft fat serif, a tomato dot | packaging, children's books, cafés, illustration |
| `whitecube` | white, black and greys, a quiet sans, an orange square | photography, architecture, work that is already colorful |

Choose by the work: if it is loud, take a quiet look. If they have a brand, start from the nearest look and change it: `"look": { "base": "whitecube", "accent": "#0B6E4F", "mark": "dot" }`. It takes `accent`, `paper`, `ink`, `mark` (`square`, `dot`, `quarter`, `leaf`), `font` (`geist`, `newsreader`, `anton`, `archivo`, `caprasimo`, `instrument`, or their own font file) and `grounds` (`plain`, `deep`, `flood`, `a` to `e`, `end`). Pick the mark that is nearest to something in their logo. The build refuses colors that can't be read.

## 8. Music

| Track | What it is |
|---|---|
| `house` | dry, quick and clean, 129 bpm |
| `broken` | swung two-step with electric piano, 129 bpm |
| `mallets` | marimba, woodblocks and handclaps, no drum kit, 113 bpm |
| `march` | big toms, claps and brassy stabs, 120 bpm |
| `drift` | slow pads and soft piano, 90 bpm |
| `none` | only the sounds of what happens in the picture |

All of it is made in code for each film, so there is nothing to license. A slower track makes a longer film. Their own song needs a steady beat and the right to use it.

## 9. Build, look, fix

```bash
node scripts/build.mjs reel.json --out out/ --preview     # one still a beat, every scene: under a minute
node scripts/build.mjs reel.json --out out/               # the film: two to five minutes
```

**Always preview, and open every sheet.** Look at it as a stranger would:

- **match:** does the round thing really hold still, at one size? If one jumps, correct its `at` and `r`.
- **Crops:** is a face, a title or the point of a piece cut off in `window`, `full`, `wall`, `name`? Move its `at`, for that scene only if need be: `{ "id": "poster-2", "at": [0.5, 0.2] }`.
- **Neighbours:** do two pieces alike in color follow each other? Swap them. In `ring` and `list`, light next to dark reads best.
- **Words:** can each line be read once, calmly, before it goes? Does any repeat what the picture already says?
- **name:** are the letters clear over the pictures? Use simpler ones.
- Would you cut a scene? Then cut it. 25 good seconds beat 40.

To work on one moment: `--scene 3` (four stills a beat) or `--at 17.5` (one full-size frame).

Then build the film, and open the poster and the sheet. You can't hear the sound, so say so.

The outputs are `<name>-<format>.mp4` (1920×1080, 1080×1920, 1080×1350 or 1080×1080, 30 fps), `-poster.jpg`, `-sheet.jpg` (two frames a second), `reel.resolved.json` (what is on screen when) and `quality-report.md`. For another shape, change `format`, preview again, since the crops differ, and build.

Exit codes:

- **1, reel.json needs fixing:** every problem is listed. Fix them all, then run again.
- **2, a tool is missing:** install it (section 1).
- **3, something failed:**
  - `flashing`: too much of the picture flickers. Give `match` or `window` a longer `step`, take pieces out of `pile`, or replace a clip that is itself cut very fast. Never post a film that fails this.
  - `sharp`: a small file is shown too large. Ask for a bigger one, or move it to `pile`, `columns`, `wall` or `collage`. A `warn` is a little softness; look at that frame and decide.
  - `music`: the song has no steady beat or is too short. Set `music.start`, or use another.
  - `cuts`, `film`: a bug in the skill, not in your file. Report it.

## 10. Hand over

Give them the film and the poster. In a few lines: the story you chose, the look, the music (made for the film, or which part of their song), which pieces you left out and why, and whom to credit if the work or a licence asks for it. Offer the easy changes: another opening, another statement, another look, a vertical version. All of it is one edit to `reel.json`.
