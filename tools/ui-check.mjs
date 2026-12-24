// Layout checker for the interface: node tools/ui-check.mjs [outDir] [--only name[,name]] [--fast] [--m modules] [--url base] [--motion]
//   --only     viewports and/or states, by name or part of a name: --only phone-390x844,ride   (a viewport name and a state name combine)
//   --fast     four viewports instead of thirteen
//   --motion   play animations (the default asks for reduced motion, which skips the opening and settles sooner)
//   --selftest proves the checks on synthetic pages: a clean one must pass and every planted fault must be found
// Writes outDir/report.json, outDir/<viewport>/<state>.png and outDir/contact-<viewport>.png. Exit code 1 on any error or missing state.
import { chromium } from '../node_modules/playwright/index.mjs'; import fs from 'node:fs'; import path from 'node:path';

const VIEWPORTS = [
  ['phone-320x568', 320, 568, 2, 'phone'], ['phone-375x667', 375, 667, 2, 'phone'], ['phone-390x664', 390, 664, 3, 'phone'], ['phone-390x844', 390, 844, 3, 'phone', 1], ['phone-430x932', 430, 932, 3, 'phone'],
  ['land-844x390', 844, 390, 3, 'land', 1], ['land-667x375', 667, 375, 2, 'land'], ['tablet-768x1024', 768, 1024, 2, 'tablet', 1], ['tablet-1024x768', 1024, 768, 2, 'tablet'],
  ['desk-1280x720', 1280, 720, 1, 'desk'], ['desk-1440x900', 1440, 900, 1, 'desk', 1], ['desk-1920x1080', 1920, 1080, 1, 'desk'], ['desk-2560x1080', 2560, 1080, 1, 'desk'],
].map(([name, w, h, dpr, type, fast]) => ({ name, w, h, dpr, type, fast: !!fast, touch: type !== 'desk', phone: type === 'phone' || type === 'land' }));
// expect: what must be on screen, or the state is reported as missing. sheet: also checked fully open (phones) and scrolled to its end
const SHEET = '#sheet', STATES = [
  { name: 'home', hash: '', expect: '.home' },
  { name: 'place-surat', hash: 'surat', expect: SHEET, sheet: 1 }, { name: 'place-narmada', hash: 'narmada', expect: SHEET, sheet: 1 }, { name: 'place-tunnel', hash: 'undersea-tunnel', expect: SHEET, sheet: 1 }, { name: 'place-gantry', hash: 'gantry', expect: SHEET, sheet: 1 },
  { name: 'places', hash: 'places', expect: SHEET, sheet: 1 }, { name: 'timeline', hash: 'timeline', expect: '#sheet, .dock .strip', sheet: 1 }, { name: 'progress', hash: 'progress', expect: SHEET, sheet: 1 }, { name: 'sky', hash: 'sky', expect: SHEET, sheet: 1 }, { name: 'about', hash: 'about', expect: SHEET, sheet: 1 },
  { name: 'first', hash: 'first', expect: SHEET, sheet: 1 }, { name: 'today', hash: 'today', expect: '.ride' }, { name: 'puzzle', hash: 'puzzle', expect: '.pz .btn:enabled', wait: 3500 },
  { name: 'ride', hash: 'ride', expect: '.ride' }, { name: 'ride-cab', hash: 'cab', expect: '.ride' }, { name: 'ride-window', hash: 'window', expect: '.ride' }, { name: 'ride-options', hash: 'ride', click: '.opt', expect: SHEET, sheet: 1 },
  { name: 'film', hash: 'film', expect: '.caption', wait: 1500 },
];

// ---------------------------------------------------------------- the audit, run inside the page
function audit({ touch, phone, full, end }) {
  const COMPS = '.pz,.tabs,.utils,#sheet,.home,.here,.ride,.leave,.dock,.strip,.caption,.end,.toast,.datechip,.brand,#opening', COVERS = '#sheet,#opening,[data-covers]', CTRL = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=slider]';
  const W = innerWidth, H = innerHeight, ui = document.getElementById('ui'), found = [], pixel = []; if (!ui) return { found: [{ kind: 'missing', level: 'error', msg: '#ui does not exist' }], pixel, clear: 0, drag: 0, leaves: 0 };
  const styles = new Map(), S = e => { let s = styles.get(e); if (!s) styles.set(e, s = getComputedStyle(e)); return s; };
  const ops = new Map(), op = e => { if (!e || e === document) return 1; if (ops.has(e)) return ops.get(e); const v = +S(e).opacity * op(e.parentElement); ops.set(e, v); return v; };
  const cv = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), cols = new Map();
  const col = s => { let c = cols.get(s); if (c) return c; cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; cols.set(s, c = [d[0], d[1], d[2], d[3] / 255]); return c; };
  const over = (top, bot) => { const a = top[3] + bot[3] * (1 - top[3]); return a ? [0, 1, 2].map(i => (top[i] * top[3] + bot[i] * bot[3] * (1 - top[3])) / a).concat(a) : [0, 0, 0, 0]; };
  const lum = c => { const f = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); }, ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const isLabel = e => !!e.closest('.labels');
  const comp = e => { const l = e.closest('.labels .lb'); if (l) return l; let best = null, top = e; for (let a = e; a && a !== ui; a = a.parentElement) { if (a.matches(COMPS)) best = a; top = a; } return best || top; };
  const nm = e => { const c = typeof e.className === 'string' ? e.className : e.getAttribute('class') || ''; return (e.id ? `#${e.id}` : c.trim() ? `.${c.trim().split(/\s+/)[0]}` : e.tagName.toLowerCase()); };
  const desc = e => { const c = comp(e), t = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('type') || '').trim().replace(/\s+/g, ' ').slice(0, 28), own = nm(e), par = e.parentElement && e.parentElement !== c && e !== c && /^[a-z0-9]+$/.test(own) ? nm(e.parentElement) + ' ' : ''; return `${c === e ? '' : nm(c) + ' '}${par}${own}${t ? ` "${t}"` : ''}`; };
  const R = (l, t, r, b) => ({ l, t, r, b }), box = e => { const r = e.getBoundingClientRect(); return R(r.left, r.top, r.right, r.bottom); }, inter = (a, b) => R(Math.max(a.l, b.l), Math.max(a.t, b.t), Math.min(a.r, b.r), Math.min(a.b, b.b)), ok = r => r.r - r.l > 0 && r.b - r.t > 0, rnd = r => [r.l, r.t, r.r - r.l, r.b - r.t].map(Math.round);
  const add = (kind, level, msg, els, r, extra) => found.push({ kind, level, msg, els: els.map(desc), rect: r && rnd(r), ...extra });
  const tabs = ui.querySelector('.tabs'), sheet = ui.querySelector('#sheet'), grab = sheet?.querySelector('.grab'), seen = e => e && e.checkVisibility({ visibilityProperty: true }) && op(e) > .1;
  // where a part-open sheet stops: what lies below is reached by dragging, so it counts as scrolled out rather than cut
  const fold = !full && seen(sheet) && seen(grab) && grab.offsetHeight ? Math.min(H, seen(tabs) && box(tabs).t > H / 2 ? box(tabs).t : H) : null;
  const roots = e => { const s = S(e); return s.transform !== 'none' || s.filter !== 'none' || (s.backdropFilter || 'none') !== 'none' || s.perspective !== 'none' || /paint|layout|strict|content/.test(s.contain); };
  function clip(e, raw) { // visible part of a box, and which edges cut it for good
    let v = raw, pos = S(e).position; const cuts = [], sc = { x: false, y: false }; const cutBy = (b, who, x, y) => { const c = v; const dx = Math.max(b.l - c.l, c.r - b.r), dy = Math.max(b.t - c.t, c.b - b.b); if (x && dx > 1) cuts.push({ by: who, px: Math.round(dx), axis: 'x' }); if (y && dy > 1) cuts.push({ by: who, px: Math.round(dy), axis: 'y' }); };
    for (let a = e.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      if (pos === 'fixed' && !roots(a) || pos === 'absolute' && S(a).position === 'static' && !roots(a)) continue; pos = S(a).position;
      if (fold !== null && a === sheet) { if (v.b > fold) sc.y = true; v = R(v.l, v.t, v.r, Math.min(v.b, fold)); }
      const s = S(a), cx = s.overflowX !== 'visible', cy = s.overflowY !== 'visible'; if (!cx && !cy || a === document.body || a === ui) continue; const q = a.getBoundingClientRect(), k = q.width / (a.offsetWidth || q.width) || 1, b = R(q.left + a.clientLeft * k, q.top + a.clientTop * k, q.left + (a.clientLeft + a.clientWidth) * k, q.top + (a.clientTop + a.clientHeight) * k);
      const sx = /auto|scroll/.test(s.overflowX) && a.scrollWidth > a.clientWidth + 1, held = fold !== null && a.closest('#sheet') && a.contains(e), sy = (/auto|scroll/.test(s.overflowY) || held) && a.scrollHeight > a.clientHeight + 1;
      if (sx && (v.l < b.l - 1 || v.r > b.r + 1)) sc.x = true; if (sy && (v.t < b.t - 1 || v.b > b.b + 1)) sc.y = true; cutBy(b, nm(a), cx && !sx, cy && !sy); v = R(cx ? Math.max(v.l, b.l) : v.l, cy ? Math.max(v.t, b.t) : v.t, cx ? Math.min(v.r, b.r) : v.r, cy ? Math.min(v.b, b.b) : v.b); if (!ok(v)) return { v, cuts, sc };
    }
    cutBy(R(0, 0, W, H), 'the screen edge', true, true); return { v: inter(v, R(0, 0, W, H)), cuts, sc };
  }
  // ---- collect leaves: controls by their box, text by the lines it is drawn on
  const leaves = [];
  for (const e of ui.querySelectorAll('*')) {
    const inSvg = e.ownerSVGElement; if (inSvg && e.tagName !== 'text' || e.tagName === 'svg' || e.tagName === 'OPTION' || !seen(e)) continue; const s = S(e), whole = box(e);
    if (whole.r - whole.l <= 2 || whole.b - whole.t <= 2 || /inset\(50%|rect\(0px,? 0px,? 0px,? 0px/.test(s.clipPath + s.clip)) continue;
    const ctrl = e.matches(CTRL), texts = [...e.childNodes].filter(n => n.nodeType === 3 && n.data.trim()); if (!ctrl && !texts.length) continue; const label = isLabel(e), c = comp(e);
    if (ctrl) { const k = clip(e, whole); leaves.push({ e, c, type: 'ctrl', label, raw: whole, vis: k.v, rects: [k.v], cuts: k.cuts, sc: k.sc, off: e.disabled || e.getAttribute('aria-disabled') === 'true' }); }
    if (texts.length) { const fs = parseFloat(s.fontSize) * (inSvg ? Math.abs(e.getScreenCTM()?.a || 1) : 1), rects = [], cuts = [], sc = { x: false, y: false }; let raw = null;
      for (const n of texts) { const g = document.createRange(); g.selectNodeContents(n); for (const q of g.getClientRects()) { if (q.width < 1) continue; const m = (q.top + q.bottom) / 2, hh = Math.min(q.height, fs) / 2, r = R(q.left, m - hh, q.right, m + hh), k = clip(e, r); raw = raw ? R(Math.min(raw.l, r.l), Math.min(raw.t, r.t), Math.max(raw.r, r.r), Math.max(raw.b, r.b)) : r; if (ok(k.v)) rects.push(k.v); cuts.push(...k.cuts); sc.x ||= k.sc.x; sc.y ||= k.sc.y;
        const own = S(e); if (own.overflowX !== 'visible' && !/auto|scroll/.test(own.overflowX)) { const d = Math.max(whole.l - r.l, r.r - whole.r); if (d > 1.5 && own.textOverflow !== 'ellipsis') cuts.push({ by: nm(e), px: Math.round(d), axis: 'x' }); } } }
      if (raw) leaves.push({ e, c, type: 'text', label, raw, vis: rects[0] || R(0, 0, 0, 0), rects, cuts, sc, fs, in: e.closest(CTRL) }); }
  }
  const live = leaves.filter(l => l.rects.some(ok));
  // ---- clipping
  for (const l of leaves) { if (l.label || !l.cuts.length) continue; const by = new Map(); for (const c of l.cuts) if (!by.has(c.by) || by.get(c.by).px < c.px) by.set(c.by, c); if (l.type === 'text' && l.in && leaves.some(q => q.e === l.in && q.type === 'ctrl' && q.cuts.length)) continue; const w = [...by.values()][0]; add('clip', 'error', `cut by ${w.by}, ${w.px} px ${w.axis === 'x' ? 'sideways' : 'up or down'}${ok(l.vis) ? '' : ' (nothing left to see)'}`, [l.e], l.raw); }
  for (const l of live) if (l.type === 'text' && !l.label && !l.e.ownerSVGElement) { const e = l.e, s = S(e), q = box(e), dx = Math.round(Math.max(l.raw.r - q.r, q.l - l.raw.l)); if (e.clientWidth && dx > 1 && !/auto|scroll/.test(s.overflowX)) add('clip', 'error', `text is ${dx} px wider than its box${s.textOverflow === 'ellipsis' ? ' (ends in …)' : ''}`, [e], l.vis); else if (e.clientHeight && /hidden|clip/.test(s.overflowY) && e.scrollHeight - e.clientHeight > 4) add('clip', 'error', `text is ${e.scrollHeight - e.clientHeight} px taller than its box`, [e], l.vis); }
  // ---- touch: real hit testing, so ::before extensions count and pointer-events are respected
  const hitCtrl = (x, y) => { const e = document.elementFromPoint(x, y), c = e?.closest(CTRL); if (c) return c; const lb = e?.closest('label'); return lb?.control || null; };
  // scrolled under a row that sticks to the top of the same panel
  const stuck = (t, e) => { for (let a = t; a && a !== ui; a = a.parentElement) if (S(a).position === 'sticky') return a.parentElement.contains(e) && !a.contains(e); return false; };
  const dead = []; let drag = 0; for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) if (document.elementFromPoint((i + .5) * W / 40, (j + .5) * H / 40)?.id === 'view') drag++;
  for (const l of live) { if (l.type !== 'ctrl' || l.label || l.off || l.sc.y && l.vis.b - l.vis.t < 8 || l.sc.x && l.vis.r - l.vis.l < 8) continue; let r = l.vis; if (S(l.e).display === 'inline') for (const q of l.e.getClientRects()) { const v = inter(l.vis, R(q.left, q.top, q.right, q.bottom)); if (ok(v) && (r === l.vis || v.r - v.l > r.r - r.l)) r = v; } // a link that wraps: aim at its longest line
    const cx = (r.l + r.r) / 2, cy = (r.t + r.b) / 2, at = hitCtrl(cx, cy);
    if (at !== l.e && !(at && l.e.contains(at))) { const t = document.elementFromPoint(cx, cy); if (t && stuck(t, l.e)) continue; dead.push({ l, t: at || (t && t.id !== 'view' && t !== l.e && !l.e.contains(t) ? t : null) }); continue; } if (!touch) continue;
    const go = (dx, dy) => { let n = 0; while (n < 60 && hitCtrl(cx + dx * (n + 1), cy + dy * (n + 1)) === l.e) n++; return n; }, w = go(-1, 0) + go(1, 0) + 1, h = go(0, -1) + go(0, 1) + 1, text = S(l.e).display === 'inline' && l.e.tagName === 'A';
    const sw = w < 43.5 && !l.sc.x, under = [-1, 1].some(d => { let y = cy; while (Math.abs(y - cy) < 60 && hitCtrl(cx, y) === l.e) y += d; const t = document.elementFromPoint(cx, y); return t && stuck(t, l.e); }), sh = h < 43.5 && !l.sc.y && !under; if (sw || sh) add('tap', text ? 'warn' : 'error', `${text ? 'link in text, ' : ''}hit area ${w}x${h} px, needs 44x44`, [l.e], r, { size: [w, h] });
    for (const [fx, fy] of [[.12, .2], [.88, .2], [.12, .8], [.88, .8]]) { const o = hitCtrl(r.l + (r.r - r.l) * fx, r.t + (r.b - r.t) * fy); if (o && o !== l.e && !l.e.contains(o) && !o.contains(l.e) && !stuck(o, l.e)) { add('tap', 'error', 'a tap on the first lands on the second', [l.e, o], r); break; } } }
  // ---- from here on every part is made hittable, so that the order of painting can be read
  const force = document.createElement('style'); force.textContent = '#ui,#ui *{pointer-events:auto!important}'; document.head.append(force);
  const grad = s => { const m = s.match(/(rgba?|hsla?|color|oklab|oklch|lab|lch)\([^()]*\)|#[0-9a-f]{3,8}|transparent/gi); return m ? m.map(col) : []; };
  const paint = new Map(), bg = e => { let p = paint.get(e); if (p) return p; const s = S(e), c = col(s.backgroundColor), g = s.backgroundImage !== 'none' ? grad(s.backgroundImage) : null, url = /url\(/.test(s.backgroundImage); p = { c, lo: Math.max(c[3], url ? 1 : g?.length ? Math.min(...g.map(q => q[3])) : 0), hi: Math.max(c[3], url ? 1 : g?.length ? Math.max(...g.map(q => q[3])) : 0), img: !!g, pseudo: [] };
    for (const w of ['::before', '::after']) { const q = getComputedStyle(e, w); if (q.content === 'none' || q.content === 'normal' || q.display === 'none' || q.position !== 'absolute' || +q.opacity < .05) continue; const a = col(q.backgroundColor)[3], b = q.backgroundImage !== 'none' ? grad(q.backgroundImage) : [], hi = Math.max(a, ...b.map(z => z[3])); if (hi < .05) continue; const o = box(e), x = o.l + e.clientLeft + (parseFloat(q.left) || 0), y = o.t + e.clientTop + (parseFloat(q.top) || 0); p.pseudo.push({ r: R(x, y, x + parseFloat(q.width), y + parseFloat(q.height)), hi: hi * +q.opacity }); }
    paint.set(e, p); return p; };
  const inR = (r, x, y) => x >= r.l && x <= r.r && y >= r.t && y <= r.b, textOf = new Map(); for (const l of live) if (l.type === 'text') textOf.set(l.e, l.rects);
  // how solidly an element paints at a point: lo for "hides what is behind", hi for "can be seen at all"
  const solid = (e, x, y) => { if (e.ownerSVGElement) return { lo: 1, hi: 1 }; if (/^(IMG|VIDEO|CANVAS|INPUT|SELECT|TEXTAREA)$/.test(e.tagName)) return { lo: e.type === 'range' ? 0 : 1, hi: 1 }; const p = bg(e), o = op(e); let hi = p.hi; for (const q of p.pseudo) if (inR(q.r, x, y)) hi = Math.max(hi, q.hi); if (textOf.get(e)?.some(r => inR(r, x, y))) hi = 1; const b = box(e); if (!inR(b, x, y)) return { lo: 0, hi: p.pseudo.some(q => inR(q.r, x, y)) ? hi : 0 }; return { lo: p.lo * o, hi: hi * o }; };
  const stack = (x, y) => document.elementsFromPoint(x, y).filter(e => e !== ui && ui.contains(e) && op(e) > .05 && S(e).visibility !== 'hidden');
  const grid = (r, nx, ny) => { const o = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) o.push([r.l + (r.r - r.l) * (i + .5) / nx, r.t + (r.b - r.t) * (j + .5) / ny]); return o; };
  // ---- covered by another part
  const behind = new Set();
  for (const l of live) { const pts = l.type === 'ctrl' ? [[(l.vis.l + l.vis.r) / 2, (l.vis.t + l.vis.b) / 2], ...grid(l.vis, 3, 3)] : l.rects.slice(0, 6).flatMap(r => grid(r, r.r - r.l > 120 ? 9 : 5, 1)); let n = 0, legit = 0, centre = false, who = null;
    pts.forEach(([x, y], i) => { for (const e of stack(x, y)) { if (e === l.e || l.e.contains(e) || e.contains(l.e)) break; if (isLabel(e) || comp(e) === l.c) continue; const p = solid(e, x, y); if (p.lo < .5) continue; n++; who ||= e; if (i === 0) centre = true; if (p.lo >= .85 && (comp(e).matches(COVERS) || !end && comp(e) === tabs && l.e.closest('.sheet-body'))) legit++; // the panel may run on under the bar, as long as its end can be scrolled clear
       break; } });
    if (l.label) { if (n === pts.length) behind.add(l.e); continue; } if (!n) continue; if (n === pts.length && legit === n && l.c !== tabs) { behind.add(l.e); continue; } // a panel may hide what is under it, but never the main navigation
    if (l.type === 'text' && l.in && leaves.some(q => q.e === l.in && q.type === 'ctrl')) { l.hid = true; continue; }
    if (l.type === 'text' || centre || n >= 3) add('cover', 'error', `${n === pts.length ? 'hidden' : legit === n && centre === false ? 'partly hidden' : `${Math.round(100 * n / pts.length)}% hidden`} behind ${desc(comp(who))}`, [l.e, who], l.vis); l.hid = true; }
  for (const { l, t } of dead) if (!behind.has(l.e) && !l.hid) add('tap', 'error', t ? 'a tap on its centre lands on something else' : 'a tap on its centre goes through it', t ? [l.e, t] : [l.e], l.vis);
  // ---- overlap of any two leaves
  const act = live.filter(l => !behind.has(l.e) && !(l.type === 'text' && l.in)), pairs = new Set();
  for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) { const a = act[i], b = act[j]; if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue; if (a.label && b.label && a.c === b.c) continue; const same = a.c === b.c, tol = same ? 2 : 1; let I = null;
    for (const p of a.rects) for (const q of b.rects) { const r = inter(p, q); if (r.r - r.l > tol && r.b - r.t > tol && (!I || (r.r - r.l) * (r.b - r.t) > (I.r - I.l) * (I.b - I.t))) I = r; } if (!I) continue;
    let split = 0, aTop = 0; const pts = grid(I, 3, 3); for (const [x, y] of pts) { const st = stack(x, y), ia = st.findIndex(e => e === a.e || a.e.contains(e)), ib = st.findIndex(e => e === b.e || b.e.contains(e)); if (ia < 0 || ib < 0) { if (!same) continue; split++; continue; } const lo = Math.max(ia, ib), low = ia > ib ? a : b; if (ia < ib) aTop++; if (st.slice(0, lo).some(e => !e.contains(low.e) && !low.e.contains(e) && !e.matches(CTRL) && solid(e, x, y).lo >= .85)) split++; } if (split === pts.length) continue;
    if (a.label || b.label) { if (a.label && b.label) add('label', 'warn', 'two names in the world overlap', [a.e, b.e], I); else add('label', 'warn', 'a name in the world shows through', [a.label ? b.e : a.e, a.label ? a.e : b.e], I); continue; }
    const key = [desc(a.e), desc(b.e)].join('|'); if (pairs.has(key)) continue; pairs.add(key); const slack = same && a.type === 'ctrl' && b.type === 'ctrl' && Math.min(I.r - I.l, I.b - I.t) <= 6 && [a, b].some(l => bg(l.e).hi < .05); add('overlap', slack ? 'warn' : 'error', `overlap ${Math.round(I.r - I.l)}x${Math.round(I.b - I.t)} px${same ? ' inside one part' : ''}`, [a.e, b.e], I); }
  // ---- names of the world drawn over the interface
  for (const l of live) if (l.label && l.type === 'text') for (const [x, y] of l.rects.flatMap(r => grid(r, 5, 1))) { const st = stack(x, y), i = st.findIndex(e => isLabel(e)); if (i < 0) continue; if (st.slice(0, i).some(e => !isLabel(e) && solid(e, x, y).lo > .3)) continue; const u = st.slice(i + 1).find(e => !isLabel(e) && solid(e, x, y).hi > .2); if (u) { add('label', 'error', 'a name in the world is drawn over the interface', [l.e, u], l.vis); break; } }
  // ---- text size and contrast
  for (const l of live) { if (l.type !== 'text' || behind.has(l.e) || l.in && behind.has(l.in)) continue; const e = l.e, s = S(e); let sc = 1; if (!e.ownerSVGElement && e.offsetWidth) sc = (box(e).r - box(e).l) / e.offsetWidth || 1; const px = +(l.fs * (Math.abs(sc - 1) > .02 ? sc : 1)).toFixed(1); if (px < 12 && phone) add('size', 'error', `text is ${px} px, needs 12`, [e], l.vis); else if (px < 11) add('size', 'warn', `text is ${px} px`, [e], l.vis);
    if (e.closest(':disabled,[aria-disabled=true]') || l.label) continue; const r = l.vis, x = (r.l + r.r) / 2, y = (r.t + r.b) / 2, st = stack(x, y), at = st.findIndex(q => q === e || q.contains(e)); if (at < 0) continue; let under = [0, 0, 0, 0], plain = true; for (const q of st.slice(at)) { const p = bg(q); if (e.ownerSVGElement && q.ownerSVGElement) continue; if (p.img && under[3] < .85) plain = false; if (p.c[3]) under = over(under, [p.c[0], p.c[1], p.c[2], p.c[3] * op(q)]); if (under[3] > .995) break; }
    const ink = col(e.ownerSVGElement ? s.fill : s.color), big = px >= 24 || px >= 18.6 && +s.fontWeight >= 700, show = b => { const c = over([ink[0], ink[1], ink[2], ink[3] * op(e)], [b[0], b[1], b[2], 1]); return ratio(c, b); };
    if (plain && under[3] >= .8) { const v = under[3] > .995 ? [show(under)] : [show(over(under, [255, 255, 255, 1])), show(over(under, [0, 0, 0, 1]))], hi = Math.max(...v), lo = Math.min(...v); if (hi < 4.5) add('contrast', big && hi >= 3 ? 'warn' : 'error', `contrast ${hi.toFixed(1)}:1, needs ${big ? '3 (large)' : '4.5'}:1`, [e], r); else if (lo < 4.5 && !(big && lo >= 3)) add('contrast', 'warn', `contrast falls to ${lo.toFixed(1)}:1 when the world behind is ${v[0] < v[1] ? 'bright' : 'dark'}`, [e], r); }
    else if (pixel.length < 60) pixel.push({ el: desc(e), rect: rnd(r), ink: ink.slice(0, 3), a: ink[3] * op(e), big }); }
  // ---- how much of the world can be seen
  let clear = 0; for (const [x, y] of grid(R(0, 0, W, H), 40, 40)) if (!stack(x, y).some(e => !isLabel(e) && solid(e, x, y).hi > .08)) clear++;
  force.remove();
  const de = document.documentElement; if (Math.max(de.scrollWidth, document.body.scrollWidth) > W + 1 && !/hidden|clip/.test(getComputedStyle(de).overflowX + getComputedStyle(document.body).overflowX)) add('scroll', 'error', `the page scrolls sideways by ${Math.max(de.scrollWidth, document.body.scrollWidth) - W} px`, [], null);
  if (ui.scrollLeft || ui.scrollTop || scrollX || scrollY) add('scroll', 'error', `the interface has been scrolled out of place (${ui.scrollLeft || scrollX}, ${ui.scrollTop || scrollY})`, [], null);
  return { found, pixel, clear: Math.round(clear / 16), drag: Math.round(drag / 16), leaves: live.length };
}

// ---------------------------------------------------------------- driving the page
const sleep = ms => new Promise(r => setTimeout(r, ms));
const visible = (pg, sel) => pg.evaluate(s => [...document.querySelectorAll(s)].some(e => { if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false; const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; }), sel);
const settle = (pg, max = 3500) => pg.evaluate(async max => { const snap = () => [...document.querySelectorAll('#ui>*,#ui>*>*,#sheet .sheet-body>*')].filter(e => !e.closest('.labels')).map(e => { const r = e.getBoundingClientRect(); return `${r.x | 0},${r.y | 0},${r.width | 0},${r.height | 0},${(+getComputedStyle(e).opacity).toFixed(1)}`; }).join(); const t0 = performance.now(); let a = snap(), t = t0; while (performance.now() - t0 < max) { await new Promise(r => setTimeout(r, 60)); const b = snap(); if (b !== a) { a = b; t = performance.now(); } else if (performance.now() - t > 360) break; } }, max);
async function press(pg, vp, sel) { // a real tap or click on the visible match; says what is in the way when it cannot
  const n = await pg.evaluate(s => [...document.querySelectorAll(s)].findIndex(e => e.checkVisibility({ visibilityProperty: true }) && e.offsetWidth > 0), sel); if (n < 0) return `${sel} does not exist or is hidden`;
  try { const l = pg.locator(sel).nth(n); await (vp.touch ? l.tap({ timeout: 2500 }) : l.click({ timeout: 2500 })); return null; } catch (e) { const m = e.message.match(/<[^>]*>[^\n]*intercepts pointer events/); return `${sel} cannot be pressed${m ? `: ${m[0].slice(0, 120)}` : ''}`; } }

async function runViewport(browser, vp, states, o) {
  const res = { viewport: vp.name, w: vp.w, h: vp.h, states: [] }, cx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.dpr, hasTouch: vp.touch, isMobile: vp.touch, reducedMotion: o.motion ? 'no-preference' : 'reduce' }), log = [];
  const dir = path.join(o.out, vp.name); fs.mkdirSync(dir, { recursive: true });
  try {
    const pg = await cx.newPage(); if (o.route) await pg.route('**/*', o.route); pg.on('console', m => { if (m.type() === 'error') log.push(`${m.text().slice(0, 300)} ${(m.location().url || '').split('/').slice(3).join('/')}`.trim()); }); pg.on('pageerror', e => log.push(`uncaught: ${e.message.slice(0, 300)}`));
    await pg.goto(o.url, { timeout: 45000 }); let fatal = null;
    try { await pg.waitForFunction('window.LINE && LINE.ready', null, { timeout: 90000 }); } catch { fatal = 'LINE.ready never came'; }
    if (!fatal) { try { await pg.waitForFunction(() => document.querySelector('#ui.ready'), null, { timeout: 9000 }); } catch { fatal = '#ui never got the class "ready"'; } }
    await pg.evaluate(() => document.fonts.ready.then(() => 0)); let known = 0;
    const fold = async (st, full, end) => { const a = await pg.evaluate(audit, { touch: vp.touch, phone: vp.phone, full, end }); for (const e of [...new Set(log.splice(0))]) a.found.push({ kind: 'console', level: 'error', msg: e, els: [] }); const errs = await pg.evaluate(() => (window.LINE?.errors || []).map(String)); for (const e of errs.slice(known)) a.found.push({ kind: 'console', level: 'error', msg: `LINE.errors: ${e}`, els: [] }); known = errs.length; Object.assign(st, { clear: a.clear, drag: a.drag, leaves: a.leaves, found: [...(st.found || []), ...a.found] }); return a; };
    const shoot = async (st, a) => { st.shot = path.join(dir, `${st.state}.png`); await pg.screenshot({ path: st.shot, timeout: 20000 }); if (a?.pixel.length) st.found.push(...await overWorld(o.helper, st.shot, a.pixel, vp.dpr)); };
    if (fatal) { const st = { state: 'load', found: [{ kind: 'missing', level: 'error', msg: fatal, els: [] }] }; res.states.push(st); await fold(st); await shoot(st); if (/LINE/.test(fatal)) return res; }
    for (const s of states) {
      const st = { state: s.name, found: [] }, miss = msg => st.found.push({ kind: 'missing', level: 'error', msg, els: [] }); res.states.push(st);
      try {
        // back to a plain view first: leave a ride, close a panel
        for (const q of ['#sheet .x', '.leave']) if (s !== states[0] && await visible(pg, q)) { await pg.evaluate(q => [...document.querySelectorAll(q)].find(e => e.checkVisibility({ visibilityProperty: true }))?.click(), q); await sleep(350); }
        if (s.hash) await pg.evaluate(h => { if (location.hash === `#${h}`) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = h; }, s.hash); await sleep(s.wait || 250); await settle(pg);
        if (s.click) { const bad = await press(pg, vp, s.click); if (bad) { miss(bad); } await sleep(150); await settle(pg); }
        if (!await visible(pg, s.expect)) { st.missing = true; miss(`${s.expect} is not on screen after ${s.hash ? `#${s.hash}` : 'loading'}${s.click ? ` and a press on ${s.click}` : ''}`); }
        await shoot(st, await fold(st)); if (!s.sheet || st.missing) continue;
        if (vp.type === 'phone' || await visible(pg, '#sheet .grab')) { const op = { state: `${s.name}-open`, found: [] }; const before = await pg.evaluate(() => document.querySelector('#sheet')?.getBoundingClientRect().top); res.states.push(op); const bad = await press(pg, vp, '#sheet .grab'); await sleep(150); await settle(pg);
          if (bad) { op.missing = true; op.found.push({ kind: 'missing', level: 'error', msg: bad, els: [] }); } const after = await pg.evaluate(() => document.querySelector('#sheet')?.getBoundingClientRect().top); if (!bad && Math.abs(after - before) < 2) op.same = true; await shoot(op, await fold(op, true)); await ends(op); } else await ends(st);
      } catch (e) { st.found.push({ kind: 'missing', level: 'error', msg: `the state could not be checked: ${e.message.split('\n')[0]}`, els: [] }); if (pg.isClosed()) break; }
    }
    async function ends(st) { // what shows only after scrolling the panel to its end
      const moved = await pg.evaluate(() => { const b = document.querySelector('#sheet .sheet-body'); if (!b || b.scrollHeight - b.clientHeight < 8 || !/auto|scroll/.test(getComputedStyle(b).overflowY)) return false; b.scrollTop = 1e6; return b.scrollTop > 0; }); if (!moved) return; await sleep(120);
      const had = new Set(st.found.map(f => f.kind + f.els)), e = { state: `${st.state}-end`, found: [] }, a = await fold(e, true, true); e.found = e.found.filter(f => !had.has(f.kind + f.els)); if (e.found.some(f => f.level === 'error')) { await shoot(e, a); res.states.push(e); } else st.found.push(...e.found); }
  } catch (e) { res.states.push({ state: 'load', found: [{ kind: 'missing', level: 'error', msg: `the page could not be checked: ${e.message.split('\n')[0]}`, els: [] }] }); } finally { await cx.close().catch(() => { }); }
  return res;
}
// text drawn straight on the world: contrast against the pixels around it in the screenshot
async function overWorld(pg, file, items, dpr) {
  const src = `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
  return pg.evaluate(async ({ src, items, dpr }) => { const im = new Image(); im.src = src; await im.decode(); const c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, L = p => .2126 * lin(p[0]) + .7152 * lin(p[1]) + .0722 * lin(p[2]), out = [];
    for (const t of items) { const [x, y, w, h] = t.rect.map(v => v * dpr), pad = 3 * dpr, px = []; for (const yy of [y - pad, y + h + pad]) for (let i = 0; i <= 24; i++) { const X = Math.round(x + w * i / 24), Y = Math.round(yy); if (X >= 0 && Y >= 0 && X < c.width && Y < c.height) px.push(g.getImageData(X, Y, 1, 1).data); } if (!px.length) continue;
      const rs = px.map(p => { const ink = t.ink.map((v, i) => v * t.a + p[i] * (1 - t.a)), a = L(ink), b = L(p); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); }).sort((a, b) => a - b), low = rs[Math.floor(rs.length * .2)], need = t.big ? 3 : 4.5; if (low < need) out.push({ kind: 'contrast', level: 'warn', msg: `contrast about ${low.toFixed(1)}:1 on the world in this shot`, els: [t.el], rect: t.rect }); } return out; }, { src, items, dpr });
}
async function contact(pg, r, o) { // one picture per viewport; errors are outlined
  const shots = r.states.filter(s => s.shot); if (!shots.length) return; const wide = r.w > r.h, tw = wide ? 640 : 300, cols = Math.min(shots.length, wide ? 3 : 7), k = tw / r.w;
  const cells = shots.map(s => { const n = s.found.filter(f => f.level === 'error').length; return `<figure><img src="data:image/png;base64,${fs.readFileSync(s.shot).toString('base64')}">${s.found.filter(f => f.level === 'error' && f.rect).map(f => `<i style="left:${f.rect[0] * k}px;top:${f.rect[1] * k}px;width:${f.rect[2] * k}px;height:${f.rect[3] * k}px"></i>`).join('')}<figcaption class="${n ? 'bad' : ''}">${s.state} · ${n} errors · ${s.clear}% clear</figcaption></figure>`; }).join('');
  await pg.setViewportSize({ width: cols * (tw + 12) + 12, height: 800 }); await pg.setContent(`<!DOCTYPE html><style>body{margin:0;padding:12px;background:#777;display:grid;align-content:start;align-items:start;grid-template-columns:repeat(${cols},${tw}px);gap:12px;font:600 14px Arial;color:#fff}figure{margin:0;position:relative;overflow:hidden}img{width:${tw}px;height:${r.h * k}px;display:block}i{position:absolute;outline:2px solid #f0f}figcaption{padding:4px 6px;background:#174}.bad{background:#a11}</style>${cells}`);
  r.contact = path.join(o.out, `contact-${r.viewport}.png`); await pg.screenshot({ path: r.contact, fullPage: true });
}

// ---------------------------------------------------------------- the report
const KINDS = ['missing', 'overlap', 'cover', 'clip', 'tap', 'size', 'contrast', 'label', 'scroll', 'console'];
function print(results, o) {
  const pad = (s, n) => String(s).padEnd(n), lp = (s, n) => String(s).padStart(n); console.log(`\n${pad('viewport', 17)}${KINDS.map(k => lp(k, 9)).join('')}${lp('warnings', 10)}${lp('clear', 7)}`);
  for (const r of results) { const f = r.states.flatMap(s => s.found), c = r.states.filter(s => s.clear != null).map(s => s.clear); console.log(pad(r.viewport, 17) + KINDS.map(k => lp(f.filter(x => x.kind === k && x.level === 'error').length || '.', 9)).join('') + lp(f.filter(x => x.level === 'warn').length || '.', 10) + lp(c.length ? `${Math.min(...c)}%+` : '-', 7)); }
  const names = [...new Set(results.flatMap(r => r.states.map(s => s.state)))].filter(n => !n.endsWith('-end')); if (o.quiet) return; console.log(`\nworld that stays visible, % of the screen (errors in the state)\n${pad('state', 20)}${results.map(r => lp(r.viewport.replace(/^\w+-/, ''), 11)).join('')}`);
  for (const n of names) console.log(pad(n, 20) + results.map(r => { const s = r.states.find(q => q.state === n); return lp(!s ? '' : s.missing ? 'missing' : `${s.clear ?? '-'} (${s.found.filter(f => f.level === 'error').length})`, 11); }).join(''));
  for (const level of ['error', 'warn']) { const by = new Map(); for (const r of results) for (const s of r.states) for (const f of s.found) if (f.level === level) { const key = `${f.kind}|${f.els.map(e => e.replace(/ ".*"$/, '')).join('|') || f.msg}|${f.els.length ? f.msg.replace(/[\d.]+/g, '#') : ''}`; let g = by.get(key); if (!g) by.set(key, g = { ...f, at: [], vps: new Set(), names: new Set() }); g.names.add(f.els.join()); g.at.push(`${r.viewport}/${s.state}`); g.vps.add(r.viewport); }
    const list = [...by.values()].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || b.at.length - a.at.length), max = level === 'error' ? 70 : 25; if (!list.length) continue; console.log(`\n${list.length} different ${level === 'error' ? 'errors' : 'warnings'}`); for (const g of list.slice(0, max)) console.log(`  ${pad(g.kind, 9)}${g.els.join('  x  ')}${g.els.length ? ': ' : ''}${g.msg.split('\n')[0]}${g.names.size > 1 ? ` (and ${g.names.size - 1} like it)` : ''}  [${g.at.length}x on ${g.vps.size} viewports, e.g. ${g.at[0]}]`); if (list.length > max) console.log(`  … ${list.length - max} more in report.json`); }
}
async function pool(items, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } })); return out; }
const launch = () => chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });

async function main() {
  const av = process.argv.slice(2), val = k => { const i = av.indexOf(k); return i < 0 ? null : av.splice(i, 2)[1]; }, flag = k => { const i = av.indexOf(k); return i >= 0 && !!av.splice(i, 1); };
  const only = val('--only')?.split(','), mods = val('--m') || 'terrain,sky,line,stations,train,sites,ui', base = val('--url') || `http://localhost:${process.env.PORT || 5080}/`, fast = flag('--fast'), motion = flag('--motion'), self = flag('--selftest'), out = path.resolve(av[0] || 'shots/ui-check'); fs.mkdirSync(out, { recursive: true });
  if (self) return selftest(out);
  const pick = list => { const m = only && list.filter(q => only.some(n => q.name.includes(n))); return m?.length ? m : null; }, vps = pick(VIEWPORTS) || VIEWPORTS.filter(v => !fast || v.fast), states = pick(STATES) || STATES; if (only && !pick(VIEWPORTS) && !pick(STATES)) { console.error(`--only ${only}: no such viewport or state`); process.exitCode = 2; return; }
  const browser = await launch(); try { const helper = await (await browser.newContext()).newPage(), lock = { p: Promise.resolve() }, o = { out, url: `${base}?m=${mods}`, motion, helper }, t0 = Date.now();
    const results = await pool(vps, 3, async vp => { const r = await runViewport(browser, vp, states, o); await (lock.p = lock.p.then(async () => { const page = await (await browser.newContext()).newPage(); await contact(page, r, o).catch(e => console.error(`contact sheet ${vp.name}: ${e.message.split('\n')[0]}`)); await page.context().close(); })); process.stderr.write(`${vp.name} done, ${Math.round((Date.now() - t0) / 1000)} s\n`); return r; });
    const errors = results.reduce((n, r) => n + r.states.reduce((m, s) => m + s.found.filter(f => f.level === 'error').length, 0), 0); fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ url: o.url, at: new Date().toISOString(), errors, results }, null, 1)); print(results, o); console.log(`\n${errors ? `${errors} errors` : 'No errors'}. ${path.join(out, 'report.json')}, contact-*.png beside it`); process.exitCode = errors ? 1 : 0;
  } finally { await browser.close(); }
}

// ---------------------------------------------------------------- proof on synthetic pages
const CLEAN = (css = '', html = '', js = '') => `<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>fixture</title><style>
*{box-sizing:border-box}html,body{margin:0;height:100%;overflow-x:auto}#view{position:fixed;inset:0;width:100%;height:100%;background:#234}#ui{position:fixed;inset:0;pointer-events:none;font:16px/1.4 Arial;color:#fff;overflow:hidden}#ui p,#ui h2{margin:0;font-size:16px}#ui button,#ui a,#ui input{pointer-events:auto;font:inherit;color:#fff;min-height:44px;min-width:44px;background:#123;border:0;margin:0}[hidden]{display:none!important}
.tabs{position:absolute;left:0;right:0;bottom:0;height:56px;display:flex;background:#0a1a26;z-index:5}.tabs button{flex:1}.brand{position:absolute;left:16px;top:16px;background:#0a1a26}.utils{position:absolute;right:12px;top:12px;display:flex;gap:8px}.utils .tiny{position:relative;min-width:0!important;min-height:0!important;width:32px;height:32px;margin:6px!important}.utils .tiny::before{content:"";position:absolute;inset:-7px}
.home,.ride,.caption{position:absolute;left:16px;right:16px;bottom:72px;padding:12px;background:#0a1a26}.labels{position:absolute;inset:0;z-index:-1}.lb{position:absolute;left:40%;top:30%}
#sheet{position:absolute;left:0;right:0;bottom:56px;height:70%;background:#0f2636;pointer-events:auto;transform:translateY(40%);display:flex;flex-direction:column}#sheet.up{transform:none}.grab{height:44px;flex:none}.sheet-body{overflow:hidden;flex:1;padding:0 16px}#sheet.up .sheet-body{overflow:auto}.sheet-body p{padding:8px 0}.chips{position:sticky;top:0;background:#0f2636;z-index:1}#ui .wrap{background:none}
@media(min-width:760px){.tabs{top:0;bottom:auto;left:30%;right:30%}.brand{top:12px}#sheet{top:72px;bottom:16px;left:16px;right:auto;width:340px;height:auto;transform:none}.grab{display:none}.sheet-body{overflow:auto}.home,.ride,.caption{right:auto;width:360px;bottom:16px}}${css}</style>
<canvas id="view"></canvas><div id="ui" class="ready"><div class="labels"><div class="lb"><span>Surat</span></div></div><div class="brand">Line</div><nav class="tabs"><button data-p="places">Places</button><button data-p="ride">Ride</button></nav><div class="utils"><button class="tiny" aria-label="Sound">S</button></div>
<section class="home"><h2>Welcome</h2><p class="legend">White has a deck</p><button class="start">Start</button></section><section class="ride" hidden><p>Next Surat</p><button class="opt">Options</button></section><p class="caption" hidden>A caption</p>
<aside id="sheet" hidden><button class="grab" aria-label="Taller"></button><header><h2>Panel</h2></header><div class="sheet-body"><div class="chips"><button>All</button></div>${Array.from({ length: 24 }, (_, i) => `<p>Line ${i + 1} of the panel</p>`).join('')}<p>Told in a report by <a class="wrap" href="#x">the company in its long note of this December</a> as a link</p><button class="last">Last</button></div></aside>${html}</div>
<script>window.LINE={ready:true,errors:[]};const $=q=>document.querySelector(q);function show(){const h=location.hash.slice(1),ride=/^(ride|cab|window)$/.test(h),film=h==='film',panel=h&&!ride&&!film;$('#sheet').hidden=!panel;$('#sheet').classList.remove('up');$('.home').hidden=!!h;$('.ride').hidden=!ride;$('.caption').hidden=!film}addEventListener('hashchange',show);show();$('.grab').onclick=()=>$('#sheet').classList.add('up');$('.opt').onclick=()=>{$('#sheet').hidden=false;$('.ride').hidden=true};${js}</script>`;
const FAULTS = [ // name, expected kind, words expected in the finding, css, html, js, state, only on (phone|desk)
  ['button over a heading of another part', 'overlap', /Extra/, '.x1{position:absolute;left:28px;bottom:150px}', '<div class="datechip x1"><button>Extra</button></div>', '', 'home', 'phone'],
  ['two texts on each other, no backgrounds', 'overlap', /Ghost/, '.here{position:absolute;left:28px;bottom:140px}', '<div class="here"><p>Ghost words here</p></div>', '', 'home', 'phone'],
  ['control centre covered by a toast', 'cover', /toast/, '.toast{position:absolute;right:0;top:0;width:120px;height:70px;background:#400;z-index:9}', '<div class="toast"></div>', '', 'home'],
  ['text partly covered', 'cover', /legend/, '.toast{position:absolute;left:28px;bottom:120px;width:60px;height:40px;background:#400;z-index:9}', '<div class="toast"></div>', '', 'home', 'phone'],
  ['a see-through sheet over the opening card', 'cover', /sheet/, '#sheet{background:rgba(15,38,54,.6)}', '', "$('.home').hidden=false;show=()=>{};addEventListener('hashchange',()=>{$('.home').hidden=false})", 'places', 'phone'],
  ['the sheet does not hide what sticks out', 'cover', /home/, '.home{bottom:380px}', '', "addEventListener('hashchange',()=>{$('.home').hidden=false})", 'places', 'phone'],
  ['button outside the screen', 'clip', /Lost/, '.leave{position:absolute;right:-30px;top:200px}', '<button class="leave">Lost</button>', '', 'home'],
  ['text cut by overflow hidden', 'clip', /Chopped/, '.here{position:absolute;left:16px;top:200px;height:14px;width:200px;overflow:hidden}.here p{padding-top:8px}', '<div class="here"><p>Chopped words</p></div>', '', 'home'],
  ['text wider than its box', 'clip', /Ellipsis/, '.here{position:absolute;left:16px;top:200px;width:90px}.here p{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}', '<div class="here"><p>Ellipsis eats these words</p></div>', '', 'home'],
  ['small tap target', 'tap', /Close.*30x30|30x30/, '#ui .leave{position:absolute;left:16px;top:200px;width:30px;height:30px;min-width:0;min-height:0}', '<button class="leave" aria-label="Close">x</button>', '', 'home', 'phone'],
  ['two hit areas that fight', 'tap', /Two|One/, '#ui .leave{position:absolute;left:16px;top:200px;width:60px}#ui .finds{position:absolute;left:78px;top:200px;width:60px}.finds::before{content:"";position:absolute;inset:-4px -4px -4px -40px}', '<button class="leave">One</button><button class="finds">Two</button>', '', 'home', 'phone'],
  ['control that lets taps through', 'tap', /goes through/, '#ui .leave{position:absolute;left:16px;top:200px;pointer-events:none}', '<button class="leave">Dead</button>', '', 'home'],
  ['text under 12 px', 'size', /10 px/, '.here{position:absolute;left:16px;top:200px;font-size:10px}', '<div class="here">Tiny words</div>', '', 'home', 'phone'],
  ['low contrast on a plain colour', 'contrast', /Pale/, '.here{position:absolute;left:16px;top:200px;background:#0a1a26;color:#456}', '<div class="here">Pale words</div>', '', 'home'],
  ['a world name over a button', 'label', /drawn over/, '.labels{z-index:9!important}.lb{left:30px!important;top:auto!important;bottom:20px}@media(min-width:760px){.lb{left:32%!important;top:12px!important;bottom:auto}}', '', '', 'home'],
  ['page scrolls sideways', 'scroll', /sideways/, '.wide{width:140vw;height:1px}', '', "document.body.insertAdjacentHTML('beforeend','<div class=wide></div>')", 'home'],
  ['console error', 'console', /planted/, '', '', "console.error('planted error')", 'home'],
  ['LINE.errors', 'console', /LINE\.errors: broken/, '', '', "LINE.errors.push('broken module')", 'home'],
  ['a state that does not exist', 'missing', /not on screen/, '', '', "$('.caption').remove();show=()=>{}", 'film'],
  ['a button that does not exist', 'missing', /\.opt/, '.opt{display:none}', '', '', 'ride-options'],
  ['a panel that hides the bottom bar', 'cover', /tabs/, '#sheet{z-index:9;bottom:0}', '', '', 'places', 'phone'],
  ['end of the panel under the bottom bar', 'cover', /Last|panel/, '#sheet{bottom:0;height:80%}', '', '', 'places', 'phone'],
];
async function selftest(out) {
  const browser = await launch(), rows = []; try { const helper = await (await browser.newContext()).newPage(), phone = VIEWPORTS.find(v => v.name === 'phone-390x844'), desk = VIEWPORTS.find(v => v.name === 'desk-1280x720'), run = (page, vp, states, dir) => runViewport(browser, vp, states, { out: path.join(out, dir), url: 'http://ui-check.test/', helper, route: r => /ui-check\.test\/$/.test(r.request().url()) ? r.fulfill({ contentType: 'text/html', body: page }) : r.fulfill({ status: 204, body: '' }) });
    for (const vp of [phone, desk]) { const r = await run(CLEAN(), vp, STATES, 'clean'), f = r.states.flatMap(s => s.found.filter(q => !/^link in text/.test(q.msg)).map(q => `${s.state}: ${q.kind} ${q.els.join(' x ')} ${q.msg}`)); rows.push([!f.length, `clean page, ${vp.name}, ${r.states.length} states, ${r.states[0].clear}% clear`, f.slice(0, 6).join('\n      ')]); await contact(helper, r, { out }); }
    const jobs = FAULTS.flatMap(f => [phone, desk].filter(v => !f[7] || f[7] === v.type).map(vp => ({ f, vp }))); const res = await pool(jobs, 3, async ({ f, vp }) => { const [name, kind, re, css, html, js, state] = f, r = await run(CLEAN(css, html, js), vp, STATES.filter(s => s.name === state), `fault-${name.replace(/\W+/g, '-')}`), all = r.states.flatMap(s => s.found).filter(q => q.level === 'error'), hit = all.find(q => q.kind === kind && re.test(`${q.els.join(' ')} ${q.msg}`)); return [!!hit, `${name}, ${vp.type}`, hit ? `${hit.kind}: ${hit.els.join(' x ')} ${hit.msg}` : `NOT FOUND; got ${all.map(q => `${q.kind} ${q.els} ${q.msg}`).join('; ') || 'nothing'}`]; }); rows.push(...res);
  } finally { await browser.close(); }
  for (const [ok, name, note] of rows) console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `\n      ${note}` : ''}`); const bad = rows.filter(r => !r[0]).length; console.log(`\n${rows.length - bad} of ${rows.length} passed`); process.exitCode = bad ? 1 : 0;
}
main().catch(e => { console.error(e); process.exitCode = 2; });
