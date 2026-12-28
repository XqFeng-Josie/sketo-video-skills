# Notices

## Code

- **Rapier 2D, deterministic build** (`@dimforge/rapier2d-deterministic-compat` 0.21.0, Dimforge, Apache-2.0).
  Vendored unmodified in `scripts/vendor/rapier2d/` (`rapier.mjs`, `LICENSE`, `package.json`, `README.md`
  exactly as published on npm; sha256 of `rapier.mjs` starts `3cdab94005c1c90f`). Licence checked on
  2026-12-16 from the package's own `package.json` (`"license": "Apache-2.0"`) and `LICENSE` file.
  Source: https://github.com/dimforge/rapier · determinism: https://rapier.rs/docs/user_guides/javascript/determinism
  - Scanner note: `rapier.mjs` contains wasm-bindgen's generic loader, which can `fetch()` a `.wasm` URL
    when `init()` is given one. This package is the "compat" build: the WebAssembly is inlined as base64 and
    `init()` with no argument instantiates it from memory, so nothing is fetched at run time. We do not patch
    vendored code; this is a false positive.
- **US English hyphenation patterns** (`assets/hyphen/hyph-en-us.tex`, Gerard D.C. Kuiken, 1990-2005, with
  Knuth and Liang's original patterns; from the hyph-utf8 project, https://github.com/hyphenation/tex-hyphen).
  Bundled unmodified. Licence (in the file): "Copying and distribution of this file, with or without
  modification, are permitted in any medium without royalty provided the copyright notice and this notice are
  preserved." `scripts/hyphen.mjs` (our own Liang implementation) reads it.
- `scripts/chrome.mjs`, `scripts/synth.mjs` and `scripts/beat.mjs`: Sketo shared modules (`skills/_shared`),
  copied by `skills:sync-shared`, not edited here.
- `scripts/doodle.js`: the hand-drawn friend (rig with two-bone IK, the five friends, boil, pressure ribbon,
  the media's grain, props) comes from Sketo's own `stick-figure-friends` skill (called photo-doodle-friend until 2026-12-21) (`assets/doodle.js`, same
  repository and authors). This is text-landscape's own adapted copy, not kept in sync: it exposes the rig to
  the type world (`window.DOODLE`), returns each drawing's limb geometry for the checks, and adds `pose.reach`
  so the arms can hold a word overhead.
- `onsets` and `snapBeats` in `scripts/music.mjs`: adapted from stick-figure-friends' (formerly photo-doodle-friend) `track.mjs` (same
  authors): beats nudged onto the hits of a live-played track.

## Fonts (all SIL Open Font License 1.1; licence texts in `assets/fonts/`)

| Face | File | Licence | Source |
|---|---|---|---|
| EB Garamond (Octavio Pardo, Georg Duffner) | `EBGaramond.woff2`, `EBGaramond-Italic.woff2` | `OFL-EBGaramond.txt` | https://github.com/octaviopardo/EBGaramond12 |
| Newsreader Text (Production Type) | `Newsreader-Text-Regular.ttf`, `-Italic.ttf` | `OFL-Newsreader.txt` | https://github.com/productiontype/Newsreader |
| Work Sans (Wei Huang) | `WorkSans.woff2` (Latin subset) | `OFL-WorkSans.txt` | https://github.com/weiweihuanghuang/Work-Sans |
| Noto Serif SC (Adobe / Google, Source Han Serif) | `song-400/*.woff2` (subset chunks + `manifest.json`) | `OFL-NotoSerifCJK.txt` (Reserved Font Name "Source"; we subset but keep the Noto name, which the RFN does not cover) | https://github.com/notofonts/noto-cjk |

Copies of the same files already ship in `reading-notes-film`, `jieqi-almanac` and `gallery-essay-deck`.

## Content

All example texts and names in the examples and tests are fictional and were written for this skill.

The music in the example films is Sketo's own recording, used with permission and passed to each
run as the user's track. It is muxed into the example films only and is not part of the skill.

## Sound

All of the skill's own sound is synthesised in `scripts/sound.mjs`: the foley (noise, filters, resonances) and
the quiet bed used when no track is given (a plucked, piano-like tone and a low pad, composed in code). No
samples and no bundled music.
