# Notices

## Code

All code in this skill was written for Sketo. `scripts/chrome.mjs` and `scripts/beat.mjs` are byte-identical copies of Sketo's shared modules. No third-party code is included, and there are no npm dependencies.

Techniques used, with no code copied:

- the match cut on a round shape, title words that name a kind of work, contact sheets and before-and-after sliders, all common in showreels; the scenes, the travelling mark and the code here are Sketo's own;
- signed distance functions for boxes with rounded corners;
- motion blur by averaging several moments of each frame in linear light;
- EBU R128 loudness, measured with FFmpeg's `ebur128` filter;
- WCAG 2 relative luminance and contrast ratio, and the general flash threshold behind WCAG 2 success criterion 2.3.1.

## Fonts (SIL Open Font License 1.1)

The fonts in `assets/fonts/` are subsets in WOFF2 format. Each licence file sits beside them.

| File | Font | Licence file |
|---|---|---|
| Anton.woff2 | Anton, The Anton Project Authors | OFL-Anton.txt |
| Archivo.woff2 | Archivo, The Archivo Project Authors | OFL-Archivo.txt |
| Caprasimo.woff2 | Caprasimo, The Caprasimo Project Authors | OFL-Caprasimo.txt |
| Geist.woff2 | Geist, The Geist Project Authors | OFL-Geist.txt |
| InstrumentSans.woff2 | Instrument Sans, The Instrument Sans Project Authors | OFL-InstrumentSans.txt |
| Newsreader.woff2 | Newsreader, The Newsreader Project Authors | OFL-Newsreader.txt |

## Sound

The skill ships no recorded sound. The music and every effect are made in code when a film is built.
