# Third-party components and credits

These files are included with this skill under their own licences. The Sketo License does not apply to them.

| Files | Component | License |
|---|---|---|
| `assets/fonts/Figtree.woff2` | Figtree, by The Figtree Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Figtree.txt`) |
| `assets/fonts/ShantellSans.woff2` | Shantell Sans, by The Shantell Sans Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-ShantellSans.txt`) |
| `assets/fonts/InstrumentSans.woff2` | Instrument Sans, by The Instrument Sans Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-InstrumentSans.txt`) |
| `assets/fonts/PatrickHand.woff2` | Patrick Hand, by Patrick Wagesreiter | SIL Open Font License 1.1 (`assets/fonts/OFL-PatrickHand.txt`) |
| `assets/fonts/DMSans.woff2` | DM Sans, by The DM Sans Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-DMSans.txt`) |
| `assets/fonts/Excalifont-Latin.woff2` | Excalifont, by Excalidraw | SIL Open Font License 1.1 (`assets/fonts/OFL-Excalifont.txt`) |
| `scripts/deck/standin/Standin.woff2` | Stand-in glyphs (check marks, arrows, numero, maths and currency signs, punctuation) subset from Inter, by The Inter Project Authors; the deck engine draws with them only the characters a bundled face lacks | SIL Open Font License 1.1 (`scripts/deck/standin/OFL-Inter.txt`) |

All six fonts are copies already used by other Sketo skills (originally from github.com/google/fonts `ofl/` and, for Excalifont, the Excalidraw project). The fonts are embedded in the `deck.html` files the skill produces, which the Open Font License permits.

## Source template

The mood is adapted from the **Scatterbrain** template in **beautiful-html-templates** by Zara Zhang (https://github.com/zarazhangrui/beautiful-html-templates). The single-file deck format comes from **frontend-slides** by Zara Zhang (https://github.com/zarazhangrui/frontend-slides). Both were studied as data and re-implemented on the Sketo deck engine.

No HTML, CSS, script, screenshot or SVG art was copied. The sticky notes, marker doodles, dot stickers and wall textures are drawn in code in `scripts/ornaments.mjs`. The palettes, fonts and layouts are this skill's own. The PNG tiles in `assets/walls` are renders of the `wallTile()` drawings in that file, made by `scripts/tools/gen-walls.mjs`; they contain no third-party imagery.

### beautiful-html-templates

MIT License

Copyright (c) 2026 Zara Zhang

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

### frontend-slides

MIT License

Copyright (c) 2025 Zara Zhang

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
