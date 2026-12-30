# Sketo 视频和 PPT skill

[English](README.md) | **简体中文**

一组免费的 skill，给 Claude Code、Codex 和 Cursor 用。你写一两句话，拿到做好的成品：

- **[18 个视频 skill](#能做的视频)**：火柴人动画、解说视频、动态图形、App 宣传片、照片卡点视频和字幕。拿到的是带声音的 MP4。
- **[19 个英文 PPT skill](#能做的-ppt)**：设计好的演示风格，适合融资、演讲、讲课、工作坊和报告。拿到的是能在浏览器里放映的演示文稿和 PDF。

<a href="https://sketo.tech/skills?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/d5632546c813de56d9a8d370879a1fdd-hero.webp" width="100%" alt="六支短片的片段：围着一句话不停更换的报纸、正在绣的红心、从纸地图上升起的山、在栅栏上跳舞的小人、歌川广重的版画、不断上升的星标曲线"></a>

## 马上开始

把这句话发给你的 agent：

```text
从 https://github.com/XqFeng-Josie/sketo-video-skills 安装 newspaper-match-cut 这个 skill，
然后用“明年一定”这句话做一个报纸快切视频。
```

也可以在终端里安装，自己挑要哪几个：

```sh
npx skills add XqFeng-Josie/sketo-video-skills
```

<details>
<summary>只装一个，或者作为 Claude Code 插件全部装上</summary>

```sh
npx skills add XqFeng-Josie/sketo-video-skills --skill raised-map-film --agent claude-code -y
```

```text
/plugin marketplace add XqFeng-Josie/sketo-video-skills
/plugin install video-skills@sketo
/plugin install ppt-skills@sketo
```

</details>

## 能做的视频

点图片可以看带声音的完整短片，还有当时用的原话。

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://sketo.tech/skills/embroidery-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/7bebe176f52017040dcaadff484a69fe-embroidery-film.webp" width="100%" alt="Twelve small pictures, one for each month, are stitched on green cloth, then the words What a year"></a><br>
      <b><a href="skills/embroidery-film">embroidery-film</a></b><br>
      把祝福、名字或 logo 一针一针绣出来。
    </td>
    <td width="50%" valign="top">
      <a href="https://sketo.tech/skills/raised-map-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/2487a9a28b9f8b2b9ba23cf05ebce698-raised-map-film.webp" width="100%" alt="Mount Hood rises out of a paper map, ski runs are drawn on it, and six named pins drop in"></a><br>
      <b><a href="skills/raised-map-film">raised-map-film</a></b><br>
      纸地图上升起真实的山，讲你的一段旅程。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/fly-through-edit?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/25e3f814d7fbeb5b19bc430af2acbb55-fly-through-edit.webp" width="100%" alt="The camera flies through the round opening of the Pantheon into The Starry Night, and through a star to the Girl with a Pearl Earring"></a><br>
      <b><a href="skills/fly-through-edit">fly-through-edit</a></b><br>
      一个镜头穿过你的照片和视频，下一张就藏在上一张里。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/newspaper-match-cut?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/2297ca3c18d44b3de76b66e3ee30fd8e-newspaper-match-cut.webp" width="100%" alt="The words I'll start on Monday stay in place under yellow marker while the newspapers around them change"></a><br>
      <b><a href="skills/newspaper-match-cut">newspaper-match-cut</a></b><br>
      你的一句话停在原地，周围的报纸不停地换。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/stick-figure-friends?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/b6c73de77ecf36bdb291719a3dfe5cd7-stick-figure-friends.webp" width="100%" alt="White stick figures dance on a roof, bump into each other on a wall and fish by the sea, drawn into real photos"></a><br>
      <b><a href="skills/stick-figure-friends">stick-figure-friends</a></b><br>
      一个火柴人住进你的照片，跟着你的歌跳舞。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/size-comparison-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/1932b777680e67a53ca308741ddeca95-size-comparison-film.webp" width="100%" alt="Seven rockets stand side by side at true scale, from Electron at 18 meters to Starship at 124"></a><br>
      <b><a href="skills/size-comparison-film">size-comparison-film</a></b><br>
      东西到底有多大，按真实比例排在一起看。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/showreel-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/cc39baecb5b43882a206886a7d0b477d-showreel-film.webp" width="100%" alt="Details of Hiroshige prints follow each other, joined by one round shape, and end on the name Hiroshige"></a><br>
      <b><a href="skills/showreel-film">showreel-film</a></b><br>
      把一文件夹作品剪成卡点短片。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/stick-figure-app-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/fec220dc6a7fa85150ed9778b4faae58-stick-figure-app-film.webp" width="100%" alt="A stick figure in a red hat is chased across a web page by hand-shaped cursors and rides one of its cards"></a><br>
      <b><a href="skills/stick-figure-app-film">stick-figure-app-film</a></b><br>
      一个火柴人闯进你自己的 App 或网页。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/repo-history-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/b182c829756ea82011954ffe5fd64dfc-repo-history-film.webp" width="100%" alt="The words 25,000 stars, then the star curve of hyperfine climbing, then its commits as blue squares"></a><br>
      <b><a href="skills/repo-history-film">repo-history-film</a></b><br>
      把仓库的提交、星标和贡献者做成周年或年度短片。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/reading-notes-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/1877848b9df20e19b5932f422826ee37-reading-notes-film.webp" width="100%" alt="A page of Walden, one passage underlined and the word deliberately circled in pencil, with a note in the margin"></a><br>
      <b><a href="skills/reading-notes-film">reading-notes-film</a></b><br>
      把你划过的句子，在书页上一笔一笔重新划出来。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/what-changed-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/10b620132665406f28fbee21615ceaa8-what-changed-film.webp" width="100%" alt="A password with a pound sign is refused, then accepted; a file that took 98 seconds takes 1.7"></a><br>
      <b><a href="skills/what-changed-film">what-changed-film</a></b><br>
      把一次代码改动讲给不看代码的人听。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/beat-cut-photo-montage?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/9ac8611f042cd797692031e9cdb30911-beat-cut-photo-montage.webp" width="100%" alt="Photos of Lisbon show inside the words 48 hours in Lisbon, then cut to the beat with short phrases"></a><br>
      <b><a href="skills/beat-cut-photo-montage">beat-cut-photo-montage</a></b><br>
      旅行或活动照片踩着节拍切换，配上几句话。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/one-take-app-teaser?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/682ed72069b41c12284a28376ed60e28-one-take-app-teaser.webp" width="100%" alt="The camera moves through the screens of a weaving app without a cut"></a><br>
      <b><a href="skills/one-take-app-teaser">one-take-app-teaser</a></b><br>
      把 App 的几张界面拍成一个镜头到底。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/year-in-numbers?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/a0fbdcca1f0e3c6ace258c83617c01f4-year-in-numbers.webp" width="100%" alt="Three films side by side: a newsletter's year, a year of running, and a race between countries by population"></a><br>
      <b><a href="skills/year-in-numbers">year-in-numbers</a></b><br>
      你这一年跑的步、读的书、涨的读者，做成真实的图表。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/text-landscape?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/83b507423c2593c42bb9c6de04f0f711-text-landscape.webp" width="100%" alt="A small drawn rabbit walks across a page of text and stands on the words Step over"></a><br>
      <b><a href="skills/text-landscape">text-landscape</a></b><br>
      你写的文字变成一个小世界，里面住着一个小人。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/photo-glide-edit?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/0b0afc905e63944a1fee0789fd34e192-photo-glide-edit.webp" width="100%" alt="Hiking photos glide past in golden light and end on the line Up where the air is thin"></a><br>
      <b><a href="skills/photo-glide-edit">photo-glide-edit</a></b><br>
      你的照片伴着歌滑过，像傍晚的光。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/variety-show-captions?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/1e5e7c2bef904562857e419d2ded5394-variety-show-captions.webp" width="100%" alt="A cook tosses a flaming wok while captions such as Fire incoming bounce in"></a><br>
      <b><a href="skills/variety-show-captions">variety-show-captions</a></b><br>
      给你的视频加上会蹦的综艺花字。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/flip-board-film?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/84ea23ff83ede529f4cdba3c1ea0fd91-flip-board-film.webp" width="100%" alt="A departure board for trains in Portugal flips from on time to boarding"></a><br>
      <b><a href="skills/flip-board-film">flip-board-film</a></b><br>
      把行程或一句话放上翻牌式出发看板。
    </td>
  </tr>
</table>

## 能做的 PPT

点图片可以看整套演示，还有当时用的原话。

<table>
  <tr>
    <td width="33%" valign="top">
      <a href="https://sketo.tech/skills/bold-block-grid-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/7327d0a009617375c6fa113e4da9957a-bold-block-grid-deck.webp" width="100%" alt="Orange, black and white blocks with the words Get paid the minute the client pays, then big numbers in a grid"></a><br>
      <b><a href="skills/bold-block-grid-deck">bold-block-grid-deck</a></b><br>
      大色块拼成的海报式版面。
    </td>
    <td width="33%" valign="top">
      <a href="https://sketo.tech/skills/campaign-placard-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/466395b8083513b8148b50fb9127ec83-campaign-placard-deck.webp" width="100%" alt="Heavy capitals on mustard yellow say Keep the libraries open, with seven days a week written by hand"></a><br>
      <b><a href="skills/campaign-placard-deck">campaign-placard-deck</a></b><br>
      像游行标语牌一样醒目，旁边带手写字。
    </td>
    <td width="33%" valign="top">
      <a href="https://sketo.tech/skills/studio-blocks-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/8e7d35b99211b6d6a1d2e74de948d7d6-studio-blocks-deck.webp" width="100%" alt="Overlapping colour blocks behind the words A library you can spot from across the street"></a><br>
      <b><a href="skills/studio-blocks-deck">studio-blocks-deck</a></b><br>
      大色块互相叠压，像设计工作室的提案。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/daisy-classroom-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/f4a03b8895de096f19c24e292a6fec9c-daisy-classroom-deck.webp" width="100%" alt="Welcome to beginners' pottery beside drawn daisies, then a day plan"></a><br>
      <b><a href="skills/daisy-classroom-deck">daisy-classroom-deck</a></b><br>
      上课和工作坊用，画着小雏菊。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/cut-and-tape-zine-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/0b0e0e4713522fdb0f1c50e8ea5ce957-cut-and-tape-zine-deck.webp" width="100%" alt="Cut-out letters and taped paper cards on newsprint"></a><br>
      <b><a href="skills/cut-and-tape-zine-deck">cut-and-tape-zine-deck</a></b><br>
      剪下来贴在报纸上的手工小刊物。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/organic-shapes-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/55eff174bd9ca07d674a58ad8c4dff98-organic-shapes-deck.webp" width="100%" alt="Soft orange and yellow shapes with the words Our second year in the ground"></a><br>
      <b><a href="skills/organic-shapes-deck">organic-shapes-deck</a></b><br>
      暖色的圆石、色块和嫩芽。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/sticker-frame-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/f41998219831f9b36139802f55aa81da-sticker-frame-deck.webp" width="100%" alt="A cream card in a thick green frame with star, heart and smile stickers"></a><br>
      <b><a href="skills/sticker-frame-deck">sticker-frame-deck</a></b><br>
      粗边框，贴着贴纸，很亲切。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/swiss-grid-pitch-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/595ca7949f9cf4acc985d562901c95fb-swiss-grid-pitch-deck.webp" width="100%" alt="Black type on white, then a large red 21%"></a><br>
      <b><a href="skills/swiss-grid-pitch-deck">swiss-grid-pitch-deck</a></b><br>
      干净的瑞士风格，适合融资和产品介绍。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/graph-paper-report-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/44a0024d7f51b6af3c0a7db69a0bfbf5-graph-paper-report-deck.webp" width="100%" alt="A green report cover on graph paper, then bars made of small squares"></a><br>
      <b><a href="skills/graph-paper-report-deck">graph-paper-report-deck</a></b><br>
      坐标纸上的单色报告，数据用格子数出来。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/sticky-note-wall-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/6e31b2fba6a69b240ee2c6a0a3b0e50b-sticky-note-wall-deck.webp" width="100%" alt="Yellow and blue sticky notes sorted into three themes on a board"></a><br>
      <b><a href="skills/sticky-note-wall-deck">sticky-note-wall-deck</a></b><br>
      便利贴、涂鸦和圆点投票，适合工作坊。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/keynote-big-type-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/d9c46590cf623843af7fa9478942ee50-keynote-big-type-deck.webp" width="100%" alt="Large white type on black: Stop sharing prompts. Share recipes."></a><br>
      <b><a href="skills/keynote-big-type-deck">keynote-big-type-deck</a></b><br>
      大字演讲，一页一句话。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/gallery-essay-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/4b009593ce5ee8ee81e62966a7629f08-gallery-essay-deck.webp" width="100%" alt="Light italic words Fire, clay and patience on dark brown"></a><br>
      <b><a href="skills/gallery-essay-deck">gallery-essay-deck</a></b><br>
      安静的大号细斜体，像美术馆的墙。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/capsule-tag-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/05dd53303dc65fef1e4401a7edf99fff-capsule-tag-deck.webp" width="100%" alt="Rounded tags with words such as Anxious and Hopeful around a headline"></a><br>
      <b><a href="skills/capsule-tag-deck">capsule-tag-deck</a></b><br>
      胶囊标签和圆角卡片，现代、平静。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/pinned-paper-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/876634855f0590e44579119edfd42b06-pinned-paper-deck.webp" width="100%" alt="Paper cards held by safety pins and pushpins on a yellow board"></a><br>
      <b><a href="skills/pinned-paper-deck">pinned-paper-deck</a></b><br>
      纸卡片用别针和图钉钉在彩色板上。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/editorial-feature-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/da2bb978e03f4a1f535e9b4cffdc2828-editorial-feature-deck.webp" width="100%" alt="Earth rising over the Moon, a title page, then the whole Earth, laid out like a magazine"></a><br>
      <b><a href="skills/editorial-feature-deck">editorial-feature-deck</a></b><br>
      把故事和照片排成杂志专题。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://sketo.tech/skills/ruled-table-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/bbc05824233fbec95225ef29ce0c2f35-ruled-table-deck.webp" width="100%" alt="A catalogue page about six new lamps, then a measured drawing of one"></a><br>
      <b><a href="skills/ruled-table-deck">ruled-table-deck</a></b><br>
      细线分栏，像排得很好的产品目录。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/scholarly-lecture-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/0824d98471064d1f90f0c1cdce579900-scholarly-lecture-deck.webp" width="100%" alt="A diagram of a Bloom filter, then its error rate as a formula"></a><br>
      <b><a href="skills/scholarly-lecture-deck">scholarly-lecture-deck</a></b><br>
      学术讲座用，有旁注、公式和真实引用。
    </td>
    <td valign="top">
      <a href="https://sketo.tech/skills/code-morph-talk-deck?utm_source=github"><img src="https://media.sketo.tech/media/inhouse/github-readme/d251f655966b9021be9cd2cfe9669672-code-morph-talk-deck.webp" width="100%" alt="White type on black says Installing a skill you can trust, then a terminal and a flow diagram"></a><br>
      <b><a href="skills/code-morph-talk-deck">code-morph-talk-deck</a></b><br>
      技术分享用，你的真实代码一步步变化。
    </td>
  </tr>
</table>

还有一个适合 12 月用：[holiday-advent-deck](skills/holiday-advent-deck)，每一页都藏在圣诞倒数日历的小门后面。

**会拿到**：一个 HTML 文件，用浏览器打开，按方向键放映；一份 PDF；每一页的图片。其中 15 个还有带备注的演讲者视图，按 P 打开。

**拿不到**：`.pptx` 文件。这些演示不能在 PowerPoint 里编辑，要改就让 agent 改。

**语言**：自带的字体是给英文等拉丁字母语言用的。中文也能显示，但用的是你电脑里的字体，断行不讲究，skill 的自检也会报错。

[sketo.tech](https://sketo.tech/skills?utm_source=github) 上还有做海报、图片和网页的免费 skill，之后也会陆续放到这里。

## 可以这样说

```text
在深蓝色布上绣“Happy birthday, Mum”，让虞美人从字里长出来。
```

```text
把我们爬雷尼尔山的经过做成地图短片，轨迹在 rainier.gpx 里。2019 年我们中途折返过一次，这次登顶了。
```

```text
这是我手机里的六段视频：咖啡、地铁、雪山、湖、飞机引擎和月亮。做成一个镜头一直穿过去、能无限循环的短片。
```

```text
在 roof.jpg 的屋顶上放一个火柴人，让它跟着 song.m4a 跳舞。
```

```text
做个短片，看看恐龙站在我旁边到底有多大。我身高 1.68 米，最后放一只鸡。
```

```text
给这个仓库做一支年度回顾，横版竖版都要。
```

```text
做个短视频，让客户看懂 a1b2c3d 这次提交改了什么，他们不看代码。
```

```text
把 retro-notes.md 做成周五团队会用的英文 PPT，要像一面贴满便利贴的墙。
```

每个视频 skill 都能先出静态图，几分钟以内。先让 agent 给你看图，改到满意再生成短片。

## 需要准备

- 做 PPT：Node.js 22 或更新版本，以及 Chrome、Chromium 或 Edge。
- 做视频：除了上面这些，还要 FFmpeg。
- `embroidery-film`、`raised-map-film` 和 `size-comparison-film` 还要用 Blender。没装也没关系，第一次运行会给出安装命令，只有一条（255 MB）。
- `repo-history-film` 和 `what-changed-film` 需要 git。想要星标曲线的话，还要装好并登录 GitHub CLI。

## 常见问题

<details>
<summary>要花钱吗？</summary>

skill 免费，短片和 PPT 都在你自己的电脑上生成，不需要 API key，也不用注册 Sketo。agent 干活时会照常消耗它自己的 token。

</details>

<details>
<summary>做一支要多久？</summary>

刺绣、立体地图和大小对比用 Blender，普通笔记本要 10 到 30 分钟。其他的几分钟就好。

</details>

<details>
<summary>这是 AI 生成的视频吗？</summary>

不是。agent 负责构思和写文案，每一帧都由普通代码画出来。所以字就是真的字，改一个词就能重新生成。

</details>

<details>
<summary>做出来的短片和 PPT 可以商用吗？</summary>

可以。成品归你，不用署名。你自己放进去的照片、歌曲和 logo，版权由你负责。

</details>

<details>
<summary>安装安全吗？</summary>

这些 skill 会在你的电脑上运行脚本，装之前请先看看代码。装任何 skill 都应该这样。

</details>

## 许可

免费使用，工作中也可以用。但这不是开源许可：请不要转发或倒卖 skill 本身。全文见 [LICENSE.md](LICENSE.md)。字体和一个 Blender 脚本有各自的许可，写在每个 skill 的 `NOTICE.md` 里。

## 关于

Sketo 是个人项目，全部 skill（免费和付费）都在 [sketo.tech](https://sketo.tech/?utm_source=github)。

如果做出来的短片或 PPT 不好看，请[提一个 issue](https://github.com/XqFeng-Josie/sketo-video-skills/issues)，附上那一帧。在这里，难看也算 bug。想要什么还没有的短片，也可以告诉我。

<sub>图里的人物、行程、App、公司和 PPT 上的业务数字是虚构的，山、版画、名画、仓库和代码改动是真的。地图数据 © OpenStreetMap contributors，地形来自美国地质调查局（USGS）。版画作者歌川广重，属于公有领域。名画作者是乔瓦尼·保罗·帕尼尼、梵高和维米尔，都属于公有领域。地球照片来自 NASA，属于公有领域。屋顶照片由 Jan van der Wolf 拍摄，和里斯本的照片一样来自 Pexels。</sub>
