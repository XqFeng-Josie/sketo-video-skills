# Third-party components and credits

These files are included with this skill under their own licenses; the Sketo License does not apply to them.

| Files | Component | License |
|---|---|---|
| `assets/fonts/SpaceGrotesk.woff2` | Space Grotesk, by The Space Grotesk Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-SpaceGrotesk.txt`) |
| `assets/fonts/Caveat.woff2` | Caveat, by The Caveat Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Caveat.txt`) |
| `assets/fonts/DMMono-Medium.woff2` | DM Mono, by The DM Mono Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-DMMono.txt`) |
| `assets/fonts/Archivo.woff2` | Archivo, by The Archivo Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Archivo.txt`) |
| `assets/fonts/Kalam-Bold.woff2` | Kalam, by Indian Type Foundry | SIL Open Font License 1.1 (`assets/fonts/OFL-Kalam.txt`) |
| `assets/fonts/JetBrainsMono.woff2` | JetBrains Mono, by The JetBrains Mono Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-JetBrainsMono.txt`) |
| `scripts/deck/standin/Standin.woff2` | Stand-in glyphs (check marks, arrows, numero, maths and currency signs, punctuation) subset from Inter, by The Inter Project Authors; the deck engine draws with them only the characters a bundled face lacks | SIL Open Font License 1.1 (`scripts/deck/standin/OFL-Inter.txt`) |

The fonts are subset to Latin and converted to WOFF2; none of them declares a Reserved Font Name. They are embedded in the `deck.html` files the skill produces, which the Open Font License permits. Caveat and Kalam are the handwriting faces: the style embeds the one its font pairing uses as a fourth face, beside the display, body and mono faces the deck engine embeds.

## Source template

The look is adapted from the **Pin & Paper** template in **beautiful-html-templates** by Zara Zhang (https://github.com/zarazhangrui/beautiful-html-templates), and the single-file deck format from **frontend-slides** by Zara Zhang (https://github.com/zarazhangrui/frontend-slides). The layout and CSS ideas were re-implemented on the Sketo deck engine. No HTML, CSS, script (including `deck-stage.js`), screenshot or SVG art was copied: the safety pin, pushpin, paperclip, tape, hand-drawn marks and paper grain are drawn in code in `scripts/ornaments.mjs`.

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
