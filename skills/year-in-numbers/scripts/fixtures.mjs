// Shared test data: a runner's year (made-up numbers).
const months = (vals) => vals.map((v, i) => ({ label: String(i + 1), value: v }));
export const RUNNER = {
  lang: "en", period: "2026", title: "A year on foot", name: "@lena.runs", palette: "paper",
  cards: [
    { type: "stat", label: "Kilometres run", value: 2040.6, unit: "km", note: "Up from 1,610 km in 2025" },
    { type: "series", label: "Every month", unit: "km", points: months([120, 98, 150, 171, 190, 205, 230, 260, 188, 176, 140, 112.6]) },
    { type: "calendar", label: "Days I ran", days: ["2026-01-01", "2026-01-02", "2026-01-03", "2026-03-10"] },
    { type: "top", label: "Longest runs", unit: "km", items: [{ name: "Lakeshore loop", value: 32 }, { name: "Hill repeats", value: 21.1 }, { name: "Bridge to bridge", value: 18 }] },
    { type: "ratio", label: "Where I ran", parts: [{ name: "Road", value: 31 }, { name: "Trail", value: 21 }] },
    { type: "stats", label: "Also", items: [{ label: "Races", value: 4 }, { label: "Pairs of shoes", value: 3 }] },
    { type: "quote", text: "The first kilometre lies to you.", source: "my training log" },
  ],
};
