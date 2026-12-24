// The date control: 2021 to 2029. Up to today the track is solid; after today it is drawn as light, and says so.
import { h, icon, setText, clamp, parts, MON, dec } from './dom.js';
import { EVENTS, TARGETS } from './figures.js';
const A = 2021.5, Z = 2029.99;
export function makeTime(ctx, today, api) {
  const pos = d => (d - A) / (Z - A) * 100, ev = [...EVENTS.map(e => [dec(e[0]), e[1]]), ...TARGETS];
  const play = h('button', { type: 'button', class: 'play', 'aria-label': 'Play construction from 2021 to 2029', onclick: () => toggle() }, icon('play'));
  const big = h('div', { class: 'date', 'aria-hidden': true }), kind = h('div', { class: 'date-kind', role: 'status' }), note = h('div', { class: 'date-event', 'aria-hidden': true });
  const range = h('input', { type: 'range', min: A, max: Z, step: .001, 'aria-label': 'Date shown', class: 'time-range' });
  const track = h('div', { class: 'time-track', 'aria-hidden': true }, h('i', { class: 'past', style: `width:${pos(today)}%` }), h('i', { class: 'plan', style: `left:${pos(today)}%` }), h('i', { class: 'done' }));
  const years = h('div', { class: 'time-years', 'aria-hidden': true }); for (let y = 2022; y <= 2029; y++) years.append(h('span', { style: `left:${pos(y)}%`, text: y === 2022 || y === 2029 || true ? String(y).slice(2).padStart(3, '’') : '' }));
  const tod = h('button', { type: 'button', class: 'time-today', style: `left:${pos(today)}%`, 'aria-label': 'Go to today, 24 December 2026', onclick: () => { stop(); set(today); } }, h('span', { text: 'Today' }));
  const root = h('div', { class: 'time' }, play, h('div', { class: 'time-read' }, big, kind), h('div', { class: 'time-line' }, track, range, tod, years, note));
  const knob = track.children[2]; let playing = false, hold = 0;
  function set(d, quiet) { d = clamp(d, A, Z); if (Math.abs(d - today) < .008 && !quiet) d = today; ctx.clock.date = d; ctx.bus.emit('date', d); render(); }
  function render() { const d = ctx.clock.date, p = parts(d), now = Math.abs(d - today) < .001, fut = d > today + .001; if (range._v !== d) { range._v = d; range.value = d; }
    setText(big, now ? `24 Dec 2026` : `${MON[p.m]} ${p.y}`); setText(kind, now ? 'Today, as last reported' : fut ? 'Illustrative, aimed at announced targets' : 'Reported totals, modelled positions'); root.classList.toggle('future', fut); root.classList.toggle('now', now); knob.style.left = `${pos(d)}%`;
    range.setAttribute('aria-valuetext', `${now ? '24 December 2026, today' : `${MON[p.m]} ${p.y}`}${fut ? ', illustrative' : ''}`);
    let e = null; for (const x of ev) if (d >= x[0] - .003 && d < x[0] + .32) e = x; setText(note, now ? '' : e ? e[1] : ''); }
  range.addEventListener('input', () => { stop(); set(+range.value); });
  range.addEventListener('keydown', e => { const k = e.key, d = ctx.clock.date, m = { ArrowRight: 1 / 12, ArrowUp: 1 / 12, ArrowLeft: -1 / 12, ArrowDown: -1 / 12, PageUp: 1, PageDown: -1 }[k]; e.stopPropagation(); if (m) { e.preventDefault(); stop(); const n = d + m; set((d - today) * (n - today) < -1e-6 ? today : n); } else if (k === 'Home' || k === 'End') { e.preventDefault(); stop(); set(k === 'Home' ? A : Z); } });
  function sync() { play.replaceChildren(icon(playing ? 'pause' : 'play')); play.setAttribute('aria-label', playing ? 'Pause' : 'Play construction from 2021 to 2029'); root.classList.toggle('playing', playing); api.onPlay?.(playing); }
  function stop() { if (playing) { playing = false; sync(); } }
  function toggle() { playing = !playing; if (playing) { const d = ctx.clock.date; if (Math.abs(d - today) < .001 || d > Z - .02) set(A, true); hold = .5; } sync(); }
  return { root, set, stop, toggle, render, get playing() { return playing; },
    update(dt) { if (!playing) return; if (hold > 0) { hold -= dt; return; } const d = ctx.clock.date, n = d + dt * .34; if (d < today && n >= today) { set(today); hold = 1.8; return; } if (n >= Z) { set(Z); stop(); return; } if (Math.abs(d - today) < .001) { set(today + .009, true); return; } set(n, true); } };
}
