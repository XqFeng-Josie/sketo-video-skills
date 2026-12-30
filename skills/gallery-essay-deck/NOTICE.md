# Third-party components

These files are included with this skill under their own licenses; the Sketo License does not apply to them.

| Files | Component | License |
|---|---|---|
| `assets/fonts/Newsreader-Italic.woff2` | Newsreader, by The Newsreader Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Newsreader.txt`) |
| `assets/fonts/DMSans.woff2` | DM Sans, by The DM Sans Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-DMSans.txt`) |
| `assets/fonts/CourierPrime.woff2` | Courier Prime, by The Courier Prime Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-CourierPrime.txt`) |
| `assets/fonts/Fraunces-Italic.woff2` | Fraunces, by The Fraunces Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Fraunces.txt`) |
| `assets/fonts/InstrumentSans.woff2` | Instrument Sans, by The Instrument Sans Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-InstrumentSans.txt`) |
| `assets/fonts/BodoniModa-Italic.woff2` | Bodoni Moda, by The Bodoni Moda Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-BodoniModa.txt`) |
| `assets/fonts/WorkSans.woff2` | Work Sans, by The Work Sans Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-WorkSans.txt`) |
| `assets/fonts/IBMPlexMono-Regular.woff2` | IBM Plex Mono, by IBM Corp. (Reserved Font Name "Plex") | SIL Open Font License 1.1 (`assets/fonts/OFL-IBMPlexMono.txt`) |
| `scripts/deck/standin/Standin.woff2` | Stand-in glyphs (check marks, arrows, numero, maths and currency signs, punctuation) subset from Inter, by The Inter Project Authors; the deck engine draws with them only the characters a bundled face lacks | SIL Open Font License 1.1 (`scripts/deck/standin/OFL-Inter.txt`) |

The fonts are embedded in the `deck.html` files the skill produces, which the Open Font License permits.
They come from github.com/google/fonts (`ofl/<family>`), as already bundled by other Sketo skills (Newsreader,
Fraunces and Bodoni Moda italics, Instrument Sans and IBM Plex Mono from exhibition-poster-deck; DM Sans and
Work Sans from travel-poster-deck; Courier Prime converted from product-label-sheet's TrueType to WOFF2 with
fontTools, unmodified otherwise; variable axes kept). The OFL texts are the projects' own; check them for any
Reserved Font Name (IBM Plex Mono reserves "Plex") before modifying a font.

## Design source

The look adapts the **Vellum** template from beautiful-html-templates
(github.com/zarazhangrui/beautiful-html-templates), which builds on frontend-slides
(github.com/zarazhangrui/frontend-slides). Its idea (one flat field on every slide, a warm italic serif as the
only display voice, a quiet sans for the text and a typed note pinned in the corner, like an essay pinned to a
gallery wall) was re-implemented here; no code, markup, art or screenshots were copied. Its periwinkle field
became walnut by default (the original navy and primrose kept as an option), Cormorant became Newsreader
Italic, everything was scaled up to fill the stage, and cards became hairline-ruled columns. The palettes,
layouts and the wall-label signature are original.

### beautiful-html-templates

MIT License

Copyright (c) 2026 Zara Zhang

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files (the "Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial
portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO
EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE
USE OR OTHER DEALINGS IN THE SOFTWARE.

### frontend-slides

MIT License

Copyright (c) 2025 Zara Zhang

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files (the "Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial
portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO
EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE
USE OR OTHER DEALINGS IN THE SOFTWARE.
