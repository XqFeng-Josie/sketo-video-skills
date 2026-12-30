---
name: fly-through-edit
description: Joins the user's own photos and video clips into one unbroken camera move (穿越剪辑, 穿越转场, "fly-through" or "infinite zoom" transitions). The camera flies through an opening in one picture (a window, a cup, an arch, the moon, the o in a title word) and the next picture is on the other side, again and again, landing on the beat; the end can fly back into the first picture so the film loops without a seam. It finds or follows the opening's real edge, keeps it steady when a clip still moves, adds real motion blur, titles and name tabs in five looks, music made in code or the user's own song, and checks the finished film. Makes a 16:9, 9:16, 4:5 or 1:1 MP4 with a poster, a contact sheet and a report. Use when someone asks for a fly-through edit, portal transition, zoom-through transition, seamless transitions between clips, an endless-loop video, "穿越剪辑", "穿越镜头", "无缝转场", "一镜到底 剪辑" or "无限循环视频".
---

# Fly-through edit

You write `fly.json`. `scripts/build.mjs` finds each opening, plans the film on the beat, draws every frame in Chrome with WebGL, makes the sound, encodes the film with FFmpeg and checks it. The user's pictures are cropped, scaled and moved, never redrawn, tinted or generated.

## 1. Check the tools

```bash
node --version && ffmpeg -version | head -1
```

- Node.js 22 or newer: https://nodejs.org.
- FFmpeg with ffprobe: `brew install ffmpeg` (macOS), `winget install ffmpeg` (Windows) or the system's package manager.
- Google Chrome, Chromium or Edge. Set `CHROME_PATH` if it isn't found.

No accounts, keys or network calls.

## 2. Ask for what's missing, in one message

- **Pictures and clips (required).** 2 to 24, best 5 to 12. Photos, video or both. Never search for or download any yourself.
- **What it's for**, if they haven't said: it decides the format (16:9, 9:16, 4:5, 1:1), the words and the pace.
- **Their song (optional).** A file they have the rights to use. Without one, music is made in code.

Don't ask about looks, tracks or order. Choose, say what you chose, and let them change it.

## 3. Look at everything first

```bash
node scripts/look.mjs photos/ clips/ --out look/        # sheets with a ruler, 6 moments of every clip, suggested openings
node scripts/look.mjs clip.mp4 --from 2 --to 5 --times 12 --out look/      # a stretch of one clip, closely
node scripts/look.mjs clip.mp4 --at 3.5 --out look/     # one moment, large (or several: --at 3.5,4,4.5)
```

**Open every sheet.** The ruler runs from 0 to 1 across and down: that's how you give places in `fly.json`. The pink marks are plain one-color areas that could serve as openings. They are suggestions; the best opening is often one only you can see.

**A good opening**

- Is something the eye already accepts as a way in: a window, door, arch, cup, plate, porthole, tunnel, lens, screen, picture frame, ring, wheel, the sun or moon, an eye, a pearl, a hole in a letter.
- Has a clear edge and covers about 1% to 25% of the frame. Under 0.3% the flight gets very fast; go closer first with `leave`.
- Isn't cut off by more than one side of the frame, and has no important face or word in it: whatever is inside it disappears.
- In a clip: holds still, or moves calmly, during the last second you use.

**No opening?** Put a short title on the shot with a round letter in it, and the camera flies through the letter: "Or go", "Home", "2027".

**The order.** Think about what is on the other side. The best joins make a small joke or a sentence: a coffee cup holds the morning train; the train window holds the mountains; a lake holds a jet engine. A dark opening onto a bright picture, or the other way round, reads best. Change the kind of opening from one flight to the next. Keep the strongest join for about two thirds of the way, and loop it (`"loop": true`) when the last picture has an opening too: end inside something small that turns out to hold the first picture.

## 4. Write fly.json

```json
{
  "name": "Monday",
  "format": "16:9",
  "look": "sunday",
  "track": "house",
  "loop": true,
  "folder": "clips",
  "shots": [
    { "file": "coffee.mp4", "from": 4.2, "to": 7.4, "out": { "ellipse": [0.51, 0.42, 0.115, 0.2] }, "word": "Monday", "at": [0.2, 0.88], "size": 0.3 },
    { "file": "alps.mp4", "from": 2.4, "to": 5.4, "word": "Or go", "at": [0.4, 0.64], "size": 0.6 },
    { "file": "lake.jpg", "out": { "at": [0.45, 0.8] }, "label": "Lake, 7 am" }
  ]
}
```

**The film**

| Field | Default | |
|---|---|---|
| `format` | `"16:9"` | `16:9`, `9:16`, `4:5`, `1:1` |
| `look` | `"plain"` | Section 5 |
| `track` | `"house"` | `house` (quick, clean; 129 beats a minute), `broken` (relaxed, swung; 129), `mallets` (light, curious; 112), `march` (big toms, posters and sport; 120), `drift` (slow and wide, photography; 90), `none` (only the air rushing past) |
| `music` | none | `{ "file": "song.m4a", "start": 42 }`: their song instead of a track; the landings follow its beat |
| `loop` | `false` | The last shot flies into the first, so the film plays round and round |
| `folder` | `.` | Where the files are, from `fly.json` |

**A shot**

| Field | |
|---|---|
| `file` | A photo (JPG, PNG, WebP, AVIF, TIFF; HEIC on macOS) or a clip (MP4, MOV, WebM, MKV, GIF) |
| `from`, `to` | Seconds of the clip. **`to` is the picture the camera leaves through**: the clip slows to a stop there. Choose a second where the opening is open and calm |
| `focus` | `[across, down, closer]`: which part of the picture fills the frame. `closer` 1 is as much as fits, 2 is twice as close |
| `leave` | The same, for the end of the shot: the camera drifts from `focus` to `leave` first. Use it to approach a small opening |
| `out` | The opening to fly through (below). Not needed when the `word` has a round letter, or when the next shot has `in` |
| `in` | Instead of the shot before's `out`: this picture has the opening, and the camera **backs out** of it, so what we just saw turns out to be inside this one |
| `word` | A title lying on the picture, up to three lines split with `\|`. It moves with the picture. `at` (its middle), `size` (its width, 0 to 1), `small` (a line under it), `color` |
| `label`, `sub` | A small name tab, for example a title and an artist. `corner`: `bottom-left`, `bottom-right`, `top-left`, `top-right` |
| `beats` | How long it stays, in whole beats. Left out, it is long enough to read the words, or the length of `from`–`to` |
| `hold` | A clip stands still this many beats before the flight. Use it when its opening moves |
| `flight`, `roll` | How many beats the flight takes (about 0.8 s if left out); how far the camera turns, in degrees |
| `sound` | 0 to 1: how loud the clip's own sound is |
| `drop` | `true` on one shot: the music opens up when the camera lands there |

**An opening** has exactly one of:

| | |
|---|---|
| `{ "at": [x, y] }` | A point in an area of one color (sky in an arch, a lake, the moon). It spreads to the edge, and becomes a clean ellipse if the area is round. `tol` (default found by itself, about 10–60) lets it spread less or more |
| `{ "ellipse": [x, y, half width, half height, turn] }` | Cups, wheels, portholes, eyes, the sun |
| `{ "box": [left, top, right, bottom], "round": 0.1, "turn": 0 }` | Windows, doors, screens, frames |
| `{ "shape": [[x, y], …], "smooth": true }` | Anything else; 5 to 12 corners are enough |
| `{ "letter": "o", "nth": 1 }` | A closed letter of the shot's own `word` |

Ellipses, boxes and shapes only need to be roughly right: they move onto the strongest edge nearby. `"snap": false` keeps yours exactly; `"grow": 3` moves the edge out by 3 pixels (in if negative), for a leftover rim.

## 5. Looks

Only the words and tabs change; the pictures are never tinted.

- `plain`: a clear modern sans, white tabs. Products, portfolios, anything.
- `museum`: a book serif, tabs like the cards beside a painting. Art, photography, interiors, weddings.
- `billboard`: tall poster capitals, mustard tabs with navy type. Sport, food, shops, vertical video.
- `sunday`: round, easy-going letters with big o's, brick red tabs. Days out, travel, families, cafés.
- `marquee`: wide, heavy type, bottle green tabs with pale pink type. Events, music, launches.

Your own: `{ "base": "plain", "labelColor": "#1F3FBF", "labelInk": "#FFFFFF", "font": "brand.woff2" }`. `font` is one of geist, newsreader, anton, righteous, archivo, or a font file they may use. `labelSize` makes the name tabs larger (1.4 reads well on a phone; up to 2). `paper` and `ink` are the two colors a word may take; the one that reads better on the picture is chosen.

**Length.** 2.5 to 3.5 seconds a shot is lively, 4 to 5 is calm, and 15 to 35 seconds is right for almost every film. Past 45 people stop watching, a screen in a lobby included: a loop comes round again anyway. When they name a length, share out the beats: seconds × beats a minute ÷ 60.

**Words.** Few and short: one to three words a shot, or name tabs, seldom both. One idea can run through the film ("Further" … "Further" … "Too far"). Keep a word off the opening, or the next picture cuts it off.

## 6. Preview, look, build, look again

```bash
node scripts/build.mjs fly.json --out out/ --preview     # every opening in pink, each flight in six pictures; under a minute
node scripts/build.mjs fly.json --out out/ --draft       # the whole film, half size
node scripts/build.mjs fly.json --out out/               # the film, 1 to 4 minutes
node scripts/build.mjs fly.json --out out/ --at 12.5     # one frame, full size
```

**Open the preview** and look at every row:

- Does the pink edge follow the real edge? If not: another kind of opening, a better box or ellipse, another `tol`.
- Is a piece of the old view left inside the opening, or is something cut that stands in front of it? `grow`, or a `shape` that goes round it.
- Is a border in view: the white edge of a scan, a frame, bare canvas? Go a little closer with `focus` and `leave`, or move them away from that side.
- What does the camera land on? The main thing should be in view: set the next shot's `focus`.
- Do words and tabs cover a face, a title in the picture, or the opening? Move them.
- Does a clip bring words of its own, such as subtitles or a logo? Crop them away with `focus`, or use another second, unless they belong to the story.

Change the order if a join is dull. It's worth trying two or three orders in the preview before building.

After the build, **open the sheet** (a picture every half second) **and the poster**. The best poster shows the next picture large and clear inside the opening, with no word cut in half. If this one doesn't, set `"poster": { "move": 3, "t": 0.35 }`: which flight, counted from 0, and how far into it (0.3 to 0.5 is usually best).

It makes `<name>-<format>.mp4`, `-poster.jpg`, `-sheet.jpg`, `fly.resolved.json` (times of every landing) and `quality-report.md`.

**Exit codes**

- **1:** something in `fly.json` is wrong. Every problem is listed; fix them all.
- **2:** a tool is missing (section 1).
- **3:** a check failed; the report says which.
  - `openings`: none was found, it spreads over the whole picture, or it's too small. Mark it another way or go closer.
  - `openings` warn, *couldn't be followed*: the clip shakes or turns while the camera leaves. Choose a calmer second for `to`, or set `hold`.
  - `words`: a word doesn't fit or can't be read. Move it, shorten it, or give it a `color`.
  - `sharp`: a file is too small for the frame. Use a larger one or stay further back.
  - `flashing`: too much of the picture changes brightness too often to be safe to watch. More `beats`, or don't put very dark and very bright shots next to each other.
  - `joins`, `loop`, `film`, `encoder`: faults of the skill, not of the pictures. Build once more; if it stays, tell the user plainly.

Don't cut, crop, tint or re-encode the film afterwards. Change `fly.json` and build again, so that the report still describes the film they get.

## 7. Hand over

Give them the film and the poster. Say in a few lines: the order and why, the look and the music, the length, whether it loops (most players need repeat switched on), and anything the checks warned about, such as a soft file. Offer one change that would help most, for example a larger file or another opening.

## When another skill fits better

- Many photos dissolving past each other to a song, nothing to fly through: `photo-glide-edit`.
- Hard cuts on every beat: `beat-cut-photo-montage`.
- Moving through the screens of an app: `one-take-app-teaser`.
- A web page the visitor zooms through, with generated pictures: `infinite-zoom-world-page`.
