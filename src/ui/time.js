// The date of the figures and of the line on the map: 2021 to 2029, in the progress panel. Up to today the track is solid; after today it is dots, and the words say it is illustrative.
// head: the date itself, above the figures. el: the way to change it, below them.
// The date belongs to that panel: when the panel closes, the line is back at today.
import { h, icon, setText, clamp, parts, MON, dec } from './dom.js';
import { EVENTS, TARGETS } from './figures.js';
const A = 2021.5, Z = 2029.99;
export function makeTime(ctx, today) {
  const pos = d => (d - A) / (Z - A) * 100, ev = [...EVENTS.map(e => [dec(e[0]), e[1]]), ...TARGETS];
  const play = h('button', { type: 'button', class: 'play', 'aria-label': 'Play construction from 2021 to 2029', onclick: () => toggle() }, icon('play'));
  const big = h('b', { class: 'date' }), kind = h('p', { class: 'date-kind', role: 'status' }), note = h('p', { class: 'date-event', 'aria-hidden': true }), back = h('button', { type: 'button', class: 'btn small', onclick: () => reset() }, 'Today');
  const range = h('input', { type: 'range', min: A, max: Z, step: .001, 'aria-label': 'Date shown', class: 'time-range' });
  const track = h('div', { class: 'time-track', 'aria-hidden': true }, h('i', { class: 'past', style: `width:${pos(today)}%` }), h('i', { class: 'plan', style: `left:${pos(today)}%` }), h('i', { class: 'mark', style: `left:${pos(today)}%` }));
  const years = h('div', { class: 'time-years', 'aria-hidden': true }); for (let y = 2022; y <= 2029; y++) years.append(h('span', { style: `left:${pos(y)}%`, text: `’${String(y).slice(2)}` }));
  const head = h('div', { class: 'date-head' }, h('div', {}, big, kind), back), el = h('div', { class: 'time' }, h('h3', { text: 'Watch it being built' }), h('div', { class: 'time-row' }, play, h('div', { class: 'time-line' }, track, range, years)), note);
  let playing = false, hold = 0;
  function set(d, quiet) { d = clamp(d, A, Z); if (Math.abs(d - today) < .008 && !quiet) d = today; if (ctx.clock.date !== d) { ctx.clock.date = d; ctx.bus.emit('date', d); } render(); }
  function render() { const d = ctx.clock.date, p = parts(d), now = Math.abs(d - today) < .001, fut = d > today + .001; if (range._v !== d) { range._v = d; range.value = d; }
    setText(big, now ? '24 Dec 2026' : `${MON[p.m]} ${p.y}`); setText(kind, now ? 'Today, as last reported' : fut ? 'Illustrative, aimed at announced targets' : 'Reported totals, modelled positions'); head.classList.toggle('future', fut); back.hidden = now;
    range.setAttribute('aria-valuetext', `${now ? '24 December 2026, today' : `${MON[p.m]} ${p.y}`}${fut ? ', illustrative' : ''}`);
    let e = null; for (const x of ev) if (d >= x[0] - .003 && d < x[0] + .32) e = x; setText(note, now ? 'From the first pier in 2021 to the targets for 2029' : e ? e[1] : ''); }
  range.addEventListener('input', () => { stop(); set(+range.value); });
  range.addEventListener('keydown', e => { const k = e.key, d = ctx.clock.date, m = { ArrowRight: 1 / 12, ArrowUp: 1 / 12, ArrowLeft: -1 / 12, ArrowDown: -1 / 12, PageUp: 1, PageDown: -1 }[k]; if (k !== 'Escape') e.stopPropagation(); if (m) { e.preventDefault(); stop(); const n = d + m; set((d - today) * (n - today) < -1e-6 ? today : n); } else if (k === 'Home' || k === 'End') { e.preventDefault(); stop(); set(k === 'Home' ? A : Z); } });
  function sync() { play.replaceChildren(icon(playing ? 'pause' : 'play')); play.setAttribute('aria-label', playing ? 'Pause' : 'Play construction from 2021 to 2029'); }
  function stop() { if (playing) { playing = false; sync(); } }
  function reset() { stop(); set(today); }
  function toggle() { playing = !playing; if (playing) { const d = ctx.clock.date; if (Math.abs(d - today) < .001 || d > Z - .02) set(A, true); hold = .5; } sync(); }
  render(); return { head, el, reset, update(dt) { if (!playing) return; if (hold > 0) { hold -= dt; return; } const d = ctx.clock.date, n = d + dt * .34; if (d < today && n >= today) { set(today); hold = 1.8; return; } if (n >= Z) { set(Z); stop(); return; } if (Math.abs(d - today) < .001) { set(today + .009, true); return; } set(n, true); } };
}
