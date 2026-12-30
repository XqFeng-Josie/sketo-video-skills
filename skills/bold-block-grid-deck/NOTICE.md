# Third-party components

These files and ideas are included with this skill under their own licenses; the Sketo License does not apply to them.

## Look

The look of this skill (a 12 × 6 block grid of flat panels, heavy grotesk capitals with mono labels, a single loud field colour, the block stamp and chequer motifs) is adapted from the **neo-grid-bold** template of [beautiful-html-templates](https://github.com/zarazhangrui/beautiful-html-templates) by Zara Zhang, which grew out of [frontend-slides](https://github.com/zarazhangrui/frontend-slides), also by Zara Zhang. No HTML, CSS, script or screenshot from either repository is included: the layouts, palettes and ornaments were re-implemented for the Sketo deck engine. Both repositories are under the MIT License:

### beautiful-html-templates

MIT License

Copyright (c) 2026 Zara Zhang

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

### frontend-slides

MIT License

Copyright (c) 2025 Zara Zhang

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Fonts

| Files | Font | License |
|---|---|---|
| `assets/fonts/SpaceGrotesk.woff2` | Space Grotesk, by The Space Grotesk Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-SpaceGrotesk.txt`) |
| `assets/fonts/JetBrainsMono.woff2` | JetBrains Mono, by The JetBrains Mono Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-JetBrainsMono.txt`) |
| `assets/fonts/Archivo.woff2` | Archivo, by The Archivo Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Archivo.txt`) |
| `assets/fonts/IBMPlexMono-Regular.woff2` | IBM Plex Mono, by IBM Corp. | SIL Open Font License 1.1 (`assets/fonts/OFL-IBMPlexMono.txt`) |
| `assets/fonts/InterTight.woff2` | Inter Tight, by The Inter Tight Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-InterTight.txt`) |
| `scripts/deck/standin/Standin.woff2` | Stand-in glyphs (check marks, arrows, numero, maths and currency signs, punctuation) subset from Inter, by The Inter Project Authors; the deck engine draws with them only the characters a bundled face lacks | SIL Open Font License 1.1 (`scripts/deck/standin/OFL-Inter.txt`) |

Space Grotesk, JetBrains Mono and IBM Plex Mono were converted from the TTF files in google/fonts to WOFF2 without changes to their outlines. The fonts are embedded in the `deck.html` files the skill produces, which the Open Font License permits.
