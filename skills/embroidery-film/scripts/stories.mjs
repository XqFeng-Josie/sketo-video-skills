// The story shapes: what each is for, how it ends, and where things sit in each format.
const G = (at, size, o = {}) => ({ at, size, ...o });
export const STORIES = {
  greeting: { about: "Something alone, then company: the picture fills up until everyone is there, and the words finish.", end: "table", tune: "spring", need: ["words"], slots: {
    "16:9": { over: G([0.7, 1.4], 8.8), main: G([1.25, -0.05], 4.6), beside: G([-2.55, -0.6], 2.8), path: G([-5.2, -1.86], 1.9), ground: G([0.45, -2.0], 9.3), sky: G([-3.6, 2.1], 3.4), words: G([0, -2.98], 1.45, { wide: 8.3 }), small: G([0, -3.92], 0.56, { wide: 5.2 }) },
    "9:16": { over: G([0.2, 3.5], 5.9), main: G([0.55, 1.35], 4.5), beside: G([-0.95, -1.25], 2.9), path: G([-2.75, -2.55], 1.3), ground: G([0.1, -2.7], 5.6), sky: G([-1.9, 3.5], 2), words: G([0, -4.4], 1.55, { wide: 5.6, line: 1, tall: 2.8 }), small: G([0, -5.95], 0.6, { wide: 4.4 }) },
    "4:5": { over: G([0.25, 2.5], 6.5), main: G([0.95, 0.75], 4.1), beside: G([-2.15, -0.1], 2.5), path: G([-3.2, -1.25], 1.4), ground: G([0, -1.4], 7), sky: G([-2.2, 2.6], 2), words: G([0, -2.65], 1.3, { wide: 6.6 }), small: G([0, -3.65], 0.54, { wide: 4.4 }) },
    "1:1": { over: G([0.3, 2.15], 6.8), main: G([1.0, 0.45], 4.1), beside: G([-2.35, 0], 2.5), path: G([-3.4, -1.15], 1.3), ground: G([0, -1.3], 7.8), sky: G([-2.5, 2.3], 2), words: G([0, -2.5], 1.3, { wide: 6.8 }), small: G([0, -3.45], 0.52, { wide: 4.6 }) } } },
  patch: { about: "A mark becomes a patch: it is sewn on felt, its edge is wrapped, and it turns out to sit where it belongs.", end: "jacket", tune: "trail", last: false, need: ["art"], slots: Object.fromEntries(["16:9", "9:16", "4:5", "1:1"].map((f) => [f, { art: G([0, 0.45], 4.3, { tall: 2.5 }), alone: G([0, 0], 4.7, { tall: 3.9 }), main: G([0, 0.45], 2.9), over: G([0, 0.2], 3.4), words: G([0, -1.42], 1.05, { wide: 3.9 }), small: G([0, -2.06], 0.42, { wide: 2.6 }) }])) },
  name: { about: "A name, letter by letter, with small company around it; the hoop goes up on the wall.", end: "wall", tune: "waltz", need: ["words"], slots: {
    "16:9": { over: G([0, 2.95], 7), words: G([0, 0], 4.1, { wide: 6.9 }), small: G([0, -2.3], 0.92, { wide: 5.6 }), last: G([0, -3.28], 0.8), left: G([-4.75, -0.95], 3.3), right: G([4.75, -0.95], 3.3), below: G([0, -2.95], 2.2), sky: G([0, 3.1], 5) },
    "9:16": { over: G([0, 3.3], 5.4), words: G([0, 0.65], 4.2, { wide: 6.6, tall: 3.6 }), small: G([0, -1.55], 0.86, { wide: 6 }), last: G([0, -5.3], 0.7), left: G([-1.75, -3.72], 2.9), right: G([1.75, -3.72], 2.9), below: G([0, -4.4], 3), sky: G([0, 5], 4) },
    "4:5": { over: G([0, 2.8], 5.2), words: G([0, 0.45], 3.9, { wide: 6.4 }), small: G([0, -1.4], 0.8, { wide: 5.8 }), last: G([0, -3.4], 0.6), left: G([-1.9, -3.05], 2.3), right: G([1.9, -3.05], 2.3), below: G([0, -3.4], 2.4), sky: G([0, 4], 4) },
    "1:1": { over: G([0, 2.65], 5.2), words: G([0, 0.25], 3.7, { wide: 7 }), small: G([0, -1.5], 0.76, { wide: 5.6 }), last: G([0, -3.2], 0.6), left: G([-1.9, -3], 2.1), right: G([1.9, -3], 2.1), below: G([0, -3.2], 2.2), sky: G([0, 3.8], 4) } },
    bare: { // no garland over it: the name on top, as large as it goes, its company below with the date between them
      "16:9": { words: G([0, 1.35], 3.9, { wide: 9.4, tall: 3.9 }), left: G([-4.1, -1.75], 3.6), right: G([3.95, -1.6], 3.9), small: G([0.1, -1.35], 0.95, { wide: 4.7 }), last: G([0, -2.6], 0.8) },
      "9:16": { words: G([0, 2.7], 4.4, { wide: 6.9, tall: 3.9 }), small: G([0, 0.55], 0.86, { wide: 6.2 }), left: G([-1.75, -2], 3.4), right: G([1.75, -2], 3.4), last: G([0, -4.4], 0.8) },
      "4:5": { words: G([0, 2.1], 4, { wide: 7.2, tall: 3.4 }), small: G([0, 0.3], 0.8, { wide: 6 }), left: G([-1.85, -1.8], 3.1), right: G([1.85, -1.8], 3.1), last: G([0, -3.7], 0.7) },
      "1:1": { words: G([0, 1.75], 3.8, { wide: 7.6, tall: 3.2 }), small: G([0, 0.1], 0.78, { wide: 6 }), left: G([-1.9, -1.8], 2.9), right: G([1.9, -1.8], 2.9), last: G([0, -3.4], 0.6) } },
    alone: Object.fromEntries(Object.entries({ // one drawing: large, with the name beside it or above it
      "16:9": [G([-3.35, -0.05], 5.3), { words: G([2.15, 0.55], 3.6, { wide: 5.9, tall: 3.6 }), small: G([2.15, -1.45], 0.88, { wide: 5.4 }), last: G([2.15, -2.75], 0.75) }],
      "9:16": [G([0, -2.1], 6), { words: G([0, 2.9], 4, { wide: 6.6, tall: 3.6 }), small: G([0, 1.05], 0.84, { wide: 6.2 }), last: G([0, -5.4], 0.7) }],
      "4:5": [G([0, -1.75], 4.9), { words: G([0, 2.35], 3.6, { wide: 7, tall: 3 }), small: G([0, 0.85], 0.78, { wide: 6 }), last: G([0, -4.1], 0.6) }],
      "1:1": [G([0, -1.65], 4.5), { words: G([0, 2], 3.4, { wide: 7.2, tall: 2.8 }), small: G([0, 0.62], 0.76, { wide: 6 }), last: G([0, -3.85], 0.55) }] }).map(([f, [at, rest]]) => [f, { ...rest, left: at, right: at, main: at, below: at }])),
    lone: { // and no second line under it: the name may be larger, and the last act comes closer
      "16:9": { words: G([2.2, 0.35], 4.6, { wide: 6.4, tall: 4 }), last: G([2.2, -2.15], 1.3) }, "9:16": { words: G([0, 2.6], 4.8, { wide: 7.2, tall: 4 }) },
      "4:5": { words: G([0, 1.95], 4.2, { wide: 7.4, tall: 3.4 }) }, "1:1": { words: G([0, 1.6], 4, { wide: 7.8, tall: 3.2 }) } } },
  words: { about: "A line someone would keep; a plant grows out of its last letter and flowers.", end: "table", tune: "felt", need: ["words", "grow"], slots: {
    "16:9": { words: G([-0.3, -0.75], 3, { wide: 9.4, line: 0.9, tall: 5.2 }), small: G([0, -3.4], 0.56, { wide: 5 }), left: G([-4.6, -1.9], 1.8), right: G([4.6, -1.9], 1.8), over: G([0, 2.9], 6), below: G([0, -3], 3) },
    "9:16": { words: G([0, -0.6], 1.75, { wide: 5.5, line: 0.96, tall: 6.4 }), small: G([0, -4.5], 0.56, { wide: 4.8 }), left: G([-1.8, -4], 1.8), right: G([1.8, -4], 1.8), over: G([0, 4.6], 5), below: G([0, -4.6], 3) },
    "4:5": { words: G([0, -0.5], 1.7, { wide: 6, line: 0.94, tall: 4.9 }), small: G([0, -3.6], 0.54, { wide: 4.8 }), left: G([-2.6, -2.9], 1.6), right: G([2.6, -2.9], 1.6), over: G([0, 3.5], 5), below: G([0, -3.7], 2.6) },
    "1:1": { words: G([0, -0.5], 1.7, { wide: 6.5, line: 0.94, tall: 4.4 }), small: G([0, -3.4], 0.52, { wide: 4.8 }), left: G([-2.8, -2.7], 1.6), right: G([2.8, -2.7], 1.6), over: G([0, 3.3], 5), below: G([0, -3.4], 2.6) } } },
  house: { about: "A house is drawn, then roof, door and garden; at the end the lights go on, with the names under it.", end: "frame", tune: "felt", last: false, need: ["words"], slots: {
    "16:9": { main: G([0, 0.7], 5), left: G([-4.3, 0.65], 3.6), right: G([4.4, 0.5], 3.4), ground: G([0, -1.57], 12.4), sky: G([-2.6, 3.1], 5), words: G([0, -2.6], 1.35, { wide: 8.8 }), small: G([0, -3.68], 0.6, { wide: 6.6 }) },
    "9:16": { main: G([0, 1.75], 6.2), left: G([-3.1, 0.2], 1.85), right: G([3.1, 0.2], 1.85), ground: G([0, -0.95], 7.4), sky: G([0, 5.3], 5), words: G([0, -2.95], 1.9, { wide: 7, line: 1, tall: 3 }), small: G([0, -5.2], 0.76, { wide: 6.6 }) },
    "4:5": { main: G([0, 1.25], 5.2), left: G([-3.2, 0.3], 2), right: G([3.2, 0.3], 2), ground: G([0, -1.1], 8), sky: G([0, 4.2], 5), words: G([0, -2.75], 1.3, { wide: 7.2 }), small: G([0, -3.9], 0.58, { wide: 6 }) },
    "1:1": { main: G([0, 0.95], 5), left: G([-3.5, 0.2], 2.2), right: G([3.5, 0.2], 2.2), ground: G([0, -1.3], 8.8), sky: G([0, 3.7], 5), words: G([0, -2.7], 1.25, { wide: 7.6 }), small: G([0, -3.8], 0.64, { wide: 6.6 }) } } },
  sampler: { about: "Small pictures in rows, one for each month or chapter; the last square closes the border.", end: "frame", tune: "waltz", last: false, need: ["squares"], slots: { "16:9": { words: G([0, -3.35], 1.05, { wide: 9.6 }) }, "9:16": { words: G([0, -5.55], 1.2, { wide: 6.4, tall: 2, line: 0.96 }) }, "4:5": { words: G([0, -4.35], 1.1, { wide: 7.2, tall: 2, line: 0.96 }) }, "1:1": { words: G([0, -4.0], 1.1, { wide: 7.9, tall: 2, line: 0.96 }) } } },
};
/** How many squares lie across, for each format. */
export const GRID = { "16:9": (n) => (n <= 5 ? n : n === 6 || n === 9 ? 3 : n === 10 ? 5 : 4), "9:16": (n) => (n <= 3 ? 1 : n <= 10 ? 2 : 3), "4:5": (n) => (n <= 4 ? 2 : 3), "1:1": (n) => (n <= 4 ? 2 : n <= 9 ? 3 : 4) };
