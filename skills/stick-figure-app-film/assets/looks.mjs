// Four looks. Each changes his clothes, the kind of pointer, the marks, the card stock and the shadow, never the story.
export const LOOKS = {
  mittens: { about: "red bobble hat and mittens, a white glove, brush-pen knock lines and little dust clouds", wear: { head: { item: "beanie", color: "#D6472F" }, hands: { item: "mittens", color: "#D6472F" }, feet: { item: "sneakers", color: "#2B2B30" } },
    ink: "#1A1B20", line: 2.5, pull: "knit", pointer: { skin: "#FFFFFF", cuff: "#1A1B20" }, marks: "brush", star: "#F2B63C", board: { d: 7, side: "#F4F0E8", rim: "#CCC5B9" }, shadow: { kind: "soft", color: "56,42,30", a: 0.4 }, dot: "#D6472F" },
  pixel: { about: "cobalt cap and trainers, a big-pixel computer hand, square marks, a hard flat shadow", wear: { head: { item: "cap", color: "#2F55B8" }, feet: { item: "sneakers", color: "#2F55B8" } },
    ink: "#16181D", line: 2.7, pull: "cloth", pointer: { skin: "#FFFFFF", cuff: null, pixel: 3.1 }, marks: "square", star: "#F08A5D", board: { d: 6, side: "#FFFFFF", rim: "#16181D" }, shadow: { kind: "hard", color: "22,24,29", a: 0.2 }, dot: "#2F55B8" },
  rubber: { about: "striped sleeping cap and wellies, a yellow rubber glove with a long cuff, drops and splashes, thick foam cards", wear: { head: { item: "stocking", color: "#2F7D62" }, feet: { item: "boots", color: "#2F7D62" } },
    ink: "#24211C", line: 2.5, pull: "stripes", pointer: { skin: "#F3C63F", cuff: "#F3C63F", long: true }, marks: "drops", drop: "#6DB2CF", star: "#E9785A", board: { d: 10, side: "#FBF7EC", rim: "#D3CAB5" }, shadow: { kind: "soft", color: "44,48,36", a: 0.36 }, dot: "#2F7D62" },
  ink: { about: "plum beret, scarf and strap shoes, a solid black glove with white seams, wedge marks, a ruled print shadow", wear: { head: { item: "beret", color: "#7E3A5C" }, neck: { item: "scarf", color: "#7E3A5C" }, feet: { item: "mary-janes", color: "#1F1C1E" } },
    ink: "#19161A", line: 2.9, pull: "cloth", pointer: { skin: "#1D1A1F", cuff: "#F6F2EC", seam: "#F6F2EC" }, marks: "wedge", star: "#D9A441", board: { d: 5, side: "#F7F4EE", rim: "#19161A" }, shadow: { kind: "ruled", color: "25,22,26", a: 0.55 }, dot: "#7E3A5C" },
};
/** The look with the user's own colours on top: `hat` dresses him, `accent` (a brand's) also marks the name's full stop. */
export function lookFor(name, { hat = null, accent = null } = {}) { const L = structuredClone(LOOKS[name] ?? LOOKS.mittens), c = hat ?? accent; if (c) { const old = L.wear.head.color; for (const w of Object.values(L.wear)) if (w.color === old) w.color = c; L.dot = c; } L.name = name; return L; }
