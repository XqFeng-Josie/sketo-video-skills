---
name: repo-history-film
description: Turns a git repository's own history into a finished film in the familiar charts developers read at a glance, printed like an annual report on warm paper - the contribution grid (a square a day or a week, busiest days ringed in red pencil, releases flagged), the star-history curve (exact weekly stars from GitHub, or numbers the user types), every release on its version lane, and a credits roll of the real contributors in the order they arrived. Story templates - an anniversary or 1.0 retrospective (~45 s), a person's or a team's year in review (~30 s), a milestone thank-you ("10k stars"), a farewell or handover, and the life of one folder - as 1920x1080 and 1080x1920 MP4s with posters. Every number on screen comes from git or GitHub with its source; possible duplicate identities are shown to the user before anything renders. Use for "make a video of our repo's history", "project anniversary video", "10 years of <project>", "my year in commits", "GitHub year in review / wrapped for our repo", "thank-you video for 10k stars", "contributors credits video", "release history animation", "commit history visualization video", "goodbye video for a maintainer".
---

# Repo history film

You read the user's repository, show them the facts (and any names that may be one person), and render.
The plates, motion, layout and checks are fixed and tested. Your job is choosing the story, asking about
identities, and writing very few words (the scripts write good defaults).

`$K` below is this skill's folder (`.claude/skills/repo-history-film` or wherever it is installed).

## 1. Check the tools

```bash
node --version     # 22 or newer
git --version
ffmpeg -version    # for the films (macOS: brew install ffmpeg; Windows: winget install ffmpeg)
gh auth status     # only for real star history (optional)
```

Chrome, Chromium or Edge is found automatically (or set `CHROME_PATH`). Exit 2 means a tool is missing.

## 2. Read the history (local, no network)

```bash
node $K/scripts/read-history.mjs <repo> --out facts/history.json
```

- `<repo>` is the root of a git checkout (the current folder is fine: `.`). A **shallow clone is refused**
  (its counts would be wrong): clone with `git clone --filter=blob:none <url>` (fast, full history) or run
  `git fetch --unshallow`.
- Filters for the templates: `--since 2026-01-01 --until 2026-12-31` (a year), `--author "Name"` (one
  person; matches name or email), `--path src/router` (one folder).
- It reads commit dates and author names (`.mailmap` applied), tags, the changelog headings and package
  name. It never opens environment, key or credential files, never writes an email address, and leaves bots and
  coding agents (Codex, Claude, Copilot…) out of the credits (counted in the source line).

**Stars (optional, not in git).** Never guess them. Two sources only:

```bash
node $K/scripts/read-stars.mjs owner/repo --out facts/stars.json                  # GitHub, through the user's gh
node $K/scripts/read-stars.mjs --given "2024-01-10=120,2025-03-01=880,2026-12-01=4100" --out facts/stars.json
```

The first reads GitHub's weekly star history (exact, not sampled). Ask before calling GitHub if the repo is
private. Typed numbers are drawn as points and marked "given by you" on screen. With neither, leave the star
plate out (the spec does it for you).

## 3. Pick the template and make film.json

| user says | template | flags for read-history | film |
|---|---|---|---|
| "anniversary", "10 years of X", "our history", "1.0 retrospective", just "a video of our repo" | `anniversary` (default) | none | ~45 s: title → whole history, a square a week (5+ years) → the last two years day by day → stars → releases → credits → end |
| "my year in commits", "our 2026 wrapped", "year in review" | `year-in-review` | `--since YYYY-01-01 --until YYYY-12-31`, plus `--author "Name"` for one person | ~30 s: title → the year day by day with its record → that year's releases → stars gained that year → who committed that year → end |
| "thank you for 10k stars", "we hit v2.0" | `milestone` | none; stars required | title ("Thank you for 25,000 stars") → stars with the milestones ringed → the grid → a long credits roll → end |
| "goodbye to our maintainer", "handover" | `farewell` | `--author "Name"` | their years as grids → their releases → end with their commit count |
| "the story of our parser / docs" | `feature` | `--path dir` | that folder's grid → releases → its contributors |

For a person's year, also read the team's year without `--author` and pass it as `--team`, so the credits
show the people they worked with.

```bash
node $K/scripts/spec.mjs facts/history.json --stars facts/stars.json --template anniversary \
  --palette moss --name express-anniversary --out film.json
```

It writes `film.json` and prints a **fact sheet**: totals, span, busiest year, stars, the scenes, and
**names that may be the same person**.

## 4. Show the fact sheet; ask about identities

Before rendering, show the user the fact sheet in a few lines. If it lists "Possibly the same person",
**ask** (one message, all pairs), then write the answer into film.json:

- merge: `"aliases": { "sharkdp": "David Peter" }` (the first name becomes the second);
- two different people: `"keepSeparate": [["Stephen", "Stephen Dolan"]]`;
- anyone who asked to be left off: `"exclude": ["Jane Doe"]`.

The render stops (exit 3) while a pair is undecided. If the user says "just make it" without answering,
use `keepSeparate` for every pair and say so in your reply. Never merge on your own guess.

Also ask (only if they matter): moments to annotate on the star curve (`"moments": [{ "date":
"2024-09-08", "text": "Launched on Hacker News" }]`, the user's own words), and whether the credits
should be ordered by most commits (`"credits": { "order": "most-commits" }`; default first-commit order,
grouped by the year each person arrived).

## 5. Words (optional) and the spec

The scripts write good default words. Change them only to the user's voice. Every number you write must be
in the facts (the fact sheet, history.json or stars.json): "6,200 commits" when the repo has 6,186 fails the
check. Prefer words without numbers; the plates set the counts themselves.

```json
{
  "schema": "sketo.repo-history-film/1",
  "name": "jq-anniversary",
  "template": "anniversary",
  "palette": "graphite",
  "formats": ["16:9", "9:16"],
  "history": "facts/jq.json",
  "stars": "facts/jq.stars.json",
  "aliases": {}, "keepSeparate": [], "exclude": [], "moments": [],
  "credits": { "order": "first-commit" },
  "music": null,
  "scenes": [
    { "plate": "title", "seconds": 4.5, "kicker": "Fourteen years of", "name": "jq" },
    { "plate": "gridWeeks", "seconds": 8 },
    { "plate": "grid", "seconds": 7, "years": [2025, 2026], "kicker": "The last two years, day by day" },
    { "plate": "stars", "seconds": 7 },
    { "plate": "releases", "seconds": 6 },
    { "plate": "credits", "seconds": 10 },
    { "plate": "end", "seconds": 4.5, "line": "Thank you to everyone who wrote it." }
  ]
}
```

Per scene (all optional): `kicker` (≤60 characters, the small italic line), `headline` (≤70, replaces the
plate's computed headline), `name` (title, ≤40), `line` (end, ≤90), `colophon` (end, ≤90). `grid` takes
`years` (one or two). `stars` takes `since`/`until` (a range: shows the stars gained), `milestones` (which
round numbers to ring, e.g. `[10000, 25000]`) and `steepest: false`. `credits` takes `history: "team"`
with `"histories": { "team": "facts/team.json" }` at the top level. Paths are relative to film.json.
Seconds per scene 2–40, the film ≤120 s.

**Palettes** (light paper; pick by mood or brand, or let it default to moss):

| palette | cells | mark | feels |
|---|---|---|---|
| `moss` (default) | olive to forest | rust | warm, natural, an almanac |
| `inkblue` | grey-blue to indigo | rust | calm, technical, a printed report |
| `terracotta` | sand to oxblood | teal | warm, personal, a year in review |
| `graphite` | greys to near-black | vermilion | sober, a newspaper graphic |

Custom: `"palette": { "base": "inkblue", "accent": "#7A2E5A" }` (the accent becomes the busiest cell; the
other steps, the star line and the mark are derived; `ground`, `ink`, `mark` optional; the derived mark is a
contrasting hue so rings show on the cells, so set `mark` too if the user wants one colour throughout). On the
command line: `--palette '{"base":"moss","accent":"#8E2C2C"}'`. A `brand.json` next
to film.json (or `--brand`) sets the accent the same way. A palette in GitHub's own greens is refused: the
film must never look like a GitHub screenshot.

**Music:** silent by default. `"music": "song.mp3"` mixes a track the user has the rights to under the
film (faded, -14 LUFS). Never pick or download music yourself.

## 6. Look, then render

```bash
node $K/scripts/render.mjs film.json --stills     # seconds: one finished frame per scene, both sizes
node $K/scripts/render.mjs film.json              # the films: a few minutes per size
```

Open two or three stills (and the 9:16 grid) before the full render. Outputs (next to film.json, or `--out dir`):
`<name>-16x9.mp4`, `<name>-9x16.mp4`, a poster JPG for each, `render.json` (every number on screen with its
source, every check) and `quality-report.md` (contrast measured on the film's own frames, safe areas, holds).

## 7. When a check fails (exit 3)

| message starts with | what to do |
|---|---|
| `identities:` | Ask the user (section 4) and add `aliases` / `keepSeparate`. |
| `facts:` | A number in your words is not in the facts. Use the fact sheet's number or drop it. |
| `stars:` | A star scene without stars: run read-stars.mjs or remove the scene. |
| `look-alike:` | A custom accent too close to GitHub's greens: pick a palette or another accent. |
| `secrets:` | Something that looks like a token is in your words or a name: remove it. |
| `fit:` / `collision:` / `type size:` / `safe area:` | Shorten the kicker or headline (or drop it to use the default). |
| `contrast:` | A custom `ink`/`muted` too faint: remove it or pick a darker one. |

Exit 1 lists every problem with film.json; exit 2 names the missing tool.

If a layout check fails on text the plates draw themselves (not your words), don't edit the skill's scripts:
render what passes (another `years` choice, a longer or shorter scene, or leave that scene out), and tell the
user exactly which check failed on which plate so it can be reported.

## 8. Tell the user

The file paths, the length of each film, the palette, the names you merged or kept apart (and that it was
their call), where the stars came from, and one line on what the film shows. Offer one change ("a different
palette, the credits by most commits, or a moment on the star curve?").

## Rules

- Every number comes from the repository (git), GitHub's star API, or the user, and says so on screen.
  Nothing is estimated, rounded up or invented. Stars are never guessed.
- The credits show real names from `git log` only. Never add, rename or reorder people except as the user
  asks (`aliases`, `exclude`, `credits.order`).
- Never edit `history.json` or `stars.json`, or make trimmed copies of them: the film's numbers stay as read.
- No GitHub logo, Octocat or UI imitation; "GitHub" appears only in a star source line.
- Default English. Weeks start on Monday.
