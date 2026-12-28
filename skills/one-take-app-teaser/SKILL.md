---
name: one-take-app-teaser
description: Turns someone's own app, website or screenshots into a 10-15 second teaser that feels like one camera move through the product. The film cuts between 3 to 7 screens while the camera is moving, each time on something both screens share (a small chart that becomes the full chart page, the same card, the same map), so the cuts read as one take; the shared part is found and scored automatically and the motion is measured at every cut. The interface fills the frame, nothing is drawn over it, and the only added words are the product's name and one line on a band the camera uncovers at the end. Works from a running page or localhost (captured at high density), ordinary screenshots, phone screenshots, and screen recordings; private data (emails, keys, phone numbers, internal addresses, names) is found and can be masked. Four camera looks, eight band colours, the product's own colour or a brand.json; 16:9, 9:16 or 1:1; English or Chinese; built-in sound or the user's music with cuts on the beat. Use when someone asks for an app teaser, product teaser, UI sting, interface sting, launch clip or hero video from their screenshots or app, a seamless or one-take screen transition video, "make my screenshots into a video", or "产品宣传短片", "界面动效视频", "App 截图做视频", "一镜到底 产品视频", "软件宣传片".
---

# One-take app teaser

You write `teaser.json`. `inspect.mjs` shows you what the screens share; `render.mjs` plans one smooth camera across them, checks it, and makes the film. `$S` below is this skill's `scripts/` folder. Everything runs on this computer; nothing is uploaded.

**Use something else when** they want to teach steps with a cursor and captions (`product-demo-film`), or have a message but no interface (`kinetic-type-launch-film`). One screenshot alone isn't enough.

## 1. Tools

```bash
node $S/render.mjs --tools
```

Needs Node.js 22+, FFmpeg with ffprobe, and Google Chrome, Chromium or Edge (`CHROME_PATH` if it isn't found). Words in screenshots are read with macOS's own text recognition, or Tesseract if it is installed. Without either, pages still work fully, but on screenshots the checks for cut-off text and private data can't run: say so, and look yourself.

## 2. What you need from the user, in one message

- **The screens.** 3 to 7, in an order that tells a small story. Best first:
  1. **A running page** (a site, localhost, a local HTML file). It is captured at 4-5 times normal density, so the camera can go close and every match is possible. If they send screenshots but mention a running app, ask for the address.
  2. **Ordinary screenshots.** They work, with less room: a laptop screenshot is about 2880 pixels wide, so the camera can come only about 1.5 times closer before pixels would show. The skill keeps the camera back instead of blurring, and makes a smaller film from small screenshots. Tell the user this in a sentence.
  3. **A screen recording**, for one or two of the screens: it keeps playing while the camera moves.
- **The product's name,** and **one line** if they have one.

**Words on screen come only from the user or from the interface.** If they gave no line, look for one in the interface or on their page and use it word for word with `"wordsFrom": {"line": "interface"}` (it is checked). If there isn't one, leave the line out. Never write a slogan, feature, number or claim yourself and put it in the film; you may suggest some in chat afterwards.

**Make the film, then talk.** If you have at least two screens and a name, deliver a finished film with what is there. Don't stop to ask for better screenshots, a line, or whether names may stay: leave out a screen that can't be joined, and say afterwards what a better source would add. The film stays on this computer until the user shares it.

Don't ask about looks, colours, formats or length. Choose, say what you chose, and offer the others. Never sign in, type passwords or open private pages for them: they open the page or send the screenshots.

## 3. Look at the screens first

Write a first `teaser.json` with the shots, then:

```bash
node $S/inspect.mjs teaser.json --out out            # add --order for a suggested order (slower)
```

- `out/screens/<id>.jpg`: every screen with numbered regions. Look at each one.
- `out/pairs.jpg`: for neighbouring screens, the picture just before and just after each possible cut, with how much of it carries across.
- `out/inspect.md`: the same as text, and anything private.

**A good cut:** most of what you were looking at is still there afterwards. 30% or more is strong, 18-30% fair, less looks like a jump cut even when the motion is perfect. If two neighbours share nothing strong, in this order: change the order, leave a screen out, ask for a screen that shows the same thing (a detail page, the same chart larger), or capture the page instead of using a screenshot. Three good cuts beat six weak ones.

**Private things.** Emails, keys, phone and card numbers and internal addresses stop the film until they are masked (`"mask": ["text:mara@"]`) or the user says they may stay (`"allow"`). People's names don't stop the film: tell the user which ones can be read, and offer to mask them. If they look like real customers rather than sample data, mask them first and offer to show them. A mask covers the thing with the colour behind it and a quiet bar. The scan doesn't know everything: look for customer names, amounts and unreleased features yourself.

## 4. teaser.json

```json
{
  "name": "Larkfield",
  "line": "Every order, one table.",
  "look": "glide",
  "shots": [
    { "id": "orders",  "page": "http://localhost:3000/orders" },
    { "id": "order",   "page": "http://localhost:3000/orders/42", "mask": ["text:@"] },
    { "id": "map",     "image": "shots/map.png" },
    { "id": "live",    "video": "shots/map-live.mov", "start": 2, "length": 3 }
  ]
}
```

| Field | Default | What it does |
|---|---|---|
| `name` | required | The product's name, up to 26 letters (13 Chinese characters). |
| `line` | none | One line, up to 48 letters (24 Chinese characters). |
| `wordsFrom` | `"user"` for both | `{"name": "interface", "line": "interface"}` if you took the words from the screens; then they must be there. |
| `format` | `"16:9"` | `16:9`, `9:16` or `1:1`. Each is planned on its own, never cropped. |
| `look` | `"glide"` | Section 5. |
| `palette` | `"product"` | The closing band: the product's own strongest colour, one of `signal` magenta, `shoal` pale blue, `chart` straw, `deep` ink, `bottle` green, `marigold`, `rose`, `chalk`, or `{"ground": "#1d5a45", "ink": "#ffffff"}`. The product's own colours are never changed. |
| `brand` | found by itself | A `brand.json` beside the spec: its accent colours the band and its display font sets the words. `false` ignores it. |
| `music` | `"built-in"` | A short bed composed in code for each look, plus air that follows the camera's speed. `false`: the air only. Or the user's own track: cuts land on its beats (`musicStart` in seconds). |
| `seconds` | 10-15 by itself | 7 to 20. |
| `allow` | `[]` | What the user said may be seen: a value from the report, `"names"`, or `"all"`. |

**Each shot** has an `id` and one of `page`, `image` or `video`.

| Field | What it does |
|---|---|
| `show` | What to look at on this screen: a region. Default: what the next cut leaves from. |
| `match` | Force the cut into this screen: `{"from": region on the screen before, "to": the same thing here}`. Default: the best one found. |
| `mask` | A list of regions to cover. `"text:…"` covers every line containing those words. |
| `width`, `height` | For a page, the window (default 1440 x 900; a phone is `390` x `844`). For a screenshot, `width` is how wide the page was, if the guess in `inspect.md` is wrong. |
| `do` | For a page, before capturing: `[{"click": "Settings"}, {"scroll": 600}, {"wait": 800}]`. |
| `hide`, `wait`, `density`, `root` | Selectors to hide (cookie bars); milliseconds to wait for charts to draw; capture density; for a local file that loads things from a folder above it, that folder (`".."`). |
| `start`, `length` | For a recording, which seconds. |

A **region** is a number from the sheet (`"#12"`), words on the screen (`"text:Best time"`), or `[x, y, width, height]` in the page's own pixels.

Two screens that are the same page before and after a click are recognised, and the change happens while the camera moves.

## 5. Looks

| Look | For | Camera, words, sound |
|---|---|---|
| `glide` | most products, maps, dashboards | opens leaning over the screen and settles flat; Instrument Sans; plucked notes |
| `level` | tables, code, small type, plain screenshots | never leans; Geist; a dry pulse |
| `low` | pictures, colour, texture, anything bold | flies in low over the screen; wide Archivo; a stronger beat |
| `drift` | calm products, reading, health, dark interfaces | slower, longer on each screen; Newsreader serif; soft held chords |

## 6. Make it

```bash
node $S/render.mjs teaser.json --out out --preview   # plan, checks, contact sheet, cover, both sides of every cut
node $S/render.mjs teaser.json --out out             # the film
```

After the preview, look at `*-sheet.jpg` (a picture every half second), `*-cover.png` at full size, and the pairs in `cuts/`. Ask yourself: is there something worth seeing on every screen, or does the same thing stay up for three screens? Does the camera rest on the interesting part? Point `show` at a better region if not. Then render the film. It takes a few minutes. Pages are captured once; add `--fresh` after they change.

Outputs: `<name>.mp4` (60 fps), `<name>-cover.png` (the last picture, for a thumbnail), the sheet, `cuts/`, `report.md` and `report.json`.

Tell the user: where the film is, what is on screen and when, which words you used and where they came from, the look and colour with one alternative, any names that can be read, and if small screenshots held the camera back, what a better source would allow. The sound is measured, not listened to: say so.

## 7. Checks (exit 3) and what to do

| Check | What to do |
|---|---|
| `weak match` | Too little carries across the cut. Look at `pairs.jpg`; another match, order or screen. Don't argue with this one: it is the jump people notice. |
| `cut text` | A line is cut by the frame's edge while it can be read. Set `show` on that screen to a region that contains it, or one away from it. |
| `continuity`, `measured` | The picture steps at a cut, in the plan or in the finished film. The two regions probably aren't the same shape: mark a tighter one. |
| `still` | The camera stands still too long. Fewer seconds, or something to `show`. |
| `empty`, `small type` | The camera rests on nothing, or on text too small for a phone. Set `show`. |
| `soft` | Closer than the screenshot's pixels allow. A page address or a bigger screenshot. |
| `too fast` | A match at one side and the next at the other. Choose nearer ones, or raise `seconds`. |
| `private` | Mask it, or ask the user. Never put something in `allow` that they haven't agreed to. |
| `words` | Shorten the name or line, with the user's agreement; or the words weren't found on the screens. |

Exit codes: 0 ok, 1 something in `teaser.json` or the pictures (every problem listed), 2 a missing tool, 3 a check failed.

## 8. Good to know

- **Desktop screens in 9:16 or 1:1:** the camera stays inside the window and travels sideways, so the interface stays readable. With ordinary screenshots there aren't enough pixels to fill a tall frame, so the band with the name is there from the start and the picture above it stays sharp. For a responsive site, `"width": 390, "height": 844` (the phone layout) is usually better.
- **Phone screens in 16:9** sit in the middle on the band's colour. 9:16 suits them more.
- When a cut between ordinary screenshots needs more pixels than there are, the film is made at 1440 x 810 or 1280 x 720 if that saves the cut.
- Screenshots sent through chat apps are often shrunk. The report says how big they are and what they'd need to be.
- The same `teaser.json` and pictures give the same film every time.
