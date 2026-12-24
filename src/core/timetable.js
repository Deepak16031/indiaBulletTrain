// Today's train: one simulated train that shuttles along the line day and night, by the clock in India.
// Its place is worked out from the time alone, so everybody who looks at the same moment sees the same train at the same spot. No server is involved.
// It leaves Mumbai at 12 and 6, and Sabarmati at 3 and 9, morning and evening, and calls at all twelve stations.
export const HALF = 10800, VMAX = 249 / 3.6 /* the B28's service speed */, ACC = .45, BRAKE = .55, DWELL = 60, TURN = 240 /* s after the arrival: the driver has walked to the other end */;
const DAY = 86400, IST = 19800;
function legsOf(stops) { // stops in running order: [{ id, s }]
  let t = 0; const legs = [];
  for (let i = 1; i < stops.length; i++) { const a = stops[i - 1], b = stops[i], d = Math.abs(b.s - a.s), v = Math.min(VMAX, Math.sqrt(2 * d * ACC * BRAKE / (ACC + BRAKE))), ta = v / ACC, tb = v / BRAKE, tc = (d - v * (ta + tb) / 2) / v; legs.push({ a, b, d, v, ta, tc, tb, t0: t, t1: t + ta + tc + tb }); t += ta + tc + tb + (i < stops.length - 1 ? DWELL : 0); }
  return legs;
}
export function makeTimetable(stations) {
  const up = legsOf([...stations].sort((a, b) => a.s - b.s)), down = legsOf([...stations].sort((a, b) => b.s - a.s)), end = l => l[l.length - 1].t1;
  if (end(up) + TURN > HALF) throw Error('timetable: the trip does not fit into three hours');
  // sec: seconds since 1970, may be a fraction
  function at(sec) {
    const day = Math.floor((sec + IST) / DAY) * DAY - IST, k = Math.floor((sec - day) / HALF), dep = day + k * HALF, t = sec - dep, north = k % 2 === 0, legs = north ? up : down, o = { dir: north ? 1 : -1, dep, arr: dep + end(legs), v: 0, acc: 0, dwell: 0, stand: null };
    if (t >= end(legs)) { const last = legs[legs.length - 1].b, turned = t >= end(legs) + TURN; o.s = last.s; o.stand = last.id; o.last = last.id; o.dwell = HALF - t; if (turned) { o.dir = -o.dir; o.dep = dep + HALF; o.arr = o.dep + end(north ? down : up); const n = (north ? down : up)[0]; o.next = n.b.id; o.eta = HALF - t + n.t1; o.waiting = true; } else { o.next = null; o.eta = 0; o.ended = true; } return o; }
    let i = 0; while (i < legs.length - 1 && t >= legs[i + 1].t0) i++; const L = legs[i], u = t - L.t0, x = u < L.ta ? ACC * u * u / 2 : u < L.ta + L.tc ? L.v * (L.ta / 2 + u - L.ta) : u < L.t1 - L.t0 ? L.d - BRAKE * (L.t1 - L.t0 - u) ** 2 / 2 : L.d;
    o.s = L.a.s + (L.b.s - L.a.s) * (x / L.d); o.last = L.a.id; o.next = L.b.id; o.eta = L.t1 - L.t0 - u; // eta: seconds to the next platform
    if (u < L.ta) { o.v = ACC * u; o.acc = ACC; } else if (u < L.ta + L.tc) o.v = L.v; else if (u < L.t1 - L.t0) { o.v = BRAKE * (L.t1 - L.t0 - u); o.acc = -BRAKE; } else { o.stand = o.last = L.b.id; const n = legs[i + 1]; o.dwell = n.t0 - t; o.next = n.b.id; o.eta = n.t1 - t; }
    return o;
  }
  // the next times the train stands at a station: [{ sec, dir }], soonest first
  function calls(id, sec, n = 3) { const out = [], day = Math.floor((sec + IST) / DAY) * DAY - IST; for (let k = -1; k < 24 && out.length < n; k++) { const legs = k & 1 ? down : up, dep = day + k * HALF, first = legs[0].a.id === id, L = legs.find(l => l.b.id === id); const t = first ? dep : L ? dep + L.t1 : null; if (t === null || t < sec) continue; if (L === legs[legs.length - 1]) continue; /* it ends here: the departure is the next entry */ out.push({ sec: t, dir: k & 1 ? -1 : 1 }); } return out; }
  return { at, calls, trip: end(up) };
}
export const clockText = sec => { const m = Math.floor((sec + IST) / 60) % 1440, h = Math.floor(m / 60), q = m % 60; return `${h % 12 || 12}${q ? ':' + String(q).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; };
