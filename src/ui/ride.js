// Riding: a small cab display. Speed, next station, what is under the train, and an honest word when the line isn't there yet.
import { h, icon, setText, num, metres, clamp } from './dom.js';
import { NAMES } from './names.js';
const SPEEDS = [[160, '160'], [249, '249'], [280, '280']];
export function makeRide(ctx, places, api) {
  const kmh = h('b', { class: 'kmh', text: '0' }), tape = h('div', { class: 'tape', 'aria-hidden': true }, h('i'), h('u'), ...[0, 80, 160, 240, 320].map(v => h('span', { style: `left:${v / 3.2}%`, text: v })));
  const nx = { en: h('b'), alt: h('span', { class: 'alt' }), dist: h('span', { class: 'dist' }), time: h('span', { class: 'dist' }) }, over = h('p', { class: 'over', role: 'status' }), ahead = h('p', { class: 'ahead' });
  const go = h('button', { type: 'button', class: 'btn main', onclick: () => { const T = ctx.train; T.run ? T.stop() : T.depart(); api.chime(T.run); paint(); } }), turn = h('button', { type: 'button', class: 'btn', onclick: () => { const T = ctx.train; T.dir = -T.dir; T.v = 0; paint(); } }, icon('swap'), h('span'));
  const seg = (label, opts, get, set) => { const bs = opts.map(([v, t, a]) => h('button', { type: 'button', 'aria-label': a, onclick: () => { set(v); paint(); } }, t)); const e = h('div', { class: 'seg', role: 'group', 'aria-label': label }, h('span', { class: 'seg-l', 'aria-hidden': true, text: label }), bs); e.paint = () => bs.forEach((b, i) => b.setAttribute('aria-pressed', String(opts[i][0] === get()))); return e; };
  const speed = seg('Top speed', SPEEDS.map(([v, t]) => [v, t, `${v} kilometres per hour`]), () => ctx.train.target, v => ctx.train.target = v), warp = seg('Time', [[1, '1×', 'Real time'], [5, '5×', 'Five times faster'], [20, '20×', 'Twenty times faster']], () => ctx.train.warp, v => ctx.train.warp = v);
  // on a phone the panel stays small so that the view is not covered; this opens the controls
  const more = h('button', { type: 'button', class: 'ride-more', 'aria-expanded': 'false', onclick: () => { const on = root.classList.toggle('more'); more.setAttribute('aria-expanded', String(on)); setText(more, on ? 'Less' : 'Controls'); } }, 'Controls');
  const root = h('section', { class: 'ride', 'aria-label': 'Ride', hidden: true },
    h('div', { class: 'ride-next' }, h('span', { class: 'lead', text: 'Next' }), h('div', { class: 'nm' }, nx.en, nx.alt), h('div', { class: 'nd' }, nx.dist, nx.time)),
    h('div', { class: 'ride-body' }, h('div', { class: 'ride-speed' }, kmh, h('span', { text: 'km/h' }), tape), h('div', { class: 'ride-where' }, over, ahead, h('p', { class: 'fine', text: 'Simulated. No trains run here yet.' })), more),
    h('div', { class: 'ride-ctl' }, h('div', {}, go, turn), h('div', {}, speed, warp)));
  function paint() { const T = ctx.train; if (!T) return; paint.r = T.run; paint.d = T.dir; go.replaceChildren(icon(T.run ? 'stop' : 'play'), T.run ? 'Stop' : 'Depart'); setText(turn.lastChild, T.dir > 0 ? 'Turn to Mumbai' : 'Turn to Ahmedabad'); speed.paint(); warp.paint(); }
  return { root, paint, update() { const T = ctx.train; if (!T) return; const v = T.v * 3.6; setText(kmh, String(Math.round(v))); tape.children[0].style.transform = `scaleX(${clamp(v / 320, 0, 1).toFixed(4)})`; tape.children[1].style.left = `${T.target / 3.2}%`;
    if (T.run !== paint.r || T.dir !== paint.d) paint();
    const n = T.next(); if (n) { const q = NAMES[n.id]; setText(nx.en, q.en); setText(nx.alt, [q.hi, q.gu].filter(Boolean).join('  ')); setText(nx.dist, n.d < 1000 ? `${num(Math.round(n.d / 10) * 10)} m` : `${num(n.d / 1000, 1)} km`); const c = T.target / 3.6, t = n.d / c + (T.v > 5 ? (c - T.v) / .9 : 60) + c / 1.1 * .5; setText(nx.time, !T.run ? (v > .5 ? 'Stopping' : 'Stopped') : T.dwell > 0 ? 'At the platform' : t < 75 ? 'Arriving' : `${Math.round(t / 60)} min`); } else { setText(nx.en, 'End of the line'); setText(nx.alt, ''); setText(nx.dist, ''); setText(nx.time, ''); }
    const d = ctx.clock.date, b = places.parts(T.s, d), at = places.at(T.s), built = !b || b.g; root.classList.toggle('light', !built);
    const what = at ? at.kind === 'station' ? `${at.name} station` : `${at.name}, ${metres(at.len)}` : null, state = !b ? '' : !built ? (b.tunnel ? 'This tunnel isn’t bored here yet.' : b.p ? 'This stretch isn’t built yet. Only the piers stand here.' : 'This stretch isn’t built yet.') : !b.t ? (b.tunnel ? 'The tunnel is dug. No track yet.' : 'The deck is up. No track yet.') : !b.o ? 'Track is laid. No wires yet.' : 'Track and wires are in place.';
    setText(over, what ? `${what}. ${state}` : state); const a = places.ahead(T.s, T.dir); setText(ahead, a ? `${a.d < 1000 ? `${Math.round(a.d / 10) * 10} m` : `${num(a.d / 1000, 1)} km`} ahead: ${a.p.name}, ${metres(a.p.len)}` : ''); } };
}
