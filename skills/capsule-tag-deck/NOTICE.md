# Third-party components

These files are included with this skill under their own licenses; the Sketo License does not apply to them.

| Files | Component | License |
|---|---|---|
| `assets/fonts/Fraunces.woff2` | Fraunces, by The Fraunces Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Fraunces.txt`) |
| `assets/fonts/Figtree.woff2` | Figtree, by The Figtree Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Figtree.txt`) |
| `assets/fonts/Nunito.woff2` | Nunito, by The Nunito Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Nunito.txt`) |
| `assets/fonts/Outfit.woff2` | Outfit, by The Outfit Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Outfit.txt`) |
| `assets/fonts/DMSans.woff2` | DM Sans, by The DM Sans Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-DMSans.txt`) |
| `scripts/deck/standin/Standin.woff2` | Stand-in glyphs (check marks, arrows, numero, maths and currency signs, punctuation) subset from Inter, by The Inter Project Authors; the deck engine draws with them only the characters a bundled face lacks | SIL Open Font License 1.1 (`scripts/deck/standin/OFL-Inter.txt`) |

The fonts are embedded in the `deck.html` files the skill produces, which the Open Font License permits.
Figtree, Nunito, Outfit and DM Sans were taken from github.com/google/fonts (`ofl/<family>`), subset to Latin
and converted from TTF to WOFF2; their variable axes are kept. Fraunces is a partial instance of the variable
font (SOFT 100, WONK 0, weight 400–800, optical size 48–144), subset to Latin and saved as WOFF2. None of these
fonts declares a Reserved Font Name.

## Design source

The look adapts the **Capsule** template from beautiful-html-templates
(github.com/zarazhangrui/beautiful-html-templates), which builds on frontend-slides
(github.com/zarazhangrui/frontend-slides). Its ideas (text held in pill-shaped containers, floating
decorative pills, a pressed offset shadow, capsule progress bars) were re-implemented here; no code,
markup, art or screenshots were copied. The palettes, fonts, ornaments (toggle, slider, skeleton chips),
layouts and the tag-cloud signature are original.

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
