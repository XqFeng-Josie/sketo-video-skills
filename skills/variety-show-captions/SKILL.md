---
name: variety-show-captions
description: 给用户自己的视频加综艺花字（综艺字幕 / 花字特效 / 搞笑字幕）：粗描边弹跳大字、（小声）内心OS、问号连弹、⚠前方高能警示条、定格漫画框+放射线+震惊爆炸框、票根贴纸、印章、本期嘉宾名牌、标注线、打分星星、定位贴、电池/仪表/灯泡等小贴纸，配推镜、冲击放大、抖动、慢放、倒带和本地合成音效（叮、boing、嗖、啪），响度统一到 -14 LUFS。六种用途包：萌宠日常、美食试吃、开箱测评、旅行、游戏/反应、店铺推广；五套柔和印刷配色加自定义，另有“原色综艺”高饱和可选。输出原比例 MP4，横屏可另出 9:16（上下留白排版），带封面图、SRT 和可编辑的字幕 spec。中文优先，也支持英文 reaction captions。不用 AI、不需要 API key。Use for "给视频加花字", "加综艺字幕", "做成综艺感", "猫咪视频加字幕特效", "vlog 花字", "开箱视频加标注", "variety show captions", "add funny captions to my video", "reaction captions", "meme captions on my clip".
---

# 综艺花字 Variety-show captions

把用户**自己的视频**做成综艺感：字是评论和吐槽，贴在画面上弹出来，配音效。所有字都用代码排版（真字体，不会乱码），画面用 FFmpeg 剪，字幕层用 Chrome 画好再叠上去。本地运行，无 API。

下文 `$S` 指本技能的 `scripts/` 目录。

## 规则（先读）

- **只给用户自己有权使用的视频加字。** 不处理明星、电视节目、别人的作品。
- **字是评论，不是台词。** 不替真实的人编他们没说过的话。视频里有人时，先问用户：画面里的人同意被加字吗？spec 里必须写 `"people"`：`"none"`（没有人）、`"consented"`（本人同意）或 `"unknown"`（还没问，渲染会拒绝）。动物、食物、风景、游戏角色可以随便“配内心戏”。
- **数字只能来自用户。** 价格、打分、天数、营业时间……用户没给的数字不要写；`"source"` 里放用户的原话，渲染会核对。
- **不要用 `"allowLowRes": true` 掩盖问题**：素材短边低于 720 像素时，先告诉用户画面会糊，用户同意再加。

## 1. 检查工具

```bash
node --version      # 22 或更新
ffmpeg -version     # 需要 ffmpeg 和 ffprobe
```

Chrome / Chromium / Edge 会自动找到（或设 `CHROME_PATH`）。退出码 2 表示缺工具：告诉用户装 FFmpeg（macOS: `brew install ffmpeg`）或 Chrome，然后停下。

## 2. 看视频

```bash
node $S/sheet.mjs 视频.mp4            # 每 0.5 秒一格的带时间戳缩略图 + 视频信息（JSON）
node $S/sheet.mjs 视频.mp4 --from 3 --to 5 --every 0.1   # 看清某个瞬间
```

**一定要打开 sheet 图看**：找笑点（猫抬头、跳起来、咬一口、开箱那一刻、操作名场面），记下秒数；记下主体（脸、猫、菜、产品）大概在画面哪个位置，写成 `avoid` 框，字就不会压住它。`lowRes: true` 时按上面的规则处理。

## 3. 一次问清（一条消息）

- 视频用途 → 选 `pack`（见下表）；
- 画面里有没有人、同意加字吗（`people`）；
- 想要的梗或台词方向（没有就由你提出 4–8 个字幕时刻，**用户确认后再渲染**）；
- 有没有栏目名 / 期数角标（如 `喵日记 EP.03`）、配色偏好、要不要 9:16 竖版（横屏素材）、有没有背景音乐。

| `pack` | 用途 | 节奏 | 常用字幕 |
|---|---|---|---|
| `pets` | 萌宠日常 / 日常 vlog | 松弛，1.5–2.5 秒一条，15–20 秒一个大梗 | pop 今日份快乐 · whisper（小声）· marks ??? · vertical 空气突然安静 · nametag 本期嘉宾 · ticket 绝绝子 |
| `food` | 美食试吃 / 探店 | 跟着咬下去的瞬间 | burst 嗦! 咔嚓 · callout 灵魂酱汁 · stars 好吃指数（用户给的分）· pop 一口入魂 |
| `unboxing` | 开箱测评 | 利落，不抖动 | callout 标注部件 · sticker check/cross 优缺点 · ticket 价格（用户给的）· badge 值不值? |
| `travel` | 旅行 / city walk | 慢，停留 3–4 秒 | pop（毛笔字）出发! · pin 地点+DAY · stamp 邮戳 · whisper（窗外）… |
| `game` | 游戏 / 反应 | 快，每个高光都冲击放大或定格 | badge 名场面 · burst 预判了!! · marks ?! · focus 集中线 |
| `shop` | 店铺推广 | 有音乐时卡在节拍上 | badge 新店开业 / 限时 · ticket 价格 · pin 地址 · pop 欢迎光临（信息都来自用户） |

开箱和店铺素材：用户自己拍的 `unboxing.mp4`、`shop.mp4` 放进来就能用，同样流程。

## 4. 写 `captions.json`（和视频放在同一个文件夹）

完整的最小例子：

```json
{
  "video": "cat.mp4",
  "pack": "pets",
  "palette": "cream-soda",
  "people": "none",
  "source": "我家猫玩逗猫棒，会站起来",
  "bug": { "text": "喵日记", "ep": "EP.03" },
  "focus": [0.5, 0.45],
  "edit": [
    { "from": 0, "to": 4.3 },
    { "freeze": 4.3, "hold": 1.2 },
    { "from": 4.3, "to": 6.0 },
    { "from": 13.9, "to": 14.6, "speed": 0.5 }
  ],
  "camera": [
    { "type": "punch", "at": 4.0, "dur": 0.3, "scale": 1.3, "focus": [0.5, 0.4] },
    { "type": "shake", "at": 4.3, "dur": 0.5 }
  ],
  "avoid": [ { "box": [0.32, 0.36, 0.36, 0.3], "from": 0, "to": 6, "label": "猫" } ],
  "captions": [
    { "type": "whisper", "at": 0.4, "kicker": "（小声）", "text": "在等逗猫棒" },
    { "type": "pop", "at": 0.9, "text": "今日份快乐", "fill2": "b", "sparkles": true },
    { "type": "badge", "at": 3.4, "text": "前方高能" },
    { "type": "burst", "at": 4.3, "delay": 0.1, "text": "震惊!!" },
    { "type": "ticket", "at": 14.0, "text": "绝绝子", "stub": "No.03" }
  ]
}
```

要点：

- **时间**：`at` 是**原视频的秒数**（就是 sheet 上的数字），剪辑后会自动换算；`delay` 往后挪（秒）；`t` 是成片的秒数（少用）。`dur` 不写会按阅读时间自动给（0.25 秒 + 每个汉字 0.2 秒）。
- **位置**：`x`、`y` 是画面比例（0–1，字幕中心）。不写就自动摆：避开 `avoid`、同时出现的字幕和平台按钮区。
- **`edit`**（可选，不写=整段原样）：按顺序拼接。`{from,to}` 播放（`speed` 0.25–4，<1 是慢放）；`{freeze, hold}` 定格（默认 `"style": "panel"`：放射线背景+倾斜漫画框；`"plain"` 只停住），会自动挑附近最清晰的一帧；`{rewind: [a, b], speed: 2}` 倒带（画面变淡、右上角“◀◀ 倒带”、倒带音效）。
- **`camera`**：`punch` 冲击放大（0.3 秒最好，`scale` 1.2–1.4）；`push` 慢推（`dur` 几秒，`to` 1.08–1.15）；`shake` 整个画面抖（字也跟着抖，定格时用）。`focus` 是放大的中心。`unboxing` 包不允许 shake。
- **`avoid`**：`box: [x, y, w, h]` 原视频画面比例，主体（脸、宠物、菜、产品）所在位置，可加 `from`/`to`（原视频秒）。
- `formats`：`["source"]`（默认）或 `["source", "9:16"]`。横屏素材出 9:16 时用“上下留白”版式：画面放在中间一条，**文字类字幕自动移到上下留白区**（原位置在上半部分的去上方，下半部分的去下方，按原大小），问号、标注线、贴纸、印章留在画面上。要单独指定竖版位置就给那条字幕加 `"v": {"x":…, "y":…, "size":…}`，或用 `"band": "top"` / `"bottom"`。同一时间别让两条字挤在同一个留白区。留白区自带很淡的印刷网点，底部留白有一个随用途包的小贴纸（萌宠/美食爱心、开箱对勾、旅行箭头、游戏怒气符、店铺灯泡），有字幕进底部留白时自动让开；`"bandSticker": "bulb"` 换一个，`false` 去掉。
- 其它：`lang`（`"zh"` 默认 / `"en"`）、`music: {"file": "bgm.mp3", "gain": 0.4, "start": 0}`、`subtitles: "字幕.srt"`（每条变成普通字幕）、`footageGain`（原声音量，默认 1）、`sfxGain`、`name`（输出文件名）、`out`（输出文件夹，默认 `out/`）。

### 字幕类型

| `type` | 样子 | 必填 / 常用参数 |
|---|---|---|
| `pop` | 主花字：粗描边+立体投影，逐字弹跳 | `text`；`fill` a/b/c/paper，`fill2` 下半截换色，`sparkles`，`font` |
| `whisper` | （小声）内心OS，打字机出现 | `text`，`kicker` |
| `marks` | ? ! 一个个弹出（叮叮叮） | `text`（默认 "?"）；`marks: [{dx, dy, s, r, c}]` |
| `vertical` | 竖排字，从上往下掉 | `text`（2–7 字） |
| `badge` | ⚠ 警示条，条纹滚动 | `text`；`fill` |
| `burst` | 爆炸框里的大字（拟声、震惊） | `text`（2–5 字） |
| `ticket` | 票根贴纸 | `text`；`stub` 副票号；`fill` |
| `stamp` | 圆形印章 / 邮戳 | `text`（2–3 字），`ring` 外圈英文 |
| `nametag` | 本期嘉宾名牌 | `text`（名字），`kicker`，`sub`（XX担当） |
| `callout` | 标注：点+引线+标签 | `text`，`ax`、`ay`（指向哪里，原视频比例） |
| `stars` | 打分 | `score`（来自用户），`of`（默认 5），`label` |
| `pin` | 定位贴 | `text`（地点），`sub`（如 DAY 03） |
| `sticker` | 小贴纸 | `kind`：battery、meter、heart、sweat、anger、bulb、check、cross、arrow；`label`，`value`（电量/仪表 0–1），`angle`（箭头） |
| `subtitle` | 普通字幕条（解说） | `text` |
| `sparkle` / `focus` | 闪光点 / 集中线 | `rx`, `ry` / `inner` |

字体 `font`：`bold` 抖音美好体（默认）、`round` 站酷快乐体（可爱）、`impact` 站酷庆科黄油体（冲击）、`slant` 得意黑（OS）、`brush` 马善政毛笔（旅行标题）、`latin` Archivo（英文）。所有参数和默认值见 `references/caption-types.md`。

### 配色 `palette`

`cream-soda` 奶油汽水（默认：黄油黄、番茄红、薄荷）· `tomato-press` 番茄报纸（红、钴蓝，最“报纸”）· `mint-soda` 薄荷苏打（清爽）· `peach-oolong` 蜜桃乌龙（可爱、美妆、甜品）· `matcha-latte` 抹茶拿铁（美食、旅行、安静）· `classic` 原色综艺（高饱和电视感，用户明确要“很综艺很炸”时才用）· 自定义 `{"brand": "#2F6FD0", "second": "#E8553A"}`。

## 5. 检查、渲染、看结果

```bash
node $S/render.mjs captions.json --check    # 只跑检查，几秒钟
node $S/render.mjs captions.json --draft    # 半尺寸快速预览
node $S/render.mjs captions.json            # 正式渲染
```

输出在 `out/`：`<name>-9x16.mp4`（或 `-16x9` 等，H.264+AAC，-14 LUFS）、同名 `.jpg` 封面、`-sheet.jpg` 成片缩略图、`<name>.srt`、`<name>-resolved.json`（每条字幕的最终位置和时间）、`<name>-report.json`。

**渲染完一定打开 `-sheet.jpg` 看**：字有没有压住主体、梗点是不是对上了动作。不对就改 `captions.json` 重渲。最后把 mp4、封面和你写的字幕清单给用户。

| 退出码 / 提示 | 怎么改 |
|---|---|
| 1 `bad input` | 按列出的每一条改 spec（缺 `people`、`at`、`text`，时间超出视频等） |
| 2 | 缺 FFmpeg 或 Chrome，告诉用户安装 |
| 3 `read time` | 加长 `dur` 或删字 |
| 3 `safe area` | 往里挪（9:16 右侧 150 像素是点赞按钮，底部 400 像素是标题区），或减小 `size` |
| 3 `collision` | 同时出现的两条错开时间或位置 |
| 3 `covers subject` | 换位置，或删掉 `x`/`y` 让它自动避开 |
| 3 `contrast` | 那条加 `"rim": "ink"`（深色外描边），或挪到画面暗一点的地方 |
| 3 `glyphs` | 换提示里给出的字体，或换个说法 |
| 3 `numbers` | 用户没给的数字删掉，或问用户 |
| 3 `density` | 一次别超过 3 条（横屏 4 条）；大梗（爆炸框、定格）之间留够间隔 |
| 3 `low resolution` | 让用户换清晰的文件，或经用户同意加 `"allowLowRes": true` |
| 3 `loudness` | 很少见（渲染会自动把响度拉到 -14 LUFS）。若仍失败，多半是原声几乎无声：`footageGain` 最多调到 1.5，或加背景音乐 |

## English mode

Set `"lang": "en"`: captions default to Archivo Black and the rewind tag says REWIND. Same types, packs and checks; keep each caption short (2–4 words: "WAIT FOR IT", "chef's kiss", "?!"). Reaction captions comment on what happens; never invent quotes for real people.
