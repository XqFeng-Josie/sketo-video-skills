---
name: raised-map-film
description: Makes a 15 to 30 second film of a printed paper map lying on a table. The land rises out of the sheet into a relief, and a story is laid on it with cords, pins, paper flags and a few words, from an opening line to a closing one that answers it. Real places anywhere on earth from open height data and OpenStreetMap (ski runs, trails, roads, lakes, names), the user's own GPX, KML or GeoJSON track, or an invented island drawn from a short list. Six story shapes (invitation, climb, race, a year of walks, two places, a plan as a journey), eight looks plus custom colors and type, quiet music made for the film, 16:9, 9:16, 4:5 and 1:1 MP4. Use when someone wants a map animation, trip invitation, travel recap, route or hike video, race course film, ski weekend, "where we met" or wedding map, moving announcement, 3D terrain or relief map video, or a roadmap told as a journey, or 地图动画, 旅行路线视频, 登山轨迹短片, 立体地图视频, 旅行邀请视频.
---

# Raised map film

You choose the place, the story and very few words, and write them into `map.json`. `scripts/build.mjs` fetches the land, prints the sheet, lets the mountains rise, lays the cords, sets the pins, moves the camera along the story, makes the sound, films it and checks it.

A map film works when it says something to someone. Find out what that is before you look at any land.

## 1. Check the tools

```bash
node --version && ffmpeg -version | head -1
```

- Node.js 22 or newer (https://nodejs.org).
- FFmpeg: `brew install ffmpeg` (macOS), `winget install ffmpeg` (Windows) or the system's package manager.
- Google Chrome, Chromium or Edge. Set `CHROME_PATH` if it isn't found.
- Blender 5, free. It draws the pictures; nobody has to open it. If it isn't there, the build prints two lines that install it for every project at once (255 MB to download, about 760 MB on disk). Ask before you run them. An installed Blender app works too: set `BLENDER_PATH` if it isn't found.

No keys and nothing to pay for. Run it outside a sandbox that blocks Chrome, Blender or the network.

**What goes over the network.** For a real place, three public services are asked for the land: `s3.amazonaws.com` (height tiles), `copernicus-dem-30m.s3.amazonaws.com` (the sharper Copernicus heights, where the tiles are coarse) and `overpass-api.de` (OpenStreetMap; `overpass.private.coffee` if the first is busy). They receive the coordinates of the rectangle on the sheet, and the name of a public trail if you ask for one. Titles, names, tracks and files are never sent. Answers are kept in `map-cache/` beside map.json, so the second build asks nothing. An invented land needs no network at all.

## 2. Settle the story

Ask, in one message, only for what is missing:

- **Who is it for, and what should they feel or do at the end?** Come along, remember, turn up on Saturday.
- **Where:** a place, or a track file from a watch or an app.
- **The facts that go on flags:** names, days, times, heights. Use only what they gave. Never invent a time, a distance or a person.

Never mark a private home by its address or exact spot. Use the town, or a landmark near it.

**The small, funny, human detail is what people remember.** "He fell asleep in the car park." It goes last before the closing line, never out. If something has to go, take out a time or a height.

| `story` | For | Opens with | Happens | Closes with |
|---|---|---|---|---|
| `invite` | a trip, a wedding weekend, a reunion | places still free: "Six beds, four taken." | the land rises, what there is to do is drawn, the house gets its pin, those who come stand around it | the last ones arrive, and a slip of paper is laid over the opening line: "All six taken. See you Friday night." |
| `climb` | a summit, a long hike, a pilgrimage | why it mattered: "Dad turned back up here in 1989." | camp by camp with times, night and dawn, the summit, the way home if they told you about it | the camera goes back up: the answer is on the flag at the top, with the whole way below it: "This time we both stood on top." |
| `race` | a run, a ride, a crossing | the question: "Will everyone get across?" | a bead runs the course, the profile is drawn below it, the hard part is named | a race bib is hung on the pin at the finish: "All ten of us did." |
| `year` | a year of walks, a coast path in stages | the promise: "One walk a month." | one cord after another, and each finished walk puts its stamp in a row of empty places | the last stamp fills the row, and one more, a large one, is laid over the opening line: "71 miles later, back at Sandown." |
| `two` | how a couple met, moving house, a team in two cities | who is where | a thread from each place over the hills | the threads are tied in a bow where they meet, and the answer hangs from it on a tag, below the `title`: make that the names of the two. They stand once in the last picture: on the tag, or as the sheet's title |
| `plan` | a roadmap, a course, a book, a launch | the blank page | an invented land, a path past honest stops | the last stop, more paths up the other summits, and a question to the viewer on a slip |

**The end answers the opening.** The closing line is the largest text of the last picture, at least one and a half times the opening one, so short words make it stronger. Write those two lines first. If the closing line would still make sense without the opening one, write it again. The build refuses a film without an ending.

**Length.** 16 to 24 seconds for a story with four or five moments. A route with three or four stops is about 24. Every stop costs 2.5 to 4 seconds, every small line about one, and every second is a little over a minute of drawing. If the build says it is long, take out the stop that a friend would not ask about.

## 3. Look at the land

```bash
node scripts/place.mjs 45.342,-121.697 14.6 --up -14 --out look/
```

That is the middle of the sheet as latitude, longitude, and its width in kilometres. `--up` turns the sheet: the compass direction that points away from the viewer (0 is north). It draws `overview.png` with a grid of coordinates and prints the peaks, towns, lakes, huts, passes, stations, ski runs and signed routes here, each with its coordinates or length, and how fine the height data is. For a spot you don't see, add `--find "Milk Lake, Rifugio Auronzo"`.

- **Open the overview.** Read the coordinates of the places in the story off the grid. A peak, a town or a lake needs no coordinates at all: `"at": "Milk Lake"`. For huts and passes copy the printed ones.
- **Is their walk a signed route?** They stand on a line of their own, longest first: "Isle of Wight Coastal Path (114 km)". If it is, use it as a track with `from` and `to`: `{ "trail": "Isle of Wight Coastal Path", "from": …, "to": … }`. Set points by hand only where there is none; a line between a few points cuts across bays and cliffs.
- **Width.** 10 to 20 km for a mountain, 25 to 45 km for an island or a long day, up to a few hundred for two cities. The story should fill the sheet: what matters lies between a sixth and five sixths of the way across.
- **Put the high ground at the back** and the place where the story starts at the front. That is what `up` is for. If two sides look equally good, take the one where the story runs from left to right.
- **A route has a best side.** In a canyon or behind a ridge it can lie hidden from one side and open from the other. Once the track is in map.json, run `node scripts/place.mjs map.json`: it turns the land in steps of 15 degrees and prints which values of `up` show most of the way in the last picture. Take one with 85% or more. For a race, prefer the one where the finish is near the viewer, because the bib hangs there.
- **How near you can go** depends on the data. A mountain needs about 280 heights across the sheet to look like one. Data of 10 m or finer covers the United States, much of Europe, New Zealand and parts of Australia, Canada and Mexico, and allows sheets of 3 km. Elsewhere it is 30 m, and 8.4 km is the least. If you ask for less, the build widens the land by itself and prints the width it took. Choose the cut yourself then, so that the story still fills it.
- With a track file, or a mapped trail with `from` and `to`, leave out `at` and `width`: the land is fitted around it. `up` still counts.
- **Tall and square films** need another cut of the land. You don't have to do anything: the build puts the story in the middle of the tall sheet and prints the cut it used as `"tall": { "at": …, "width": …, "up": … }`. Put that into `land` and change it if you want more above or below.

## 4. Write map.json

```json
{
  "story": "invite",
  "title": "Mount Hood",
  "look": "winter",
  "units": "ft",
  "land": { "at": [45.342, -121.697], "width": 14.6, "up": -14 },
  "places": {
    "cabin": [45.3062, -121.7535],
    "timberline": [45.3330, -121.7100],
    "meadows": [45.3390, -121.6690]
  },
  "moments": [
    { "do": "open", "line": "Six beds, four taken." },
    { "do": "runs", "near": "timberline", "within": 2.6, "flag": "Saturday", "small": "Timberline, first chair 9:00" },
    { "do": "runs", "near": "meadows", "within": 2.6, "flag": "Sunday", "small": "Meadows, if our legs hold" },
    { "do": "pin", "at": "cabin", "flag": "The cabin" },
    { "do": "people", "at": "cabin", "names": ["Mia", "Jonas", "Priya", "Tom"], "places": 6 },
    { "do": "people", "names": ["Lena", "Sam"] },
    { "do": "end", "line": "All six taken.|See you Friday night." }
  ]
}
```

| Field | Default | What it does |
|---|---|---|
| `story` | required | One of the six in section 2. |
| `title` | required | Printed large on the sheet, up to 24 letters: the place, or whose map it is. |
| `logo` | none | Their own logo as an SVG or PNG file with a transparent ground. It is printed in place of the title; `title` is still needed, for the file names. A dark logo on light looks, a light one on `evening`. |
| `format` | `"16:9"` | `16:9`, `9:16`, `4:5`, `1:1`. The sheet itself changes shape; nothing is cropped. |
| `layout` | the look's | Where the title stands: `below` the land, `top` (large, centered above it, in 16:9 with the opening line below the land), `side` or `side-right` (a column beside it, 16:9 only), `inside` (in the sea or on empty flat ground). Left out, the build takes the first of the look's own that this land has room for. |
| `look` | `"winter"` | Section 5. |
| `tune`, `song` | the look's | Section 6. |
| `units` | `"m"` | `m` or `ft` (then the scale is in miles). |
| `credit` | none | One more short line in the credit row, for example a photographer or a club. |
| `land` | fitted | `at` and `width`; `up`; `height` (0.3 to 2, how tall it stands); `smooth` (0 to 4); `show`: any of `"runs"`, `"trails"`, `"woods"`; `names: false` leaves out OpenStreetMap; `edge: 0` cuts the land like a block, `0.11` lets it flatten towards the frame; `tall`: `{ "at", "width", "up" }`, the cut for 9:16, 4:5 and 1:1. |
| `places` | none | Your names for spots: `"cabin": [latitude, longitude]`. Peaks and towns on the map can be used by their own name without being listed. |
| `tracks` | none | A file (`"tour.gpx"`), a list of places (joined by a curve; `"straight": true` for straight lines), or a mapped trail: `{ "trail": "North Kaibab Trail", "from": …, "to": … }`. `trail` can be a list of names that meet. `"reverse": true` turns it round. |

**The moments** happen one after another. The first is `open`, the last is `end`. Every one takes `seconds` (leave it out at first; it is timed by how long its words take to read) and `light`: `day`, `dawn`, `dusk`, `night`, `storm`.

| `do` | What happens | Takes |
|---|---|---|
| `open` | The flat sheet, then the land rises. | `line`, up to 44 letters |
| `pin` | The camera goes to a place, a pin drops, its flag opens. | `at`, `flag` (26 letters), `small` (34), `keep` (this flag stays open in the last picture) |
| `runs` | Ski runs are drawn from the top down in their own colors. Runs that lie close together become one, so single lines stay visible. | `near`, `within` (km; 2 to 3 for one ski area), `flag`, `small`, `at` (where the flag stands; by itself at the top of the highest run) |
| `people` | Rings for every place, then one pin per person. Use it twice: those who are in, then the last ones. | `at`, `names`, `places` (how many beds or seats) |
| `route` | A cord is laid along a track. It stops where there is something to say. | `track`, `stops`: `[{ "at", "flag", "small", "light", "rest", "keep" }]`, `bead: true`, `profile: true` |
| `routes` | Two to eight more cords, almost at once. Each ends in a red flag. The flags of the first route close to make room. For "and here are the others". | `list`: `[{ "track", "flag", "small" }]` |
| `back` | A second, thinner cord goes home. Use it only if they told you how they came back; without it the camera just pulls out. | `track` or nothing (the same way back), `flag`, `small` |
| `walks` | Three to sixteen cords, one after another. | `list`: `[{ "track", "flag" }]`, flags up to 14 letters. A flag with a month, a day or a number ("Jan", "3", "Week 2") stands in the middle of its walk; any other word is taken for the place where the walk ended ("Yarmouth"), and its pin stands there. From eight walks on, very short ones: "Jan", not "January" (the build shortens months by itself) |
| `string` | A taut thread from one place to another, over the ridges. The pin it starts from carries the name of the town. | `from`, `to`, `flag`, `small`, `name` (18 letters, if the town should be called something else) |
| `end` | The camera goes to its last place, flags and cords grow a little so that they can still be read, and the closing line arrives in the story's own way. | `line`, up to 52 letters. `\|` breaks it exactly there, as it does in the opening line; a date and its weekday are never parted. `form`, if you want another one than the story's own |

A climb, as an example of a route. The flags take turns with the light, and the way home comes after the summit:

```json
{ "do": "route", "track": "up", "stops": [
  { "at": "paradise", "flag": "Paradise", "small": "Friday, 9:00" },
  { "at": "muir", "flag": "Camp Muir", "small": "Slept until 23:30", "light": "night" },
  { "at": "summit", "flag": "Summit", "small": "Saturday, 6:40", "light": "dawn" }
] },
{ "do": "back", "flag": "Back by 15:10", "light": "day" }
```

The first stop is the first place of the track, the last one its end; that one gets the colored flag. For a race add `"bead": true, "profile": true`. For a plan, let each track in `routes` start at a stop of the first route, so that the paths branch off instead of starting anywhere.

**How it closes** (`form`): `slip` a paper slip over the opening line, or beside it where there is more room; `summit` the flag where the route ends, seen near, with the way below; `bib` a race bib hung on the pin at the finish; `stamps` a row of stamps that is now full, and a large one with the closing line (needs `walks`); `knot` a bow and a tag where two threads meet (needs two `string` moments that share a place). Each story brings its own. Change it only for a reason: a climb that ends at a hut may want `slip`, a hike with a finish line `bib`.

**Flags hang by themselves** on the outer side of the cord, turned to the camera and a little to the sun, clear of ridges and of each other. Once a flag has been read, its small line folds away and it steps back a little. If the edge of the picture would cut it at the next stop, it folds before the camera arrives: its pin sinks to a bead on the way, and it comes back at the end. In the last picture whatever carries the closing line has the right of way, and where there is no room a flag closes and its pin sinks until only the head lies on the way, like a bead; the build says which. Never two flags on the same spot: use one flag and its small line.

**Words.** Three to six flags are enough. A flag says what a friend would say, not what a brochure would: "Slept until 23:30", not "Base camp". The small line is for the one detail that makes it true; a small line without a flag becomes the flag. No slogans, no exclamation marks, no emoji.

### A land that isn't anywhere

```json
"land": { "imagined": {
  "seed": 4,
  "peaks": [{ "name": "Video", "at": [72, 30], "height": 2600, "wide": 1.15 }, { "name": "Web", "at": [30, 46], "height": 1700 }],
  "lakes": [{ "name": "Lake Second Thoughts", "at": [49, 47] }],
  "names": [{ "name": "Blank Page Bay", "at": [37, 79], "kind": "water" }]
} }
```

Places are `[across, down]`, both from 0 to 100. Rivers wear the slopes down as they would in nature. `shore` is `"island"` (default), `"none"` or a ring of five or more places; `ridges` are lists of places; `rough` (0.5 to 2) makes the slopes finer; `reach` (0.7 to 1.4) is how far the lowland goes beyond the peaks; `width` is in kilometres; `kind` is `water`, `region` or `place`. Another `seed` grows another land from the same list, so run `place.mjs map.json` after changing it, and look where the shore runs before you place the path. It also prints how much of the sheet is land: 50 to 70% looks full. If it is less, spread the peaks from about 22 to 78 across and 20 to 72 down, or raise `reach`. Or give a grey picture, black low and white high: `"picture": "height.png", "low": 0, "high": 2400, "sea": 0.05`.

## 5. Choose the look

| `look` | What it is | Good for |
|---|---|---|
| `winter` | Snow white and blue shade, ink and red, low sun, on a slate blue table | skiing, winter trips |
| `field` | A walker's map: white paper, green valleys, brown contour lines, on pale oak | hikes, climbs, weekends |
| `atlas` | School atlas tints from green lowland to brown heights, on green linoleum | countries, two cities, long journeys |
| `chart` | A sea chart: buff land, pale blue shallows, magenta marks, on a navy cloth | islands, coasts, sailing |
| `desert` | Sand and red rock cut as a block, turquoise cords, on a sky blue table | canyons, dry places, summer |
| `plaster` | A white plaster block with cobalt lines on a grey bench | architecture, studios, sober subjects |
| `layers` | Colored card, one sheet for every step of height, on a lilac table | plans, invented lands, children, spring |
| `evening` | Dark blue slopes, gold lines, lamps where people are | huts, New Year, reunions |

Choose by the place and the mood, say which you chose, and let them change it. The looks place the title differently (`winter` below, `field` and `plaster` at the side, `atlas` on top, `chart` and `layers` in the water), so if they get several films, give each another look or `layout`. For someone's own colors: `"look": { "base": "field", "paper": "#ffffff", "ink": "#1d1d1f", "accent": "#0a5cd8", "table": "#d9dde2", "land": ["#dfe8d4", "#f3efe2", "#ffffff"], "sea": "#bcd9e6", "cords": ["#0a5cd8"], "font": "Brand.woff2" }`. Leave out what stays. Colors that can't be read are refused with the reason.

## 6. Sound

Every look brings its own tune, made in code for this film's length so that it ends when the story ends. Others with `tune`:

| `tune` | |
|---|---|
| `trail` | A picked nylon guitar with a warm bass and a light shaker. For trips and walks. |
| `snow` | Vibraphone and soft bells over long low notes. For winter, evenings, high places. |
| `felt` | Felt piano, slow and close, with soft strings underneath. For anything tender. |
| `waltz` | A small music box over plucked strings, in three. For weddings and birthdays. |
| `spring` | Bright plucked strings, a woodblock and a soft drum. For good news. |
| `none` | Only paper, pins and cords. |

Their own song: `"song": { "file": "song.m4a", "start": 32 }`. Only one they have the rights to use.

## 7. Look, change, look again

```bash
node scripts/build.mjs map.json --out out/ --check        # no pictures, only the checks: half a minute
node scripts/build.mjs map.json --out out/ --preview      # the opening, each moment at its best, the closing picture; one to two minutes
node scripts/build.mjs map.json --out out/ --at end       # the closing picture at full size; a number is a second of the film
```

Use `--check` until nothing is reported any more, then open the preview. Look at it every time and ask:

| What you see | What to change |
|---|---|
| The first picture doesn't make you want to know what happens, or the last one doesn't answer it | the two lines; they matter more than anything else here |
| The important part of the land is small, or stands at the edge | `land.width`, then `land.at` |
| The cord is hidden, or the build warns that part of the way is hidden | `up`, with the values that `place.mjs map.json` prints |
| The closing thing hangs over the title, or a mountain stands in front of it | another `layout`: `side-right` if the way ends on the left, `below` if the high ground is at the back |
| "stops" or "end" says that the edge of the picture cuts the title or the opening line | another `layout`, a shorter title or opening line, or `land.at` a little further so that the place stands farther from the title. The camera has already tried to go out of its way |
| "stops" names a flag that the edge of the picture cuts | that flag is still being read when the camera moves on: move one of the two places a little, or shorten the words |
| "enters" says that a flag or the closing paper is there from one picture to the next | the camera looks down from so high that nothing can come in from above: another `layout`, or a wider `land.width` |
| Two flags crowd each other, or one was folded away that matters | `"keep": true` on the pin or stop that matters, so another one gives way; or take out a flag nearby, shorten its words, move the place a little |
| Two moments look alike in the preview | they are one moment: put both facts on one flag |
| Ski runs are a tangle | a smaller `within` |
| A town or a peak is missing | names are printed only where the land is calm enough to read them, in the language of the title where the map knows it. Places that stand in `places` or are spoken of in a flag come first. If it matters, give it a pin |
| The checks say the closing paper is partly hidden, or that a place can't be seen | `land.up`: turn the land, 30 degrees at a time. The build has already gone round every place with the camera |
| Flags cover much of the land | shorter words, fewer flags |
| The land stands like a row of teeth, or is too flat to notice | `land.height` lower or higher |
| Snow or paper is burnt out (`white` in the checks) | `"light": "dawn"` for that moment, or a lower `land.height` |

Then look at the closing picture at full size with `--at end`: it is also the poster. The closing line must be the first thing you read, every other word must be readable, no flag may cut into another or into the title, and the way must be easy to follow.

## 8. Film it

```bash
node scripts/build.mjs map.json --out out/
```

It says how long it will take before it starts: 24 frames a second, about 3 seconds of work each on a laptop with an M1 chip, so 15 to 30 minutes for most films, and longer if the computer is busy with other things. Run it in the background. If it is stopped, the same command carries on where it was. The film is 1920 × 1080, or as large in the other formats; `--size 1280` is only for a quick try.

| File | |
|---|---|
| `<title>-16x9.mp4` | the film |
| `<title>-16x9-poster.jpg` | the last picture |
| `<title>-16x9-sheet.jpg` | two pictures a second. Look at all of it |
| `map.resolved.json` | what was used, with the time of every flag |
| `quality-report.md` | reading time and size of every line, flags in each other's way, printed words and flags cut by the edge of the picture: none while the camera rests, about a second at most while it moves, anything that is suddenly there instead of coming in, jumps, burnt-out white, loudness, credits |

**Exit codes.** `1`: map.json needs fixing; everything is listed at once, with what to do. `2`: a tool is missing; it says what to install. `3`: a check failed or something broke; it says which.

A failed check about words means a line can't be read in the time it has. Shorten it, or give that moment more `seconds`. Don't pass on a film with a failed check.

## 9. Hand over

Watch the film once from beginning to end. Then give them the film, the poster and, in two or three sentences, the story you chose and what you left out.

**Credits.** For a real place the sheet carries "Map data © OpenStreetMap contributors" and the short name of the height data. Leave them there. The build prints the full credit lines at the end: ask the user to put them in the description when they post the film. The link to OpenStreetMap's licence is openstreetmap.org/copyright.

Say plainly what isn't exact: slopes are drawn taller than they are (the report says how much), the fine strokes on steep rock are drawn, not measured, and a track made from a few places is a drawing, not a route to follow outdoors.
