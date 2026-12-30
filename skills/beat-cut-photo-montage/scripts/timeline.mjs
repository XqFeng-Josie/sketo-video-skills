// Text timeline. Pure: no I/O, never throws on user input.
import { barIndices } from "./rhythm.mjs";
//
// buildTimeline turns planned shots (planCuts) and the film's text into sections and text spans:
//   title hold   the title only
//   body + flash anchor phrases 1..n−1 spread evenly over the body and flash bars together, changing on
//                downbeats (the last one may start in the flash run); a caption on every body shot of 2 beats or more
//   end hold     phrase n, endLine and cta
// Every span starts and ends on a shot boundary or a downbeat frame (round(seconds × fps)).

const SECTION_OF = { hold: "title", slow: "body", fast: "body", flash: "flash", end: "end" };
const ORDER = ["title", "body", "flash", "end"];
const EPS = 1e-6;

// Downbeat frames on the planner's own bars (barIndices), so phrases change where the cuts do.
function downbeatFrames(beats, downbeats, beatsPerBar, fps) {
  return barIndices(beats, downbeats, beatsPerBar).bars.map((k) => Math.round(beats[k] * fps));
}

// Whole beats a shot spans on the beat grid (sub-beat flash shots count 0 or 1).
function beatCount(shot, beats) {
  return beats.filter((b) => b >= shot.start - EPS && b < shot.end - EPS).length;
}

const clean = (s) => (typeof s === "string" && s.trim() ? s.trim() : null);

/**
 * @param {{ shots: Array<{i:number,start:number,end:number,startFrame:number,endFrame:number,kind:string}>,
 *           downbeats: number[], beats: number[], beatsPerBar?: number, fps?: number, title?: string, words?: string[],
 *           captions?: Array<string|undefined>, endLine?: string, cta?: string }} input
 * @returns {{ sections: Array<{name:string,startFrame:number,endFrame:number,shotIdx:number[]}>,
 *             texts: Array<{role:string,text:string,startFrame:number,endFrame:number,shotIdx:number[],section:string}>,
 *             errors: string[] }}
 */
export function buildTimeline({ shots, downbeats, beats, beatsPerBar = 4, fps = 30, title, words = [], captions = [], endLine, cta }) {
  const errors = [];
  if (!Array.isArray(shots) || !shots.length) return { sections: [], texts: [], errors: ["no shots to put text on"] };

  // Sections: consecutive shots grouped by kind.
  const sections = [];
  for (const s of shots) {
    const name = SECTION_OF[s.kind];
    if (!name) return { sections: [], texts: [], errors: [`unknown shot kind "${s.kind}"`] };
    const last = sections.at(-1);
    if (last && last.name === name) {
      last.endFrame = s.endFrame;
      last.shotIdx.push(s.i);
    } else sections.push({ name, startFrame: s.startFrame, endFrame: s.endFrame, shotIdx: [s.i] });
  }
  sections.sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));
  const sec = (name) => sections.find((s) => s.name === name);
  const shotsIn = (from, to) => shots.filter((s) => s.startFrame < to && s.endFrame > from).map((s) => s.i);

  const texts = [];
  const span = (role, text, startFrame, endFrame, section) =>
    texts.push({ role, text, startFrame, endFrame, shotIdx: shotsIn(startFrame, endFrame), section });

  // Title: the hold only.
  const holdSec = sec("title");
  const t = clean(title);
  if (t && holdSec) span("title", t, holdSec.startFrame, holdSec.endFrame, "title");

  // Anchor phrases 1..n−1 spread over the body and flash bars together (targets over the combined span,
  // each moved to the nearest downbeat), so the flash run no longer holds the last body phrase alone.
  const phrases = (words ?? []).map(clean).filter(Boolean);
  const n = phrases.length;
  const body = sec("body");
  const flash = sec("flash");
  if (n >= 2) {
    if (!body) {
      errors.push(`${n} phrases but this film has no body: room for 1 phrase (on the end hold)`);
    } else {
      const runStart = body.startFrame;
      const runEnd = flash ? flash.endFrame : body.endFrame;
      const bars = downbeatFrames(beats ?? [0], downbeats, beatsPerBar, fps).filter((f) => f >= runStart && f < runEnd);
      if (!bars.includes(runStart)) bars.unshift(runStart);
      const nBars = bars.length;
      const where = flash ? "body and flash bars" : "body bars";
      if (n > nBars + 1) {
        errors.push(
          `${n} phrases but this film has only ${nBars} ${where}: room for ${nBars + 1} phrases ` +
            `(one per bar, plus the last on the end hold). Shorten the line or lengthen the film.`,
        );
      } else {
        const runLen = runEnd - runStart;
        const starts = [];
        for (let k = 1; k <= n - 1; k++) {
          const target = runStart + ((k - 1) * runLen) / (n - 1);
          let best = bars[0];
          for (const d of bars) if (Math.abs(d - target) < Math.abs(best - target)) best = d;
          starts.push(best);
        }
        if (starts.some((s, k) => k && s <= starts[k - 1])) {
          errors.push(`${n} phrases cannot each hold a whole bar over ${nBars} ${where}; use fewer phrases`);
        } else {
          starts.forEach((s, k) => {
            const end = k + 1 < starts.length ? starts[k + 1] : runEnd;
            span("anchor", phrases[k], s, end, "body");
          });
        }
      }
    }
  }

  // Captions: body shots of 2 beats or more.
  if (body) {
    for (const i of body.shotIdx) {
      const c = clean((captions ?? [])[i]);
      const s = shots.find((x) => x.i === i);
      if (c && beatCount(s, beats ?? []) >= 2) texts.push({ role: "caption", text: c, startFrame: s.startFrame, endFrame: s.endFrame, shotIdx: [i], section: "body" });
    }
  }

  // End hold: phrase n, endLine, cta.
  const end = sec("end");
  if (end) {
    if (n >= 1) span("anchor", phrases.at(-1), end.startFrame, end.endFrame, "end");
    const e = clean(endLine);
    if (e) span("endLine", e, end.startFrame, end.endFrame, "end");
    const c = clean(cta);
    if (c) span("cta", c, end.startFrame, end.endFrame, "end");
  }

  if (errors.length) return { sections, texts: [], errors };
  return { sections, texts, errors };
}
