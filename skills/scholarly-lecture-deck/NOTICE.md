# Third-party components

These files are included with this skill under their own licenses; the Sketo License does not apply to them.

| Files | Component | License |
|---|---|---|
| `assets/fonts/EBGaramond.ttf`, `assets/fonts/EBGaramond-Italic.ttf` | EB Garamond, by The EB Garamond Project Authors (Octavio Pardo, after Georg Duffner) | SIL Open Font License 1.1 (`assets/fonts/OFL-EBGaramond.txt`) |
| `assets/fonts/JetBrainsMono.ttf` | JetBrains Mono, by The JetBrains Mono Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-JetBrainsMono.txt`) |
| `assets/katex/katex.min.js`, `assets/katex/katex.min.css`, `assets/katex/fonts/*.woff2` | KaTeX 0.16.11, by Khan Academy and other contributors | MIT (`assets/katex/LICENSE.txt`) |

The fonts are embedded in the `deck.html` files the skill produces (trimmed to the characters a deck uses when `pyftsubset` is available), which the Open Font License permits. KaTeX typesets math when the deck is built; its CSS and fonts are embedded in `deck.html`.

KaTeX is included as published in the katex 0.16.11 npm package (`dist/`), unmodified. `assets/katex/package.json` is ours: it only tells Node to load that folder as CommonJS.
