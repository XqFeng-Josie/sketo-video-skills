// Lists the tests tell: ordinary ones and the awkward ones.
export const src = "test figure";
const t = (name, model, size, way = "height", more = {}) => ({ name, model, [way]: size, source: src, ...more });
export const LISTS = {
  climb: { title: "How tall|is tall?", things: [t("Rice grain", "rice", "7 mm"), t("Golf ball", "golf-ball", "42.7 mm"), t("Banana", "banana", "19 cm"), t("You", "woman", "1.7 m", "height", { you: true }), t("Giraffe", "giraffe", "5.5 m"), t("Blue whale", "whale", "30 m"), t("Eiffel Tower", "tower", "330 m"), t("Everest", "everest", "8,849 m")], end: { kind: "pin", line: "You are|down here." } },
  back: { title: "Rice to rocket", things: [t("Rice grain", "rice", "7 mm"), t("Banana", "banana", "19 cm"), t("Bus", "bus", "4.4 m"), t("Saturn V", "saturn-v", "110.6 m")], end: { kind: "back", line: "All of it in one move." } },
  row: { title: "Rockets", things: [t("Electron", "electron", "18 m"), t("Soyuz-2", "soyuz", "46.3 m"), t("Space Shuttle", "space-shuttle", "56.1 m"), t("Falcon 9", "falcon", "70 m"), t("Saturn V", "saturn-v", "110.6 m")], end: { kind: "lift-off", line: "Off it goes." } },
  beside: { title: "Dinosaurs|beside you", beside: { name: "You", model: "child", height: "1.3 m" }, things: [t("Velociraptor", "velociraptor", "1.8 m", "length"), t("Triceratops", "triceratops", ["8 m", "9 m"], "length"), t("Tyrannosaurus rex", "tyrannosaurus", "12 m", "length", { about: true }), t("Chicken", "hen", "40 cm")], end: { kind: "together", line: "One of them is still here." } },
  school: { title: "How big were|dinosaurs, really?", beside: { name: "Me", model: "man", height: "1.68 m" }, things: [t("Velociraptor", "velociraptor", "1.8 m", "length"), t("Stegosaurus", "stegosaurus", ["8.5 m", "9 m"], "length"), t("T. rex", "tyrannosaurus", "12 m", "length", { about: true }), t("Brachiosaurus", "brachiosaurus", "22 m", "length", { about: true, beat: "long" }), t("Chicken", "hen", "40 cm")], end: { kind: "stay", line: "Birds are the dinosaurs|that are still around." } },
  three: { things: [t("Cat", "cat", "40 cm"), t("Giraffe", "giraffe", "5.5 m"), t("Blue whale", "whale", "30 m")] },
  fourteen: { things: [["Tab icon", "tab-icon", "4.2 mm"], ["Rice", "rice", "7 mm"], ["Golf ball", "golf-ball", "42.7 mm"], ["Phone", "phone", "15 cm"], ["Cat", "cat", "40 cm"], ["Poster", "poster", "1.1 m"], ["Woman", "woman", "1.7 m"], ["Bus", "bus", "4.4 m"], ["Billboard", "billboard", "7 m"], ["Whale", "whale", "30 m"], ["Saturn V", "saturn-v", "110.6 m"], ["Eiffel Tower", "tower", "330 m"], ["Burj Khalifa", "burj", "828 m"], ["Everest", "everest", "8,849 m"]].map((v) => t(...v, "height", { beat: "quick" })) },
  close: { things: [t("Mia", "woman", "1.65 m"), t("Ben", "man", "1.73 m"), t("Ada", "woman", "1.75 m"), t("Tom", "man", "1.83 m")] },
  lengths: { title: "How long?", things: [t("Titanic", "ocean-liner", "269 m", "length"), t("Ferry", "ocean-liner", "186 m", "length"), t("Cruise ship", "ocean-liner", "365 m", "length")], end: { kind: "stay", line: "Longer than ever." } },
  names: { things: [t("The Leaning Tower of Pisa, before it leaned", "tower", "56 m"), t("Great Pyramid with its lost top", "everest", "146.6 m"), t("One Hundred and One Taipei", "burj", "508 m")] },
  imperial: { units: "imperial", things: [t("Banana", "banana", "7.5 in"), t("You", "woman", "5 ft 6 in"), t("Giraffe", "giraffe", "18 ft"), t("Blue whale", "whale", "98 ft")] },
  chinese: { title: "有多高？", second: false, things: [t("米粒", "rice", "7 mm"), t("香蕉", "banana", "19 cm"), t("你", "man", "1.75 m", "height", { you: true }), t("长颈鹿", "giraffe", "5.5 m"), t("蓝鲸", "whale", "30 m"), t("埃菲尔铁塔", "tower", "330 m")], end: { kind: "pin", line: "你在这里。" } },
};
/** The formats each list is told in. Very long names are for 16:9: elsewhere the skill says that they don't fit. */
export const FORMATS = { names: ["16:9"], fourteen: ["16:9"] };
export const ALL = ["16:9", "9:16", "1:1"];
