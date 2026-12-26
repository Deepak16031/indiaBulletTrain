// Beside today's train: four ways to see it, how fast it is, where it stops next, who is on it, and the way out. Nothing to set: it is one train for everybody.
import { h, icon, setText, num, clamp } from './dom.js';
import { NAMES } from './names.js';
const VIEWS = [['in', 'Inside'], ['chase', 'Outside'], ['cab', 'Driver'], ['drone', 'Drone']];
export function makeRide(ctx, today, { inside, view, leave, whole }) {
  const D = ctx.director, kmh = h('b', { class: 'kmh', text: '0' }), name = h('b'), alt = h('span', { class: 'alt', 'aria-hidden': true }), dist = h('span', { class: 'dist' }), state = h('p', { class: 'state' }), way = h('i');
  const seg = h('div', { class: 'seg views', role: 'group', 'aria-label': 'View' }, VIEWS.map(([id, t]) => h('button', { type: 'button', 'data-v': id, onclick: () => id === 'in' ? inside() : view(id) }, t)));
  const root = h('section', { class: 'ride', 'aria-label': 'Today’s train', hidden: true }, h('div', { class: 'ride-way', 'aria-hidden': true }, way), h('div', { class: 'ride-speed' }, kmh, h('span', { text: 'km/h' })), h('div', { class: 'ride-next' }, h('p', { class: 'nm' }, h('span', { class: 'lead', text: 'Next' }), name, alt, dist), state), seg, h('button', { type: 'button', class: 'btn leave', onclick: leave }, icon('close'), 'Leave'));
  let claim = false, since = -1e9; // the stretch under the train is not all built: said in the status line, and kept for ten seconds at least, so that it does not flicker
  const paint = () => { for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.v === D.mode)); };
  return { root, paint, update() {
    const T = ctx.train; if (!T) return; today.count(); setText(kmh, String(Math.round(T.v * 3.6))); const n = T.next(), who = today.aboard;
    if (n) { const q = NAMES[n.id], min = Math.round(T.eta / 60); setText(name, q.en); setText(alt, q.gu || q.hi); setText(dist, T.dwell > 90 ? `Leaves in ${Math.round(T.dwell / 60)} min` : T.dwell > 0 ? 'At the platform' : `${n.d < 1000 ? `${num(Math.round(n.d / 10) * 10)} m` : `${num(n.d / 1000, n.d < 1e4 ? 1 : 0)} km`}, ${min < 1 ? 'arriving' : `${min} min`}`);
      const st = ctx.line.stations, from = st.reduce((a, s) => (T.s - s.s) * T.dir > 0 && (!a || Math.abs(T.s - s.s) < Math.abs(T.s - a.s)) ? s : a, null), all = from ? Math.abs(n.s - from.s) : 0; way.style.transform = `scaleX(${all ? clamp(1 - n.d / all, 0, 1).toFixed(4) : 0})`; } else { setText(name, 'End of the line'); setText(alt, ''); setText(dist, ''); }
    const c = !whole(T.s); if (c !== claim && performance.now() - since > 10000) { claim = c; since = performance.now(); }
    setText(state, `${who > 0 ? `${num(who)} aboard. ` : who === 0 ? 'Nobody aboard yet. Be the first. ' : ''}${claim ? 'Simulated. This stretch is shown finished.' : 'One train for everybody, simulated.'}`); } };
}
