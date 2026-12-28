---
name: embroidery-film
description: Makes a 12 to 24 second film in which a picture is embroidered stitch by stitch on real-looking cloth, drawn in 3D with every strand of thread in it. It opens close enough to see the twist of the floss and a needle pulling its thread through, and ends with the finished piece in its hoop, on the wall, in a frame, or sewn on a jacket. Six story shapes (a greeting that fills up, a logo that becomes a patch, a name, words that grow a flower, a house whose lights go on, a year in squares), eight cloth and thread looks plus custom colors, 47 motifs, any logo or SVG drawing turned into stitches, eighteen kinds of stitch, music and sewing sounds made for the film, 16:9, 9:16, 4:5 and 1:1 MP4 with a poster. Use when someone asks for an embroidery animation, stitched logo, embroidered greeting or card video, stop-motion sewing or thread film, a handmade-looking title, a baby name or wedding or housewarming film in embroidery, a cross-stitch or hoop art video, or 刺绣动画, 刺绣视频, 刺绣贺卡, 羊年祝福视频, 绣花logo, 手工刺绣片头.
---

# Embroidery film

You choose a story and write `piece.json`; `scripts/build.mjs` sews it, one strand at a time, films it with Blender, makes the sound and checks the result.

What people remember is the end: the last stitch, and the whole piece in front of them. Decide that first.

## 1. Check the tools

```bash
node --version && ffmpeg -version | head -1
```

- Node.js 22 or newer (https://nodejs.org).
- FFmpeg: `brew install ffmpeg` (macOS), `winget install ffmpeg` (Windows) or the system's package manager.
- Google Chrome, Chromium or Edge. Set `CHROME_PATH` if it isn't found.
- Blender 5, free. The first build says exactly what to type if it is missing: about 255 MB to download, once. An installed Blender app works too (`BLENDER_PATH` if it isn't found).

No keys, no account, no network while building. Run it outside a sandbox that blocks Chrome.

## 2. Settle the brief

Ask, in one message, only for what is missing:

- **What it is for** and who will see it.
- **The words.** A name, a greeting, one line. Section 5 says how many fit.
- **Their own picture**, if there is one: a logo as SVG or PNG, a house, a pet's colors.
- **Where it will be shown**, for the format: 16:9 for a screen, 9:16 for a story or reel, 4:5 or 1:1 for a feed.

Use only what they gave: no invented dates, names, places or claims. Don't ask about looks, stitches or music. Choose, say what you chose, and let them change it.

## 3. Choose the story

| `story` | For | Words | Opens with | What closes it | Length |
|---|---|---|---|---|---|
| `greeting` | New Year, birthdays, Mother's Day, thanks, a season, good night | 2 to 5 | one figure, alone, half finished | company arrives, the words finish, the camera draws back to the hoop on the table | 18 to 22 s |
| `patch` | a logo, a team, a club, a shop's opening | 1 or 2, short | the mark, close up | its edge is wrapped, the pins come out: it is on a jacket, or a bag | 13 s |
| `name` | a baby, a couple, a pet, a channel title | the name, and perhaps a date | the first letter, half sewn | small company on each side, then the hoop goes up on its nail | 18 to 22 s |
| `words` | a quote, a wish, a motto, an invitation line | 4 to 9 | the first letter, half sewn | a plant grows out of the last letter and flowers | 14 s |
| `house` | housewarming, a holiday home, an estate agent's thank-you | two names, and perhaps a street | the roof, half laid | smoke, then lights in the windows, and a frame is set around it | 22 s |
| `sampler` | a year, a trip, a project in chapters, a menu | 2 to 5 as a title | the first small picture | the last square closes the border, and the frame goes on | 20 s |

If two fit, take the one whose ending says what they mean: a new shop is a `patch` on an apron-like bag, not a greeting with a logo in it. The build refuses a story without its ending. Make sure the end answers the beginning: who was alone has company, what was only a pencil line is a home.

## 4. Write piece.json

```json
{
  "title": "Year of the Sheep",
  "story": "greeting",
  "look": "vermilion",
  "font": "italic",
  "steps": [
    { "motif": "sheep", "as": "main" },
    { "motif": "branch", "as": "over" },
    { "motif": "blossoms", "as": "over" },
    { "motif": "steps", "as": "path" },
    { "motif": "lamb", "as": "beside" },
    { "motif": "grass", "as": "ground", "with": true },
    { "words": "Year of the Sheep" }
  ]
}
```

| Field | Default | What it does |
|---|---|---|
| `story` | required | Section 3. |
| `steps` | required | What is sewn, in this order. |
| `title` | the words | Names the files. It isn't shown. |
| `look` | `"garden"` | Section 7. |
| `font` | chosen for the words | Section 5, or their own font file: `"brand.ttf"`. |
| `format` | `"16:9"` | `16:9`, `9:16`, `4:5`, `1:1`. Each is laid out again for its shape. |
| `end` | the story's | `table`, `wall` or `frame`; for a patch `jacket` or `tote`. |
| `seconds` | found | Leave it out: the build finds a length and stays under 22 seconds. |
| `last` | found | `false`: no small last act (below). |
| `tune` | the story's | `felt`, `waltz`, `trail`, `snow`, `spring`, `none` (only the sounds of sewing). |
| `song` | none | `{ "file": "song.m4a", "start": 12 }`: music they have the rights to. |
| `patch` | circle | `{ "shape": "shield", "edge": "gold" }`: `circle`, `oval`, `square`, `shield`, or points of your own; `edge` is the thread around it. |
| `squares`, `words` | | For `sampler`: 3 to 12 motifs, `{ "motif": "tulip", "label": "April" }` or just `"tulip"`, and the title. Labels are sewn in fine plain letters, all of one size. Full month names fit beside each other up to four across. If a label can't be read in its square, the build says so: take a short one ("Jan"), and then for all of them. |

**Each step** is one of:

- `{ "motif": "robin" }`: from the library, section 6.
- `{ "words": "Ana & Tomás" }`: `|` breaks a line. The first words are large; the second set is small.
- `{ "art": "logo.svg" }`: their logo or drawing, section 8.
- `{ "parts": "fox.json" }` or `{ "parts": [ … ] }`: something you draw yourself, section 8.
- `{ "grow": "daisy" }`: the plant of the story `words`: `daisy`, `poppy`, `blossom` or `rose`.
- `{ "border": "stem" }`: a line around everything so far, `stem` or `running`.

**Where it goes.** `as` names a place the story knows: `main`, `beside`, `left`, `right`, `over`, `ground`, `path`, `sky`, `below`, `words`, `small`. Without it a picture takes the main place, or the next free one. Then everything together is enlarged until it fills the hoop. Or say it exactly: `"at": [x, y], "size": 3`, in units from the middle, y going up; the build then leaves all sizes as you gave them. One unit is about 2 cm of cloth, and the 16:9 hoop is 13.5 wide and 8.2 tall. `--flat` prints a picture with this grid.

**What else a step takes:** `turn` (degrees), `flip`, `threads` (swap colors in a motif: `{ "red": "plum" }`), `thread` (for words), `with: true` (sewn while the step before it goes on), `pace` (1.5 takes half as long again), `last: true` (below), `shot` (`close`, `whole` or `wide`), `pencil: false` (no pencil line beforehand), and for the first step `done` (0 to 0.9: how much is there when the film begins).

### Order and rhythm

- Four to eight steps. The first is seen closest, so begin with what has the most beautiful thread: a face, wool, a letter with a good curve. **The first picture already shows finished, dense stitching**, with the needle working at its edge. The build sees to it (about half of the first thing is there); if you set `done` yourself, keep it at 0.4 or more.
- Sew the way a person does: the large thing, then its company, then the small things, then the words.
- Something should arrive that changes the picture: a second animal, the blossoms, the light. That is the story. Everything else is decoration, and the first thing to take out.
- **One small thing happens in the last, wide picture.** The build chooses it: the last blossom on the twig, the top flower of the plant, a heart under a name. Name your own with `"last": true` on a small step (a star, a flower, a heart). In `patch`, `house` and `sampler` the ending is already an event.
- In the story `name`, one drawing stands large beside the name, two stand left and right below it, and a `garland` goes `over` it. A second line of words gives each of these a calm base.
- Two pictures on opposite sides make the camera cross the cloth. Sew left, middle, right rather than left, right, left.

### Fill the cloth

Words and drawings together take about two thirds to three quarters of the hoop, with the same margin all round. The build measures it and says when it looks empty. What helps, in this order: break the words into two lines, add one drawing where the hole is, use a broader motif. A bigger `size` alone doesn't help once something already touches the hoop. Drawings keep a clear gap to the letters: a dog's nose in the B looks like a mistake.

## 5. Words

Few, plain, and theirs. "Year of the Sheep", "Mina", "Slow is fine, as long as it grows". Not "Wishing you endless joy and prosperity". No date in a greeting unless they asked: it can be sent again next year.

| `font` | Looks like | Take it for |
|---|---|---|
| `script` | round, joined, one even stroke | up to four short warm words; the default for those |
| `book` | sturdy upright book letters | names, longer lines, languages with accents; the default for `name` and `house` |
| `plain` | upright, rounded, no serifs | logos, shops, Cyrillic; the default for `patch` |
| `italic` | a slim book italic | festive, quiet, a little formal |
| `swing` | a leaning script, thick and thin | evening, stage, good night |
| `round` | a fat, friendly script | children, bakeries |

- **A name must be readable by someone who has never seen it.** Scripts turn "Ilinca" or "Nuri" into a riddle, so names get `book` unless they are as clear as "Mina".
- About 30 letters at most. Lengths that look right: a name of 3 to 8 letters, a greeting of 10 to 18, a line of 20 to 32 broken in two or three.
- **The small second line** (a date, a street) is sewn in heavy plain letters, in a thread that stands out from this cloth. Leave out its `font`, `how` and `thread`. If you set a thread, it needs a contrast of 4.5 to the cloth; large words need 2.4. Keep it under 20 letters. Three lines of text are one too many.
- Lines never touch: where a tail (y, g, p) hangs over a tall letter, the build moves the lines apart by itself. If you placed two texts yourself with `at` and they touch, it says so.
- Letters a font lacks are sewn in the plain one, and the build says when neither has them. Chinese, Japanese and Korean come from a typeface of this computer, a brush-written one where there is one. The build prints its name and what it looks like: tell them that, and don't guess.
- No emoji in the words: use a motif.

## 6. Motifs

**Flowers:** poppies, poppy, daisy, daisies, tulip, lavender, rose, blossom, forget-me-nots, wreath, garland. **Plants:** sprig, fern, wheat, tree, fir, mushroom, grass, branch (bare) and blossoms (for the same place and size as the branch). **Animals:** sheep, lamb, rabbit, robin, bee, butterfly, cat, dog, whale, and steps (hoof prints). **Sky and water:** sun, moon, star, stars, cloud, waves, mountain, boat, snowflake. **Things:** heart, house, strawberry, apple, key, cup, loaf, cake.

Look at them before choosing:

```bash
node scripts/plate.mjs --out motifs.png                       # all of them
node scripts/plate.mjs cat dog --look forest --out pets.png   # some, larger, in a look's threads
```

A pet should look like theirs: `{ "motif": "cat", "threads": { "gold": "stone", "honey": "ink" } }` makes a gray cat with dark stripes.

The `cup` holds tea. For coffee: `"threads": { "honey": "bark" }`. A bakery is better served by the `loaf` than by an ear of `wheat`: it is broad, and nobody has to guess.

Broad, compact motifs fill a cloth well (sheep, house, whale, cat, loaf, wreath, tree). Slender ones (tulip, lavender, fern, daisy) need company or stay small beside the words; the build says when a patch stays mostly empty around one. In a sampler every motif is fitted into its square by itself, with its smoke, its spout or its trail. Everyone in a film faces inward, toward the words: `flip` turns a motif round.

## 7. Looks

| Look | Cloth and thread | Suits | Fade on it |
|---|---|---|---|
| `vermilion` | red linen, gold, white blossom | New Year, weddings in red, anything festive | fir, fern, red flowers |
| `garden` | natural linen, garden colors, navy words; a gray-blue wall | names, houses, flowers | sheep, lamb, dog, snowflake, cloud, white blossom |
| `workwear` | indigo denim, white and mustard | patches, workshops, makers | the bare branch, navy things |
| `whitework` | blue cotton, all white thread | quotes, winter, christenings, calm things | nothing |
| `forest` | dark green felt, thick wool | animals, autumn, Christmas, children | mountain |
| `velvet` | plum velvet, bright silks | evenings, stage, whale, moon and stars | mountain |
| `gingham` | mint checks, coral and navy | picnics, kitchens, bakeries, summer: red, navy and dark brown drawings | white and yellow things: blossom, daisy, moon, sun, cake, sheep |
| `market` | yellow cotton, cobalt and tomato | shops, menus, openings, a loud hello | forget-me-nots, cup, whale |

A white animal wants a colored cloth, a red flower wants linen. The build says when most of a drawing has the color of its cloth; swap its thread with `threads`, or change the look.

Their own colors, starting from any look:

```json
"look": { "base": "garden", "cloth": { "weave": "canvas", "color": "#1f5f58" }, "threads": { "gold": "#ffc845", "red": "#ff6b4a" }, "words": "snow", "wall": "#e8dfd2", "hoop": "#c99b62" }
```

Weaves: `linen`, `cotton`, `canvas`, `gingham`, `twill`, `felt`, `velvet`. Seventeen threads have the same names in every look: ink, snow, wool, stone, bark, leaf, moss, sage, red, rose, blush, plum, gold, honey, sky, navy, sun. Anywhere a thread is named, a color like `"#3a6ea5"` works too.

## 8. A logo, or your own drawing

**A logo.** `{ "art": "logo.svg" }`, or a PNG on a clear or plain background, 1000 pixels or more. Each flat color becomes a thread: narrow shapes are sewn across, wide ones in rows with a fine edge. What stands in a row is sewn from left to right and lines from the top, so a wordmark can be read as it grows, whatever the order in the file. It works for marks with up to eight flat colors and lines thicker than a fortieth of the width. Gradients, photographs, shadows and hairlines don't become thread: ask for a simpler version, and say why. `threads` can swap a color: `{ "#1444DF": "navy" }`. Pick a cloth that isn't one of the logo's colors.

**Your own drawing**, when no motif fits: their dog, a lighthouse, a guitar. `art` would sew it as flat patches. For something that looks embroidered by hand, start from an SVG and give it directions:

```bash
node scripts/trace.mjs fox.svg --look garden --out fox.json   # every shape of the SVG becomes a part, with a thread and a first stitch
```

1. Draw or find an SVG with 8 to 25 plain, closed, overlapping shapes, back to front. Write it yourself if there is none. Text and gradients don't come through.
2. Trace it, use it as `{ "parts": "fox.json" }`, and look at it with `--flat`. It is correct and dull: every shape lies in one direction.
3. Read `references/drawing.md` and improve the five largest parts: `shade` with two or three close colors, a `dir` that follows the body, `puff` for roundness. The page takes a fox through all of it; `references/fox.svg` is where it began and `references/fox.json` what it became, ready to be sewn.
4. Do the face last, and look at it in a still at full size.

## 9. Build, look, fix

```bash
node scripts/build.mjs piece.json --out out --flat           # a few seconds: the pattern on a grid, and the timing
node scripts/build.mjs piece.json --out out --preview        # a sheet of stills at the moments that matter
node scripts/build.mjs piece.json --out out --at 0,17.5,end  # stills at full size
node scripts/build.mjs piece.json --out out --draft          # the whole film, small and rough, to see it move
node scripts/build.mjs piece.json --out out                  # the finished film, 1920 x 1080
```

**1. Compose with `--flat`**, as often as you like. Do it before anything else: every problem of layout is visible there.

**2. Look at `--preview`**, then open three stills at full size, always: the first frame, the busiest moment, and the last. Ask yourself:

1. Would you look at the first frame twice? It should show dense thread, close, and a needle.
2. Is the last frame a picture someone would frame? Even margins, the hoop well filled, the words large, the small line easy to read on a phone.
3. Is anything clumsy: a face, a paw, two things that touch, a gap where cloth shows through?
4. Does something change in the middle, or are things only added?

**3. Watch `--draft`** once, from start to end: 640 pixels wide, 12 pictures a second. Does the camera get everywhere in time? Is there a moment when nothing happens? Never skip this, and never judge thread by it.

**4. Then the finished film.** Only once: it takes the longest.

| What you see | What to change |
|---|---|
| "sticks out of the hoop" | a smaller `size`, or `at` nearer the middle |
| "takes up only 48% of the hoop" | two lines of words, or one more drawing where it is empty |
| "has nearly the color of the cloth" | `threads`, or another look |
| "An edge of the picture cuts through" the words | `"shot": "whole"` on the step named there, or that drawing nearer to the words |
| the camera misses a step | `"shot": "whole"` on it, or `with: true` on the one after |
| the camera hurries from side to side | another order, or `pace: 1.3` on the step after the crossing |
| too fast | fewer steps, then `pace` on the ones that matter |
| the words feel small | fewer words, or two lines with `\|` |
| a letter is lumpy or hard to read | `book` or `plain`, or a larger size |

**How long it takes.** `--flat` is ready in seconds, `--preview` and `--draft` take a few minutes each. A finished film is drawn at 24 pictures a second and about 2 seconds a picture on an M1 laptop, more when it is busy with other things: 10 to 15 minutes for 14 seconds, 18 to 25 for 22. The build says how long it will be here. Start it in the background, tell them the time, and don't wait in silence. You can stop it at any moment: started again, it goes on where it was. A new `tune` or `song` is mixed in without drawing the pictures again. `--size 720` takes about half as long and is enough for a chat message.

It ends with exit code 0 when everything passed, 1 when `piece.json` needs fixing (every problem is listed at once, with what to do), 2 when a tool is missing (with what to type), and 3 when something failed or the finished film didn't pass a check. Lines that begin with a dash and end with exit 0 are advice. `quality-report.md` says what was measured: how long and how large the words can be read, the ending, jumps between frames, burnt-out white, loudness.

## 10. What goes wrong

Each of these was made while building this skill, and looked worse than it sounds:

- **A first picture with only a pencil outline.** Nobody waits two seconds for a film to become beautiful. Something finished is there from the start.
- **An ending in which nothing happens.** Three seconds of a still picture feel like a stuck player. Keep one small stitch back for it.
- **A tiny date in pale thread.** It looks elegant on a large screen and is gone on a phone.
- **A lonely name in the middle of a hoop**, with cloth all round. It looks unfinished, not calm.
- **White on white.** A daisy on linen needs a colored middle and leaves; a lamb on linen needs another cloth.
- **An eye with too much in it.** One dark satin oval and one light stitch, no lashes, no brows. A mouth that turns down by a hair makes a lamb look worried: draw it as a small smile.
- **Padding that shows.** Under knots, the padding has the color of the knots, and the knots go right to the edge.
- **Everything in one direction.** Two neighbors sewn the same way melt into one.
- **More and more motifs.** With eight or more, each gets half a second and none is seen.

## 11. Hand over

Give them `<title>-16x9.mp4` and `-poster.jpg`, and say in two or three sentences what happens in it and which look you chose. Offer one real alternative: another look, the upright version, their own music. If something from the brief didn't become thread (a gradient, a tiny line of text), say so.
