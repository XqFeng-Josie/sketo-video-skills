// The looks: a cloth, seventeen threads that have the same names in every look, and the place the work lies in.
const T = (s) => Object.fromEntries(s.trim().split(/\s+/).map((q) => q.split("=")));
export const NAMES = ["ink", "snow", "wool", "stone", "bark", "leaf", "moss", "sage", "red", "rose", "blush", "plum", "gold", "honey", "sky", "navy", "sun"];

export const LOOKS = {
  vermilion: {
    about: "red linen, gold and plum blossom",
    cloth: { weave: "linen", color: "#bd2d27", second: "#ab2320" }, words: "gold", soft: "blush",
    threads: T("ink=#2b1718 snow=#fdf3e6 wool=#f3e7cf stone=#d9c4a2 bark=#4a2a24 leaf=#6f8a5a moss=#3d5b42 sage=#a3b588 red=#f0744d rose=#f09a92 blush=#fbdfd6 plum=#6a1722 gold=#eab64e honey=#bd7f2c sky=#94bcc2 navy=#1f2c47 sun=#f7d480"),
    hoop: "#d9b27c", place: { kind: "wood", color: "#e9dfcf" }, light: { color: "#fff0dc", side: -1 },
  },
  garden: {
    about: "natural linen, garden colors",
    cloth: { weave: "linen", color: "#f1efe6", second: "#e3e0d4" }, words: "navy", soft: "moss",
    threads: T("ink=#20232b snow=#fbf9f2 wool=#f1ead9 stone=#b9ae99 bark=#6a4a35 leaf=#557a4c moss=#33543f sage=#8fa47a red=#b7352a rose=#dc6f63 blush=#f0b9ad plum=#6d1a2a gold=#dba33a honey=#a96f28 sky=#6f9cc4 navy=#23406b sun=#eec14f"),
    hoop: "#c99b62", place: { kind: "wood", color: "#8fa9b5" }, light: { color: "#fff3e2", side: -1 },
  },
  workwear: {
    about: "indigo denim, white and mustard",
    cloth: { weave: "twill", color: "#33496b", second: "#c9d0d6" }, words: "snow", soft: "gold",
    threads: T("ink=#141a26 snow=#f7f4ea wool=#ece3cf stone=#b8bdc0 bark=#7a4a2e leaf=#7f9a5e moss=#4c6b4a sage=#b5c39a red=#cf4a30 rose=#e58468 blush=#f3c6b1 plum=#7d2436 gold=#e2a32f honey=#b0752a sky=#8fb7d4 navy=#1a2740 sun=#f3c95c"),
    hoop: "#b9854f", place: { kind: "wood", color: "#caa77f" }, light: { color: "#fff4e6", side: -1 },
  },
  whitework: {
    about: "pale blue cotton, white thread",
    cloth: { weave: "cotton", color: "#7da3c6", second: "#7198bc" }, words: "snow", soft: "snow",
    threads: T("ink=#1d3654 snow=#ffffff wool=#f6f8f8 stone=#dfe8ee bark=#e4ebef leaf=#f2f6f6 moss=#dbe6ec sage=#ffffff red=#ffffff rose=#f4f7fa blush=#e6eef4 plum=#d3e0ea gold=#f3f0e6 honey=#dcdcd2 sky=#d9e6f0 navy=#4d6d90 sun=#ffffff"),
    hoop: "#f3efe6", place: { kind: "plaster", color: "#eef1f0" }, light: { color: "#fff8ee", side: -1 },
  },
  forest: {
    about: "green felt, thick wool",
    cloth: { weave: "felt", color: "#2c5142", second: "#2c5142" }, words: "wool", soft: "sun", weight: 1.35,
    threads: T("ink=#17211d snow=#f8f1e0 wool=#efe3ca stone=#c4b596 bark=#8a5a3a leaf=#8fae5f moss=#5d8a5c sage=#b9cc92 red=#d2502f rose=#e9907a blush=#f5cdbb plum=#8c2f45 gold=#e3a336 honey=#b5722b sky=#8cc0c9 navy=#1e3350 sun=#f4cb5e"),
    hoop: "#a87443", place: { kind: "wood", color: "#b98f64" }, light: { color: "#fff1dc", side: -1 },
  },
  velvet: {
    about: "plum velvet, bright silks",
    cloth: { weave: "velvet", color: "#572046", second: "#572046" }, words: "sun", soft: "blush",
    threads: T("ink=#241022 snow=#fff6ee wool=#fbe8da stone=#cdb3bd bark=#a9756a leaf=#7fc0a2 moss=#4d9a86 sage=#b7dcc0 red=#f2663f rose=#f58fa0 blush=#fcd0cc plum=#a13a72 gold=#f0b84a honey=#c98631 sky=#9cc7ea navy=#3a2f6b sun=#fbd987"),
    hoop: "#c9a04e", place: { kind: "plaster", color: "#e8c9c3" }, light: { color: "#fff2e4", side: -1 },
  },
  gingham: {
    about: "mint gingham, coral and navy",
    cloth: { weave: "gingham", color: "#8cc0ab", second: "#f7f8f3" }, words: "navy", soft: "red",
    threads: T("ink=#1f2a3a snow=#ffffff wool=#fbf5e8 stone=#c3c6bd bark=#8a5a41 leaf=#3f8a5f moss=#27614a sage=#8bbf8c red=#e2523b rose=#f0857a blush=#f9c4bb plum=#9c2f4c gold=#eeaf3c honey=#bf7f2d sky=#6aaedb navy=#20426f sun=#f8cf55"),
    hoop: "#e2bf8c", place: { kind: "plaster", color: "#f3dcd2" }, light: { color: "#fff6ea", side: -1 },
  },
  market: {
    about: "yellow cotton, cobalt and tomato",
    cloth: { weave: "cotton", color: "#f0b732", second: "#e6aa24" }, words: "navy", soft: "red",
    threads: T("ink=#1b1f3a snow=#fffdf6 wool=#fdf2dc stone=#d6b98a bark=#7a4526 leaf=#2f8a57 moss=#1f6146 sage=#8dbb6c red=#d9402a rose=#ef7f6b blush=#fbcdbd plum=#8e2444 gold=#fff0c4 honey=#c06a1c sky=#5fa9d8 navy=#1f3fa0 sun=#fff3cf"),
    hoop: "#c98f55", place: { kind: "wood", color: "#dfe6e4" }, light: { color: "#fff6e8", side: -1 },
  },
};
