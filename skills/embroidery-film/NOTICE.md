# Notices

## Code

The code in `scripts/` was written for Sketo. `scripts/chrome.mjs`, `scripts/calm.mjs`, `scripts/blend/` and `scripts/sketo-lint/` are byte-identical copies of Sketo's shared modules. There are no npm dependencies.

| File | Licence |
|---|---|
| `scripts/blend/player.py` | GPL-3.0-or-later, because it uses Blender's Python API; see `scripts/blend/COPYING.txt` |
| everything else | see `LICENSE.md` |

`player.py` is a program of its own: the other scripts write a scene as plain data files, and it draws them. The films you make with it are yours; Blender's licence doesn't reach them.

Blender itself isn't included. The build tells you how to install it; it is free software under the GNU GPL (https://www.blender.org/about/license/).

Techniques used, with no code copied:

- the kinds of stitch and the order of sewing, as hand embroidery has done them for centuries;
- marching squares for outlines, and Zhang and Suen's thinning (1984) for the middle line of a letter;
- the exact distance transform by Felzenszwalb and Huttenlocher (2012);
- Catmull-Rom splines for smooth lines;
- WCAG 2 relative luminance and contrast ratio.

The cloth, wood and plaster are worked out in code. The music and the sounds are too, so there is nothing to license.

## Fonts (SIL Open Font License 1.1)

The fonts in `assets/fonts/` are packed as WOFF2, with their licence files beside them. Grand Hotel and Lily Script One, whose names are reserved, are complete and unchanged; the others are subsets.

| File | Font | Licence file |
|---|---|---|
| GrandHotel.woff2 | Grand Hotel, by Astigmatic (Brian J. Bonislawsky and Jim Lyles) | OFL-GrandHotel.txt |
| Playball.woff2 | Playball, The Playball Project Authors | OFL-Playball.txt |
| LilyScriptOne.woff2 | Lily Script One, by Julia Petretta | OFL-LilyScriptOne.txt |
| InstrumentSerif-Italic.woff2 | Instrument Serif Italic, The Instrument Serif Project Authors | OFL-InstrumentSerif.txt |
| Nunito.woff2 | Nunito, The Nunito Project Authors | OFL-Nunito.txt |
| YoungSerif.woff2 | Young Serif, The Young Serif Project Authors | OFL-YoungSerif.txt |
