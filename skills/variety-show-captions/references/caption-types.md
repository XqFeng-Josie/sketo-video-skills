# Caption types: every option and its default

Common to all captions:

| Key | Default | Meaning |
|---|---|---|
| `type` | — | one of the types below |
| `at` | — | source second it appears (from the contact sheet); or `t` for output seconds |
| `delay` | 0 | output seconds added after `at` (e.g. 0.1 after a freeze starts) |
| `dur` | read time + 0.3 s (min 1.2 s; bursts 1.0 s) | seconds on screen |
| `x`, `y` | auto | centre of the caption as fractions of the output frame (whisper and pin: left edge; bug: left edge) |
| `size` | per type, see below | px at a 1080 px short side; auto-sized captions shrink to fit the safe frame |
| `font` | pack default | `bold` 抖音美好体 · `round` 站酷快乐体 · `impact` 站酷庆科黄油体 · `slant` 得意黑 · `brush` 马善政 · `latin` Archivo 900 |
| `rot` | per type | tilt in radians (−0.1 … 0.1 looks hand-placed) |
| `sfx` | true | `false` mutes its sound |
| `rim` | paper | `"ink"` swaps to a dark outer rim (fixes a `contrast` failure over bright footage) |
| `v` | — | `{x, y, size}` used instead in the 9:16 band version of a landscape video |
| `band` | — | `"top"` / `"bottom"`: in the 9:16 band version, put it in the empty band above/below the picture |

Fill keys take palette slots: `a` (main), `b` (second), `c` (third), `paper`, `ink`.

| Type | Size | Keys (default) |
|---|---|---|
| `pop` | 150 | `text`; `fill` (a), `fill2` (none: hard two-tone split, lower part), `split` (0.1), `sparkles` (false), `gloss` (true), `depth` (0.09 of size), `track` |
| `whisper` | 72 (90 in English) | `text`; `kicker` (none, e.g. "（小声）"), `kickerFill` (c), `cps` (14 chars/s typing) |
| `marks` | 160 | `text` ("?") or per-mark `c`; `marks`: list of `{dx, dy, s, r, fill, c}` offsets from x/y as fractions of the frame's short side (default three marks in an arc, ±0.2); `gap` (0.22 s between pops) |
| `vertical` | 88 | `text`; `fill` (paper), `rimFill` (b) |
| `badge` | 86 | `text`; `fill` (c), `icon` (b) |
| `burst` | 170 | `text`; `fill` (a), `textFill` (paper), `textFill2`, `points` (13), `radius` (1) |
| `ticket` | 140 | `text`; `stub` ("No.01"), `fill` (c), `textFill` (b), `textFill2` |
| `stamp` | 100 | `text` (2–4 chars); `ring` (outer text, Latin), `fill` (b), `rot` (−0.25) |
| `nametag` | 120 | `text`; `kicker` ("本期嘉宾"), `kickerFill` (b), `sub` ("XX担当"), `subFill` (c), `fill` (a) |
| `callout` | 66 | `text`, `ax`, `ay` (point, fractions of the source frame); `fill` (paper), `textFill` (ink) |
| `stars` | 76 | `score` (integer, from the user), `of` (5), `label`; `fill` (a) |
| `pin` | 92 | `text`; `sub` (e.g. "DAY 03"), `fill` (b) |
| `sticker` | 130 | `kind`: `battery` (`value` 0–1 level, `charging`), `meter` (`value` 0–1 needle), `heart`, `sweat`, `anger`, `bulb`, `check`, `cross`, `arrow` (`angle` radians); `label` (text under it) |
| `subtitle` | 60 | `text` |
| `bug` | 52 | set with the top-level `"bug": {"text", "ep"}`; stays on the whole video |
| `sparkle` | — | `x`, `y`, `rx`, `ry` (fractions), `seed` |
| `focus` | — | 集中线: `x`, `y` centre, `inner` (0.7), `alpha` (0.8) |

## Edit pieces

| Piece | Keys |
|---|---|
| play | `from`, `to` (source s); `speed` 0.25–4 (default 1; below 1 is slow motion, its sound is slowed and quieter) |
| freeze | `freeze` (source s), `hold` (0.2–4 s), `style` (`panel` default: rays + tilted comic panel; `plain`), `sharpen` (true: use the sharpest frame within ±0.2 s) |
| rewind | `rewind`: [from, to] (≤ 4 s), `speed` 1–4 (2): plays backwards, desaturated, with a 倒带 / REWIND tag and tape sound |

## Camera

| Move | Keys |
|---|---|
| `punch` | `at`, `dur` (0.3), `scale` (1.3), `focus` [x, y] |
| `push` | `at`, `dur` (seconds), `from` (1), `to` (1.12), `focus` |
| `shake` | `at`, `dur` (0.4), `amp` (24 px); moves the whole frame including captions; not in the `unboxing` pack |

## Top level

`video`, `people` (required); `pack` (pets), `lang` (zh), `palette` (cream-soda), `formats` (["source"]), `focus` ([0.5, 0.5], where the cover crop centres), `bandY` (0.5, band position in a 9:16 of a landscape video), `bandSticker` (the pack's corner sticker in the empty bottom band of that version, or a sticker kind, or `false`), `source` (the user's own words, for the numbers check), `bug`, `edit`, `camera`, `avoid`, `music` ({file, gain 0.5, start 0}), `snapToBeats` (shop pack does it by default with music), `subtitles` (SRT/VTT), `footageAudio` (true), `footageGain` (1), `sfxGain` (1), `fps` (30; 60 doubles render time), `crf` (23), `allowLowRes` (false), `name`, `out` ("out").
