---
name: size-comparison-film
description: Makes a 10-30 second 3D film that shows how big things really are, at true scale, as painted toys on one floor in front of a wall that is the ruler. One unbroken camera move, no cuts. Three stories, picked from the numbers - a climb where each thing makes the last one tiny (rice grain to Everest), a line-up of nearly equal sizes (rockets, ships, people), or one person, cat, bus or product next to every thing (dinosaurs beside you). By height or length, metric or imperial, a source for every size. 35 ready models, the user's logo, photo or product, or new models. Four looks, brand.json, 16:9, 9:16 or 1:1, music and sound included. Use for a size comparison video, "how big is X compared to Y", "show the scale of", "from smallest to biggest", "put a person next to it for scale", "compare the heights of these buildings", "how tall is our product next to", "true-to-scale animation", "大小对比视频", "身高对比", "和人比有多大".
---

# Size comparison film

You write `film.json`: a list of things with their real sizes. `film.mjs` picks the story, builds everything at one true scale, looks the plan over, draws it with Blender and adds the sound. `$S` below is this skill's `scripts/` folder. Everything runs on this computer; nothing is uploaded.

**Use something else when** the numbers aren't sizes: money, users or votes belong in a chart film (`year-in-numbers` for a year's results). For where things are, `raised-map-film`. For planets and atoms: things in this film stand on a floor, so astronomy and chemistry look wrong in it. Weight, speed and area can't be compared here either: only height and length.

## 1. Tools

```bash
node $S/film.mjs --tools
```

Needs Node.js 22+, FFmpeg with ffprobe, and Blender 5 as a Python module; if that is missing the command prints the two lines that install it, without admin rights. There is nothing else.

## 2. What you need from the user

**A list in plain words is enough**: "rice, a banana, me, a giraffe, the Eiffel Tower". You find the models and the sizes. Don't ask about look or format; choose, say what you chose, and offer the others afterwards.

**Sizes, in this order:**

1. The user's own number always wins. Write `"source": "the user"`.
2. `node $S/film.mjs --things` lists 35 ready models. Most carry a size and where it comes from: leave the size out and both are used.
3. Look it up: a museum, a maker, an official register, a paper; an encyclopedia if there is nothing nearer. Write the site or document and the date into `source`. Heights of rockets and buildings change: use the current one and say which version.
4. No source found: ask the user. Never fill in a number from memory.

Where good sources disagree, show a range, `"height": ["8 m", "9 m"]`, or one figure with `"about": true`. **Before you draw, show the user the list with every size and its source.** Then carry on; wait only for sizes you couldn't find.

If "you" or a friend is in the film, use the height they give; without one, `woman` and `man` come with 1.7 m, "about". `child` and `wheelchair` have no usual height: ask.

## 3. film.json

```json
{
  "title": "How tall|is tall?",
  "things": [
    { "model": "banana" },
    { "name": "You", "model": "woman", "height": "1.68 m", "source": "the user", "you": true },
    { "model": "giraffe" },
    { "model": "tower" }
  ],
  "end": { "kind": "pin", "line": "You are|down here." }
}
```

| Field | Default | What it does |
|---|---|---|
| `things` | required | 3 to 14 things; see below. |
| `story` | from the numbers | `climb`, `line-up` or `beside`; see section 4. |
| `beside` | none | The companion of the story `beside`: one thing, written like the others. |
| `title` | none | A few words beside the first thing, up to 60 letters. A bar breaks the line. |
| `end` | `{ "kind": "stay" }` | How it ends, with a closing `line` of up to 60 letters; see section 4. |
| `look` | `"blocks"` | `blocks`, `felt`, `glaze` or `plywood`; see section 5. |
| `format` | `"16:9"` | `16:9`, `9:16` or `1:1`; each is staged on its own, never cropped. `9:16` keeps the strips free where phone apps lay their buttons and captions. |
| `units` | `"metric"` | `"imperial"` shows feet and inches large, and the wall counts in them. |
| `second` | `true` | `false` leaves the second unit out. |
| `logo` | the brand's | An SVG or PNG for the models that have a place for one: tab icon, business card, phone, poster, bus stop, billboard, house wall. Give its main color as `colors.line` and `colors.accent` too, so that the closing line matches it. |
| `music` | the look's | `spring`, `felt`, `waltz`, `trail`, `snow`, or `false` for the knocks alone. |
| `brand` | found by itself | A `brand.json`: its colors paint the wall, its accent the pin and the closing line, its font and logo are used. |
| `colors` | the look's | `{ "boards": [4 or more], "ink", "line", "accent", "floor" }`. |
| `font` | the look's | A `.ttf` file: names and numbers are cut out of it. |
| `words` | English, or Chinese for Chinese names | `{ "about": "etwa", "long": "lang" }` for another language. "long" stands behind every length, so that nobody takes it for a height. |
| `order` | small to large | `"as given"` keeps the user's order in a climb or a line-up. `beside` always keeps it. |
| `fps`, `seed` | 24, the title | 24 or 30; another tune of the same kind. |

**A thing:**

| Field | What it does |
|---|---|
| `model` or `picture` | A name from the set, your own `.json`, or a photo, drawing, product shot or logo (PNG, JPG, WebP, SVG), which becomes a thick printed board on a foot. A PNG with a clear ground is sawn along its outline. |
| `name` | What the label says. Short names read best. |
| `height` or `length` | `"1.7 m"`, `"5 ft 7 in"`, `"42.7 mm"`, or a range of two. Give the one people quote: buildings and people by height, ships, animals with tails and cars by length. |
| `source`, `about` | Where the number comes from; `about` before the number. |
| `beat` | `quick`, `normal` or `long`: how long the film stays. `hold` and `move` set seconds. |
| `says` | Other words in place of the number, `"8 m at the shoulder"`. `metric` and `imperial` set each one's text. |
| `you` | `true` on the one the pin points at. |
| `turn` | Degrees, to show more or less of its side. |

**How things get drawn, best first:** a model of the set; a new model you write and check (`references/new-model.md`, a few minutes each, for whatever people will look at longest); the user's own picture on a board. The report says which was used. Don't pass a model off as something else: a poster stand is not a road sign, and one big cat is not another.

## 4. Stories and endings

| Story | The numbers | What happens |
|---|---|---|
| `climb` | each thing 1.5 to 40 times the last; 3 to 10 is best | Each new thing stands next to the last and the view widens until it fits; what was huge becomes a crumb. |
| `line-up` | the largest up to 14 times the smallest | Set down one after another on one floor. When long, low things are compared by length, they lie on shelves with one end at the same line. |
| `beside` | nothing more than 40 times the companion | The companion walks from thing to thing, and the view widens or closes in on each pair. 1 to 9 things; 5 or 6 are best. |

Without `story` the numbers decide, and the output says why. A list that fits none gets an answer about what to change: do that, or put it to the user.

| Ending | Story | |
|---|---|---|
| `stay` | all | The last picture stays. |
| `pin` | climb | A pin lands on the one with `"you": true`, now a speck. `"on"` names another. |
| `back` | climb | All the way back to the smallest thing in one move. Without a `line` the title comes back too. |
| `lift-off` | line-up | The last rocket (or `"on"`) leaves. Only for things that fly up. |
| `together` | beside | The view widens and everybody comes in for one picture at one scale. |

**Words on screen** are the names, the sizes, a title and one closing line. Take the user's words, or plain ones that claim nothing new: no extra fact, no slogan, nothing that sounds as if the user had customers, prizes or a billboard. Offer other facts in the chat instead.

The stops are unequal on purpose: short where nothing surprises, long where it does, and each long enough to read. Change one with `beat` when the preview shows a reason; the same `hold` everywhere makes the film tick like a clock.

Good lists surprise: put in one thing whose size people misjudge, and one that they know from their kitchen.

## 5. Looks

| Look | The things and the wall | Good for |
|---|---|---|
| `blocks` | Glossy painted wood, eight fresh colors, morning sun | Anything; children, products, brands |
| `felt` | Pressed wool with stitched edges, mustard, sage and brick, soft light | Animals, nature, warm subjects |
| `glaze` | Glazed china, crisp midday sun, a floor with soft reflections, narrow letters | Engineering, buildings, clean brands |
| `plywood` | Birch, cherry and walnut, stained boards with a bold grain, late sun, tall letters | Long names, many things, workshops, history |

## 6. Make it

```bash
node $S/film.mjs film.json --check          # reads the list, plans, checks; seconds
node $S/film.mjs film.json --at 1.5,9       # single pictures at full size
node $S/film.mjs film.json --preview        # 640 x 360 with sound, a minute or two
node $S/film.mjs film.json                  # 1920 x 1080; prints how long it will take
```

Run `--check` first and read it: the story and why, every size with its source, and each `note`. "Right, or a slip?" means that a size is far from the one the set knows. Then the preview; open `out/sheet.jpg` (a picture every half second) and ask: do the sizes surprise in the right order? Is every name read before the next thing comes? Is the cover good enough to stand alone? `--check` names its second: the last picture in most films, everybody before a lift-off, and in `beside` the stop where the thing towers most over the companion. If another one is better, draw it with `--at` and use that. Then the film: about 8 to 15 minutes on a laptop with an M1 chip, up to 20 when the computer is busy with other work; a stopped run carries on where it was. `--fine` draws it cleaner in about twice the time, `--out` names another folder, `--brand` overrides `brand`.

In `out/`: `<title>.mp4`, `cover.jpg`, `sheet.jpg` and `report.json` with every size, its source and how it was drawn.

Tell the user: where the film is, the story, the look and one alternative, the list of sizes with sources, which are "about", which things are your own models or pictures, and every note. The sound is measured, not listened to: say so.

## 7. When it stops

Exit codes: 0 ok, 1 something in the files (every problem is listed), 2 a missing tool, 3 a check failed.

| It says | What to do |
|---|---|
| a gap of 257 times | Put something in between; it names two. |
| nearly the same size, while the whole list spans … | Leave one of the two out, or make a second film as a line-up. |
| next to … a speck | A companion nearer in size, or a climb. |
| don't fit side by side | Fewer things, shorter names, 16:9, or `glaze` or `plywood`. |
| can be read for 0.6 s only | `"beat": "normal"` or a `hold` for that thing. |
| would run 38 s | Fewer things, or `"beat": "quick"` for some. |
| no room for the closing line | A shorter one, or a break with a bar. |
| none of the skill's fonts | Other words, or a `font` that has those letters. English, Western European and Chinese are included. |
| touches nothing: it hangs in the air | Your own model: see `references/new-model.md`. |
