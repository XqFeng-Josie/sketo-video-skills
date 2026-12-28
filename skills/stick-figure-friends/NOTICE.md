# Notices

## Code

All code in this skill was written for Sketo. The friends and their accessories (`assets/cast.js`) are drawn in code. `scripts/chrome.mjs` and `scripts/beat.mjs` are byte-identical copies of `skills/_shared`, kept in step by `npm run skills:sync-shared`.

No third-party code is included, and there are no npm dependencies.

Techniques used, with no code copied:

- two-bone inverse kinematics for legs and arms;
- damped springs (semi-implicit Euler at 120 Hz) for overlap and follow-through;
- Karplus–Strong plucked strings (Karplus and Strong, 1983);
- modal synthesis of a free–free bar (glockenspiel partial ratios 1 : 2.756 : 5.404 : 8.933);
- a Schroeder reverberator;
- EBU R128 loudness, measured with FFmpeg's `ebur128` filter;
- WCAG 2 relative luminance and contrast ratio.

## Fonts (SIL Open Font License 1.1)

The fonts in `assets/fonts/` are from the Google Fonts repository (https://github.com/google/fonts). Each licence file sits beside its font.

| File | Font | Designer | Licence file |
|---|---|---|---|
| NanumPenScript-Latin.ttf | Nanum Pen Script, subset to Latin | Sandoll Communication | OFL-NanumPenScript.txt |
| Gaegu-Bold-Latin.ttf | Gaegu Bold, subset to Latin | JIKJI SOFT | OFL-Gaegu.txt |
| ReenieBeanie.ttf | Reenie Beanie | James Grieshaber | OFL-ReenieBeanie.txt |
| LongCang-GB1.ttf | Long Cang, subset to GB2312 level 1 plus ASCII and Chinese punctuation | Chen Xiaomin | OFL-LongCang.txt |

The subsets were made with fontTools `pyftsubset`. They keep each font's name, and the OFL allows subsetting.

## Music

- **Composed loops.** The skill ships no recorded music. Without a song from the user it composes its loops in code at build time (`scripts/music.mjs`).
- **Example music.** The music in every film in `examples/` is Sketo's own recording, a short live-played ukulele piece (`wind`). It is used in the examples with permission. It is not part of the skill and is not shipped with it; the audio file itself is not in this folder. The example runs passed it as "the user's track" (`wind.m4a`).

## Photos in the examples

The example photos stand in for a user's own photos. Most are from Wikimedia Commons: Unsplash uploads marked CC0 1.0, with the licence read from the Commons API on 2026-12-16 and 2026-12-17. The roof is from Pexels, under the Pexels licence, read from its photo page on 2026-12-21. They are not shipped with the skill; each example's page on Sketo credits them.

| Photo | Source | Photographer |
|---|---|---|
| hedge-bench.jpg | https://commons.wikimedia.org/wiki/File:Bench_and_green_hedge_(Unsplash).jpg | Hal Ozart |
| pink-balustrade.jpg | https://commons.wikimedia.org/wiki/File:Sunset_Vibes_(Unsplash).jpg | Shahzin Shajid |
| latte.jpg | https://commons.wikimedia.org/wiki/File:Coffee,_flowers_and_books_(Unsplash).jpg | Juja Han |
| snow-fence.jpg | https://commons.wikimedia.org/wiki/File:Fence_on_snowy_mountain_(Unsplash).jpg | Maragda Farràs |
| snow-bench.jpg | https://commons.wikimedia.org/wiki/File:Bench_in_snow_(Unsplash).jpg | Jonathan Denney |
| tulip-bench.jpg | https://commons.wikimedia.org/wiki/File:White_bench_yellow_tulips_(Unsplash).jpg | Dimitri Tyan |
| sea-horizon.jpg | https://commons.wikimedia.org/wiki/File:View_of_a_horizon_from_a_beach_(Unsplash).jpg | Ramiro Cardozo |
| roof-peak.jpg | https://www.pexels.com/photo/red-roof-tiles-against-clear-blue-sky-29114658/ (Pexels licence) | Jan van der Wolf |

The friends (Stick, Snowy, Rio, Poppy, Bun, Miso, Puddle) are Sketo's own characters. No brands appear.
