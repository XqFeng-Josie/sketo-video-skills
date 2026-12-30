# Writing a model that isn't in the set

A model is a JSON file: a list of parts, each one paint and one way of being made. Write it next to `film.json`, look at it, and name it in the film: `{ "name": "Rubber duck", "model": "duck.json", "height": "9 cm" }`.

```bash
node $S/thing.mjs duck.json              # checks it and draws six views into duck.jpg
node $S/thing.mjs duck.json --check      # only the check, a second
```

**Before you write.** Find two photos or a drawing with measurements, and write down the proportions: how wide at a height of 1, where the widest place is, how thick the legs. A model whose proportions are wrong makes the film wrong. Then choose the two or three things people know it by (a duck: the bill, the round breast, the lifted tail) and give those the most care. Leave out everything that vanishes at the size of a thumb.

**Two honest tries.** Look at `duck.jpg` at full size. If it still looks like a lump after the second round, use a photo or drawing of the thing as a printed board instead (`"picture"`), or take another thing, and tell the user why.

## The space

x runs right, y away from the viewer, z up; the viewer stands at -y. Animals face left (-x). Any unit will do: the model is scaled to its true size later, and its lowest point is put on the floor. `"turn"` (degrees, seen from above) shows a little of its side; 10 to 25 suits most things. For something that people measure by its length, model it lying along x.

```json
{
  "name": "Rubber duck", "turn": 18,
  "parts": [
    { "paint": "yellow", "name": "body", "blend": 0.12, "fine": 200, "shapes": [
      { "kind": "ball", "c": [0.05, 0, 0.3], "r": [0.42, 0.31, 0.28] },
      { "kind": "limb", "p": [[0.3, 0, 0.36, 0.17], [0.46, 0, 0.5, 0.09], [0.5, 0, 0.6, 0.025]] },
      { "kind": "ball", "c": [-0.2, 0, 0.76], "r": 0.225 }
    ], "cut": [{ "kind": "box", "c": [0, 0, -0.18], "size": [2, 2, 0.4] }] },
    { "paint": "gold", "blend": 0.05, "shapes": [
      { "kind": "ball", "mirror": "y", "c": [0.1, 0.29, 0.36], "r": [0.23, 0.05, 0.13], "turn": [0, 18, 0] },
      { "kind": "limb", "mirror": "y", "p": [[0.18, 0.31, 0.4, 0.07], [0.33, 0.31, 0.5, 0.02]] }
    ] },
    { "paint": "orange", "blend": 0.03, "cutBlend": 0.012, "shapes": [
      { "kind": "ball", "c": [-0.42, 0, 0.76], "r": [0.12, 0.1, 0.035], "turn": [0, 12, 0] },
      { "kind": "ball", "c": [-0.41, 0, 0.7], "r": [0.1, 0.085, 0.028] }
    ] },
    { "paint": "dark", "shapes": [{ "kind": "ball", "mirror": "y", "c": [-0.33, 0.145, 0.85], "r": [0.026, 0.026, 0.036] }] }
  ]
}
```

## Parts

Every part has a `paint` and exactly one of these. `name` lets a later part sit on it.

| Way | For | How |
|---|---|---|
| `shapes` | animals, people, fruit, cloth: everything round that melts together | A list of shapes (below). `blend` is how softly they run into each other, `cut` a list of shapes taken away, `cutBlend` how round the cut's edge is, `fine` how fine the skin is (120 for buttons, 200 for a body, 260 for thin fingers). |
| `sawn` | boards, windows, doors, signs, wings, letters | `{ "outline", "holes", "thick", "round", "at", "face", "turn" }`. The outline lies in x-z, its front at y = 0, and goes back by `thick`. `round` eases the edge. `face`: `front`, `side` (right), `left`, `back` or `top`. |
| `turned` | bottles, wheels, posts, rockets, domes | `{ "profile": [[radius, z], …], "at", "lean", "round", "sides", "ribs", "arc" }`. A third number at a point rounds that corner. `lean: [90, 0, 0]` lays the axis along y, for a wheel. |
| `bars` | railings, struts, thin frames | `[[from, to, width], …]`, each end `[x, y, z]`. |
| `frame` | lattice towers | See `assets/things/tower.json`. |
| `carved` | mountains | Ridges that a knife would leave; see `assets/things/everest.json`. |
| `cells` | a coat of patches on an earlier part: giraffe, tortoise | `"on": "body"`; see `assets/things/giraffe.json`. |
| `mark` | the place of the user's logo | `{ "at", "width", "height", "turn" }`, a touch in front of the surface. Without a logo a plain picture stands there. |

**Shapes**

- `ball`: `c` the middle, `r` one radius or three, `turn`.
- `limb`: `p`, points with a radius, `[[x, y, z, r], …]`, joined by a smooth tapering line. Arms, legs, necks, tails, horns.
- `box`: `c`, `size`, `round`, `turn`.
- `drum`: `a` and `b`, the two ends, `r`, `top` (the radius at `b`), `round`.
- `shield`: a curved plate that looks to the left: a frill, an ear, a shell. `c` the middle, `size` how wide, how far up and how far down from there, `thick`, `bend` the radius that its sides curve back round (none: flat), `turn`; `[0, 45, 0]` leans it back. See `assets/things/triceratops.json`.

Any shape takes `"mirror": "y"` (left and right of an animal that faces left), `"x"` or `"xy"`, and `"ring": 6` for copies round the upright axis.

**Outlines** are a list of points `[x, z]` or `[x, z, radius]`, or `{ "rect": [w, h], "at": [x, z] }`, `{ "round": [w, h, radius], "at" }`, `{ "ring": radius, "at" }`.

**On a skin:** `within` (the shapes of another part) with `lift` lays a thin patch on it: a pale belly, a sock. `folds` makes grooves that run up a form, `dimples` the hollows of a ball. `whale.json`, `woman.json` and `golf-ball.json` show them.

**Wheels that turn:** `"joint": { "at": [x, y, z], "axis": [0, 1, 0], "spin": radius }`, and `"goes": "roll"` on the model.

## Paints

white cream sand yellow gold orange red pink brown wood skin tan deep hair fair grey stone steel iron dark glass silver navy blue sea sky belly green leaf moss copper teal plum lilac snow rock clay rice

A thing whose color matters, such as the user's product, takes its own: `"paint": "#BDD5C2"`, picked from the lit side of the photo and made a touch lighter, because the varnish and the shade darken it.

Two or three large colors and one small dark one are enough. The look decides whether they are varnish, felt, glaze or stain. Neighbors of different paints read better than one paint with a line on it.

## What makes it look carved and not cheap

- Big, simple masses first; get the silhouette right from the front view before adding anything.
- Let forms run into each other: a `blend` of a third of the thinner one's radius at joints, less at a knee, none at an eye.
- A thin plate seen on its edge is a stick. The film shows the model at its `turn` and nothing else, so lean the plate, bend it round what it grows from, or turn the model, until a real area of it shows.
- Edges are never sharp: `round` everything, more on large things.
- Small parts stand out from the surface by a hundredth of the height or more, or they flicker.
- Eyes are small, high and dark. No pupils, no lashes, no smile painted on an animal.
- Feet flat on the floor and the weight over them. A thing that can't stand gets a stand.
- No company's logo, no words, no real person.

## When the check complains

| It says | Do |
|---|---|
| … touches nothing: it hangs in the air | Move the part until it sinks a little into its neighbor, or add what holds it. |
| … is inside out | Write the profile or the outline the other way round. |
| … is empty | The `cut` takes all of it, or the patch (`within`) lies where the host is not. |
| … is thinner than 1/250 of the height | Thicker, or leave it out. |
| Its weight is not over its feet | Move the feet, or give it a stand. |
| Measure it by "length" | It is much wider than tall: use `"length"` in the film, so that it is drawn as large as it can be. |
| … as deep as it is tall | From the front that isn't seen: turn it, or make it shallower. |
