# Drawing with thread

A step with `parts` is a small drawing in a box 100 wide. Its middle is at 0,0, x goes right and **y goes down**, as in an SVG. Parts are sewn in the order you list them, and later ones lie on top.

```json
{ "name": "jar", "as": "main", "parts": [
  { "stitch": "satin", "thread": "sky", "d": "M-28,-10 C-34,24 -20,34 0,34 C20,34 34,24 28,-10 Z", "dir": 90, "puff": 4, "max": 3 },
  { "stitch": "satin", "thread": "navy", "d": "M-26,-10 C-20,-22 20,-22 26,-10 Z", "dir": 90, "puff": 2 },
  { "stitch": "knots", "thread": "gold", "dots": [[0, -20.5]], "size": 4 },
  { "stitch": "stem", "thread": "navy", "line": [[28, 0], [44, 2], [42, 20], [26, 22]], "rows": 4 },
  { "stitch": "leaf", "thread": "leaf", "poly": [[-14, 20], [-6, 4], [10, 0], [2, 16]], "vein": [[-14, 20], [10, 0]] }
] }
```

## The stitches

| `stitch` | What it is | Use it for | Shape |
|---|---|---|---|
| `satin` | threads side by side, from edge to edge | petals, letters, anything up to about 1.3 units wide | closed |
| `shade` | long and short stitches in several shades | fur, large petals, fruit; give 2 to 5 threads | closed |
| `fill` | rows of short stitches | large flat areas, walls, padding | closed |
| `leaf` | satin on both sides of a vein | leaves; needs `vein` | closed |
| `stem` | a line like a cord | stems, branches, handles; `rows` makes it thicker | line |
| `split` | a fine even line | outlines | line |
| `back` | straight stitches in a line | mouths, small drawing | line |
| `chain` | a line of loops | waves, smoke, borders | line |
| `running` | a dashed line | paths, borders | line |
| `blanket` | stitches across an edge | the edge of a shape | line |
| `knots` | French knots | wool, hedges, flower centers, berries; an area, or `dots` | closed or dots |
| `seed` | small scattered pairs | light texture | closed |
| `cross` | cross stitch | a folk look | closed |
| `couch` | gold cord held by small stitches; `tie` is their thread | outlines that shine, halos, rings | line |
| `coil` | a spiral of gold cord | suns, coins, wheels | `circle` |
| `straight`, `loops`, `rose` | single stitches, daisy petals, a woven rose | whiskers and rays; petals; roses | `lines`, `lines`, `circle` |

## Shapes

`d` (an SVG path), `poly` (points), `line` (points, joined smoothly), `circle` ([x, y, r]), `ellipse` ([x, y, rx, ry, degrees]), `dots` (points), `lines` (pairs of points). Several of a kind: a list of them.

## Direction is what makes it look real

Thread shines along its side, so its direction draws the form. `dir` can be:

- a number: degrees, 0 is across, 90 is up and down;
- `{ "fan": [x, y] }`: out of a point, for petals and round things. Put the point where the petal is joined;
- a line of points, or an SVG path: the threads run along it, as fur does over a back.

For a long narrow shape, give `satin` a `guide` (its middle line) instead: every thread then crosses it squarely.

Two shapes side by side should run in different directions, or they melt into one.

## The other settings

`thread`: a name, a color, or a list from the middle outward. `puff` (1 to 6): padding, so the shape rises in the middle. `brim` (0 to 1, for knots): how much of that height the edge keeps, for hair or fleece that sits on something. `size`: how thick the thread is, or how large a knot. `outline`: a thread for a fine line around the shape. `max`: the longest stitch, in units. `space`, `rows`, `taper`, `step`, `turns`: finer control of the stitch in question. `skip`: a shape to leave open, for what will be sewn there later. `lift`: how far a stitch lies above the ground, for one that goes on top of satin (0.04 for a mouth): without it a thin line sinks in between the threads.

## A face

Faces carry the picture and go wrong first. Keep them simple: one smooth shape, two small eyes set wide apart and a little low, a nose no wider than the space between the eyes.

- **Eyes**: a dark oval in `satin`, and on it one short light stitch near the top. That is enough to make them look at you. A light knot makes them stare, and a pale rim around a dark eye looks like a bruise.
- **Closed eyes** (`back`, a shallow curve) look calm and are the hardest to get wrong.
- **Mouth**: a `stem` line whose ends point **up**, with `lift` 0.04. A line that ends level already looks worried once it is thread.
- Sew the head after the body, and give the body a `skip` where the head will be, so the wool doesn't push it up.

```json
[ { "stitch": "satin", "thread": "wool", "ellipse": [0, 0, 20, 23], "dir": 0, "puff": 4, "max": 3, "outline": "wool" },
  { "stitch": "satin", "thread": "ink", "ellipse": [[-9, -2, 2.4, 3.1], [9, -2, 2.4, 3.1]], "dir": 0, "puff": 1 },
  { "stitch": "straight", "thread": "snow", "lines": [[[-8.8, -3.5], [-7.5, -2.5]], [[9.2, -3.5], [10.5, -2.5]]], "size": 0.5, "lift": 0.075 },
  { "stitch": "satin", "thread": "rose", "ellipse": [0, 7, 3.4, 2.2], "dir": 0 },
  { "stitch": "stem", "thread": "ink", "line": [[-5, 11.5], [-2.6, 13.3], [0, 13.9], [2.6, 13.3], [5, 11.5]], "size": 0.62, "step": 1.3, "lift": 0.04 } ]
```

## From an SVG to a finished drawing: a fox

`references/fox.svg` is a plain drawing of eleven shapes in five colors. `references/fox.json` is what became of it, ready to use: `{ "parts": "fox.json" }`. The way there:

```bash
node scripts/trace.mjs references/fox.svg --look garden --out fox.json
```

Now every shape is a part, in the right place, with the nearest thread of the look. Used like that the fox is correct and dull: flat orange, all threads level, black spots for eyes. Six changes made it a fox:

1. **Colors.** The nearest thread was `honey`, a yellow. The coat got its own two: `["#c4642b", "#c4642b", "#9c4a22"]`, the last one for the edge. Two close shades look like fur, two distant ones like stripes.
2. **`fill` became `shade`** on body, head and tail, and the white bib and cheeks as well, in `["snow", "snow", "wool"]`.
3. **Direction.** Body: `"dir": "M-8,-8 C-14,8 -16,22 -14,36"`, down the back. Head and cheeks: `"dir": { "fan": [-10, 8] }`, out from the nose. Tail: a line of points along its curve.
4. **Height.** `puff` 5 on head and body, 4 on the tail, 3 on the white parts, 1 on ears and eyes. The head rises above the body, and the light does the rest.
5. **Room.** The body has a `skip` where the bib comes, and the head one where the cheeks come. White over dark padding turns gray.
6. **Eyes.** The traced circles gave way to two ovals with one light stitch each. The green line under the fox moved up in the list, before the head, and got `rows` 3.

Then look at it: `--flat` first, for shape and order, then a still at full size, because small things change a lot when they become thread.

What an SVG needs beforehand: flat colors, no outlines around everything, no shape thinner than 2% of the width, and hidden shapes removed. Put what lies on top last, as in the picture.
