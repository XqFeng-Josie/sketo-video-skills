# Sketo video skills

**English** | [简体中文](README.zh-CN.md)

Free video skills for Claude Code, Codex and Cursor: stickman animation, explainer videos, motion graphics, app promos, photo slideshows and captions. You write a sentence or two. You get an MP4 with sound.

<a href="https://sketo.tech/skills?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/d5632546c813de56d9a8d370879a1fdd-hero.webp" width="100%" alt="Clips from six films: newspapers changing around one phrase, a heart being embroidered, a mountain rising out of a paper map, a snowman-like figure dancing on a fence, Hiroshige prints, and a star curve climbing"></a>

## Quick start

Paste this to your agent:

```text
Install the newspaper-match-cut skill from https://github.com/XqFeng-Josie/sketo-video-skills
and make a newspaper match cut on "it works on my machine".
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

There are more free skills for slides, posters and web pages at [sketo.tech](https://sketo.tech/skills?utm_source=github). They'll move in here too.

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

Every skill can draw still pictures first, in a few minutes or less. Ask to see them, change what you like, and then let it make the film.

## What you need

- Node.js 22 or newer, FFmpeg, and Chrome, Chromium or Edge.
- For `embroidery-film`, `raised-map-film` and `size-comparison-film`: Blender. If you don't have it, the first run shows you the one command that installs it (255 MB).
- For `repo-history-film` and `what-changed-film`: git. The star curve also needs the GitHub CLI, signed in.

## Questions

<details>
<summary>Does it cost anything?</summary>

The skills are free, and the films are drawn on your own computer. You don't need an API key or a Sketo account. Your agent uses its normal tokens while it works.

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
<summary>Can I use the films for work?</summary>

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

If a film comes out ugly, [open an issue](https://github.com/XqFeng-Josie/sketo-video-skills/issues) and attach a frame. Ugly counts as a bug here. If there's a film you wish existed, tell me there too.

<sub>The people, trips and apps in the pictures above are made up. The mountain, the prints, the paintings, the repo and the code changes are real. Map data © OpenStreetMap contributors, terrain from the U.S. Geological Survey. Prints by Utagawa Hiroshige, public domain. Paintings by Giovanni Paolo Panini, Vincent van Gogh and Johannes Vermeer, public domain. Roof photo by Jan van der Wolf and Lisbon photos, all from Pexels.</sub>
