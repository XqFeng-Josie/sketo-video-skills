# Third-party components

These files and ideas are included with this skill under their own licenses; the Sketo License does not apply to them.

## Look

The mood of this skill (flat colour blocks on a warm ground, heavy display type, mono labels, offset stacked blocks) is adapted from the **creative-mode** template of [beautiful-html-templates](https://github.com/zarazhangrui/beautiful-html-templates) by Zara Zhang, which grew out of [frontend-slides](https://github.com/zarazhangrui/frontend-slides), also by Zara Zhang. No HTML, CSS, script, SVG or screenshot from either repository is included: the compositions, palettes, type choices and ornaments were designed afresh for the Sketo deck engine. Both repositories are under the MIT License:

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
| `assets/fonts/BricolageGrotesque.woff2` | Bricolage Grotesque, by The Bricolage Grotesque Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-BricolageGrotesque.txt`) |
| `assets/fonts/Syne.woff2` | Syne, by The Syne Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Syne.txt`) |
| `assets/fonts/Fraunces.woff2` | Fraunces, by The Fraunces Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Fraunces.txt`) |
| `assets/fonts/InstrumentSans.woff2` | Instrument Sans, by The Instrument Sans Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-InstrumentSans.txt`) |
| `assets/fonts/InterTight.woff2` | Inter Tight, by The Inter Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-InterTight.txt`) |
| `assets/fonts/DMMono-Medium.woff2` | DM Mono Medium, by The DM Mono Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-DMMono.txt`) |
| `assets/fonts/JetBrainsMono.woff2` | JetBrains Mono, by The JetBrains Mono Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-JetBrainsMono.txt`) |
| `scripts/deck/standin/Standin.woff2` | Stand-in glyphs (check marks, arrows, numero, maths and currency signs, punctuation) subset from Inter, by The Inter Project Authors; the deck engine draws with them only the characters a bundled face lacks | SIL Open Font License 1.1 (`scripts/deck/standin/OFL-Inter.txt`) |

Bricolage Grotesque and Syne were converted from the variable TTF files in google/fonts (`ofl/bricolagegrotesque`, `ofl/syne`) to WOFF2 and subset to Latin and Latin-1 with common punctuation, keeping their variation axes and outlines unchanged. The other files are reused from other Sketo skills, which took them from google/fonts. The fonts are embedded in the `deck.html` files the skill produces, which the Open Font License permits.
