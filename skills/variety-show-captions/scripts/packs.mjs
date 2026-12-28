// Use-case packs: each sets the rhythm (how captions move), density limits, default fonts per caption
// type and the sound set. The agent picks one from the request; the user can override any value.
// spring: [frequency, damping] for entrances (higher damping = less overshoot); stagger: seconds per char.

export const PACKS = {
  pets: {
    name: "萌宠日常 / 日常 vlog", en: "Pets and daily vlogs",
    spring: [15, 7], stagger: 0.06, idle: 1, gagGap: 4, maxOnScreen: { portrait: 3, landscape: 4 },
    fonts: { pop: "bold", vertical: "round", marks: "round", ticket: "round" },
    words: ["今日份快乐", "（小声）……", "???", "空气突然安静", "本期嘉宾 · XX担当", "绝绝子", "下期见~"],
    sfxGain: 1,
  },
  food: {
    name: "美食试吃 / 探店", en: "Food tasting",
    spring: [17, 8], stagger: 0.05, idle: 0.8, gagGap: 3, maxOnScreen: { portrait: 3, landscape: 4 },
    fonts: { pop: "bold", burst: "impact", callout: "bold" },
    words: ["嗦!", "咔嚓", "灵魂酱汁", "好吃指数 ★★★★☆", "一口入魂", "吃到跺脚"],
    sfxGain: 1,
  },
  unboxing: {
    name: "开箱测评", en: "Unboxing and reviews",
    spring: [20, 12], stagger: 0.035, idle: 0.3, gagGap: 5, maxOnScreen: { portrait: 3, landscape: 4 }, noShake: true,
    fonts: { pop: "bold", callout: "bold", stamp: "impact" },
    words: ["开箱!", "做工", "接口", "✓ 优点", "✗ 缺点", "值不值?"],
    sfxGain: 0.8,
  },
  travel: {
    name: "旅行 / city walk", en: "Travel",
    spring: [12, 7], stagger: 0.08, idle: 0.6, gagGap: 6, maxOnScreen: { portrait: 3, landscape: 4 },
    fonts: { pop: "brush", pin: "bold", stamp: "impact" },
    words: ["出发!", "📍 地点 · DAY 1", "在路上", "（窗外）……", "这也太好看了吧"],
    sfxGain: 0.8,
  },
  game: {
    name: "游戏 / 反应", en: "Game and reaction clips",
    spring: [22, 9], stagger: 0.03, idle: 1, gagGap: 2, maxOnScreen: { portrait: 3, landscape: 4 },
    fonts: { pop: "impact", burst: "impact", badge: "impact" },
    words: ["名场面", "预判了!!", "?!", "操作拉满", "对面：……（游戏角色）", "连杀 x3"],
    sfxGain: 1,
  },
  shop: {
    name: "店铺推广", en: "Shop promos",
    spring: [18, 10], stagger: 0.04, idle: 0.5, gagGap: 4, maxOnScreen: { portrait: 3, landscape: 4 }, beats: true,
    fonts: { pop: "bold", ticket: "bold", badge: "impact" },
    words: ["新店开业", "限时", "价格（用户给的）", "地址见评论区", "营业时间（用户给的）"],
    sfxGain: 0.9,
  },
};
export const PACK_IDS = Object.keys(PACKS);
/** A small corner sticker per pack, kept in the empty band of a 9:16 band version so it never looks dead. */
export const PACK_STICKER = { pets: "heart", food: "heart", unboxing: "check", travel: "arrow", game: "anger", shop: "bulb" };

/** Default font per caption type when neither the caption nor the pack says. */
export const TYPE_FONTS = {
  pop: "bold", whisper: "slant", marks: "round", vertical: "round", badge: "impact", burst: "impact", ticket: "round",
  stamp: "impact", nametag: "bold", callout: "bold", stars: "bold", pin: "bold", subtitle: "bold", bug: "bold", sticker: "bold",
};
export const fontFor = (cap, pack, lang) => (cap.font ?? (lang === "en" ? "latin" : PACKS[pack]?.fonts?.[cap.type] ?? TYPE_FONTS[cap.type] ?? "bold"));
