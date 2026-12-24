// Today's train and the countdown: the two things on this page that move by the clock in India.
// The train is a simulation and every place that shows it says so. The date is a target a minister has named, not a promise, and the panel says that too.
import { h, icon, setText, num, isoText, link, sourceName } from './dom.js';
import { makeTimetable, clockText } from '../core/timetable.js';
const FIRST = Date.UTC(2027, 7, 14, 18, 30) / 1000 /* 15 August 2027, 00:00 IST */, stationId = id => id === 'mumbai' ? 'bkc' : id, now = () => Date.now() / 1000;
export const daysTo = (sec = now()) => Math.floor((FIRST - sec) / 86400);
export function makeToday(ctx, places, api) {
  const line = ctx.line, table = ctx.timetable ||= makeTimetable(line.stations), name = id => { const p = places.by.get(id === 'bkc' ? 'mumbai' : id); return p ? p.name : id; }, end = d => name(d > 0 ? 'sabarmati' : 'bkc');
  const train = q => `the ${clockText(q.dep)} to ${end(q.dir)}`, near = q => `${q.stand ? 'at' : 'near'} ${name(q.stand || line.stations.reduce((a, b) => Math.abs(b.s - q.s) < Math.abs(a.s - q.s) ? b : a).id)}`;
  // where it is, in words
  const text = (q = table.at(now())) => ({ title: 'Today’s train', sub: q.waiting ? `Simulated, leaves in ${Math.max(1, Math.round(q.dwell / 60))} min` : q.ended ? `Simulated, at ${name(q.stand)}` : `Simulated, ${near(q)}` }); // the first screen has no other words that say so
  // ---- two tiles on the first screen
  const t1 = h('b'), t2 = h('span'), c1 = h('b'), c2 = h('span'), tiles = h('div', { class: 'tiles' }, h('button', { type: 'button', class: 'tile', onclick: () => api.join() }, h('i', { class: 'pulse', 'aria-hidden': true }), t1, t2), h('button', { type: 'button', class: 'tile', onclick: e => api.panel('first', e.currentTarget) }, c1, c2));
  // ---- the train on the map
  const mark = h('button', { type: 'button', class: 'now', tabindex: -1, onclick: () => api.join(), 'aria-label': 'Join today’s simulated train', title: 'Join today’s simulated train' }, h('i')), P = {};
  function place(show, labels) { const on0 = mark._on; let on = false; if (show) { const q = table.at(now()); line.at(q.s, P); const cam = ctx.camera, dx = P.x - ctx.origin.x - cam.position.x, dz = P.z - ctx.origin.z - cam.position.z, e = cam.matrixWorldInverse.elements, y = Math.max(P.y, P.ground ?? P.y); on = e[2] * dx + e[6] * (y - cam.position.y) + e[10] * dz < -.5 && ctx.director.cur.d > 2500; if (on) { const [x, yy] = labels.project(P.x, P.z, y); on = x > 0 && x < innerWidth && yy > 50 && yy < innerHeight && !labels.blocked.some(b => x > b[0] && x < b[2] && yy > b[1] && yy < b[3]); if (on) mark.style.transform = `translate3d(${x.toFixed(1)}px,${yy.toFixed(1)}px,0)`; } } if (on !== on0) { mark._on = on; mark.classList.toggle('on', on); } }
  // ---- a station's next calls
  function calls(id) { const c = table.calls(stationId(id), now(), 2); return c.length ? `Today’s train stops here at ${c.map(q => `${clockText(q.sec)} (to ${end(q.dir)})`).join(' and ')}, India time. It is simulated.` : ''; }
  // ---- the countdown
  const cell = t => { const b = h('b', { text: '0' }); return [b, h('div', {}, b, h('span', { text: t }))]; }, cells = ['days', 'hours', 'minutes', 'seconds'].map(cell), clock = h('div', { class: 'count', role: 'timer', 'aria-label': 'Time until the target date, 15 August 2027' }, cells.map(c => c[1])), lead = h('p', { class: 'sub' });
  const said = [...(ctx.data.openingSchedule || [])].filter(s => /^Ashwini/.test(s.saidBy)).sort((a, b) => b.asOf.localeCompare(a.asOf)), first = { id: 'first', title: 'The first trains', half: .7, el: h('div', { class: 'first' }, clock, lead,
    h('p', { text: 'A minister named this date in January 2026, for Surat to Bilimora. It is the only exact date given so far. Later statements are less exact, and Parliament was given no date at all on 23 December 2026. So treat it as a target.' }),
    h('h3', { text: 'Other dates that were named' }), h('ul', { class: 'plain' }, h('li', { text: 'January 2027: signalling due between Surat and Bilimora.' }), h('li', { text: 'May 2027: first trial runs planned there.' }), h('li', { text: 'End of 2029: target for the whole line.' })),
    h('h3', { text: 'What the railway minister has said' }), h('ol', { class: 'said' }, said.map(s => h('li', {}, h('b', { text: /^\d{4}-\d\d$/.test(s.asOf) ? isoText(s.asOf) : isoText(s.asOf) }), h('p', {}, s.statement + ' ', link(s.source, sourceName(s.sourceDetail || s.source), s.sourceDetail || '')))))), update() { const s = Math.floor(FIRST - now()), a = Math.abs(s), v = [Math.floor(a / 86400), Math.floor(a / 3600) % 24, Math.floor(a / 60) % 60, a % 60]; cells.forEach((c, i) => setText(c[0], i ? String(v[i]).padStart(2, '0') : num(v[0]))); setText(lead, s > 0 ? 'until the target date, 15 August 2027, India time' : 'since 15 August 2027, the first date that was named'); } };
  let acc = 1;
  return { table, tiles, mark, first, place, calls, text, train, near, name, end, tick(dt) { acc += dt; if (acc < .5) return; acc = 0; const q = text(), d = daysTo(); setText(t1, q.title); setText(t2, q.sub); setText(c1, d > 0 ? `${num(d)} days` : 'First trains'); setText(c2, d > 0 ? 'to first trains (target)' : 'What was said, and when'); } };
}
