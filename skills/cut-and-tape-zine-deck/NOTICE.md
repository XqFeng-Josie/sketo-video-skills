# Third-party components

These files are included with this skill under their own licenses; the Sketo License does not apply to them.

| Files | Component | License |
|---|---|---|
| `assets/fonts/Anton.woff2` | Anton, by The Anton Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Anton.txt`) |
| `assets/fonts/Archivo.woff2` | Archivo, by The Archivo Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Archivo.txt`) |
| `assets/fonts/BigShouldersDisplay.woff2` | Big Shoulders Display, by The Big Shoulders Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-BigShouldersDisplay.txt`) |
| `assets/fonts/WorkSans.woff2` | Work Sans, by The Work Sans Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-WorkSans.txt`) |
| `assets/fonts/CourierPrime-Bold.woff2` | Courier Prime, by The Courier Prime Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-CourierPrime.txt`) |
| `assets/fonts/SpaceMono-Bold.woff2` | Space Mono, by The Space Mono Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-SpaceMono.txt`) |
| `scripts/deck/standin/Standin.woff2` | Stand-in glyphs (check marks, arrows, numero, maths and currency signs, punctuation) subset from Inter, by The Inter Project Authors; the deck engine draws with them only the characters a bundled face lacks | SIL Open Font License 1.1 (`scripts/deck/standin/OFL-Inter.txt`) |

The fonts are embedded in the `deck.html` files the skill produces, which the Open Font License permits.
All six were taken from github.com/google/fonts (`ofl/<family>`), subset to Latin with fontTools and saved
as WOFF2; the variable axes of Archivo (width and weight), Big Shoulders Display and Work Sans (weight) are
kept. None of these fonts declares a Reserved Font Name.

## Design source

The look adapts the **Retro Zine** template from beautiful-html-templates
(github.com/zarazhangrui/beautiful-html-templates), which builds on frontend-slides
(github.com/zarazhangrui/frontend-slides). Its mood (an independent-press zine on warm paper, a condensed
display face, masking tape and offset paper shadows) was re-implemented here; no code, markup, art or
screenshots were copied. The palettes, fonts, ornaments (crêpe masking tape, printed washi tape, torn paper,
kraft scraps, the photocopied halftone band, the cut-paper arrow and the ransom-note label), layouts and the
taped-cards signature are original.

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
