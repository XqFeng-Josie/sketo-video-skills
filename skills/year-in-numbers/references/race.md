# race.json: every option

Paths are relative to race.json. Only `data`, `columns.date`, `title` and `source` are required.

## Data

| Field | Default | Meaning |
|---|---|---|
| `data` | (required) | The CSV (comma or tab separated, quoted cells fine). |
| `columns.date` | (required) | The date column. Accepted: `2024`, `2024-Q3`, `Q3 2024`, `2024-03`, `2024/3`, `Mar 2024`, `March 2024`, `2024-03-15`, `2024/3/15`, `2024.3.15`, ISO date-times. One kind per file unless `period` groups them. |
| `columns.name`, `columns.value` | (none: wide) | Long format: the name column and the number column. Leave both out for wide format, where every other column is one entity. |
| `columns.group` | none | A column with each entity's group (continent, category); needed for `colorBy: "group"`. An entity keeps one group. |
| `columns.include` | all | Wide format only: the columns to race. |
| `period` | the dates' own kind | `year`, `quarter`, `month` or `day`: group finer dates into periods. |
| `combine` | none (duplicates are an error) | `sum`, `mean`, `max` or `last`: how several rows for one name in one period become one value. |
| `cumulative` | false | Running totals per entity. |
| `missing` | `gap` | `gap`: an entity is absent before its first and after its last value, and empty cells between two known values are drawn on a straight line. `zero`: empty cells count as 0. |
| `decimal` | `.` | `,` for files written `1.234,5`. |
| `dateOrder` | none | `mdy` or `dmy` for `3/15/2024`-style dates. |

Numbers may carry grouping, `$ € £ ¥ ₹`, `%` and `(40)` for negatives; blank, `NA`, `n/a`, `-` are empty. A race draws bars from zero, so values must be 0 or more. Missing periods in a yearly, quarterly or monthly series are added and drawn on a straight line (the script says which). Every problem is listed with its CSV row (exit 1).

## What is drawn

| Field | Default | Meaning |
|---|---|---|
| `chart` | `bars` | `bars`: a bar chart race. `line`: a line race of a fixed set of lines (the `top` largest at their peak), labels at the line ends pushed apart so they never overlap, a fixed zero-based scale. |
| `title`, `subtitle` | | Title (≤ 70 characters) in the palette's display face; one subtitle line (units, what is counted). |
| `source` | (required) | Shown as "Source: …". Use where the data comes from, or the file name, or "Fictional data". |
| `name` | none | A handle or brand name, top right. |
| `top` | 10 (16:9) and 8 (9:16) for bars, 6 for lines | Bars shown (2-15), or lines (2-8). A number sets both formats; `{ "16:9": 12, "9:16": 8 }` sets each. More than 8 bars on 9:16 makes the labels too small for a phone (exit 3). |
| `others` | false | Bars only: an "Others (n)" bar under the list with every other entity added up. |
| `scale` | `dynamic` for bars, `fixed` for lines | `dynamic`: the longest bar fills the width and gridlines fade as the scale grows. `fixed`: one scale for the whole film (shows growth). Always from zero. |
| `labels` | | Display names: `{ "Congo, Dem. Rep.": "DR Congo" }`. |
| `value` | | `prefix` ("$"), `suffix` (" t", " km"), `decimals` (0-3; default: as in the file), `compact` (true: 1.2M / 3.4K), `currency` (a code like "EUR": the locale writes the symbol). |
| `locale` | `en-US` (`zh-CN` with `lang: "zh"`) | Number grouping and month names: `en-GB`, `de-DE`, `fr-FR`, … |
| `lang` | `en` | `zh` for Chinese text (bundled Noto SC). |
| `notes` | [] | `[{ "date": "2024-03", "text": "…", "pause": 1.5, "seconds": 4 }]`: a caption from that date, on screen at least its reading time (about 4 words a second plus 1.2 s); `pause` holds the race at that date. |
| `poster` | `end` | The poster frame: `end`, or a period label as shown ("2008", "Mar 2024"). |

## Look

| Field | Default | Meaning |
|---|---|---|
| `palette` | `paper` | `paper` (warm newsprint, Newsreader numerals), `mixtape` (cassette cream, condensed Archivo), `duo` (forest on blush, two inks: tints of green), `ink` (dark, champagne), or `custom` with `colors: { ground, ink, accent }`. |
| `type` | the palette's | `editorial`, `elegant`, `grotesk`, `poster`. |
| `series` | the palette's | Your own list of bar/line colours. |
| `entityColors` | | One colour per name: `{ "North": "#2f5f57" }`. |
| `colorBy` | `entity` | `group`: one colour per `columns.group` value, with a legend. |

Colours: each entity keeps one colour for the whole film. Any two entities on screen in the same frame differ by ΔE ≥ 6 (OKLab, normal vision): a colour repeats only between entities never shown together. Bars that ever sit next to each other also differ by ΔE ≥ 6 under protanopia, deuteranopia and tritanopia simulation. When the palette's colours run out, lighter and darker tints of them are used. Lines: every pair must differ, and take the most separated colours. The two-ink `duo` palette alternates forest and blush ink in clear lightness steps and draws at most 4 lines (the script warns and keeps the 4 largest). With `colorBy: "group"`, entities in one group share its colour on purpose.

## Timing and files

| Field | Default | Meaning |
|---|---|---|
| `duration` | about 28 s | Total seconds; the step per period follows. |
| `secondsPerStep` | 24 s ÷ steps (0.15-2 s) | Seconds from one period to the next (instead of `duration`). |
| `intro` / `outro` | 1.2 / 3 | Seconds before the race (bars grow in) and on the last period. |
| `formats` | `["16:9", "9:16"]` | Either or both. `--format=16:9` on the command line renders one. |
| `music` | none | The user's own audio file, trimmed to the film with fades. |

A rank swap glides over about 0.25-0.6 s (shorter when the steps are short); values move on a straight line between periods; the counter shows the last period reached; a progress rule under it runs from the first to the last period.

## Checks (exit 3)

- Every sampled frame (three or more per step, every hold, the last frame): bar lengths, value labels, positions and the counter are compared with values worked out from the CSV separately (straight-line interpolation and a plain sort), and a pixel at the end of each settled bar must be the bar's colour. The last frame equals the last row exactly. For lines: each line end's height and position.
- Text boxes don't overlap each other or leave the safe area (two rows passing mid-swap are allowed to cross; the lower one's labels fade while they pass).
- No empty horizontal band taller than 10% of the frame between the title, counter, chart, note band and source line.
- Names, values, the counter and notes are at least 11 pt on a phone showing the video full width (390 pt wide for 9:16, 844 pt for 16:9); axis labels, source and legend at least 9 pt.
- Colours: no two entities on screen together in (nearly) the same colour; neighbouring bars (or any two lines, or groups) differ for colour-blind viewers.
- Each note stays on screen for its reading time.
- After encoding: H.264, exact size, length within one frame.
