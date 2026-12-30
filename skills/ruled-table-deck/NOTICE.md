# Third-party components

These files are included with this skill under their own licenses; the Sketo License does not apply to them.

| Files | Component | License |
|---|---|---|
| `assets/fonts/Newsreader.woff2` | Newsreader, by The Newsreader Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Newsreader.txt`) |
| `assets/fonts/InstrumentSans.woff2` | Instrument Sans, by The Instrument Sans Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-InstrumentSans.txt`) |
| `assets/fonts/IBMPlexMono-Regular.woff2` | IBM Plex Mono, by IBM Corp. | SIL Open Font License 1.1 (`assets/fonts/OFL-IBMPlexMono.txt`) |
| `assets/fonts/Archivo.woff2` | Archivo, by The Archivo Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Archivo.txt`) |
| `assets/fonts/BodoniModa.woff2` | Bodoni Moda, by The Bodoni Moda Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-BodoniModa.txt`) |
| `assets/fonts/Geist.woff2` | Geist, by The Geist Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Geist.txt`) |
| `assets/fonts/GeistMono.woff2` | Geist Mono, by The Geist Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-GeistMono.txt`) |
| `scripts/deck/standin/Standin.woff2` | Stand-in glyphs (check marks, arrows, numero, maths and currency signs, punctuation) subset from Inter, by The Inter Project Authors; the deck engine draws with them only the characters a bundled face lacks | SIL Open Font License 1.1 (`scripts/deck/standin/OFL-Inter.txt`) |

The fonts are embedded in the `deck.html` files the skill produces, which the Open Font License permits.
`scripts/metrics.mjs` holds advance widths measured from these font files, used to fit type before rendering.

## Design source

The look adapts the **Raw Grid** template from beautiful-html-templates
(github.com/zarazhangrui/beautiful-html-templates), which builds on frontend-slides
(github.com/zarazhangrui/frontend-slides). Its starting ideas (structure drawn with solid rules, numbered
rows, a split title with a ruled list, small uppercase labels) were re-implemented here and taken in a
different direction: an editorial catalogue of heavy and hairline rules, mono metadata and display type.
No code, markup, art or screenshots were copied. The palettes, fonts, layouts, the index table, the
catalogue running head and the ornaments (crop marks, quotation mark, process arrow) are original.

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
