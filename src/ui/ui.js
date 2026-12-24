// The interface: a thin layer over the world. This file wires the parts together; each part lives in its own file.
import { h, icon, setText, clamp } from './dom.js';
import { makePlaces } from './places.js';
import { makeFigures } from './figures.js';
import { makeStrip } from './strip.js';
import { makeTime } from './time.js';
import { makeLabels } from './labels.js';
import { makeRide } from './ride.js';
import { makeFilm } from './tour.js';
import { makeAudio } from './audio.js';
import { progressPanel, placesPanel, skyPanel, aboutPanel, boardFor } from './panels.js';
const MODES = [['orbit', 'Map'], ['chase', 'Follow'], ['cab', 'Cab'], ['window', 'Window']], RIDE = { ride: 'chase', cab: 'cab', window: 'window' };
// The whole line, standing clear of the dock on wide and tall screens
const overPose = () => { const tall = innerWidth < innerHeight; return { x: tall ? -2000 : -15000, y: 0, z: tall ? 72000 : 46000, d: tall ? 9.6e5 : 9.4e5, yaw: 0, pitch: 1.04, fov: 42 }; };
export async function create(ctx) {
  const D = ctx.director, line = ctx.line, root = document.getElementById('ui'), today = 2026.98; ctx.clock.date = today; const shot = ctx.query.has('shot') && !ctx.query.has('open');
  const places = makePlaces(ctx, today), fig = makeFigures(ctx, today), audio = makeAudio(ctx); let target = null, targetT = 0, cur = null, sheet = null, film = false, settled = shot, reveal = null;
  const riding = () => D.mode !== 'orbit', hash = id => { try { history.replaceState(null, '', id ? `#${id}` : location.pathname + location.search); } catch { } };
  const api = {
    pos: () => riding() ? ctx.train.s : targetT > 0 && target !== null ? target : D.s ?? 0,
    // from the strip: the train moves if you are riding, otherwise the camera travels
    go(id) { const p = places.by.get(id); if (riding()) { ctx.train.s = clamp(p.s, 110, line.length - 110); ctx.train.v = 0; return; } api.place(id); },
    travel(s) { if (riding()) { ctx.train.s = clamp(s, 110, line.length - 110); return; } time.stop(); api.closeBoard(); hash(''); target = s; targetT = 3; D.goTo(s, { d: D.cur.d > 60000 ? 3200 : clamp(D.cur.d, 500, 20000), pitch: .4, yaw: .75 }); },
    scrub(s) { target = s; targetT = .8; if (riding()) { ctx.train.s = clamp(s, 110, line.length - 110); return; } D.touch(); const p = line.at(s), g = D.goal; g.x = p.x; g.z = p.z; g.y = p.y; if (g.d > 60000) { g.d = 9000; g.pitch = .6; } if (cur && Math.abs(cur.s - s) > 2500) api.closeBoard(); },
    settle() { }, chime: r => r && audio.chime(),
    place(id) { endFilm(); if (id === 'line') { api.closeBoard(); hash('line'); overview(); if (narrow()) openSheet(null); return; } const p = places.by.get(id); if (!p) return; time.stop(); cur?.site?.exit(); p.site?.enter(); const g = p.site?.pose ? { ...p.site.pose } : D.poseAt(p.s, { ...p.pose, d: p.pose.d * (narrow() ? 1.75 : innerWidth < innerHeight ? 1.35 : 1) });
      if (narrow() && p.site) g.d *= 1.9;
      if (narrow()) g.y -= .5 * g.d * .384 / Math.cos(g.pitch); // aim below the place, so it stands clear of the board on a phone
      D.goPose(g); hash(id); showBoard(p); ctx.bus.emit('place', id); if (narrow()) openSheet(null); },
    closeBoard() { if (!cur) return; cur.site?.exit(); cur = null; labels.selected = null; board.hidden = true; block(); if (/^#(?!ride|cab|window)/.test(location.hash)) hash(''); }, onPlay: () => { },
    mode(m) { endFilm(); const T = ctx.train; if (!T && m !== 'orbit') return; if (m !== 'orbit') { api.closeBoard(); if (!riding() && D.cur.d < 40000 && D.off < 3000) { T.s = clamp(D.s, 110, line.length - 110); T.v = 0; } const from = riding(); D.setMode(m); if (!from && !T.run) T.depart(); hash({ chase: 'ride', cab: 'cab', window: 'window' }[m]); } else { T?.stop(); D.setMode('orbit'); D.goal.d = Math.max(D.goal.d, 420); D.goal.pitch = Math.max(.25, D.goal.pitch); hash(''); } },
  };
  const narrow = () => innerWidth < 760, overview = sec => D.goPose(overPose(), sec);
  // names stay clear of the header, the dock and any open board
  const block = () => { const W = innerWidth, H = innerHeight, b = [[0, H - (W <= 860 ? 196 : 148), W, H], [0, 0, 190, 54]]; for (const e of [board, aside]) if (!e.hidden) b.push([e.offsetLeft, e.offsetTop, e.offsetLeft + e.offsetWidth, e.offsetTop + e.offsetHeight]); labels.blocked = b; labels.dirty(); };
  const strip = makeStrip(ctx, places, api), time = makeTime(ctx, today, api), ride = makeRide(ctx, places, api), labels = makeLabels(ctx, places, id => api.place(id));
  // ---- header
  const panels = { progress: progressPanel(ctx, fig, today), places: placesPanel(ctx, places, api), sky: skyPanel(ctx, api), about: aboutPanel(ctx) };
  const nb = (id, t, cls = '') => h('button', { type: 'button', class: `nav ${cls}`, 'data-p': id, 'aria-expanded': 'false', 'aria-controls': 'sheet', onclick: e => openSheet(sheet === id ? null : id, e.currentTarget) }, t);
  const sound = h('button', { type: 'button', class: 'nav wide', 'aria-pressed': 'false', onclick: () => toggleSound() }), filmB = h('button', { type: 'button', class: 'nav wide', onclick: () => playFilm() }, 'Film');
  const more = h('button', { type: 'button', class: 'nav slim', 'aria-expanded': 'false', 'aria-label': 'More', onclick: () => { const o = menu.hidden; menu.hidden = !o; more.setAttribute('aria-expanded', String(o)); } }, icon('more')), menuSound = h('button', { type: 'button', onclick: () => toggleSound() });
  const closeMenu = () => { menu.hidden = true; more.setAttribute('aria-expanded', 'false'); }, menu = h('div', { class: 'menu', hidden: true }, h('button', { type: 'button', onclick: () => { closeMenu(); openSheet('sky', more); } }, 'Sky'), h('button', { type: 'button', onclick: () => { closeMenu(); playFilm(); } }, 'Film'), menuSound, h('button', { type: 'button', onclick: () => { closeMenu(); openSheet('about', more); } }, 'About and sources'));
  const nav = h('nav', { 'aria-label': 'Main' }, nb('progress', 'Progress'), nb('places', 'Places'), nb('sky', 'Sky', 'wide'), filmB, sound, nb('about', 'About', 'wide'), more, menu);
  const paintSound = () => { sound.replaceChildren(icon(audio.on ? 'sound' : 'mute'), 'Sound'); sound.setAttribute('aria-pressed', String(audio.on)); setText(menuSound, audio.on ? 'Turn sound off' : 'Turn sound on'); }, toggleSound = async () => { try { await audio.toggle(); } catch { } paintSound(); }; paintSound();
  // ---- sheet and board
  const title = h('h2', { tabindex: -1 }), body = h('div', { class: 'sheet-body' }), aside = h('aside', { id: 'sheet', class: 'sheet', hidden: true, 'aria-label': 'Details' }, h('header', {}, title, h('button', { type: 'button', class: 'x', 'aria-label': 'Close', onclick: () => openSheet(null) }, icon('close'))), body); let opener = null;
  function openSheet(id, from) { const was = sheet; sheet = id; if (from) opener = from; nav.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-expanded', String(b.dataset.p === id))); root.classList.toggle('sheet-open', !!id); if (!id) { aside.hidden = true; block(); if (was) opener?.focus?.({ preventScroll: true }); return; } const p = panels[id]; setText(title, p.title); body.replaceChildren(p.el); body.scrollTop = 0; aside.hidden = false; p.open?.(); if (p.el._d) p.el._d = null; p.update(); block(); title.focus({ preventScroll: true }); }
  api.scrollTop = () => { body.scrollTop = 0; };
  const board = h('section', { class: 'board', 'aria-label': 'Place', hidden: true }); function showBoard(p) { cur = p; board.replaceChildren(boardFor(p, api)); board.hidden = riding(); labels.selected = p.id; block(); }
  // ---- dock
  const here = h('div', { class: 'here', 'aria-hidden': true }, h('b'), h('span')), modes = h('div', { class: 'modes', role: 'group', 'aria-label': 'View' }, MODES.map(([m, t]) => h('button', { type: 'button', 'data-m': m, onclick: () => api.mode(m) }, t)));
  const dock = h('footer', { class: 'dock' }, h('div', { class: 'dock-row' }, time.root, here, modes), strip.root), caption = h('div', { class: 'caption', role: 'status' }), endB = h('button', { type: 'button', class: 'btn end', hidden: true, onclick: () => endFilm() }, icon('stop'), 'End film');
  if (!ctx.train) modes.hidden = true; root.append(labels.root, nav, aside, board, h('div', { class: 'ride-wrap' }, ride.root), caption, dock, endB); ctx.bus.on('resize', () => { strip.size(); labels.measure(); panels.progress.open(); block(); });
  const paintMode = () => { const r = riding(); for (const b of modes.children) b.setAttribute('aria-pressed', String(b.dataset.m === D.mode)); root.classList.toggle('riding', r); ride.root.hidden = !r; board.hidden = r || !cur; if (r) ride.paint(); }; ctx.bus.on('mode', paintMode); paintMode();
  ctx.bus.on('train', e => { if (typeof e === 'string' && e.startsWith('arrive:')) audio.chime(); });
  // ---- film
  const say = (t, light) => { caption.classList.remove('on'); setTimeout(() => { if (!film) return; setText(caption, t); caption.classList.toggle('light', !!light); caption.classList.add('on'); }, D.reduced ? 0 : 320); }, run = makeFilm(ctx, places, time, today, say, overview);
  function playFilm() { if (film) return; openSheet(null); api.closeBoard(); if (riding()) api.mode('orbit'); film = true; root.classList.add('film'); endB.hidden = false; labels.selected = null; hash('film'); run().catch(() => { }); }
  function endFilm() { if (!film) return; film = false; root.classList.remove('film'); caption.classList.remove('on'); endB.hidden = true; if (D.auto) { D.auto = null; } for (const w of ctx.sites || []) w.exit(); time.set(today); hash(''); }
  ctx.bus.on('tour', v => { if (!v) endFilm(); }); addEventListener('pointerdown', e => { if (film && !e.target.closest?.('.end')) { D.touch(); endFilm(); } }, true); addEventListener('wheel', () => { if (film) { D.touch(); endFilm(); } }, { capture: true, passive: true });
  // ---- keys, links
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (film && !/^(Tab|Shift|h|H)$/.test(e.key) && !e.target.closest?.('.end')) { D.touch(); endFilm(); } const typing = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range'; if (typing) return; if (e.key === 'h' || e.key === 'H') { root.classList.toggle('bare'); } else if (e.key === 'Escape') { if (!menu.hidden) { closeMenu(); more.focus(); } else if (sheet) openSheet(null); else if (cur) api.closeBoard(); } });
  let tapX = 0; const el = ctx.renderer.domElement; el.addEventListener('pointerdown', e => { tapX = e.clientX + e.clientY; closeMenu(); if (!settled) finish(); }); el.addEventListener('pointerup', e => { if (root.classList.contains('bare') && Math.abs(e.clientX + e.clientY - tapX) < 6) root.classList.remove('bare'); });
  function follow() { const id = decodeURIComponent(location.hash.slice(1)); if (!id) return false; if (RIDE[id]) { if (ctx.train) api.mode(RIDE[id]); return !!ctx.train; } if (id === 'film') { playFilm(); return true; } if (panels[id]) { openSheet(id); return false; } if (id === 'line' || places.by.has(id)) { api.place(id); return true; } return false; } addEventListener('hashchange', () => { if (settled) follow(); else if (ctx.ready && follow()) finish(); }); // a link that arrives during the opening ends it
  // ---- opening: the line draws itself north, then the interface settles in
  const page = document.documentElement; function finish() { if (settled) return; settled = true; reveal = null; if (ctx.uniforms.uReveal) ctx.uniforms.uReveal.value = 1e9; strip.setReveal(1); page.classList.remove('opening', 'drawing'); root.classList.add('ready'); }
  if (shot) { root.classList.add('ready'); page.classList.remove('opening'); } else { if (ctx.uniforms.uReveal) ctx.uniforms.uReveal.value = 0; strip.setReveal(0); addEventListener('keydown', () => finish(), { once: true });
    ctx.bus.on('ready', () => { if (settled) return; if (location.hash.length > 1 && follow()) return finish(); if (D.reduced) { overview(0); return finish(); } page.classList.add('drawing'); overview(6.5); reveal = 0; }); }
  let acc = 1, clock = 0; strip.size(); block(); time.render(); document.fonts?.ready.then(() => { strip.size(); labels.measure(); });
  return { places, api, time, labels, openSheet, finish, playFilm, endFilm, update(dt) {
    clock += dt; if (film) ctx.bus.emit('tick', dt); time.update(dt); targetT -= dt;
    if (reveal !== null) { reveal += dt / 6; const k = clamp((reveal - .12) / .88, 0, 1), e = k * k * (3 - 2 * k); if (ctx.uniforms.uReveal) ctx.uniforms.uReveal.value = e * line.length; strip.setReveal(e); if (reveal > .5) page.classList.remove('opening'); if (reveal >= 1) finish(); }
    labels.update(settled && !riding() && !root.classList.contains('bare')); acc += dt; if (acc < .066) return; acc = 0; const r = riding(), s = r ? ctx.train.s : api.pos(), span = D.cur.d * .8;
    strip.update(ctx.clock.date, s, span, r, ctx.train); if (sheet) panels[sheet].update(); if (r) ride.update(); audio.update();
    const showHere = !r && span < 60000 && D.off < 20000; here.classList.toggle('on', showHere); if (showHere) { const p = places.at(s); setText(here.firstChild, p?.name || places.where(s)); setText(here.lastChild, `Km ${(s / 1000).toFixed(1)}. ${places.describe(s, ctx.clock.date)}`); }
    if (cur && !D.trip && !r && (Math.abs(D.s - cur.s) > Math.max(6000, cur.pose.d * 1.5) || D.cur.d > Math.max(40000, cur.pose.d * 3)) && targetT < 0) api.closeBoard();
  }, dispose() { root.replaceChildren(); } };
}
