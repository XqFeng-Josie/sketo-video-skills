---
name: stick-figure-app-film
description: Makes a 12-20 second cartoon in which a little hand-drawn stick figure lives in the user's own web page or app. The cards, rows and buttons of the page become things with weight. He hides behind a card, the mouse pointer finds him, they quarrel, he rides a card down the page, flies a product into the basket or kicks late tasks off a list; then the two make up, press the page's own button together, and the name lands. The interface stays the user's own, sharp and unchanged. Works from an address, localhost or a local HTML file (visited once), or from a screenshot. Three stories (picture grids, shops with a basket, lists and forms), four looks, the user's colour or brand.json, 16:9, 9:16 or 1:1, with music and sound effects made in code. Use when someone wants a funny, charming or shareable video of their website, app, shop, gallery, dashboard list or landing page, for example "a little guy running around on my site", "a stick man fighting with the cursor in my app", "a cute launch clip for my shop", "a fun video of my homepage", "Animator vs. Animation but on my product", "火柴人在我的网站里", "让小人和鼠标打架", or "给我的 App 做个好玩的短片".
---

# Stick figure in your app

You write `film.json`. `look.mjs` visits the page once, keeps a copy and shows you its parts; `film.mjs` tells the story with them, draws it and checks it. `$S` below is this skill's `scripts/` folder. Everything runs on this computer. After the one visit nothing is loaded from the network, and nothing on the real page is ever pressed.

**Use something else when** the figure should live in photos (`stick-figure-friends`), the screens should be shown seriously in one camera move (`one-take-app-teaser`), or people should learn the steps of a product (`product-demo-film`).

## 1. Tools

```bash
node $S/film.mjs --tools
```

Needs Node.js 22+, FFmpeg with ffprobe, and Google Chrome, Chromium or Edge (`CHROME_PATH` if it isn't found). Words in screenshots are read with macOS's own text recognition, or Tesseract if it is installed.

## 2. What you need from the user

Only the page: an address, a localhost port, or an HTML file. If they send a screenshot but have a running page, ask for the address: the picture is sharper and a film needs no marking.

**Make the film, then talk.** Choose the story, look and format yourself, say what you chose, and offer the others afterwards. Don't ask about them first.

**Which page?** The one with the most to play with: a grid of pictures, a shop, a list. A landing page that is mostly headline has too little; its gallery, pricing or product page is better. Visit only the page the user named. If it hasn't enough, say so and ask for another. Never sign in, type passwords or open private pages: the user opens the page or sends a screenshot.

**Words on screen come only from the page or the user.** The film adds none but the name, which is read from the page. Never put a slogan, number or claim in.

## 3. Look at the page

```bash
node $S/look.mjs http://localhost:3000/shop --out film
```

It writes `film/film.json`, `film/sheet.jpg` (every part with its name) and the kept copy, and prints what it found, which story it would tell, and any private words. **Look at `sheet.jpg`.** Is the right group of cards numbered? Is a cookie bar or chat bubble in the way? Then visit again with the option that helps:

| Option | What it does |
|---|---|
| `--out` | The folder for this film (default `film`). |
| `--width`, `--height` | The window, default 1440 x 900. For a vertical film of a responsive site, `--width 390 --height 844` often looks best. |
| `--hide "text:Accept cookies,.chat"` | Leaves these out of the copy: the bar or box with these words in it, or a CSS selector. |
| `--wait 3000` | Milliseconds to wait for a slow page. |

`node $S/look.mjs film/film.json` draws the sheet again from the copy, with no new visit.

**Private words.** Emails, keys, phone and card numbers and internal addresses stop the film until each is hidden (`mask`) or the user says it may stay (`allow`). Names and prices don't stop it: tell the user which can be read and offer to hide them. If names look like real customers, hide them first and say so. The scan doesn't know everything; look at the sheet yourself.

## 4. film.json

The one `look.mjs` writes is enough for a film:

```json
{ "name": "Crooked Spout", "story": "auto", "look": "mittens", "format": "16:9", "seed": 6 }
```

| Field | Default | What it does |
|---|---|---|
| `name` | read from the page | The name that lands at the end, up to 24 characters. |
| `story` | `"auto"` | `cards`, `basket` or `list`; see section 5. |
| `look` | `"mittens"` | `mittens`, `pixel`, `rubber` or `ink`; see section 6. |
| `colour` | the look's | His hat, gloves and shoes, `"#2F7D62"`. A good place for the product's own colour. |
| `format` | `"16:9"` | `16:9`, `9:16` or `1:1`; each is staged on its own, never cropped. |
| `seconds` | what the story needs, 15 to 19 | 12 to 20. The nearest length that keeps the story whole is used, and the report says so. Set it only if the user asked for a length. |
| `seed` | from the site's name | Another whole number gives other jokes, another order and sometimes the other direction. Try the next one or two before changing anything else. |
| `cards` | the best group | A group from the sheet, `"B"`, or a list, `["A1", "A2", "B4"]`. |
| `hide` | by the seed | The card he hides behind, `"A2"`. In a shop this is the product that ends up in the basket. |
| `button` | picked | What they press together, `"b3"`: the button that matters most to the user. |
| `basket` | picked | The panel the product lands in, `"p1"`. |
| `floor` | the nearest edge | The edge he stands on by the button, `"e4"`. |
| `kick` | rows that say late | One to three rows he kicks off a list, `["A3", "A5"]`. |
| `way`, `opener`, `peace`, `ending` | by the seed | `right`/`left`; `peek`/`nap`; a high `five` or a fist `bump`; the name `ripple`s or he lifts his `hat`. |
| `sound` | `"full"` | `effects` without the tune, or `off`. |
| `mask` | `[]` | Words shown as dots: `"text:Anna"`, `"emails"`, `"names"`, `"prices"`, `"all"`. |
| `allow` | `[]` | Findings the user agreed to: the value itself, `"names"`, or `"all"`. |
| `brand` | found by itself | A `brand.json`: its accent dresses him. `false` ignores it. |
| `picture`, `density`, `marks` | none | For a screenshot; see section 8. |

## 5. Stories

| Story | For | What happens |
|---|---|---|
| `cards` | a grid of pictures: galleries, blogs, templates, listings | He hides behind a card and is found. The hand catches him by the hat; it stretches. He stomps a card loose, rides it down over the other rows, and falls the rest of the page. |
| `basket` | a shop or gallery with a basket panel beside the products | The hand pulls him by the hat, but the product comes with him. It skids along the shelf, loops, and lands in the basket. He climbs out and jumps on the button. |
| `list` | to-dos, orders, forms, tables with rows | He wakes on the first row, kicks the late rows off (one hard, one the hand tries to save, one with a toe), is flicked down the list, and ticks the last box. |

`auto` picks by the page. In all three, the two make up, press the button together, the page drops away, and the name lands on a wall of the page's own cards.

## 6. Looks

| Look | Him | Pointer | Marks and paper |
|---|---|---|---|
| `mittens` | red bobble hat, mittens | white glove | brush-pen knock lines, soft shadow |
| `pixel` | blue cap and trainers | big-pixel computer hand | square marks, hard flat shadow |
| `rubber` | striped sleeping cap, wellies | yellow rubber glove | splashes, thick foam cards |
| `ink` | plum beret, scarf | black glove with white seams | wedges, ruled print shadow |

All four stay readable on light, dark and busy pages. Choose by the product: `pixel` for tools and games, `rubber` for homes, food and shops, `ink` for studios and publishing, `mittens` for anything. If the hat and the page have the same colour, change `colour`.

## 7. Make it

```bash
node $S/film.mjs film/film.json --preview      # 640 x 360 with sound, about a minute
node $S/film.mjs film/film.json                # 1920 x 1080, several minutes
```

After the preview, open `out/sheet.jpg` (a picture every half second) and ask: does he stand on real edges? Can you follow who does what with the sound off? Is the button they press the one the user cares about? Is the last picture good enough to be the cover? If not, change `hide`, `button`, `cards` or `seed` and look again. `--at 3.2,7.5` writes single pictures at full size; `--out` names another folder; `--brand` overrides `brand`.

Outputs in `film/out/`: `<name>.mp4` (30 fps with motion blur), `cover.jpg` (the last picture), `sheet.jpg`, `report.json`.

Tell the user: where the film is, the story in one sentence, the look and one alternative, the names and prices that can be read, and every `note` that was printed. The sound is measured, not listened to: say so.

## 8. A screenshot instead of a page

```bash
node $S/look.mjs shot.png --out film           # a ruled sheet.jpg, and the words read on the picture
```

Give it a name and draw a box round each part, in the picture's own pixels as the rulers show them:

```json
{
  "picture": "shot.png", "density": 2, "name": "Oddjobby", "look": "ink",
  "marks": {
    "cards": [[580, 352, 1860, 148], [580, 524, 1860, 148], [580, 696, 1860, 148], [580, 868, 1860, 148]],
    "button": [628, 888, 68, 68], "tick": true, "floor": 1060, "late": [2]
  }
}
```

- `cards`: three or more boxes `[x, y, width, height]`, all of one kind. `button`: what they press; `tick` is true for a tick box, which then gets a plain tick. `basket`: the panel around the button, for the basket story. `floor`: the y of a line or edge he can stand on by the button. `late`: which rows he kicks, counted from 1.
- `density` is 2 for a screenshot from a Retina screen, 3 from most phones, 1 otherwise. Correct it if the guess is wrong.
- Within about 1% of the width is close enough: run `look.mjs film/film.json`, and the boxes are pulled to the real edges and drawn on `sheet.jpg`. Check them there.
- The place a part leaves is filled with the colour around it, so that surface has to be plain. If the picture shows fewer than three cards, no button, or cards on a photo or gradient, it says so: ask for the page's address, or a taller screenshot.
- A small screenshot gives a smaller film (down to 1280 x 720), then a refusal that says what size is needed. Don't enlarge it yourself.

## 9. When it stops

Exit codes: 0 ok, 1 something in `film.json` or the page (every problem listed), 2 a missing tool, 3 a check failed.

| It says | What to do |
|---|---|
| no group of three or more cards | Another page of the site; or `--width 1440` if the page was narrow. |
| no button was found | Name one from the sheet with `button`. |
| the basket is too small, or its button too far down | `"story": "cards"`. |
| the story doesn't work on this page as it is | Another `seed`, then another `button` or `hide`, then another `--width`. |
| the button is ... above the nearest edge | A button with a line, card or footer under it, or a wider one. |
| private words would be seen | `mask` them, or ask the user. Never put something in `allow` that they haven't agreed to. |
| the copy doesn't look quite like the live page | Compare `visit.png` and `copy.png`; `--wait 3000`, or `--hide` for banners. |
| the page's own pictures are small | Tell the user; larger pictures on their page make a sharper film. |
| the picture stands still, or is empty | Another `seed`; `seconds` a little shorter. |
| something touches the edge of the cover | A shorter `name`. |

Moving pictures and videos on the page are kept as one still. Pages that draw everything on a canvas have no cards to find: use a screenshot. The same `film.json` and copy give the same film again: the same story, timing and sound (single pixels may round differently).
