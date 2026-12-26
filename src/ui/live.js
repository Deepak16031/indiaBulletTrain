// ?live: today's train as a picture for a livestream or a big screen. No controls; the camera changes by itself.
// While the train waits at the end of the line the picture visits places along it. In that pause the page also loads itself afresh, so that it can run for days.
import { h, setText, num, metres } from './dom.js';
import { NAMES } from './names.js';
import { clockText } from '../core/timetable.js';
import { daysTo } from './today.js';
const STOPS = ['line', 'surat', 'narmada', 'gantry', 'sabarmati-bridge', 'thane-creek', 'ahmedabad', 'vapi', 'bilimora', 'mumbai'], HOLD = 38, VISIT = 24;
export function makeLive({ ctx, api, places, today, root, page, fit, audio, toastEl }) {
  const D = ctx.director, line = ctx.line, { table } = today, css = document.createElement('link'); css.rel = 'stylesheet'; css.href = new URL('./live.css', import.meta.url).href; document.head.append(css);
  root.classList.add('bare', 'live'); toastEl.remove(); audio.start(); document.body.style.cursor = 'none';
  const st = line.stations, s0 = st[0].s, s1 = st.at(-1).s, pos = s => `${((s - s0) / (s1 - s0) * 100).toFixed(2)}%`;
  const time = h('b'), day = h('span'), kmh = h('b'), unit = h('span', { text: 'km/h' }), lead = h('span', { class: 'lv-lead' }), nm = h('b', { class: 'lv-nm' }), alt = h('span', { class: 'lv-alt' }), sub = h('p', { class: 'lv-sub' }), dot = h('i', { class: 'lv-train' }), note = h('p', { class: 'lv-note' }), days = h('b'), rail = h('div', { class: 'lv-rail' }, st.map((q, i) => h('i', { class: 'lv-st', style: `left:${pos(q.s)}` })), dot);
  const ends = h('div', { class: 'lv-ends' }, h('span', { text: 'Mumbai' }), h('span', { text: 'Sabarmati' })), speed = h('div', { class: 'lv-speed' }, kmh, unit);
  const el = h('div', { class: 'lv' }, h('div', { class: 'lv-top' }, h('div', { class: 'lv-name' }, h('b', { text: 'Line 508' }), h('span', { text: 'A simulated ride. The line is shown finished; no trains run on it yet.' })), h('div', { class: 'lv-clock' }, time, day)),
    h('div', { class: 'lv-low' }, note, h('div', { class: 'lv-row' }, speed, h('div', { class: 'lv-next' }, lead, h('p', {}, nm, alt), sub), h('div', { class: 'lv-count' }, days, h('span', { text: 'days to the target for first trains, 15 Aug 2027' }))), rail, ends)); root.append(el);
  let acc = 1, left = 0, view = '', trip = '', stop = -1, wait = VISIT, noteT = 0, turnT = 0, seen = null, building = false, loaded = Date.now(), going = false;
  // which cameras suit this spot
  const night = () => ctx.env.night > .6, pick = q => { const under = line.kindAt(q.s) === 'tunnel', o = under ? ['cab', 'chase', 'cab', 'nose'] : q.stand ? ['drone', 'track', 'chase'] : night() ? ['cab', 'chase', 'drone', 'nose', 'cab', 'window'] : ['chase', 'cab', 'drone', 'nose', 'window', 'track', 'chase']; const c = o.filter(v => v !== view); return c[Math.floor(Math.random() * c.length)]; };
  const say = (t, sec) => { note.classList.remove('on'); if (!t) return; setText(note, t); noteT = sec; note.classList.add('on'); };
  const real = on => { building = on; ctx.build?.showProgress?.(on); }; // at a work site the picture shows what stands, see ui.js
  function ride(q) { real(false); if (trip !== 'ride') { trip = 'ride'; clearTimeout(turnT); /* or the last visit takes the camera back */ left = 0; stop = -1; if (!ctx.train) { api.join(); return; } api.join(); view = 'chase'; left = HOLD; return; } if (!ctx.train) return; if (!ctx.train.live) ctx.train.join(); if (left <= 0) { view = pick(q); api.mode(view); left = HOLD * (view === 'track' || view === 'window' ? .6 : 1); }
    const p = places.at(q.s); if (p && p !== seen && p.kind !== 'view') { seen = p; if (p.kind !== 'station') say(`${p.name}, ${metres(p.len)}`, 14); } }
  function visit() { if (trip !== 'visit') { trip = 'visit'; if (D.mode !== 'orbit') api.mode('orbit'); left = 0; } if (left > 0) return; left = VISIT; do stop = (stop + 1) % STOPS.length; while (STOPS[stop] !== 'line' && !places.by.has(STOPS[stop])); const id = STOPS[stop]; ctx.sites?.forEach?.(w => w.exit()); real(!!places.by.get(id)?.building); if (id === 'line') { api.place('line'); say('All 508 km, from Mumbai to Ahmedabad.', VISIT - 3); return; } const p = places.by.get(id); p.site?.enter(); const g = p.site?.pose ? { ...p.site.pose } : D.poseAt(p.s, p.pose); g.d *= fit(); D.goPose(g); clearTimeout(turnT); turnT = setTimeout(() => D.goPose({ ...D.goal, yaw: D.goal.yaw + .35 }, VISIT - 9), 7500); say(`${p.name}. ${p.status || p.sub || ''}`, VISIT - 3); }
  const IST = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long' });
  return { get building() { return building; }, update(dt) { left -= dt; if (noteT > 0 && (noteT -= dt) <= 0) note.classList.remove('on'); acc += dt; if (acc < .2) return; acc = 0; const t = Date.now() / 1000, q = table.at(t), idle = (q.waiting || q.ended) && q.dwell > 45;
    // a fresh start in the long pause, once per trip, and only if the site answers
    if (idle && !going && q.dwell > 300 && q.dwell < 900 && Date.now() - loaded > 15 * 60e3) { going = true; fetch(location.href, { cache: 'no-store' }).then(r => { if (r.ok) location.reload(); else throw 0; }).catch(() => setTimeout(() => { going = false; }, 120e3)); }
    idle ? visit() : ride(q);
    setText(time, clockText(t)); setText(day, IST.format(t * 1000)); setText(kmh, String(Math.round(q.v * 3.6))); speed.hidden = !!idle; dot.style.left = pos(q.s); const d = daysTo(t); setText(days, num(d)); days.parentNode.hidden = d <= 0;
    if (idle) { setText(lead, 'Next train'); setText(nm, q.waiting ? `${clockText(q.dep)} to ${today.end(q.dir)}` : `Arrived at ${today.name(q.stand)}`); setText(alt, ''); setText(sub, q.waiting ? `Leaves ${today.name(q.stand)} in ${Math.max(1, Math.ceil(q.dwell / 60))} min` : 'The driver walks to the other end'); return; }
    const n = q.stand && q.dwell < 90 && !q.waiting ? q.stand : q.next, N = NAMES[n] || {}; setText(lead, q.stand && n === q.stand ? 'Now at' : 'Next'); setText(nm, today.name(n)); setText(alt, N.gu || N.hi || ''); const m = Math.round(q.eta / 60); setText(sub, q.stand && n === q.stand ? `${today.train(q).replace(/^t/, 'T')}` : `${today.train(q).replace(/^t/, 'T')}. ${m < 1 ? 'Arriving' : `${m} min to go`}`); } };
}
