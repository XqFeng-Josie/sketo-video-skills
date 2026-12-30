# Sketo 视频 skill

[English](README.md) | **简体中文**

一组免费的视频 skill，给 Claude Code、Codex 和 Cursor 用：火柴人动画、解说视频、动态图形、App 宣传片、照片卡点视频和字幕。你写一两句话，拿到一个带声音的 MP4。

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
```

</details>

## 能做什么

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

[sketo.tech](https://sketo.tech/skills?utm_source=github) 上还有做幻灯片、海报和网页的免费 skill，之后也会陆续放到这里。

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

每个 skill 都能先出静态图，几分钟以内。先让 agent 给你看图，改到满意再生成短片。

## 需要准备

- Node.js 22 或更新版本、FFmpeg，以及 Chrome、Chromium 或 Edge。
- `embroidery-film`、`raised-map-film` 和 `size-comparison-film` 还要用 Blender。没装也没关系，第一次运行会给出安装命令，只有一条（255 MB）。
- `repo-history-film` 和 `what-changed-film` 需要 git。想要星标曲线的话，还要装好并登录 GitHub CLI。

## 常见问题

<details>
<summary>要花钱吗？</summary>

skill 免费，短片在你自己的电脑上生成，不需要 API key，也不用注册 Sketo。agent 干活时会照常消耗它自己的 token。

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
<summary>做出来的短片可以商用吗？</summary>

可以。短片归你，不用署名。你自己放进去的照片、歌曲和 logo，版权由你负责。

</details>

<details>
<summary>安装安全吗？</summary>

这些 skill 会在你的电脑上运行脚本，装之前请先看看代码。装任何 skill 都应该这样。

</details>

## 许可

免费使用，工作中也可以用。但这不是开源许可：请不要转发或倒卖 skill 本身。全文见 [LICENSE.md](LICENSE.md)。字体和一个 Blender 脚本有各自的许可，写在每个 skill 的 `NOTICE.md` 里。

## 关于

Sketo 是个人项目，全部 skill（免费和付费）都在 [sketo.tech](https://sketo.tech/?utm_source=github)。

如果做出来的短片不好看，请[提一个 issue](https://github.com/XqFeng-Josie/sketo-video-skills/issues)，附上那一帧。在这里，难看也算 bug。想要什么还没有的短片，也可以告诉我。

<sub>图里的人物、行程和 App 是虚构的，山、版画、名画、仓库和代码改动是真的。地图数据 © OpenStreetMap contributors，地形来自美国地质调查局（USGS）。版画作者歌川广重，属于公有领域。名画作者是乔瓦尼·保罗·帕尼尼、梵高和维米尔，都属于公有领域。屋顶照片由 Jan van der Wolf 拍摄，和里斯本的照片一样来自 Pexels。</sub>
