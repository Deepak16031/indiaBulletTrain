// The eight coaches of the party train, one walkable floor. One coordinate for all: metres in the home coach (index 4, the Adda), +z to the front.
// Coach i is centred at z = (4 - i) * 25. The server uses the same numbers to keep riders on the floor (server/logic.js). No imports: node reads it too.
export const PITCH = 25, HOME = 4, END = 11.9; // between two coaches, the coach with the rug and Chai Point, from the middle of a coach to its end wall
export const COACHES = [['front', 'Front lounge', '#2f7fd0'], ['library', 'Reading room', '#b8743a'], ['seats', 'Window seats', '#1fa39a'], ['games', 'Games room', '#d8452f'], ['adda', 'Adda', '#ffc81f'], ['dining', 'Dining car', '#ee7d1f'], ['stage', 'Stage', '#c23b8f'], ['tail', 'Garden lounge', '#3f9a4a']].map(([id, name, color], i) => ({ i, id, name, color, z: (HOME - i) * PITCH }));
export const N = COACHES.length, zOf = i => (HOME - i) * PITCH, coachOf = z => Math.max(0, Math.min(N - 1, Math.round(HOME - z / PITCH)));
// A seat's number in the whole train: the Adda keeps 0, 1, 2 ..., the others count from 100 * (coach + 1). Pages from before the train was connected know no such seat and let the rider stand
export const seatNo = (i, k) => i === HOME ? k : 100 * (i + 1) + k, seatOf = s => s < 0 ? null : s < 100 ? [HOME, s] : s < 100 * (N + 1) ? [Math.floor(s / 100) - 1, s % 100] : null;
export const SEAT_MAX = 100 * (N + 1) - 1, Z_MAX = zOf(0) + 12.2, Z_MIN = zOf(N - 1) - 12.2;

// Where a rider probably is. A page says where it is GOING (`mv`: a tap says it once, the stick every .28 s, a little ahead of itself), so whoever has to know the place
// in between (the engine during a round of Ticketless, through its hosts) moves an estimate towards the last target. Straight on: no furniture, no shut doors, no bolt.
//   tr = track(tr | null, mv, now)     a plain object, or null while nothing is known     spotAt(tr, now) -> { x, z } | null     now: seconds
//   placeAt(tr, now) -> { x, z, slack } | null     for the engine: slack = how many metres further they may really be (a bolt goes at double speed), 0 for who stands
// `stand` and `sit` are immediate, and so is the first word of a rider. The speeds are those of lounge.js.
//   track(tr, mv, now, area)     area = { lo, hi }, the coaches of a round of Ticketless while it is played: then nobody is anywhere at once. An estimate may be put right by what has been
// saved up at LIMIT (one and a half times a bolt), BANK metres at most: an honest page is never further off than that (a tap to walk, then a bolt: 10 m). The rest of the way it runs at LIMIT.
// Free: from outside the area into the Adda, which is what the page does with whoever is elsewhere when a round begins (lounge.js arrive()).     A `sit` far off is a way there, as a tap is
//   again(tr, now)     the same rider on a new socket: their page puts them back into the Adda, so what has been saved up since counts, up to AGAIN metres
const TAP_WALK = 1.75 * 1.25, TAP_RUN = 3.2, LONG = 26, LONG_RUN = 4.4 /* a tap further away than LONG */, STEP = 2.5, BEAT = .8 /* m, s: two words of the stick are never further apart */, LIMIT = 3.2 * 2 * 1.5, BANK = 15, AGAIN = 40;
const cm = v => Math.round(v * 100) / 100, saved = (tr, p, now, most) => Math.min(most, (tr.c ?? BANK) + Math.max(0, now - tr.at) * LIMIT - Math.hypot(p.x - tr.x, p.z - tr.z));
export const again = (tr, now) => tr ? { ...tr, ...spotAt(tr, now), at: now, c: saved(tr, spotAt(tr, now), now, AGAIN) } : null;
export function track(prev, mv, now, area) {
  const from = spotAt(prev, now), far = from && Math.hypot(mv?.x - from.x, mv?.z - from.z), out = i => i < area.lo || i > area.hi; if (!from || !area || out(coachOf(from.z)) && coachOf(mv?.z) === HOME) return word(prev, mv, now);
  const o = word(prev, mv.a === 'sit' && far > STEP ? { ...mv, a: far > 14 ? 'run' : 'walk' } : mv, now); if (!o || o === prev) return o;
  const have = saved(prev, from, now, Math.max(BANK, prev.c ?? 0)), d = Math.hypot(o.x - from.x, o.z - from.z), k = d > have ? Math.max(0, have) / d : 1;
  return k < 1 ? { ...o, x: cm(from.x + (o.x - from.x) * k), z: cm(from.z + (o.z - from.z) * k), v: LIMIT, c: 0 } : { ...o, c: cm(have - d) };
}
function word(prev, mv, now) {
  if (![mv?.x, mv?.z, now].every(Number.isFinite)) return prev || null;
  const tx = mv.x, tz = mv.z, from = spotAt(prev, now); if (!from || mv.a === 'stand' || mv.a === 'sit') return { x: tx, z: tz, tx, tz, v: 0, at: now, stick: false };
  const d = Math.hypot(tx - from.x, tz - from.z), stick = d <= STEP || prev.stick && now - prev.at <= BEAT && Math.hypot(tx - prev.tx, tz - prev.tz) <= STEP;
  const o = d > STEP && stick ? { x: prev.tx, z: prev.tz } : from; // a stick that is faster than the estimate (a bolt): they have reached what they said last
  return { x: o.x, z: o.z, tx, tz, v: mv.a === 'run' ? d > LONG ? LONG_RUN : TAP_RUN : TAP_WALK, at: now, stick };
}
export function placeAt(tr, now) { const p = spotAt(tr, now); return p && { ...p, slack: tr.v > 0 ? Math.round(100 * Math.min(Math.hypot(tr.tx - p.x, tr.tz - p.z), Math.max(0, now - tr.at) * tr.v)) / 100 : 0 }; }
export function spotAt(tr, now) {
  if (!tr) return null;
  const d = Math.hypot(tr.tx - tr.x, tr.tz - tr.z), k = tr.v > 0 && d > 0 ? Math.max(0, Math.min(1, (now - tr.at) * tr.v / d)) : 1;
  return { x: cm(tr.x + (tr.tx - tr.x) * k), z: cm(tr.z + (tr.tz - tr.z) * k) };
}
