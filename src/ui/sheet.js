// The one panel. On a phone it is a sheet that you drag between heights; on a wide screen it is a column on the left.
import { h, icon, clamp } from './dom.js';
const EASE = 'transform .42s cubic-bezier(.32,.72,0,1)', now = () => performance.now();
export function makeSheet({ narrow, floor, onClose, onMove, onSwipe }) {
  const title = h('h2', { tabindex: -1 }), head = h('div', { class: 'sheet-title' }), x = h('button', { type: 'button', class: 'x', 'aria-label': 'Close', onclick: () => onClose() }, icon('close')), grab = h('button', { type: 'button', class: 'grab', 'aria-label': 'Make the panel taller or shorter', onclick: () => { if (!dragged) to(vis < snaps.at(-1) - 4 ? snaps.length - 1 : 0); } });
  const header = h('header', {}, head, x), body = h('div', { class: 'sheet-body' }), root = h('aside', { id: 'sheet', class: 'sheet', hidden: true, 'aria-label': 'Details' }, grab, header, body);
  let snaps = [0], at = 0, vis = 0, full = 0, open = false, d = null, dragged = false, half = .48;
  const place = (v, soft) => { vis = v; root.style.transition = soft && !matchMedia('(prefers-reduced-motion:reduce)').matches ? EASE : 'none'; root.style.transform = `translateY(${Math.round(full - v)}px)`; };
  function measure() { // heights that make sense for what is inside
    if (!narrow()) { root.style.cssText = ''; body.classList.remove('held'); return; } const H = innerHeight, base = floor(), top = 22 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-t')) || 0);
    root.style.bottom = `${base}px`; root.style.height = 'auto'; root.style.maxHeight = 'none'; const chrome = root.offsetHeight - body.offsetHeight, peek = body.querySelector('[data-peek]'), most = H - base - top; full = Math.min(most, chrome + body.scrollHeight); root.style.height = `${full}px`;
    const p = peek ? Math.min(full, chrome + peek.offsetTop + peek.offsetHeight) : Math.min(full, Math.round(H * half)); snaps = full - p < 40 ? [full] : [p, full]; at = Math.min(at, snaps.length - 1); }
  function to(i, soft = true) { at = clamp(i, 0, snaps.length - 1); place(snaps[at], soft); body.classList.toggle('held', at < snaps.length - 1); if (at < snaps.length - 1) body.scrollTop = 0; grab.hidden = false; onMove(); }
  const api = { root, body, header, title, get open() { return open; },
    // what the sheet covers once it has settled
    get cover() { return !open ? 0 : narrow() ? snaps[at] : root.offsetWidth; },
    show(p) { const fresh = !open; open = true; root.hidden = false; root.dataset.panel = p.id; root.classList.toggle('sign', !!p.sign); header.hidden = !!p.sign; head.replaceChildren(p.head || title); title.textContent = p.title || ''; body.replaceChildren(p.el); half = p.half || .48; body.scrollTop = 0; at = 0; measure(); if (narrow()) { if (fresh) { place(0, false); root.offsetWidth; } to(0); } else { root.classList.remove('in'); root.offsetWidth; root.classList.add('in'); onMove(); } },
    hide() { if (!open) return; open = false; const done = () => { if (!open) root.hidden = true; }; if (narrow()) { place(0, true); setTimeout(done, 260); } else done(); onMove(); },
    layout() { if (!open) return; measure(); if (narrow()) to(at, false); else onMove(); }, grow() { if (narrow() && open) to(snaps.length - 1); } };
  // ---- dragging: from anywhere while the sheet is part open, from the top edge of the content when it is full
  const start = (px, py, t) => { d = { x: px, y: py, from: vis, t, kind: null, log: [[now(), px, py]] }; dragged = false; };
  function move(px, py, e) { if (!d) return; const dx = px - d.x, dy = py - d.y, isFull = at === snaps.length - 1, inBody = body.contains(d.t);
    if (!d.kind) { if (isFull && inBody && dy > 0 && body.scrollTop <= 0 && Math.abs(dy) > Math.abs(dx)) e?.cancelable && e.preventDefault(); if (Math.max(Math.abs(dx), Math.abs(dy)) < 5) return; d.kind = Math.abs(dx) > Math.abs(dy) * 1.2 ? (root.classList.contains('sign') && onSwipe ? 'x' : 'none') : isFull && inBody && !(dy > 0 && body.scrollTop <= 0) ? 'none' : 'y'; if (d.kind !== 'none') dragged = true; }
    if (d.kind === 'none') return; if (e?.cancelable) e.preventDefault(); d.log.push([now(), px, py]); if (d.log.length > 6) d.log.shift();
    if (d.kind === 'y') { let v = d.from - dy; if (v > full) v = full + (v - full) * .15; place(Math.max(0, v), false); } else { body.firstChild.style.transition = 'none'; body.firstChild.style.transform = `translateX(${dx * .6}px)`; } }
  function end() { if (!d) return; const q = d, a = q.log[0], b = q.log.at(-1), dt = Math.max(16, now() - a[0]), vx = (b[1] - a[1]) / dt, vy = (b[2] - a[2]) / dt; d = null; setTimeout(() => { dragged = false; }, 0); if (!q.kind || q.kind === 'none') return;
    if (q.kind === 'x') { const dx = b[1] - q.x, c = body.firstChild; if (Math.abs(dx) > 70 || Math.abs(vx) > .3) { if (onSwipe(dx < 0 ? 1 : -1)) return; } c.style.transition = 'transform .25s cubic-bezier(.23,1,.32,1)'; c.style.transform = ''; return; }
    const aim = vis - vy * 160; if (aim < snaps[0] * .62) return onClose(); let best = 0; snaps.forEach((s, i) => { if (Math.abs(s - aim) < Math.abs(snaps[best] - aim)) best = i; }); if (Math.abs(vy) > .4) best = vy < 0 ? snaps.length - 1 : snaps.findLastIndex(s => s < q.from - 4) < 0 ? 0 : snaps.findLastIndex(s => s < q.from - 4); to(best); }
  const skip = t => t.closest?.('input[type=range],.scroll,.chips,.strip-bar');
  root.addEventListener('touchstart', e => { if (!narrow() || e.touches.length > 1 || skip(e.target)) return; start(e.touches[0].clientX, e.touches[0].clientY, e.target); }, { passive: true });
  root.addEventListener('touchmove', e => { if (d) move(e.touches[0].clientX, e.touches[0].clientY, e); }, { passive: false }); root.addEventListener('touchend', end); root.addEventListener('touchcancel', end);
  root.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || !narrow() || e.button || body.contains(e.target) && !e.target.closest('.face') || e.target.closest('.x')) return; start(e.clientX, e.clientY, e.target); const mv = m => move(m.clientX, m.clientY, m), up = () => { removeEventListener('pointermove', mv); end(); }; addEventListener('pointermove', mv); addEventListener('pointerup', up, { once: true }); });
  // the wheel and the keyboard reach content below the fold by opening the sheet fully
  root.addEventListener('wheel', () => { if (narrow() && at < snaps.length - 1) to(snaps.length - 1); }, { passive: true }); body.addEventListener('focusin', e => { if (!narrow() || at === snaps.length - 1 || !e.target.matches(':focus-visible')) return; if (e.target.getBoundingClientRect().bottom > innerHeight - floor()) to(snaps.length - 1); });
  return api;
}
