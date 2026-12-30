// The way the view takes: from stop to stop, wider or closer, without a cut.
import { clamp, smooth } from "./blend/scene.mjs";

/**
 * stops: [{ z: units a metre, m: the metre in the middle of the picture, arrive, leave }], in order of time.
 * While it rests it still creeps a little towards where it goes next; at the end it comes to rest for good.
 */
export function route(stops, seconds, { drift = 0.035, still = 0.02, calm = 0 } = {}) {
  const last = stops.at(-1), endZ = (t) => last.z * Math.exp(still * (1 - clamp((t - last.arrive) / (seconds - last.arrive))) ** 2), fixed = last.m + calm / last.z;
  const end = (t) => { const z = endZ(t); return { z, m: fixed - ((fixed - last.m) * last.z) / z }; };
  return (t) => {
    let i = 0; while (i < stops.length - 1 && t >= stops[i + 1].arrive) i++;
    if (i === stops.length - 1) return end(t);
    const a = stops[i], b = stops[i + 1], to = i + 2 === stops.length ? end(last.arrive) : b, ln0 = Math.log(a.z), ln1 = Math.log(to.z), far = Math.abs(ln0 - ln1);
    const e = far > 0.1 ? Math.min(0.1, (drift / far) * (i ? 1 : 0.6)) : 0.05, p = e * clamp((t - a.arrive) / (b.arrive - a.arrive)) + (1 - e) * smooth((t - a.leave) / (b.arrive - a.leave));
    if (far < 0.02) { const z = Math.exp(ln0 + (ln1 - ln0) * p); return { z, m: a.m + (to.m - a.m) * p }; }
    const z = Math.exp(ln0 + (ln1 - ln0) * p), fix = (a.m * a.z - to.m * to.z) / (a.z - to.z); // the one place that stays put while the picture widens
    // a move to the side with hardly any zoom would swing far out round that place, so it goes straight instead
    const straight = a.m + (to.m - a.m) * p, k = clamp((far - 0.02) / 0.5); return { z, m: k >= 1 ? fix - ((fix - a.m) * a.z) / z : straight + (fix - ((fix - a.m) * a.z) / z - straight) * k };
  };
}
