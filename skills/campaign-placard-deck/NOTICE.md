# Third-party components and credits

These files are included with this skill under their own licences. The Sketo License does not apply to them.

| Files | Component | License |
|---|---|---|
| `assets/fonts/Archivo.woff2` | Archivo, by the Archivo Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Archivo.txt`) |
| `assets/fonts/DMMono-Medium.woff2` | DM Mono, by the DM Mono Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-DMMono.txt`) |
| `assets/fonts/CaveatBrush.woff2` | Caveat Brush, copyright 2015 Google Inc. | SIL Open Font License 1.1 (`assets/fonts/OFL-CaveatBrush.txt`) |
| `assets/fonts/Caprasimo.woff2` | Caprasimo, by the Caprasimo Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Caprasimo.txt`) |
| `assets/fonts/ArchivoMarks-Heavy.woff2`, `assets/fonts/ArchivoMarks-Medium.woff2` | Six marks (middle dot, numero sign, four arrows) cut from Archivo at weights 900 and 500 by `tools/make-marks.py`; a modified version of Archivo, which has no Reserved Font Name | SIL Open Font License 1.1 (`assets/fonts/OFL-Archivo.txt`) |
| `scripts/deck/standin/Standin.woff2` | Stand-in glyphs (check marks, arrows, numero, maths and currency signs, punctuation) subset from Inter, by The Inter Project Authors; the deck engine draws with them only the characters a bundled face lacks | SIL Open Font License 1.1 (`scripts/deck/standin/OFL-Inter.txt`) |

Archivo, DM Mono and Caprasimo are the WOFF2 copies already used by other Sketo skills (from github.com/google/fonts). Caveat Brush is the copy in the sticker-pack skill, converted from TTF to WOFF2 without changes to its glyphs. The fonts are embedded in the `deck.html` files the skill produces, which the Open Font License permits.

## Source template

The look is adapted from the **People's Platform** template in **beautiful-html-templates** by Zara Zhang (https://github.com/zarazhangrui/beautiful-html-templates). The single-file deck format comes from **frontend-slides** by Zara Zhang (https://github.com/zarazhangrui/frontend-slides). Both were studied as data and re-implemented on the Sketo deck engine.

No HTML, CSS, script or screenshot was copied. The source's display face (Alfa Slab One) and body face (Archivo Narrow) were replaced, its stacked shadows became one flat offset, its grain overlay was left out, its electric cobalt survives only as one optional palette, and the layouts, the placard slide, the palettes and the fitting code are this skill's own.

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
