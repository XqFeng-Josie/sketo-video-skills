# Third-party components

These files ship with this skill under their own licences; the Sketo License does not apply to them.

| Files | Component | Licence |
|---|---|---|
| `assets/fonts/DouyinSansBold.ttf` | Douyin Sans 抖音美好体 Bold, © 2023 Beijing Zitiao Network Technology Co. Ltd., from [bytedance/fonts](https://github.com/bytedance/fonts). Shipped whole and unmodified: "Douyin", "抖音" and "抖音美好" are Reserved Font Names. | SIL Open Font License 1.1 (`assets/fonts/OFL-DouyinSans.txt`) |
| `assets/fonts/ZCOOLKuaiLe-GB2312.woff2` | ZCOOL KuaiLe 站酷快乐体, © 2018 The ZCOOL KuaiLe Project Authors, from [google/fonts](https://github.com/google/fonts/tree/main/ofl/zcoolkuaile). Subset to GB2312 + Latin and punctuation, as WOFF2; the font has no Reserved Font Name and its name is unchanged. | SIL OFL 1.1 (`assets/fonts/OFL-ZCOOLKuaiLe.txt`) |
| `assets/fonts/ZCOOLQingKeHuangYou-GB2312.woff2` | ZCOOL QingKe HuangYou 站酷庆科黄油体, © 2018 The ZCOOL QingKe HuangYou Project Authors, from google/fonts. Subset the same way; no Reserved Font Name. | SIL OFL 1.1 (`assets/fonts/OFL-ZCOOLQingKeHuangYou.txt`) |
| `assets/fonts/MaShanZheng-GB1.woff2` | Ma Shan Zheng 马善政毛笔楷书, © 2018 The Ma Shan Zheng Project Authors, from google/fonts. Subset to GB2312 level 1 (3,755 common characters) + Latin and punctuation; no Reserved Font Name. | SIL OFL 1.1 (`assets/fonts/OFL-MaShanZheng.txt`) |
| `assets/fonts/SmileySans-Oblique.woff2` | Smiley Sans 得意黑 v2.0.1 by atelierAnchor, whole and unmodified ("Smiley", "得意黑" are Reserved Font Names); the same file other Sketo skills ship. | SIL OFL 1.1 (`assets/fonts/OFL-SmileySans.txt`) |
| `assets/fonts/Archivo.ttf` | Archivo, by The Archivo Project Authors | SIL OFL 1.1 (`assets/fonts/OFL-Archivo.txt`) |

`assets/fonts/coverage.json` lists which characters each font has (made with fontTools). Fonts may be embedded in videos made with this skill; the OFL does not restrict documents or videos made with the fonts.

## Sketo code reused

`scripts/chrome.mjs` (Chrome DevTools client) is shared with other Sketo skills. `scripts/sound.mjs` adapts the synthesised foley of Sketo's sticker-explainer-film. The number rule follows hook-cover-pack; the audio mix and loudness pass follow podcast-audiogram and music-lyric-video. All Sketo License.

## References studied (nothing copied)

| Project | Licence | What we learnt |
|---|---|---|
| [libass](https://github.com/libass/libass) | ISC | How ASS subtitles layer border, shadow and fill per glyph; our pass-per-layer outline merge follows the same idea. |
| [Aegisub](https://github.com/Aegisub/Aegisub) | BSD-style (mixed) | Karaoke templates: effects chosen per caption from a small vocabulary. |
| [JavascriptSubtitlesOctopus](https://github.com/libass/JavascriptSubtitlesOctopus) | MIT | Browser subtitle rendering; not needed. |
| [pycaps](https://github.com/francozanardi/pycaps) | MIT | Tagging words with styles; captions as data. |
| [captacity](https://github.com/unconv/captacity) | MIT | Short-video caption pacing and outline + shadow. |
| [mo.js](https://github.com/mojs/mojs), [anime.js](https://github.com/juliangarnier/anime) | MIT | Burst shapes and spring / back-out easing curves (ours are a few lines of our own). |
| [HyperFrames](https://github.com/heygen-com/hyperframes) | Apache-2.0 | Frame-by-frame HTML rendering for video overlays. |
| [MoviePy](https://github.com/Zulko/moviepy) | MIT | Freeze, speed and reverse as time remapping. |
| [Remotion](https://github.com/remotion-dev/remotion) | Remotion License (source-available) | Study only. |

Considered and not used (not OFL): Alimama 数黑体 / 方圆体, 优设标题黑, 庞门正道标题体, 站酷高端黑.

## Demo footage (not bundled)

The examples and the design board use these clips from Wikimedia Commons. `examples/fetch-footage.sh` downloads them; they are not part of the skill package. No identifiable people are captioned.

| File | Source | Author | Licence |
|---|---|---|---|
| `moomin1.webm` | [Moomin1.webm](https://commons.wikimedia.org/wiki/File:Moomin1.webm) (cat and a cotton bud) | User:Tet | CC0 1.0 |
| `moomin2.webm` | [Moomin2.webm](https://commons.wikimedia.org/wiki/File:Moomin2.webm) (cat on a desk) | User:Tet | CC0 1.0 |
| `turkey.webm` | [Australian brushturkey taking food from human hand](https://commons.wikimedia.org/wiki/File:Australian_brushturkey_(Alectura_lathami)_taking_food_from_human_hand.webm) | JaredMcKenzie | CC0 1.0 |
| `kittens.webm` | [Three orange kittens following their mother](https://commons.wikimedia.org/wiki/File:Three_orange_kittens_following_their_mother.webm) (720p transcode) | Jeromi Mikhael | CC0 1.0 |
| `wok.webm` | [Vidéo de wok (Sunsep, Beynost)](https://commons.wikimedia.org/wiki/File:Vid%C3%A9o_de_wok_(Sunsep,_Beynost).webm) | Benoît Prieur | CC0 1.0 |
| `noodles.webm` | [ဆန်ခေါက်ဆွဲ (rice noodles)](https://commons.wikimedia.org/wiki/File:%E1%80%86%E1%80%94%E1%80%BA%E1%80%81%E1%80%B1%E1%80%AB%E1%80%80%E1%80%BA%E1%80%86%E1%80%BD%E1%80%B2.webm) | User:SarKaLay | CC0 1.0 |
| `train.webm` | [ICE 9574 on LGV Est window view](https://commons.wikimedia.org/wiki/File:ICE_9574_on_LGV_Est_window_view.webm) (1080p transcode, 608×1080: low resolution, flagged) | User:Rail01 | CC0 1.0 |
| `game.webm` | [Anarch – Level 1 sample gameplay](https://commons.wikimedia.org/wiki/File:Anarch_-_Level_1_sample_gameplay.webm) (480p transcode; Anarch is a public-domain game by drummyfish) | captured by KittyTeggie | Public domain |
