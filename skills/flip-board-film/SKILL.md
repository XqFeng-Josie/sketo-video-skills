---
name: flip-board-film
description: Films of a real mechanical sign changing, with its own sound. A split-flap departure board whose flaps really turn through every letter (cells stop at different times and clatter), a felt letterboard with letters pressed in by hand, a tri-vision prism sign turning in a wave, and an enamel drop-plate station indicator. Turns any text, schedule or table (text or CSV) into a 15-60 s film with a story arc - departures that update, an event agenda paging through the day, a launch countdown that lands on the reveal, a café menu, race results, an order of the day - in 16:9, 9:16, 1:1 or 4:5, with synthesised mechanism sound. Light ivory, rail white, sage and terracotta housings (classic black on request). Use for "split flap", "split-flap display", "flip board", "flap board", "departure board", "departures board video", "airport board animation", "train station board", "Solari board", "letter board", "letterboard video", "felt board menu", "tri-vision", "rotating sign", "countdown flip board", "flip clock countdown", "agenda board", "menu board video".
---

# Flip-board film

The camera looks at a **physical sign on a lit wall**, and the sign does only what its mechanism can do:
- **Split-flap** (`splitflap`): every cell is a drum of 52 flaps. It only turns forward, so going from `O` to `D` passes `P…Z`, the digits, the marks and the blank. Each cell has its own distance to travel, so the board settles in a ripple and the last cells clatter on after the rest have stopped. Flaps fall under gravity, rebound off the stop, catch the lamp light and blur like a camera sees them.
- **Felt letterboard** (`felt`): plastic letters pressed into grooved felt in an oak frame, one at a time in reading order; changed lines are pulled off first.
- **Tri-vision** (`trivision`): a sign of triangular prisms that turn 120° in a wave, slow at the ends, with a motor hum and a detent knock per prism. Three faces, three messages.
- **Enamel drop-plate** (`enamel`): an enamel-on-steel station indicator. Plates are released, swing down on their hinge, strike the board and settle; changed plates are raised first.

Sound is synthesised from the same mechanical events (one flap landing per flap, a tock per letter, a knock per prism, a clank per plate) and levelled to -14 LUFS. Everything is drawn in code in the user's Chrome and encoded with FFmpeg. There is no API, no key, no sample library and no AI imagery.

**Point of view (keep it):** an object, not a typeface effect. No random scrambles that snap to the letter, no glow, no LED dots. Light housings lead; the classic black (`night`) is offered, never the default. Never imitate a real operator's or maker's livery (no Solari, Vestaboard, SBB, British Rail lettering); real place names are fine as destinations.

## 1. Check the tools

```bash
node --version      # 22 or newer
ffmpeg -version     # macOS: brew install ffmpeg; Windows: winget install ffmpeg
```

The script finds Chrome, Chromium or Edge itself (or set `CHROME_PATH`); it exits 2 if none is found.

## 2. Gather what's needed

Ask in one message only for what is missing; "just make it" is fine:
- **What it's for**, which picks the story (section 3).
- **The words**: the rows of the table, the menu lines, the countdown target, the messages. Take times, prices, dates and names exactly as given. A table can come as a CSV file.
- **Format** (default `16:9`; add `9:16` for Reels, Shorts and TikTok).

If the user gave no specifics (or the run is not interactive), build the film from what they did say, fill the rest with plausible, clearly fictional sample content (fictional brands and people; real cities only as destinations), and **list every invented line in your reply** so they can swap it in one edit. Never present invented prices, dates or claims as the user's facts.

Default to English. Use the user's language only when it is written in Latin letters (the drums have no accents: write `ZURICH` for Zürich).

## 3. Make a film, not a test: story arcs

A film is a list of **scenes**; each scene is one board, and its **pages** are the changes the board goes through. Cuts between scenes are hard cuts on the same wall. A good film has a title, a body that changes, and a close. Aim for 20-45 s. Pick from the request:

| asked for | arc (scenes → pages) | looks |
|---|---|---|
| travel vlog opener, trip itinerary, "departures board" | `announcement` (trip title) → `departures` page 1 (all on time) → page 2 (boarding, delays, a gate change) → page 3 (departed, final call) → `announcement` close ("Have a good trip") | splitflap |
| event, conference, wedding programme | `announcement` (event and date) → `agenda` morning → afternoon → evening → close ("See you there", the URL) | splitflap; enamel for a wedding or garden party |
| launch, opening, drop | teaser (`launch` tri-vision or `announcement`) → `countdown` ticking down → reveal `announcement` ("Now live", the name) | splitflap + trivision |
| café, restaurant, shop specials | `menu` felt: name → specials → more items or tomorrow → opening hours or a sign-off | felt |
| race, league, awards, leaderboard | `announcement` (event) → `results` page(s) → winner `announcement` | splitflap |
| product or brand message in three beats | `launch`: what · when · who (3 faces; `"loop": true` comes back to the first) | trivision |
| order of the day, opening hours, timetable | `schedule`: header plate + plates; page 2 adds or changes plates | enamel |

Mixing looks inside one film is good when the story moves place (a tri-vision teaser, then the split-flap countdown). Keep one palette per film.

## 4. Templates and what each page holds

| template | look | a page is | columns / limits |
|---|---|---|---|
| `departures` | splitflap | `{ "rows": [["08:42", "Lisbon", "4", "On time"], …] }` | Time (5) · Destination · Plat (right) · Remarks |
| `arrivals` | splitflap | same | Time (5) · From · Remarks |
| `agenda` | splitflap | `{ "rows": [["09:30", "Keynote", "Hall A"], …] }` | Time (5) · Session · Room |
| `results` | splitflap | `{ "rows": [["1", "A. Okafor", "0:31:48"], …] }` | Pos (right) · Name · Time (right) |
| `announcement` | splitflap | `["HAVE A GOOD", "TRIP"]` (one string per row, centred) | one column, as wide as the longest row |
| `countdown` | splitflap | no pages: `"from": "03:14:22:10"`, `"ticks": 8` (or `"to": "00:00:00:00"`), `"units": ["days","hrs","min","sec"]`, `"header"` | ticks once a second on countdown drums (one flap per tick) |
| `menu` | felt | `["MARLOW'S KITCHEN", "", "LEEK SOUP  7"]` (lines; `""` is an empty line) | up to 8 lines of 26 characters; two or more spaces work as a tab, setting the rest flush right so prices and times line up (`"LEEK SOUP  7"`); other lines are centred |
| `launch` | trivision | `{ "lines": ["New season", "roast"], "small": "Halden Coffee Co.", "align": "left", "tone": 1 }` | up to 3 pages (faces), 4 lines of 22; `tone` 0-2 picks the face colour |
| `schedule` | enamel | `{ "plates": [["Ceremony", "2 PM"], ["Supper", "6 PM"]] }` | up to 7 plates of 26 characters, `header` up to 22 |

- **Columns** are optional: give `"columns": [{ "label": "Time", "width": 5 }, { "label": "Gate", "align": "right" }]` to change labels, widths or alignment (`left`, `right`, `center`). A width left out fits the longest text. The board is at most 48 characters wide.
- **Rows** per page: up to 10; 5-6 reads best. Every page of a scene uses the same board, so a short page leaves blank rows.
- **Split-flap characters** (the 52-flap drum): blank, `A-Z`, `0-9` and `. , : - / & ! ? ' + % # $ @ →`. Lower case is set in capitals. Anything else is an error that names the cell and suggests a substitute. `"drum": 40` gives an older short drum (letters, digits, `. - :`).
- **Felt, tri-vision and enamel** also take `; " ( ) € £`.
- **Tall frames:** a table too wide for 9:16 stacks each entry onto two lines by itself (the second line indented under the second column); a short board (1-3 rows) stacks too, so its cells are bigger. `"lines": 1` or `2` forces it.
- **CSV:** `"csv": "agenda.csv"` (next to film.json) instead of pages. The header row is matched to the column labels (case-insensitive), and `"rows": 5` pages a long table.
- **Text file:** `"text": "menu.txt"`; blank lines separate pages, each line is a row or felt line.

## 5. Palettes (light housings lead)

| palette | split-flap | felt | tri-vision faces | enamel | good for |
|---|---|---|---|---|---|
| `ivory` (default) | ivory enamel housing, cream flaps, near-black ink, oxide-red rule | oat felt, oak frame | cream · oxide red · bottle green | cream plates, green board | anything; travel, events |
| `rail` | rail white, crisp white flaps, signal-red accent | grey felt | white · signal red · ink | white plates, navy board | transport, tech, sport |
| `sage` | sage housing, deep green ink, rust accent | deep sage felt, cream letters | cream · green · rust | cream plates, green board | cafés, gardens, wellness, weddings |
| `terracotta` | warm sand, terracotta ink, slate accent | terracotta felt, cream letters | cream · terracotta · slate | cream plates, terracotta board | food, makers, warm brands |
| `night` | the classic black board on a light wall | charcoal felt | black · amber · cream | navy plates | only when asked for the classic black |

**Custom:** `"palette": { "base": "rail", "accent": "#2E5E4E", "wall": "#DAD6CC" }`. Colours: `wall`, `housing`, `flap`, `ink`, `accent`, `felt`, `letter`, `frame`, `plate`, `plateInk`, `board`. The contrast check stops pale ink. **Brand:** a `brand.json` near film.json (or `--brand`) sets the accent (header rule, accent flaps, tri-vision face, enamel header); the spec's own palette wins.

## 6. Write film.json and render

A complete film (a travel opener, about 30 s):

```json
{
  "name": "lisbon-weekend",
  "formats": ["16:9", "9:16"],
  "palette": "ivory",
  "scenes": [
    { "template": "announcement", "pages": [["A WEEKEND IN", "PORTUGAL"]] },
    { "template": "departures", "headerRight": "Fri 14 Mar",
      "pages": [
        { "rows": [["08:42", "Lisbon", "4", "On time"], ["09:05", "Porto", "2", "On time"], ["09:48", "Sintra", "3", "On time"], ["10:15", "Cascais", "6", "On time"]] },
        { "rows": [["08:42", "Lisbon", "4", "Boarding"], ["09:05", "Porto", "2", "Delayed 10"], ["09:48", "Sintra", "5", "Plat change"], ["10:15", "Cascais", "6", "On time"]] },
        { "rows": [["08:42", "Lisbon", "4", "Departed"], ["09:05", "Porto", "2", "Boarding"], ["09:48", "Sintra", "5", "On time"], ["10:15", "Cascais", "6", "On time"]] }
      ] },
    { "template": "announcement", "pages": [["HAVE A GOOD", "TRIP"]] }
  ]
}
```

| key | default | what it does |
|---|---|---|
| `name` | `flip-board` | file names |
| `formats` | `["16:9"]` | `16:9`, `9:16`, `1:1`, `4:5` (1920×1080, 1080×1920, 1080×1080, 1080×1350) |
| `palette` | `ivory` | section 5 |
| `camera` | `push` | `push`: a locked-off tripod with a slow dolly push-in; `locked`: no move; `three-quarter`: the wall seen at an angle (about 24°, drifting slowly) with the push. A scene can set its own `camera`. |
| `speed` | `real` | `real`: about 14 flaps a second, true to the machine; `slow`: about 9 a second, a calmer, cinematic licence (felt, prisms and plates slow too) |
| `sound` | `mechanism` | `off` for a silent film (music added later) |
| `fps` | 30 | 24, 25 or 30 |
| `poster` | last scene | `{ "scene": 2 }`: which scene's settled board is the poster JPG |
| scene `template`, `look` | | section 4; `look` alone takes `columns` and `pages` |
| scene `header`, `headerRight` | per template | painted lettering on the housing (split-flap) or the header plate (enamel); `null` removes it |
| scene `accentChars` | `""` | split-flap characters printed in the accent colour, e.g. `"→"` |
| page `hold` | automatic | seconds the board stays still after it settles: 1.8-2.2 s by how much changed, 3.2 s on the film's last page. At least 1.2 s; mid-film holds over 2.2 s read as a frozen picture (the shared lint flags stills over 2.5 s) |

Timing is automatic: each page starts when the previous one has settled and held, so the film is as long as its story (a full departures page takes about 4 s to settle at real speed).

Run it (one render at a time):

```bash
node <skill>/scripts/flipboard.mjs film.json --check            # input + timeline, no Chrome: fix every problem first
node <skill>/scripts/flipboard.mjs film.json --check --stills 3,9,15 --out ./out   # layout checks + review stills
node <skill>/scripts/flipboard.mjs film.json --out ./out        # the films
```

- `--check` lists the timeline (when each page starts and settles). Use those times for `--stills` to review mid-change and settled frames; stills go to `out/stills/`.
- `--formats 9:16` overrides the formats; `--draft` encodes smaller files; `--brand path|name` uses a brand file.
- **Render time:** about 0.15-0.25 s per frame per format at 1080p: a 30 s film takes about 2-4 minutes per format.

**Outputs** in `out/`: `<name>-<format>.mp4`, `<name>-<format>.jpg` (the poster: the settled board), `render.json` (timeline, loudness, checks), `quality-report.md` (the shared lint), and a copy of `film.json`.

**Look before you reply.** Read the poster JPGs and two or three stills from the middle of the film (`--stills`, or `ffmpeg -ss 6 -i out/x-16x9.mp4 -frames:v 1 f.jpg`). Ask: does every row read at phone size? Is the board big in the frame? Does the story read in order with the sound off? Fix the spec and render again if not.

## 7. Checks and how to fix them

Exit codes: `0` ok; `1` bad input (every problem listed); `2` Chrome or FFmpeg missing; `3` a quality check failed (no film is written for that format).

| message starts with | fix |
|---|---|
| `drum: … "Ü" … is not on the 52-flap drum; use "U"` | use the suggested character; spell accents out; `"drum": 52` if you set 40 |
| `fit: … is 14 characters but the column is 12 wide` | shorten the text (`Porto Campanha` → `Porto C`), or widen the column; text is never cut silently |
| `the board is N characters wide` | drop a column, shorten texts, or split the table across two scenes |
| `settle: … holds only 0.4 s` | raise `hold` to 1.2 or more |
| `type size: … flap row … needs N px` | fewer or narrower columns, shorter texts, `"lines": 2`, or page the table; felt/enamel/tri-vision: shorter lines |
| `contrast: … ink … is 2.1:1` | a darker `ink`/`letter`/`plateInk` or lighter ground in a custom palette, or a built-in palette |
| `fill: the … board covers only …` | add rows or lines, or use a format that suits the board |
| `sound sync: …` | a bug: report it; do not ship that film |

`quality-report.md` is the shared lint (frozen frames, loudness, file facts). It reports; the checks above are the gate. A "holds still" note on a mid-film page means the hold is too long: shorten that page's `hold`.

## 8. Deliver

- Send the main film first (the 16:9 or the format they asked for), then the other files, one line each.
- Say in one line which looks, palette and camera are used, and how long it runs.
- List any lines you invented (section 2).
- Offer one change: another palette, `three-quarter` camera, `slow` speed, a 9:16 cut, or another scene (a countdown, a closing message).

To change anything, edit `film.json` and render again.
