---
name: campaign-placard-deck
description: Builds a slide deck that looks like a campaign placard. One loud flat field colour and cream paper, huge capitals in the widest, heaviest Archivo, a lower-case brush-script aside as the human voice, DM Mono labels and thick 6 px rules, with one hard, flat offset under hero headlines like a two-colour screen print slightly out of register. Its signature slide stacks a few huge words beside the practical details over a ribbon carrying the campaign line. The output is one self-contained HTML file, plus a vector PDF, a PNG of every slide and a contact sheet. Use it for ballot measures, election and volunteer briefings, fundraising appeals, union, tenants' and member meetings, and community launches, e.g. "a deck for our volunteer briefing", "a campaign deck for the levy", "our winter appeal as a deck", "slides for the members' meeting before the ballot".
---

# Campaign placard deck

A campaign placard, printed in two flat inks. Field slides (the cover, big numbers, pictures, the closing) are one loud colour; the rest are cream paper with field-coloured panels and 6 px rules. Mustard is the default, with dark type on the mustard field and a tomato-red misregistration; there are four more palettes.

Headlines are huge capitals in Archivo at its widest and heaviest. Hero headlines (the cover, the section numeral, big numbers, stats, the placard, the closing) carry **one** hard, flat offset in a second ink, nudged down and right. It is never a stack, never blurred, and only printed in an ink that keeps the headline readable; otherwise the headline prints flat. The slide's `kicker` is set as a hand-lettered brush aside, always lower case and slightly tilted ("seven days a week"). Labels, running feet and the ribbon are DM Mono capitals.

The output is:
- one `deck.html`, with fonts embedded, working offline, with a presenter view;
- `deck.pdf`;
- `slides/slide-NN.png`;
- `contact-sheet.jpg`;
- `cover.png`.

Every build is checked, and the build fails with the slide named for any of these:
- text that runs out of its panel or card;
- text over other text, or over the brush aside;
- low contrast (the headline is measured against its offset too);
- type that is too small;
- a broken PDF or runtime.

Your job is the story and the words. The look is fixed: pick the right layout for each slide and keep the text short. It is loud on purpose; for a quiet business deck use another style.

## 1. Check the tools

`node --version` must be 22 or newer. If it isn't, ask the user to install the LTS from https://nodejs.org.

Export and checks need Google Chrome, Chromium or Edge. The build finds it automatically, or you can set `CHROME_PATH`. No accounts or keys are needed.

## 2. Gather the material

Ask in one message for anything missing:
- what the deck is for and who will see it;
- the notes, leaflet or old deck;
- the real numbers and dates for any chart, stat, big number or timeline;
- whether it will be presented (`speaker`) or sent to be read (`reading`);
- a footer line (the campaign or organisation name works well) and a palette, if they care.

Never invent numbers, dates, quotes, names or results. If a slide needs a figure the user didn't give, ask for it or drop the slide. When a date has a weekday, check the weekday against the year.

## 3. Pick a story template

The three templates are in `templates/`:
- **Ballot campaign** (`ballot-campaign.json`; a measure, election or petition, for volunteers): title, agenda, statement (the doorstep line), columns (the platform), section, bignumber (the cost in everyday terms), bars (where each dollar goes), comparison (today against a yes vote), timeline (to polling day), `placard`, closing.
- **Fundraising appeal** (`fundraising-appeal.json`; usually `reading`, sent to donors): title, bignumber (the need), line (the need over the year), section, stats (one week of the work), process (from a gift to a family), bullets (what changed), quote, team, `placard` (how to give), closing.
- **Member meeting** (`member-meeting.json`; a union, tenants' or members' association): title, agenda, bignumber (the finding), bars (where it is worst), statement (the demand), columns (the demands), comparison (their offer against our ask), timeline (how we got here), process (how the vote works), quote, `placard`, closing.

One idea per slide. Headlines are claims ("Sunday is the one day every branch is shut"), not labels ("Opening hours"). Keep headlines short: the capitals are wide, so four to eight words set biggest. A kicker reads best as a spoken aside of two to five words.

## 4. Write deck.json

The default location is `./deck/deck.json`. Common fields:
- `kicker`: ≤ 6 words, on title, section, statement, bignumber and `placard`. Set as the brush aside.
- `footnote`: ≤ 20 words. A quiet line above the foot (a source, a definition).
- `notes`: speaker notes, any length.
- `steps: true`: reveals items one by one on bullets, columns, stats, process and timeline.
- `body`: reading density only, ≤ 60 words. A paragraph beside the headline or above the footnote.

| layout | fields | limits (speaker / reading) |
|---|---|---|
| `title` | `title`, `kicker`?, `subtitle`? | title ≤ 12 words, subtitle ≤ 24; the field with an inset frame, the footer in a pill, the headline with its offset and the brush aside beside its last line |
| `agenda` | `items` | ≤ 6 items, ≤ 8 words each; a field panel counting the items, numbered rows between rules |
| `section` | `title`, `number`?, `kicker`? | title ≤ 8 words; the part numeral huge on a field panel with the brush aside, the title on paper |
| `statement` | `text`, `kicker`? | ≤ 25 / 45 words, in the capitals under an ink bar |
| `bullets` | `title`, `items` | ≤ 6 items, ≤ 14 / 24 words; rows between rules with drawn stars |
| `columns` | `title`, `items: [{ title, body }]` | ≤ 4 items, title ≤ 6 words, body ≤ 30 / 50; the platform: numbered planks between 6 px rules |
| `bignumber` | `number`, `label`, `kicker`? | number ≤ 8 characters, label ≤ 12 words; the number across the field with its offset |
| `stats` | `title`?, `items: [{ value, label }]` | ≤ 4 items, value ≤ 8 characters, label ≤ 10 words; values with their offset on a field band |
| `bars` | `title`, `data: [{ label, value, highlight? }]`, `unit`? | 2–8 points, labels ≤ 16 characters; the headline on a field panel, bars on rails, `highlight` in the field colour |
| `line` | `title`, `data`, `unit`? | 2–12 points, labels ≤ 16 characters |
| `timeline` | `title`, `items: [{ when, what }]` | 2–6 items, `what` ≤ 12 words; stops on a field-coloured road |
| `process` | `title`, `items: [{ title, body }]` | ≤ 4 steps, body ≤ 25 / 40; numbered field panels joined by arrows |
| `comparison` | `title`, `left` and `right`: `{ title, items }` | ≤ 5 items a side, ≤ 12 words each; the title in an ink bar across the top, paper against the field with an "or" between; items written `"Label: value"` (a value of up to three words) are set as label and big value |
| `quote` | `text`, `who`? | ≤ 40 / 70 words, the speaker's exact words; the name in brush lettering, the role under it |
| `image` | `src` (file next to deck.json), `caption`?, `alt`? | caption ≤ 20 words; the picture in a cream border on the field, the caption beside it |
| `team` | `title`?, `items: [{ name, role, photo? }]` | ≤ 6 people; round campaign buttons with initials when there's no photo |
| `closing` | `title`, `subtitle`?, `contact`? | title ≤ 10 words, contact ≤ 60 characters, in a pill |

**`placard`**, the signature: a few huge words stacked one a line (when there are four or fewer; five or six wrap), with the offset; the brush aside and one or two practical points beside them; and the ribbon in the field colour along the foot.

| field | what | limit (speaker / reading) |
|---|---|---|
| `text` | the placard words | ≤ 6 words; `"Seven days. One vote."` reads best |
| `kicker` | the brush aside | ≤ 6 words |
| `points` | practical details: when, where, how | 0–2 points, each ≤ 16 / 24 words |
| `ribbon` | the campaign line repeated along the ribbon between stars | ≤ 8 words and 48 characters; without it the deck `footer` is used, and with neither there is no ribbon |

Over a limit, the build stops with exit 1 and names the slide (`slide 12: placard: at most 2 points, got 3`). In other Sketo deck styles `placard` falls back to `statement` (its `text` and `kicker`), so the same deck.json still builds there.

```json
{
  "title": "Keep the libraries open: Measure 4 volunteer briefing",
  "lang": "en",
  "footer": "Westbrook Library Levy",
  "style": { "palette": "mustard", "fonts": "placard", "density": "speaker" },
  "slides": [
    { "layout": "title", "kicker": "seven days a week", "title": "Keep the libraries open", "subtitle": "Why the levy is on the ballot, what it pays for, and how we win it street by street." },
    { "layout": "bignumber", "kicker": "less than a bus fare", "number": "$1.40", "label": "a month for the typical Westbrook household, on the property tax bill." },
    { "layout": "comparison", "title": "If Measure 4 passes", "left": { "title": "Today", "items": ["Days open: Five", "Doors close: 6 pm"] }, "right": { "title": "Yes on 4", "items": ["Days open: Seven", "Doors close: 8 pm"] } },
    { "layout": "placard", "kicker": "bring a neighbour", "text": "Seven days. One vote.", "points": ["Polls open 7 am to 8 pm on 2 November.", "Not registered? Any branch desk signs you up until 18 October."], "ribbon": "Yes on 4 · Keep the libraries open" },
    { "layout": "closing", "title": "Yes on 4", "contact": "westbrooklibraries.example/volunteer" }
  ]
}
```

- `*phrase*` in a headline is printed in a second ink (or underlined when no second ink reads); in body text it is the plain text. `**bold**` is bold in body text.

**Palettes** (`style.palette`), muted first:
- `mustard` (the default): dark type on a mustard field, a tomato-red offset; on paper, dark headlines with a mustard offset;
- `brick`: ochre type on a brick-red field;
- `pine`: ochre type on a deep pine field;
- `slate`: vermilion type on a slate field;
- `cobalt` (loud): amber type on electric cobalt with a red offset; for rallies and launches.

A top-level `"accent": "#hex"` changes the placard field. The type on it, the offset and the brush aside are worked out again and checked; if no offset ink reads, the headlines print flat.

**Fonts** (`style.fonts`):
- `placard` (the default): Archivo at its widest and heaviest for headlines, Archivo for text, DM Mono for labels;
- `soapbox`: Caprasimo, a heavy soft serif, for headlines; warmer, for fundraisers, fetes and community events.

The brush asides are always Caveat Brush.

**Brand**: a `brand.json` (`--brand path`, or `"brand": "brand.json"` in deck.json) gives the paper (its background), the type (its ink) and the placard field (its accent). Brand fonts with a file replace the headline and text faces; a brand face is measured in Chrome so it fits. The brush and mono stay. An explicit palette wins over the brand.

Type is sized to the content: short text is set large, and long text steps down to a floor: 32 px for single-column text and for labels that are content (card titles, dates, values, names), 26 px for the bodies of columns, process, comparison and timeline items, 24 px for team roles (24 px in reading density). You don't pick sizes; you keep the text within the limits.

## 5. Build

```bash
node <this skill's folder>/scripts/build.mjs ./deck/deck.json ./deck
```

Options:
- `--palette name`
- `--fonts name`
- `--brand none|path|name`: `none` turns a project brand off; a name is one saved in your brand library.
- `--no-export`: deck.html only.

Exit codes:
- `0`: everything written and checked.
- `1`: a deck.json problem. The problems are listed; fix them and rerun.
- `2`: no Chrome. deck.html is written; ask the user to install Chrome for the PDF and images.
- `3`: a check failed. `quality-report.md` names the slide. It is usually text too long for its panel or row; shorten it and rerun. Don't stop at 3.

## 6. Check your own work

Open `contact-sheet.jpg`, then any slide in `slides/` that looks crowded at full size. Fix and rebuild if:
- a headline is so long that it sets small: cut it to the claim;
- a kicker repeats the headline instead of answering it;
- two slides make the same point, or two placards say the same thing;
- a date's weekday is wrong for its year, or a number isn't one the user gave you.

Then tell the user where the files are and list the slides, one line each. Explain how to present:
- open `deck.html` and use the arrow keys to move;
- P for the presenter view (notes and timer), O for the overview, F for full screen;
- send `deck.pdf` to people who only read.
