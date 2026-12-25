// Today's train and the date of the first ones: the two things on this page that move by the clock in India.
// The train is a simulation and every place that shows it says so. The date is a target a minister has named, not a promise, and the page says that too.
import { h, setText, num, isoText, link, sourceName } from './dom.js';
import { makeTimetable, clockText } from '../core/timetable.js';
const FIRST = Date.UTC(2027, 7, 14, 18, 30) / 1000 /* 15 August 2027, 00:00 IST */, stationId = id => id === 'mumbai' ? 'bkc' : id, now = () => Date.now() / 1000;
export const daysTo = (sec = now()) => Math.floor((FIRST - sec) / 86400);
export function makeToday(ctx, places, go) {
  const line = ctx.line, table = ctx.timetable ||= makeTimetable(line.stations), name = id => { const p = places.by.get(id === 'bkc' ? 'mumbai' : id); return p ? p.name : id; }, end = d => name(d > 0 ? 'sabarmati' : 'bkc');
  const train = q => `the ${clockText(q.dep)} to ${end(q.dir)}`, near = q => `${q.stand ? 'at' : 'near'} ${name(q.stand || line.stations.reduce((a, b) => Math.abs(b.s - q.s) < Math.abs(a.s - q.s) ? b : a).id)}`;
  // after "Today's train": where it is
  const where = q => q.waiting ? `leaves ${end(-q.dir)} in ${Math.max(1, Math.round(q.dwell / 60))} min` : q.ended ? `is at ${name(q.stand)}` : `is ${near(q)}`;
  // ---- the train on the map
  const mark = h('button', { type: 'button', class: 'now', tabindex: -1, onclick: go, 'aria-label': 'See today’s simulated train', title: 'Today’s simulated train' }, h('i')), P = {};
  function place(show, labels) { const on0 = mark._on; let on = false; if (show) { const q = table.at(now()); line.at(q.s, P); const cam = ctx.camera, dx = P.x - ctx.origin.x - cam.position.x, dz = P.z - ctx.origin.z - cam.position.z, e = cam.matrixWorldInverse.elements, y = Math.max(P.y, P.ground ?? P.y); on = e[2] * dx + e[6] * (y - cam.position.y) + e[10] * dz < -.5 && ctx.director.cur.d > 2500; if (on) { const [x, yy] = labels.project(P.x, P.z, y); on = x > 0 && x < innerWidth && yy > 50 && yy < innerHeight && !labels.blocked.some(b => x > b[0] && x < b[2] && yy > b[1] && yy < b[3]); if (on) mark.style.transform = `translate3d(${x.toFixed(1)}px,${yy.toFixed(1)}px,0)`; } } if (on !== on0) { mark._on = on; mark.classList.toggle('on', on); } }
  // ---- how many people are on it: asked only beside the train, once a minute at most, and nothing is sent. Without the server there is no number
  let aboard = null, asked = -1e9; async function count() { if (performance.now() - asked < 60000) return; asked = performance.now(); try { const r = await fetch('/api/trains', { cache: 'no-store' }), t = r.ok && (await r.json()).trains?.find(q => q.open && now() < q.arr); aboard = t ? t.aboard : null; } catch { aboard = null; } }
  // ---- a station's next calls
  function calls(id) { const c = table.calls(stationId(id), now(), 2); return c.length ? `Today’s train stops here at ${c.map(q => `${clockText(q.sec)} (to ${end(q.dir)})`).join(' and ')}, India time. It is simulated.` : ''; }
  // ---- the first real trains, at the end of the progress panel
  const said = [...(ctx.data.openingSchedule || [])].filter(s => /^Ashwini/.test(s.saidBy)).sort((a, b) => b.asOf.localeCompare(a.asOf)), days = h('b'), lead = h('p', { class: 'sub', text: 'to 15 August 2027, a target and not a promise' });
  const first = { el: h('section', { class: 'first' }, h('div', { class: 'row-h' }, h('h3', { text: 'The first trains' }), days), lead,
    h('p', { class: 'note', text: 'A minister named this date in January 2026, for Surat to Bilimora. It is the only exact date given so far. The estimate of 17 December 2026 is August to September 2027, and Parliament was given no date at all on 23 December. The target for the whole line is the end of 2029.' }),
    h('details', {}, h('summary', { text: 'What the railway minister has said' }), h('ol', { class: 'said' }, said.map(s => h('li', {}, h('b', { text: isoText(s.asOf) }), h('p', {}, s.statement + ' ', link(s.source, sourceName(s.sourceDetail || s.source), s.sourceDetail || ''))))))), update() { const d = daysTo(); setText(days, d > 0 ? `${num(d)} days` : 'Date passed'); } };
  return { table, mark, first, place, calls, train, near, where, name, end, count, get aboard() { return aboard; } };
}
