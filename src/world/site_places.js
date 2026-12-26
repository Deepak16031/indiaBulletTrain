// Where the special places are on a given date, how they are looked at and what is said about them. Always loaded, because the list of places needs it;
// what stands there (site_undersea.js, site_works.js) comes only when it is drawn. place(date) -> { key, s } | null, pose(at) -> a camera pose.
const S = 12050, YARD = 188489, FACE = 68225, X0 = 193, BEHIND = 9, AHEAD = 12;
export function sitePlaces(ctx) {
  const { sched, B, S0, NB } = ctx.build, { line } = ctx, at = s => line.at(s, {}), day = (k, i) => 2020 + sched[k][i] / 100, sOf = i => S0 + (i + .5) * B, a = {}, b = {};
  // ---- Thane Creek cut open. It is there in the finished world too: then with track and trains
  const creek = at(S), undersea = { id: 'undersea', name: 'Under Thane Creek: the tunnel cut open', R: 5200, s: S, place: () => ({ key: 'u', s: S }), open: () => ctx.director.mode === 'orbit' /* riding through, the tunnel is whole */,
    pose() { const h = Math.atan2(creek.tx, -creek.tz); return { x: creek.x + creek.tx * -14, y: -25, z: creek.z + creek.tz * -14, d: 132, yaw: h - Math.PI / 2 + .5, pitch: .235, fov: 44 }; },
    note: 'The position of the machine is illustrative: NHSRCL has not published the metres bored. The strata are representative, not a borehole log. The model of the machine is about 56 m long; the real one, with all its backup, is 96 m.' };
  // ---- the launching gantry: the best front at a date, with free piers ahead, nearly straight, piers tall enough to read, away from tunnels and stations
  const front = (i, d) => day('g', i) > d && day('g', i - 1) <= d && day('g', i - 2) <= d && day('g', i - 3) <= d;
  function score(i, d) { let run = 0; while (run < 14 && day('p', i + run) <= d && day('g', i + run) > d) run++; if (run < 4) return -1; const s = sOf(i); for (let k = -BEHIND; k <= AHEAD; k++) if (line.kindAt(s + k * B) !== 'viaduct') return -1; if (line.stations.some(t => Math.abs(t.s - s) < 900)) return -1; line.at(s - 60, a); line.at(s + 100, b); const bend = Math.abs(a.yaw - b.yaw), h = b.y - b.ground; if (bend > .034) return -1; return run * .35 + Math.min(h, 20) * .4 - bend * 60; }
  const launcher = (o, from, to /* chainage to search */) => { let cur = null; return { ...o, R: 4200, bayRev: 0,
    place(d) { if (cur !== null && front(cur, d)) return { key: 'g' + cur, s: sOf(cur), bay: cur }; let best = 0; cur = null; for (let i = Math.max(4, Math.floor(from / B)); i < Math.min(NB - 20, to / B); i++) if (front(i, d)) { const q = score(i, d); if (q > best) { best = q; cur = i; } } return cur === null ? null : { key: 'g' + cur, s: sOf(cur), bay: cur }; },
    pose(p) { const q = at(p.s), h = Math.atan2(q.tx, -q.tz); return { x: q.x + q.tx * 4, y: q.y + 1, z: q.z + q.tz * 4, d: 108, yaw: h + 2.28, pitch: .1, fov: 42 }; },
    note: 'Girders are going up in this district now. The exact bay is modelled so that the totals match the reported kilometres, and the cycle is shortened: a real gantry needs hours for one span.' }; };
  // ---- the Narmada bridge: the next span to grow, and the wells still being sunk
  const br = line.bridges.find(q => q.name === 'Narmada'), i0 = Math.ceil((br.s - br.len / 2) / B), i1 = Math.floor((br.s + br.len / 2) / B);
  const narmada = { id: 'narmada-site', name: 'Narmada: bridging 1.4 km of river', R: 4200, bayRev: 0, s: br.s,
    place(d) { if (d < 2025.6 || d >= day('g', i1 - 1)) return null; let i = i0; while (i < i1 && day('g', i) <= d) i++; const well = []; for (let k = i0; k <= i1; k++) if (day('p', k) > d) well.push(k); return { key: 'n' + i + ':' + well.length, s: S0 + i * B, bay: i, wells: well.slice(0, 4) }; },
    pose(p) { const q = at(p.s || br.s), h = Math.atan2(q.tx, -q.tz); return { x: q.x + q.tx * 34, y: q.y - 7, z: q.z + q.tz * 34, d: 128, yaw: h + .9, pitch: .15, fov: 42 }; },
    note: 'Counts of wells and spans are reported figures for July 2026. Which well stands where, the barges and the method shown are illustrative.' };
  const yard = { id: 'casting-yard', name: 'Casting yard: 40 m girders in rows', R: 3600, s: YARD, place: d => d > 2021.9 && d < 2028.4 ? { key: 'yard', s: YARD } : null,
    pose() { const q = at(YARD), h = Math.atan2(q.tx, -q.tz), k = X0 - 8, m = -62; return { x: q.x - q.nx * k + q.tx * m, y: q.ground + 4, z: q.z - q.nz * k + q.tz * m, d: 205, yaw: h + .5, pitch: .24, fov: 44 }; },
    note: 'The place is mapped in OpenStreetMap. The layout of the yard and the number of girders in it are illustrative.' };
  // ---- mountain tunnel MT-4, until its last bay is bored
  const tun = line.meta.tunnels.find(t => t.name === 'MT-4'), mouth = at(FACE); let last = 0; for (let i = Math.ceil(tun.s0 / B); i < Math.floor(tun.s1 / B); i++) last = Math.max(last, day('p', i));
  const portal = { id: 'mountain-tunnel', name: 'Mountain tunnel MT-4: the working face', R: 3000, s: FACE, place: d => d > 2024.6 && d < last ? { key: 'mt4', s: FACE } : null,
    pose() { const h = Math.atan2(mouth.tx, -mouth.tz); return { x: mouth.x - mouth.tx * 40, y: mouth.y + 3.5, z: mouth.z - mouth.tz * 40, d: 74, yaw: h + Math.PI + .13, pitch: .1, fov: 42 }; },
    note: 'NHSRCL reported this tunnel nearly 60% excavated in June 2026. The cutting, the machines and the length of tunnel shown are illustrative.' };
  // ---- slab track: the last bay (going south) that is still bare while its neighbours to the north are done
  const t0 = Math.ceil(168500 / B), t1 = Math.floor(264600 / B), track = { id: 'track-laying', name: 'Laying slab track, Surat to Vapi', R: 3200, s: 211900, lampK: .13, bayRev: 0,
    place(d) { const t = i => day('t', i); for (let i = t1; i > t0 + 12; i--) if (t(i) > d - .002 && t(i + 1) < d - .002 && t(i + 2) < d - .002 && t(i - 6) > d - .002 && day('g', i) < d) return { key: 't' + (i >> 2), s: S0 + (i + 1) * B, bay: i }; return null; },
    pose(p) { const q = at(p.s), h = Math.atan2(q.tx, -q.tz); return { x: q.x - q.tx * 19, y: q.y + .8, z: q.z - q.tz * 19, d: 31, yaw: h + .4, pitch: .25, fov: 46 }; },
    note: 'The point where the track ends is modelled from the reported kilometres. The machine and the pace are illustrative: here one slab takes 16 seconds.' };
  return { undersea, launcher: launcher({ id: 'launcher', name: 'Launching a 970-tonne girder' }, 100000, 156000), narmada, yard, portal, track, launcher2: launcher({ tag: 'launcher-2' }, 270000, 420000) };
}
