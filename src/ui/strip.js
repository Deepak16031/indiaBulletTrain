// The strip: the whole line, 508 km across the screen, with its stations and today's train. In Progress it also says what is built.
// It is also the slider that travels along the line.
import { h, s as svg, clamp, setText, metres, num } from './dom.js';
import { WARM, stretch, twoState } from './state.js';
export function makeStrip(ctx, places, api, cap) {
  const { line } = ctx, L = line.length, B = ctx.build, cv = h('canvas', { 'aria-hidden': true }), g = cv.getContext('2d');
  const tip = h('div', { class: 'strip-tip', 'aria-hidden': true }, h('b'), h('span')), pin = h('div', { class: 'strip-pin', 'aria-hidden': true }, h('i')), flag = pin.firstChild, view = h('div', { class: 'strip-view', 'aria-hidden': true });
  const train = h('div', { class: 'strip-train', 'aria-hidden': true }); train.append(svg('svg', { viewBox: '0 0 34 9' }, svg('path', { d: 'M1 8.5V2.5Q1 1 2.5 1H22C27 1 31 5 33.5 8.5Z', fill: '#ffc91f' })));
  const bar = h('div', { class: 'strip-bar', role: 'slider', tabindex: 0, 'aria-label': 'Position along the line, from Mumbai to Sabarmati', 'aria-valuemin': 0, 'aria-valuemax': Math.round(L / 1000), 'aria-valuenow': 0, 'aria-orientation': 'horizontal' }, cv, view, train, pin, tip);
  const names = h('div', { class: 'strip-names' }), st = places.list.filter(p => p.kind === 'station');
  for (const p of st) names.append(p.el = h('button', { type: 'button', class: 'strip-name', 'data-id': p.id, onclick: () => api.go(p.id) }, h('span', { text: p.name })));
  const root = h('div', { class: 'strip' }, bar, names);
  let W = 0, H = 0, dpr = 1, reveal = 1, key = '', truth = false, drag = false, px = s => s / L * W;
  function size() { const r = bar.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(3, devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); key = ''; if (W) layout(); }
  // station names: keep the ones that fit, in order of importance; the last two sit side by side at the right end
  function layout() {
    for (const p of st) p.el.hidden = false; const wide = W > 1000; // on narrow strips Ahmedabad takes the end; Sabarmati is 6 km further on
    const need = ['mumbai', wide ? 'sabarmati' : 'ahmedabad', 'surat', wide ? 'ahmedabad' : 'sabarmati', 'vadodara', 'vapi', 'bharuch', 'anand', 'bilimora', 'thane', 'virar', 'boisar'], used = []; const w = new Map(st.map(p => [p.id, p.el.firstChild.offsetWidth]));
    for (const id of need) { const p = places.by.get(id), n = w.get(id), c = px(p.s); let a = id === 'mumbai' ? 0 : id === 'sabarmati' || (!wide && id === 'ahmedabad') ? W - n : id === 'ahmedabad' ? Math.min(c - n / 2, W - w.get('sabarmati') - n - 15) : c - n / 2; a = clamp(a, 0, W - n);
      const ok = used.every(([x, y]) => a > y + 14 || a + n < x - 14); p.el.hidden = !ok; if (!ok) continue; used.push([a, a + n]); p.el.style.transform = `translateX(${a}px)`; p.el.style.width = `${n}px`; }
  }
  // everywhere but in Progress: one clean line with its stations. In Progress the viaduct in two states, and the tunnels thin; cap: the reported kilometres
  function draw(date) {
    const k = `${truth ? date.toFixed(3) : ''}|${W}|${H}|${reveal.toFixed(3)}`; if (k === key || !W) return; key = k; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); const y = H - 9, lim = reveal * W;
    if (truth && B) twoState(g, stretch(ctx, 'g', date, Math.round(W), cap(date)), y, 4, { upto: lim }); else { g.fillStyle = WARM; g.globalAlpha = .85; g.fillRect(0, y - 1.25, lim, 2.5); g.globalAlpha = 1; }
    for (const p of st) { const x = clamp(px(p.s), 5, W - 5); if (x > lim + 1) continue; g.beginPath(); g.arc(x, y, W < 500 ? 3.75 : 5, 0, 7); g.fillStyle = WARM; g.fill(); g.lineWidth = 2; g.strokeStyle = '#06131d'; g.stroke(); }
  }
  const sAt = e => { const r = bar.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * L; };
  // snap to a station when the pointer is within 7 px of it
  const snap = s => { const p = places.station(s); return Math.abs(px(p.s) - px(s)) < 7 ? p : null; };
  function showTip(s) { const p = snap(s) || places.at(s), k = p ? p.s : s; setText(tip.children[0], p ? `${p.name}${p.kind === 'station' ? '' : `, ${metres(p.len)}`}` : `Km ${num(s / 1000)}`); setText(tip.children[1], p?.kind === 'station' ? `Km ${num(p.km)}` : truth ? places.describe(k, ctx.clock.date) : p ? `Km ${num(k / 1000)}` : places.where(k)); tip.classList.add('on'); const w = tip.offsetWidth; tip.style.transform = `translate(${clamp(px(s) - w / 2, 0, W - w)}px,0)`; }
  const hide = () => tip.classList.remove('on');
  let moved = 0, sx = 0;
  bar.addEventListener('pointerdown', e => { if (e.button) return; drag = true; moved = 0; sx = e.clientX; bar.setPointerCapture(e.pointerId); showTip(sAt(e)); });
  bar.addEventListener('pointermove', e => { const s = sAt(e); if (drag) { moved = Math.max(moved, Math.abs(e.clientX - sx)); if (moved > 4) api.scrub(s); } if (drag || e.pointerType === 'mouse') showTip(s); });
  bar.addEventListener('pointerup', e => { if (!drag) return; drag = false; const s = sAt(e); if (moved <= 4) { const p = snap(s); p ? api.go(p.id) : api.travel(s); } else api.settle(s); if (e.pointerType !== 'mouse') hide(); });
  bar.addEventListener('pointercancel', () => { drag = false; hide(); }); bar.addEventListener('pointerleave', () => { if (!drag) hide(); });
  bar.addEventListener('keydown', e => { const s = api.pos(), k = e.key, big = e.shiftKey ? 10000 : 1000; let t = null;
    if (k === 'ArrowRight' || k === 'ArrowUp') t = s + big; else if (k === 'ArrowLeft' || k === 'ArrowDown') t = s - big; else if (k === 'Home') t = st[0].s; else if (k === 'End') t = st[11].s;
    else if (k === 'PageUp' || k === 'PageDown') { const d = k === 'PageUp' ? 1 : -1, n = (d > 0 ? st : [...st].reverse()).find(p => (p.s - s) * d > 300); if (n) api.go(n.id); e.preventDefault(); e.stopPropagation(); return; } else if (k === 'Enter' || k === ' ') t = s;
    if (t === null) return; e.preventDefault(); e.stopPropagation(); api.scrub(clamp(t, 0, L)); });
  let lastPin = -1;
  return { root, bar, size, setReveal(v) { reveal = v; }, draw,
    update(date, s, span, riding, tr, real) { truth = real; draw(date); // tr: where the train of the day is; it is not drawn over a line that is not there yet
      const x = px(s), far = span > 260000; if (Math.abs(x - lastPin) > .2 || pin._f !== far) { lastPin = x; pin._f = far; pin.style.transform = `translateX(${x.toFixed(1)}px)`; pin.classList.toggle('far', far && !riding); const right = x > W - 74; flag.classList.toggle('left', right); }
      setText(flag, `Km ${(s / 1000).toFixed(1)}`); const vw = clamp(px(span), 0, W), vx = clamp(x - vw / 2, 0, W - vw); view.style.transform = `translateX(${vx.toFixed(1)}px)`; view.style.width = `${vw.toFixed(0)}px`; view.classList.toggle('on', !riding && vw > 14 && !far);
      const on = !!tr && !truth; train.classList.toggle('on', on); if (on) train.style.transform = `translateX(${px(tr.s).toFixed(1)}px) scaleX(${tr.dir})`; pin.classList.toggle('riding', riding);
      const near = places.station(s); for (const p of st) { const c = !far && p === near && Math.abs(p.s - s) < 1500; if (p.cur !== c) { p.cur = c; p.el.classList.toggle('cur', c); } }
      const v = Math.round(s / 1000); if (bar._v !== v || bar._d !== date || bar._t !== truth) { bar._v = v; bar._d = date; bar._t = truth; bar.setAttribute('aria-valuenow', v); bar.setAttribute('aria-valuetext', far ? 'Whole line in view' : `Kilometre ${v}. ${places.at(s)?.name || places.where(s)}.${truth ? ` ${places.describe(s, date)}.` : ''}`); } } };
}
