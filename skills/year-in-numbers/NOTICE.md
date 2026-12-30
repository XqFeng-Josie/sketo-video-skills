# Third-party components

These files are included with this skill under their own licenses; the Sketo License does not apply to them.

| Files | Component | License |
|---|---|---|
| `assets/fonts/Newsreader.ttf`, `Newsreader-Italic.ttf` | Newsreader, by The Newsreader Project Authors (Production Type) | SIL Open Font License 1.1 (`assets/fonts/OFL-Newsreader.txt`) |
| `assets/fonts/Fraunces.ttf`, `Fraunces-Italic.ttf` | Fraunces, by The Fraunces Project Authors (Undercase Type) | SIL Open Font License 1.1 (`assets/fonts/OFL-Fraunces.txt`) |
| `assets/fonts/InstrumentSerif.ttf`, `InstrumentSerif-Italic.ttf` | Instrument Serif, by The Instrument Serif Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-InstrumentSerif.txt`) |
| `assets/fonts/Archivo.ttf` | Archivo (variable, width and weight), by The Archivo Project Authors (Omnibus-Type) | SIL Open Font License 1.1 (`assets/fonts/OFL-Archivo.txt`) |
| `assets/fonts/Geist.ttf`, `GeistMono.ttf` | Geist and Geist Mono, by The Geist Project Authors | SIL Open Font License 1.1 (`assets/fonts/OFL-Geist.txt`, `assets/fonts/OFL-GeistMono.txt`) |
| `assets/fonts/serif-sc-400/`, `assets/fonts/serif-sc-600/` | Noto Serif SC (Regular, SemiBold), by Adobe and Google, cut into character chunks (about 7,800 common Simplified Chinese characters plus Latin and punctuation) | SIL Open Font License 1.1 (`assets/fonts/OFL-NotoSerifCJK.txt`) |
| `assets/fonts/sans-sc-400/`, `assets/fonts/sans-sc-900/` | Noto Sans CJK SC (Regular, Black), by Adobe and Google, cut into the same character chunks | SIL Open Font License 1.1 (`assets/fonts/OFL-NotoSerifCJK.txt`; the Noto CJK fonts share this license text) |

The chunks are subsets of the original fonts; family names inside the files are unchanged and no Reserved Font Name is used. A render copies only the chunks its text needs.

`scripts/chrome.mjs` (the small Chrome DevTools client) and `scripts/color.mjs`, `scripts/cvd.mjs` (colour maths and colour-vision-deficiency simulation, from palette-advisor; the simulation matrices are from Machado, Oliveira and Fernandes 2009, a published method) come from Sketo's own skills and are covered by the Sketo License. All other code, the card designs and the palettes are original to this skill.

## References studied (ideas only; nothing copied)

- remotion-dev/github-unwrapped (github.com/remotion-dev/github-unwrapped, MIT): a per-user year-in-review video. Studied for pacing (one idea per card, the big number first, a closing summary). Its audio is separately licensed and was not looked at or used.
- The "github-wrapped" Claude skill listed on skill directories (licence not stated; study only): a single-file HTML year-in-review; noted its advice to size canvas charts for the device.
- Data-journalism conventions (tabular lining figures, a highlighted peak bar, direct labels instead of legends where possible, a ring for part-of-whole with the share in the centre) and Sketo's own data-story-deck and channel-title-pack.

- Race mode: the well-known approach of Mike Bostock's "Bar Chart Race" notebook on Observable and of Flourish's bar chart race template: ideas only (keyframes with interpolated values, rank swaps that glide, a big date counter). The Remotion bar-chart skill asset (Remotion company licence) was not opened. No code was copied.

The example data in `examples/01`-`04` and `examples/06` is made up for the examples; it describes no real person or organisation. `examples/05/population.csv` is World Bank data (World Development Indicators, indicator SP.POP.TOTL, fetched 2026-11-22 from api.worldbank.org), licensed CC BY 4.0: "The World Bank: Population, total". It is unchanged apart from being written as CSV.
