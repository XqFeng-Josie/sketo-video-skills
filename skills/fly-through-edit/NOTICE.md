# Notices

## Code

All code in this skill was written for Sketo. `scripts/chrome.mjs` and `scripts/beat.mjs` are byte-identical copies of Sketo's shared modules. No third-party code is included, and there are no npm dependencies.

Techniques used, with no code copied:

- the fly-through or portal transition, common in film and social video;
- signed distance fields for the edge of an opening (Felzenszwalb and Huttenlocher's exact distance transform);
- flood fill by color distance; dynamic programming to move a rough outline onto the strongest edge;
- optical flow (Lucas and Kanade, coarse to fine) with a robust fit of shift, turn and scale, to follow a moving clip;
- motion blur by averaging several moments of each frame in linear light; bicubic enlargement with four texture reads;
- EBU R128 loudness, measured with FFmpeg's `ebur128` filter;
- WCAG 2 relative luminance and contrast ratio, and the general flash threshold behind WCAG 2 success criterion 2.3.1.

## Fonts (SIL Open Font License 1.1)

The fonts in `assets/fonts/` are subsets in WOFF2 format. Each licence file sits beside them.

| File | Font | Licence file |
|---|---|---|
| Anton.woff2 | Anton, The Anton Project Authors | OFL-Anton.txt |
| Archivo.woff2 | Archivo, The Archivo Project Authors | OFL-Archivo.txt |
| Geist.woff2 | Geist, The Geist Project Authors | OFL-Geist.txt |
| Newsreader.woff2 | Newsreader, The Newsreader Project Authors | OFL-Newsreader.txt |
| Righteous.woff2 | Righteous, Astigmatic | OFL-Righteous.txt |

## Sound

The skill ships no recorded sound. The music and the rush of air on every flight are made in code when a film is built.
