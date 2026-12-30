# Sketo video and PPT skills

**English** | [简体中文](README.zh-CN.md)

Free skills for Claude Code, Codex and Cursor. You write a sentence or two, and get something finished:

- **[18 video skills](#the-videos)**: stickman animation, explainer videos, motion graphics, app promos, photo slideshows and captions. You get an MP4 with sound.
- **[19 PPT skills](#the-slides)**: designed slides for pitch decks, talks, lectures, workshops and reports. You get a deck that opens in any browser, and a PDF.

<a href="https://sketo.tech/skills?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/d5632546c813de56d9a8d370879a1fdd-hero.webp" width="100%" alt="Clips from six films: newspapers changing around one phrase, a heart being embroidered, a mountain rising out of a paper map, a snowman-like figure dancing on a fence, Hiroshige prints, and a star curve climbing"></a>

## Quick start

Paste this to your agent:

```text
Install the newspaper-match-cut skill from https://github.com/XqFeng-Josie/sketo-video-skills
and make a newspaper match cut on "it works on my machine".
```

```text
Install the swiss-grid-pitch-deck skill from https://github.com/XqFeng-Josie/sketo-video-skills
and turn notes.md into a ten-slide pitch deck.
```

Or install from a terminal, and pick the skills you want:

```sh
npx skills add XqFeng-Josie/sketo-video-skills
```

<details>
<summary>One skill without questions, or all of them as a Claude Code plugin</summary>

```sh
npx skills add XqFeng-Josie/sketo-video-skills --skill raised-map-film --agent claude-code -y
```

```text
/plugin marketplace add XqFeng-Josie/sketo-video-skills
/plugin install video-skills@sketo
/plugin install ppt-skills@sketo
```

</details>

## The videos

Click a picture for the full films, with sound and the exact prompts that made them.

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://sketo.tech/skills/embroidery-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/7bebe176f52017040dcaadff484a69fe-embroidery-film.webp" width="100%" alt="Twelve small pictures, one for each month, are stitched on green cloth, then the words What a year"></a><br>
      <b><a href="skills/embroidery-film">embroidery-film</a></b><br>
      A greeting, a name or a logo, sewn one stitch at a time.
    </td>
    <td width="50%" valign="top">
      <a href="https://sketo.tech/skills/raised-map-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/2487a9a28b9f8b2b9ba23cf05ebce698-raised-map-film.webp" width="100%" alt="Mount Hood rises out of a paper map, ski runs are drawn on it, and six named pins drop in"></a><br>
      <b><a href="skills/raised-map-film">raised-map-film</a></b><br>
      A paper map rises into real mountains and tells your trip.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/fly-through-edit?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/25e3f814d7fbeb5b19bc430af2acbb55-fly-through-edit.webp" width="100%" alt="The camera flies through the round opening of the Pantheon into The Starry Night, and through a star to the Girl with a Pearl Earring"></a><br>
      <b><a href="skills/fly-through-edit">fly-through-edit</a></b><br>
      Your photos and clips in one flight, each one inside the last.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/newspaper-match-cut?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/2297ca3c18d44b3de76b66e3ee30fd8e-newspaper-match-cut.webp" width="100%" alt="The words I'll start on Monday stay in place under yellow marker while the newspapers around them change"></a><br>
      <b><a href="skills/newspaper-match-cut">newspaper-match-cut</a></b><br>
      Your phrase holds still. The newspapers around it don't.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/stick-figure-friends?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/b6c73de77ecf36bdb291719a3dfe5cd7-stick-figure-friends.webp" width="100%" alt="White stick figures dance on a roof, bump into each other on a wall and fish by the sea, drawn into real photos"></a><br>
      <b><a href="skills/stick-figure-friends">stick-figure-friends</a></b><br>
      A little stick figure moves into your photos and dances to your song.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/size-comparison-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/1932b777680e67a53ca308741ddeca95-size-comparison-film.webp" width="100%" alt="Seven rockets stand side by side at true scale, from Electron at 18 meters to Starship at 124"></a><br>
      <b><a href="skills/size-comparison-film">size-comparison-film</a></b><br>
      How big things really are, side by side at true scale.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/showreel-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/cc39baecb5b43882a206886a7d0b477d-showreel-film.webp" width="100%" alt="Details of Hiroshige prints follow each other, joined by one round shape, and end on the name Hiroshige"></a><br>
      <b><a href="skills/showreel-film">showreel-film</a></b><br>
      A folder of finished work becomes a reel, cut on the beat.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/stick-figure-app-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/fec220dc6a7fa85150ed9778b4faae58-stick-figure-app-film.webp" width="100%" alt="A stick figure in a red hat is chased across a web page by hand-shaped cursors and rides one of its cards"></a><br>
      <b><a href="skills/stick-figure-app-film">stick-figure-app-film</a></b><br>
      A little stick figure gets loose in your own app or web page.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/repo-history-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/b182c829756ea82011954ffe5fd64dfc-repo-history-film.webp" width="100%" alt="The words 25,000 stars, then the star curve of hyperfine climbing, then its commits as blue squares"></a><br>
      <b><a href="skills/repo-history-film">repo-history-film</a></b><br>
      Your repo's commits, stars and people, for an anniversary or a year in review.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/reading-notes-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/1877848b9df20e19b5932f422826ee37-reading-notes-film.webp" width="100%" alt="A page of Walden, one passage underlined and the word deliberately circled in pencil, with a note in the margin"></a><br>
      <b><a href="skills/reading-notes-film">reading-notes-film</a></b><br>
      Your book highlights, marked by hand on the page.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/what-changed-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/10b620132665406f28fbee21615ceaa8-what-changed-film.webp" width="100%" alt="A password with a pound sign is refused, then accepted; a file that took 98 seconds takes 1.7"></a><br>
      <b><a href="skills/what-changed-film">what-changed-film</a></b><br>
      One code change, explained for people who don't read code.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/beat-cut-photo-montage?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/9ac8611f042cd797692031e9cdb30911-beat-cut-photo-montage.webp" width="100%" alt="Photos of Lisbon show inside the words 48 hours in Lisbon, then cut to the beat with short phrases"></a><br>
      <b><a href="skills/beat-cut-photo-montage">beat-cut-photo-montage</a></b><br>
      Your trip or event photos, cut to the beat, with a few words.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/one-take-app-teaser?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/682ed72069b41c12284a28376ed60e28-one-take-app-teaser.webp" width="100%" alt="The camera moves through the screens of a weaving app without a cut"></a><br>
      <b><a href="skills/one-take-app-teaser">one-take-app-teaser</a></b><br>
      Your app's screens as one unbroken camera move.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/year-in-numbers?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/a0fbdcca1f0e3c6ace258c83617c01f4-year-in-numbers.webp" width="100%" alt="Three films side by side: a newsletter's year, a year of running, and a race between countries by population"></a><br>
      <b><a href="skills/year-in-numbers">year-in-numbers</a></b><br>
      Your year of runs, books or readers, with real charts.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/text-landscape?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/83b507423c2593c42bb9c6de04f0f711-text-landscape.webp" width="100%" alt="A small drawn rabbit walks across a page of text and stands on the words Step over"></a><br>
      <b><a href="skills/text-landscape">text-landscape</a></b><br>
      Your words become a little world, and someone lives in it.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/photo-glide-edit?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/0b0afc905e63944a1fee0789fd34e192-photo-glide-edit.webp" width="100%" alt="Hiking photos glide past in golden light and end on the line Up where the air is thin"></a><br>
      <b><a href="skills/photo-glide-edit">photo-glide-edit</a></b><br>
      Your photos glide past to your song, in golden light.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/variety-show-captions?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/1e5e7c2bef904562857e419d2ded5394-variety-show-captions.webp" width="100%" alt="A cook tosses a flaming wok while captions such as Fire incoming bounce in"></a><br>
      <b><a href="skills/variety-show-captions">variety-show-captions</a></b><br>
      Bouncy variety-show captions on your own clip.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/flip-board-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/84ea23ff83ede529f4cdba3c1ea0fd91-flip-board-film.webp" width="100%" alt="A departure board for trains in Portugal flips from on time to boarding"></a><br>
      <b><a href="skills/flip-board-film">flip-board-film</a></b><br>
      Your schedule or message on a clattering departure board.
    </td>
  </tr>
</table>

## The slides

Click a picture for whole decks and the exact prompts that made them.

<table>
  <tr>
    <td width="33%" valign="top">
      <a href="https://sketo.tech/skills/bold-block-grid-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/7327d0a009617375c6fa113e4da9957a-bold-block-grid-deck.webp" width="100%" alt="Orange, black and white blocks with the words Get paid the minute the client pays, then big numbers in a grid"></a><br>
      <b><a href="skills/bold-block-grid-deck">bold-block-grid-deck</a></b><br>
      Poster-like slides on a hard-edged block grid.
    </td>
    <td width="33%" valign="top">
      <a href="https://sketo.tech/skills/campaign-placard-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/466395b8083513b8148b50fb9127ec83-campaign-placard-deck.webp" width="100%" alt="Heavy capitals on mustard yellow say Keep the libraries open, with seven days a week written by hand"></a><br>
      <b><a href="skills/campaign-placard-deck">campaign-placard-deck</a></b><br>
      Loud placard slides with a hand-lettered aside.
    </td>
    <td width="33%" valign="top">
      <a href="https://sketo.tech/skills/studio-blocks-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/8e7d35b99211b6d6a1d2e74de948d7d6-studio-blocks-deck.webp" width="100%" alt="Overlapping colour blocks behind the words A library you can spot from across the street"></a><br>
      <b><a href="skills/studio-blocks-deck">studio-blocks-deck</a></b><br>
      Studio-style slides from big overlapping colour blocks.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/daisy-classroom-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/f4a03b8895de096f19c24e292a6fec9c-daisy-classroom-deck.webp" width="100%" alt="Welcome to beginners' pottery beside drawn daisies, then a day plan"></a><br>
      <b><a href="skills/daisy-classroom-deck">daisy-classroom-deck</a></b><br>
      Friendly class and workshop slides with drawn daisies.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/cut-and-tape-zine-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/0b0e0e4713522fdb0f1c50e8ea5ce957-cut-and-tape-zine-deck.webp" width="100%" alt="Cut-out letters and taped paper cards on newsprint"></a><br>
      <b><a href="skills/cut-and-tape-zine-deck">cut-and-tape-zine-deck</a></b><br>
      Zine slides cut, pasted and taped onto newsprint.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/organic-shapes-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/55eff174bd9ca07d674a58ad8c4dff98-organic-shapes-deck.webp" width="100%" alt="Soft orange and yellow shapes with the words Our second year in the ground"></a><br>
      <b><a href="skills/organic-shapes-deck">organic-shapes-deck</a></b><br>
      Warm slides of blobs, pebbles and sprouts on soft paper.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/sticker-frame-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/f41998219831f9b36139802f55aa81da-sticker-frame-deck.webp" width="100%" alt="A cream card in a thick green frame with star, heart and smile stickers"></a><br>
      <b><a href="skills/sticker-frame-deck">sticker-frame-deck</a></b><br>
      Friendly slides in thick frames with stickers on top.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/swiss-grid-pitch-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/595ca7949f9cf4acc985d562901c95fb-swiss-grid-pitch-deck.webp" width="100%" alt="Black type on white, then a large red 21%"></a><br>
      <b><a href="skills/swiss-grid-pitch-deck">swiss-grid-pitch-deck</a></b><br>
      A clean Swiss-style pitch or product deck.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/graph-paper-report-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/44a0024d7f51b6af3c0a7db69a0bfbf5-graph-paper-report-deck.webp" width="100%" alt="A green report cover on graph paper, then bars made of small squares"></a><br>
      <b><a href="skills/graph-paper-report-deck">graph-paper-report-deck</a></b><br>
      One-ink report slides with data counted in grid squares.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/sticky-note-wall-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/6e31b2fba6a69b240ee2c6a0a3b0e50b-sticky-note-wall-deck.webp" width="100%" alt="Yellow and blue sticky notes sorted into three themes on a board"></a><br>
      <b><a href="skills/sticky-note-wall-deck">sticky-note-wall-deck</a></b><br>
      Workshop slides of sticky notes, doodles and dot votes.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/keynote-big-type-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/d9c46590cf623843af7fa9478942ee50-keynote-big-type-deck.webp" width="100%" alt="Large white type on black: Stop sharing prompts. Share recipes."></a><br>
      <b><a href="skills/keynote-big-type-deck">keynote-big-type-deck</a></b><br>
      Your talk in big type, one phrase per slide.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/gallery-essay-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/4b009593ce5ee8ee81e62966a7629f08-gallery-essay-deck.webp" width="100%" alt="Light italic words Fire, clay and patience on dark brown"></a><br>
      <b><a href="skills/gallery-essay-deck">gallery-essay-deck</a></b><br>
      Calm slides in large light italics, like a gallery wall.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/capsule-tag-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/05dd53303dc65fef1e4401a7edf99fff-capsule-tag-deck.webp" width="100%" alt="Rounded tags with words such as Anxious and Hopeful around a headline"></a><br>
      <b><a href="skills/capsule-tag-deck">capsule-tag-deck</a></b><br>
      Calm, modern slides built from pills and rounded cards.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/pinned-paper-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/876634855f0590e44579119edfd42b06-pinned-paper-deck.webp" width="100%" alt="Paper cards held by safety pins and pushpins on a yellow board"></a><br>
      <b><a href="skills/pinned-paper-deck">pinned-paper-deck</a></b><br>
      Slides of paper cards pinned to a coloured board.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/editorial-feature-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/da2bb978e03f4a1f535e9b4cffdc2828-editorial-feature-deck.webp" width="100%" alt="Earth rising over the Moon, a title page, then the whole Earth, laid out like a magazine"></a><br>
      <b><a href="skills/editorial-feature-deck">editorial-feature-deck</a></b><br>
      Your story and photos as a magazine feature in slides.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/ruled-table-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/bbc05824233fbec95225ef29ce0c2f35-ruled-table-deck.webp" width="100%" alt="A catalogue page about six new lamps, then a measured drawing of one"></a><br>
      <b><a href="skills/ruled-table-deck">ruled-table-deck</a></b><br>
      Ruled slides like a well-set catalogue or spec sheet.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/scholarly-lecture-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/0824d98471064d1f90f0c1cdce579900-scholarly-lecture-deck.webp" width="100%" alt="A diagram of a Bloom filter, then its error rate as a formula"></a><br>
      <b><a href="skills/scholarly-lecture-deck">scholarly-lecture-deck</a></b><br>
      Lecture slides with sidenotes, maths and real citations.
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/code-morph-talk-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/d251f655966b9021be9cd2cfe9669672-code-morph-talk-deck.webp" width="100%" alt="White type on black says Installing a skill you can trust, then a terminal and a flow diagram"></a><br>
      <b><a href="skills/code-morph-talk-deck">code-morph-talk-deck</a></b><br>
      Tech talk slides where your real code morphs step by step.
    </td>
  </tr>
</table>

There's one more for December: [holiday-advent-deck](skills/holiday-advent-deck), slides behind the doors of a paper advent calendar.

**What you get:** one HTML file that you present in any browser with the arrow keys, a PDF, and a picture of every slide. 15 of the 19 also have a presenter view with your notes: press P.

**What you don't get:** a `.pptx` file. You can't edit these slides in PowerPoint; ask your agent to change them instead.

**Languages:** the built-in fonts are for languages written in Latin letters, such as English, Spanish or German.

There are more free skills for posters, pictures and web pages at [sketo.tech](https://sketo.tech/skills?utm_source=github). They'll move in here too.

## Things to ask for

```text
Embroider "Happy birthday, Mum" on dark blue cloth, with poppies growing out of the words.
```

```text
Make a map film of our hike up Mount Rainier. The track is in rainier.gpx.
We turned back once, in 2019. This time we didn't.
```

```text
Here are six clips from my phone: coffee, the train, mountains, a lake, a plane engine and the moon.
Make one endless fly-through out of them.
```

```text
Put a stick figure on the roof in roof.jpg and make it dance to song.m4a.
```

```text
Show how big dinosaurs really were next to me. I'm 1.68 m tall. End with a chicken.
```

```text
Make a year in review of this repo, wide and vertical.
```

```text
Make a short video that shows our customers what commit a1b2c3d changed. They don't read code.
```

```text
Turn retro-notes.md into slides for Friday's team meeting. Make it look like a wall of sticky notes.
```

Every video skill can draw still pictures first, in a few minutes or less. Ask to see them, change what you like, and then let it make the film.

## What you need

- For slides: Node.js 22 or newer, and Chrome, Chromium or Edge.
- For videos: the same, and FFmpeg.
- For `embroidery-film`, `raised-map-film` and `size-comparison-film`: Blender. If you don't have it, the first run shows you the one command that installs it (255 MB).
- For `repo-history-film` and `what-changed-film`: git. The star curve also needs the GitHub CLI, signed in.

## Questions

<details>
<summary>Does it cost anything?</summary>

The skills are free, and the films and slides are made on your own computer. You don't need an API key or a Sketo account. Your agent uses its normal tokens while it works.

</details>

<details>
<summary>How long does a film take?</summary>

The three Blender films, embroidery, raised map and size comparison, take 10 to 30 minutes on a laptop. The others take a few minutes.

</details>

<details>
<summary>Is this AI video?</summary>

No. Your agent writes the plan and the words, and ordinary code draws every frame. So the letters are real letters, and you can change one word and build the film again.

</details>

<details>
<summary>Can I use the films and slides for work?</summary>

Yes. They're yours, and you don't have to credit anyone. Your own photos, songs and logos stay your responsibility.

</details>

<details>
<summary>Is it safe to install?</summary>

These skills run scripts on your machine, so have a look at the code first. That goes for any skill, not just these.

</details>

## License

Free to use, at work too. It isn't an open source license, though: please don't republish the skills themselves or sell them on. The full text is in [LICENSE.md](LICENSE.md). Fonts and one Blender script have licenses of their own, listed in each skill's `NOTICE.md`.

## About

Sketo is a personal project. All the skills, free and paid, are at [sketo.tech](https://sketo.tech/?utm_source=github).

If a film or a deck comes out ugly, [open an issue](https://github.com/XqFeng-Josie/sketo-video-skills/issues) and attach a frame. Ugly counts as a bug here. If there's a film you wish existed, tell me there too.

<sub>The people, trips, apps and companies in the pictures above are made up, and so are the business figures on the slides. The mountain, the prints, the paintings, the repo and the code changes are real. Map data © OpenStreetMap contributors, terrain from the U.S. Geological Survey. Prints by Utagawa Hiroshige, public domain. Paintings by Giovanni Paolo Panini, Vincent van Gogh and Johannes Vermeer, public domain. Photos of Earth by NASA, public domain. Roof photo by Jan van der Wolf and Lisbon photos, all from Pexels.</sub>
