// The interface: a thin layer over the world. This file wires the parts together; each part lives in its own file.
// One bar with four ways to go (Map, Ride together, Places, Progress) that stands in the same place whatever is open, and one panel.
// Where the visitor is has two halves: `view`, what the camera shows (the map, a place, today's train from outside, from the cab or from a drone), and
// `over`, what lies on top of it (a panel or the boarding card). The address names the upper one, see route.js. show(id) is the only way from one to another.
// Whatever the parts cover is reported to the camera as an inset, so that the subject always sits in the middle of what is left.
import { h, icon, setText, clamp, pageLink } from './dom.js';
import * as route from './route.js';
import { makePlaces } from './places.js';
import { makeFigures, ROWS, valueText } from './figures.js';
import { makeStrip } from './strip.js';
import { makeTime } from './time.js';
import { makeLabels } from './labels.js';
import { makeRide } from './ride.js';
import { makeSheet } from './sheet.js';
import { makeAudio } from './audio.js';
import { makeToday } from './today.js';
import { makeHero } from './hero.js';
import { progressPanel, placesPanel, aboutPanel, graphicsPanel, placePanel } from './panels.js';
const BAR = [['line', 'Map', 'map'], ['party', 'Ride together', 'people'], ['places', 'Places', 'pin'], ['progress', 'Progress', 'piers']], RIDES = { today: 'chase', cab: 'cab', drone: 'drone' };
// links to what is gone lead to what took its place
const GONE = { ride: 'today', chase: 'today', nose: 'today', track: 'today', window: 'party', timeline: 'progress', first: 'progress', film: 'line', puzzle: 'line', sky: 'line' };
export async function create(ctx) {
  const D = ctx.director, line = ctx.line, root = document.getElementById('ui'), page = document.documentElement, today = 2026.98, S = page.style; ctx.clock.date = today; const shot = ctx.query.has('shot') && !ctx.query.has('open');
  const places = makePlaces(ctx, today), fig = makeFigures(ctx, today), audio = makeAudio(ctx); let target = null, targetT = 0, view = 'line', over = null, cur = null, open = null, opener = null, settled = shot, reveal = null, whole = null, live = null;
  const side = () => innerHeight < 520 && innerWidth > innerHeight, narrow = () => innerWidth < 760 && !side(), short = () => !narrow() && innerHeight < 520, riding = () => D.mode !== 'orbit', aboard = () => root.classList.contains('partying'), px = n => parseFloat(getComputedStyle(page).getPropertyValue(n)) || 0;
  const barH = () => root.classList.contains('flying') ? 0 : narrow() || short() ? bar.offsetHeight : 0; // on a phone the bar is the lower edge; on a wide screen it stands at the top
  // ---- the part of the screen the world has to itself
  const clear = () => { const I = D.inset; return { w: Math.max(120, innerWidth - I.l - I.r), h: Math.max(120, innerHeight - I.t - I.b) }; };
  const wholePose = () => { const c = clear(), W = innerWidth, H = innerHeight; return { x: -6000, y: 0, z: 26000, d: clamp(Math.max(6.1e5 * H / c.h, 2.5e5 * H / c.w), 6.5e5, 2.2e6), yaw: 0, pitch: 1.12, fov: 42 }; }; // Mumbai to Sabarmati, whole
  const fit = () => { const c = clear(), H = innerHeight; return Math.max(1, .74 * H / c.h, .8 * H / c.w); };
  const overview = sec => { insets(); whole = wholePose(); return D.goPose({ ...whole }, sec); }, atHome = () => D.cur.d > 3e5 && Math.abs(D.cur.x) < 4e5 && Math.abs(D.cur.z) < 4e5;
  function insets() {
    const n = narrow(), I = D.inset, dockH = dock.offsetHeight, low = barH(), T = px('--safe-t'); I.l = 0; I.r = 0;
    if (root.classList.contains('bare')) { I.t = I.b = 0; } else if (n) { I.t = 48 + T + (who.hidden ? 0 : who.offsetHeight + 6); I.b = open ? Math.min(low + sheet.cover, innerHeight * .64) : dockH + low; } else { I.t = short() ? 40 : 60; I.b = low + Math.max(0, dockH - (home.hidden ? 30 : 0)); if (open) I.l = Math.min(sheet.root.offsetLeft + sheet.cover, innerWidth * .5); }
    root.classList.toggle('tall', n && !!open && low + sheet.cover > innerHeight - 64); S.setProperty('--left', open && !n ? `${sheet.root.offsetLeft + sheet.cover}px` : '0px'); S.setProperty('--dock', `${dockH}px`); S.setProperty('--bar', `${low}px`);
    const b = []; for (const e of [brand, who, utils, bar, ...(n ? [] : [sheet.root]), ...(n && open ? [] : [dock])]) if (!e.hidden && e.offsetWidth) b.push([e.offsetLeft, e.offsetTop, e.offsetLeft + e.offsetWidth, e.offsetTop + e.offsetHeight]); /* offsets ignore the opening's moving title */ if (n) b.push([0, innerHeight - low - sheet.cover, innerWidth, innerHeight]); labels.blocked = b; labels.dirty();
  }
  // still looking at the whole line: keep all of it in view as the free space changes
  ctx.overPose = () => { insets(); return wholePose(); }; // for core/rehearse.js
  const refit = () => { if (!whole || D.trip || riding()) return; const g = D.goal; if (Math.abs(g.d / whole.d - 1) > .01 || Math.hypot(g.x - whole.x, g.z - whole.z) > 2000 || Math.abs(g.pitch - whole.pitch) > .01) { whole = null; return; } const p = wholePose(); if (Math.abs(p.d / whole.d - 1) > .002) { whole = p; Object.assign(g, p); } };
  // the train arrives in the background after the first view; a ride asked for early starts as soon as it is there
  let wish = null; function withTrain(f) { if (!ctx.need) return; const me = wish = f; toast('The train is pulling in.', 60000); ctx.need('train').then(() => { if (wish !== me) return; wish = null; toastEl.classList.remove('on'); if (ctx.train) f(); }, () => { if (wish !== me) return; wish = null; toast('The train could not load. Check your connection and try again.', 6000); }); }
  const forget = () => { if (wish) { wish = null; toastEl.classList.remove('on'); } };

  // ---- from one place to another. go: the visitor's own step. show: what an address stands for, also when it is reached with Back
  function go(id, how) { route.set(id, how); show(id, true); }
  function follow(id) { const to = GONE[id] || (known(id) ? id : 'line'); if (to !== id) route.set(to, 'replace'); show(to); if (id === 'first') { sheet.grow(); panels.progress.first.scrollIntoView(); } }
  const panel = id => id === 'places' || id === 'progress' || id === 'about' || id === 'graphics', known = id => id === 'line' || id === 'fly' || id in RIDES || panel(id) || places.by.has(id) || id === 'party' || id.startsWith('party='), titled = id => { const p = places.by.get(id), t = p ? p.name : { today: 'Today’s train', cab: 'Driver’s cab', fly: 'Fly the line', drone: 'Drone view', places: 'Places', progress: 'How much is built', about: 'About', graphics: 'Graphics' }[id] || (id.startsWith('party') && 'Ride together'); document.title = t ? `${t} | Line 508` : 'Line 508'; };
  function show(id, fresh) { // fresh: asked for by a tap, so the camera goes there even if this is where it was
    if (id.startsWith('party') && noParty) id = 'line'; forget(); fly?.end(); titled(id); if (id === 'fly') return startFly(); const was = over; over = panel(id) ? id : id.startsWith('party') ? 'party' : null; if (was === 'party' && over !== 'party') party?.close(); if (over !== 'progress') time.reset();
    if (over === 'party') { cur?.site?.exit(); hidePanel(); if (!aboard()) openParty(id.slice(6)); } else if (over) { if (view === null) toView('line'); showPanel(over); } else if (id !== view || fresh) toView(id); else if (cur) { cur.site?.enter(); showPanel('place'); } else hidePanel();
    paint(); }
  // ---- the flight along the whole line (fly.js, loaded when somebody asks for it). It begins from above: from beside the train or from a place the camera first goes up to the map
  let fly = null, flyAsk = 0; const flown = () => !!fly?.shown;
  function startFly() { const me = ++flyAsk; hero.stop(); if (over === 'party') party?.close(); over = null; leavePlace(); hidePanel(); view = 'line'; targetT = 0; time.reset(); if (riding()) { D.setMode('orbit'); ctx.train?.stop(); } if (!atHome()) overview(D.reduced ? 0 : 1.9);
    import('./fly.js').then(m => { if (me !== flyAsk || route.id() !== 'fly') return; fly ||= m.makeFly(ctx, { places, fig, today, dock, root, toast, paint, audio, wish: id => go(id), again: () => { fly.end(); startFly(); }, left: () => { if (route.id() === 'fly') route.set('line', 'replace'); titled('line'); paint(); }, up: () => D.trip ? new Promise(r => { const q = setInterval(() => { if (!D.trip) { clearInterval(q); r(); } }, 30); }) : Promise.resolve() }); fly.begin(); }, e => { console.error('fly', e); route.set('line', 'replace'); toast('The flight could not load. Check your connection and try again.', 6000); }); paint(); }
  function toView(id, dir) { const old = view; view = id; targetT = 0; if (id !== 'line' || old !== 'line') hero.stop(id in RIDES);
    if (id in RIDES) { leavePlace(); hidePanel(); return ride(RIDES[id]); }
    if (riding()) { D.setMode('orbit'); ctx.train?.stop(); /* in this order: off the train first */ } const p = places.by.get(id); if (!p) { hero.stop(); leavePlace(); hidePanel(); overview(); return; }
    if (cur !== p) { cur?.site?.exit(); p.site?.enter(); } cur = p; labels.selected = p.id; panels.place = placePanel(p, places, api, today); showPanel('place'); if (dir && narrow() && !D.reduced) panels.place.el.animate([{ transform: `translateX(${dir * 44}px)`, opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.23,1,.32,1)' });
    const g = p.site?.pose ? { ...p.site.pose } : D.poseAt(p.s, { ...p.pose, free: true }); g.d *= fit(); D.goPose(g); ctx.bus.emit('place', id); }
  function ride(m) { const T = ctx.train; if (!T) return withTrain(() => ride(m)); hero.stop(true); if (!T.live) T.join(); D.setMode(m); paint(); }
  const leavePlace = () => { if (cur) { cur.site?.exit(); cur = null; labels.selected = null; } };
  const stay = () => { hero.stop(); if (view === 'line') return; leavePlace(); hidePanel(); view = 'line'; over = null; route.set('line'); titled('line'); paint(); }; // the sign goes away and the camera stays: free to look around
  function showPanel(id) { const p = panels[id]; if (open === id && sheet.body.firstChild === p.el) return; open = id; if (p.el._d) p.el._d = null; p.update(); paint(); sheet.show(p); p.open?.(); if (id === 'progress') { strip.size(); sheet.layout(); } (p.sign ? p.el.querySelector('h2') : sheet.title).focus({ preventScroll: true }); }
  function hidePanel() { if (!open) return; open = null; sheet.hide(); if (opener?.isConnected) opener.focus({ preventScroll: true }); opener = null; }
  const api = { today: null, model: p => ctx.mods?.stations?.list.find(q => q.id === p.sid), // the station in 3D: whether it is there yet, and solid or light
    pos: () => riding() ? ctx.train.s : targetT > 0 && target !== null ? target : D.s ?? 0,
    // from the strip
    go: id => api.place(id), travel(s) { stay(); target = s; targetT = 3; D.goTo(s, { d: D.cur.d > 60000 ? 3200 : clamp(D.cur.d, 500, 20000), pitch: .4, yaw: .75, free: true }); },
    scrub(s) { hero.stop(); target = s; targetT = .8; D.touch(); const p = line.at(s), g = D.goal; g.x = p.x; g.z = p.z; g.y = p.y; if (g.d > 60000) { g.d = 9000; g.pitch = .6; } if (cur && Math.abs(cur.s - s) > 2500) stay(); }, settle() { },
    scrollTop: () => { sheet.body.scrollTop = 0; },
    place(id, dir) { if (dir) { route.set(id, 'replace'); titled(id); toView(id, dir); paint(); } else go(id); },
    close() { open === 'place' ? stay() : open && route.back(); },
    // a boarding pass or a postcard of what is on the screen; an open panel stays open, closing it would move the picture. Back closes the window first
    souvenir() { const T = ctx.train, r = riding() || hero.on && !hero.place && !!T?.live /* the opening shot follows today's train: the picture is of that ride */, st = line.stations, slug = id => id === 'bkc' ? 'mumbai' : id, n = r && T.next(), at = !r && cur, from = r && st.reduce((a, s) => (T.s - s.s) * T.dir > 0 && (!a || Math.abs(T.s - s.s) < Math.abs(T.s - a.s)) ? s : a, null);
      return import('./souvenir.js').then(m => { const done = m.openSouvenir(ctx, { place: at ? { id: at.id, name: at.name, km: at.km } : null, ride: r ? { from: slug((from || st[T.dir > 0 ? 0 : st.length - 1]).id), to: slug(n ? n.id : st[T.dir > 0 ? st.length - 1 : 0].id), km: T.s / 1000, kmh: T.v * 3.6, view: D.mode } : null, link: pageLink(r ? /^(cab|drone)$/.test(D.mode) ? D.mode : 'today' : at ? at.id : 'line') }); if (!aboard()) { route.step(() => document.querySelector('dialog.sv')?.dispatchEvent(new Event('cancel'))); done.finally(() => route.unstep()); } return done; }).catch(() => toast('The picture could not load. Check your connection and try again.')); },
    // the camera of the ride, for the party (src/party/index.js) and the stream (live.js): the address stays as it is
    mode(m) { if (m !== 'orbit') return ride(m); if (riding()) { D.setMode('orbit'); ctx.train?.stop(); D.goal.d = Math.max(D.goal.d, 420 * fit()); D.goal.pitch = Math.max(.25, D.goal.pitch); paint(); } }, join: () => ride('chase'),
  };

  // ---- the bar, and four small tools in the corner
  const bar = h('nav', { class: 'tabs', 'aria-label': 'Main' }, BAR.map(([id, t, ic]) => h('button', { type: 'button', 'data-p': id, onclick: e => { const b = e.currentTarget; if (id !== 'line' && over === id) { if (id !== 'party') api.scrollTop(); else if (route.deep()) route.back(); return; } go(id, panel(over) && panel(id) ? 'replace' : 'push'); opener = b; } }, icon(ic), h('span', { text: t }))));
  const tool = (t, ic, f) => h('button', { type: 'button', class: 'tool', 'aria-label': t, title: t, onclick: f }, icon(ic));
  // The whole screen, as a video takes it. Where the browser cannot (Safari on an iPhone gives the whole screen only to a video), the button says how to get it:
  // from the Home Screen the page opens without the browser's bars (public/icons/manifest.json and the meta lines of index.html). Opened that way there is no button.
  const fsEl = document.documentElement, fsReq = fsEl.requestFullscreen || fsEl.webkitRequestFullscreen, fsOut = document.exitFullscreen || document.webkitExitFullscreen, fsOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement), alone = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches, iPhone = /iPhone|iPod/.test(navigator.userAgent);
  const full = alone || !(fsReq || iPhone) ? null : tool('Full screen', 'full', () => { if (!fsReq) return toast('Tap Share, then "Add to Home Screen". Opened from there, Line 508 fills the whole screen.', 9000, 'Full screen on an iPhone'); try { (fsOn() ? fsOut.call(document) : fsReq.call(fsEl, { navigationUI: 'hide' }))?.catch?.(() => { }); } catch { } });
  if (full && fsReq) for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => { const on = fsOn(), t = on ? 'Leave full screen' : 'Full screen'; full.firstChild.replaceWith(icon(on ? 'small' : 'full')); full.setAttribute('aria-label', t); full.title = t; });
  const sound = tool('Sound', 'mute', () => toggleSound()), opens = id => () => over === id ? route.back() : go(id, panel(over) ? 'replace' : 'push'), utils = h('div', { class: 'utils' }, tool('Take a picture', 'camera', () => api.souvenir()), sound, tool('Graphics', 'tune', opens('graphics')), tool('About and sources', 'info', opens('about')), full);
  const paintSound = () => { sound.firstChild.replaceWith(icon(audio.on ? 'sound' : 'mute')); sound.setAttribute('aria-pressed', String(audio.on)); sound.setAttribute('aria-label', audio.on ? 'Turn sound off' : 'Turn sound on'); }, toggleSound = async keep => { try { await audio.toggle(keep); } catch { } paintSound(); }; paintSound();
  const TODAY = d => Math.abs(d - today) < .01, now = api.today = makeToday(ctx, places, () => go('today'));
  // ---- the party train (src/party): loaded when somebody opens it, never by the camera tools or the livestream page
  let party = null; const noParty = ctx.query.has('live') || ctx.query.has('shot');
  // Nobody falls off the train by one press of Back or Escape: the first closes what is open or says so, a second within three seconds leaves
  let armAt = 0; function hold() { if (!aboard() || route.deep() || performance.now() < armAt) return; route.step(() => { const d = document.querySelector('dialog.sv'); if (d) d.dispatchEvent(new Event('cancel')); else if (!party?.back?.()) { armAt = performance.now() + 3000; party?.note('Once more to leave the train'); } }); }
  function openParty(code) { import('../party/index.js').then(m => m.openParty(ctx, api, { table: now.table, code })).then(p => { party = p; if (over !== 'party') p.close(); /* they went on while it was loading */ }).catch(e => { console.error('party', e); if (over !== 'party') return; toast('Ride together could not load. Check the connection and try again.', 6000); route.back(); }); }
  Object.assign(api, { toast: t => toast(t, 3600), sound: (k, vol) => audio.play(k, vol), duck: k => audio.duck(k), dance: on => audio.dance(on), record: k => audio.record(k),
    partying(on) { root.classList.toggle('partying', on); if (on) { route.unstep(); hero.stop(true); leavePlace(); hidePanel(); over = 'party'; view = null; }
      else { if (riding()) { D.setMode('orbit'); ctx.train?.stop(); } if (party?.session.state.status !== 'idle') { route.unstep(); toView('line'); } /* the coach went away and its card says why */ else if (over === 'party') setTimeout(route.out, 0); /* the way out of the coach leads to where they came from */ } paint(); } });
  // ---- the opening shot beside today's train, see hero.js
  const hero = makeHero(ctx, { table: now.table, places, fit: () => fit(), busy: () => !!open || flown() || location.hash === '#fly' || view !== 'line' || riding() || targetT > 0 || !TODAY(ctx.clock.date) || !!wish, home: sec => { overview(sec); }, back: () => { if (view === 'line' && !D.trip && !riding()) overview(1.6); }, changed: () => paint() });
  ctx.hero = hero;
  // ---- parts
  const labels = makeLabels(ctx, places, id => api.place(id)), strip = makeStrip(ctx, places, api, d => fig.km(ROWS.find(r => r.id === 'viaduct'), d).v ?? 0), time = makeTime(ctx, today), slot = h('div', { class: 'strip-slot' }), trip = makeRide(ctx, now, { inside: () => go('party=in') /* at once, alone; Bring friends and Ride together lead to the others */, view: m => go(m === 'chase' ? 'today' : m, 'replace'), leave: () => route.back(), whole: s => places.whole(s, today) });
  const sheet = makeSheet({ narrow, floor: () => barH(), onClose: () => api.close(), onMove: () => insets(), onSwipe: d => { const b = sheet.body.querySelectorAll('.step')[d > 0 ? 1 : 0]; if (!b || b.disabled) return false; b.click(); return true; } });
  const panels = { progress: progressPanel(ctx, fig, today, time, now.first, slot, () => go('fly')), places: placesPanel(ctx, places, api), about: aboutPanel(ctx), graphics: graphicsPanel(ctx), place: null };
  // ---- above the bar when nothing is open: where today's train is and how to get on it, or where the camera is
  const soFar = id => { const R = ROWS.find(r => r.id === id); return valueText(fig.km(R, today), R.unit).replace(' ', '\u00a0'); };
  const headT = h('h2'), headS = h('span'), get = h('button', { type: 'button', class: 'btn main get', onclick: () => go('party') }, icon('people'), 'Get on the train'), acts = h('div', { class: 'home-acts' }, get, h('button', { type: 'button', class: 'btn', onclick: () => go('party=friends') }, 'Bring friends'), h('button', { type: 'button', class: 'btn', onclick: () => go('today') }, 'Look at it'), h('button', { type: 'button', class: 'btn fly-go', onclick: () => go('fly') }, icon('play'), 'Fly the whole line in 60 seconds'));
  const home = h('section', { class: 'home', 'aria-label': 'Today’s train' }, h('button', { type: 'button', class: 'home-pic', 'aria-label': 'Ride together: get on the train', onclick: () => go('party') }, h('img', { src: 'public/home/party.webp', alt: '', width: 432, height: 288, decoding: 'async', draggable: 'false' }), h('span', { class: 'home-talk' }, icon('mic'), 'Talk with friends')), h('div', { class: 'home-t' }, headT, h('p', {}, h('i', { class: 'pulse', 'aria-hidden': true }), headS)), acts, // the one honest sentence of the first screen: the world behind it is drawn finished
    h('p', { class: 'truth' }, 'The line is shown finished. ', h('span', { text: `So far ${soFar('viaduct')} of viaduct and ${soFar('track')} of track are built. ` }), h('button', { type: 'button', onclick: () => go('progress') }, 'See progress')));
  // what this is and who made it, for somebody who has only followed a link: on the first screen, not behind the (i)
  const who = h('p', { class: 'who', hidden: true }, h('b', { text: 'Bullet train, Mumbai to Ahmedabad: 508 km' }), h('span', { text: 'Independent fan model, not by or for NHSRCL. Train and passengers are simulated.' }));
  const here = h('div', { class: 'here', hidden: true }, h('b'), h('span')), dock = h('footer', { class: 'dock' }, home, here, trip.root), toastEl = h('div', { class: 'toast', role: 'status' }), brand = root.querySelector('.brand');
  let toastT = 0; function toast(text, ms = 5200, title) { clearTimeout(toastT); toastEl.replaceChildren(h('div', { class: title ? 'card' : 'card plain' }, title && h('b', { text: title }), h('p', { text }))); toastEl.classList.add('on'); toastT = setTimeout(() => toastEl.classList.remove('on'), ms); }
  D.surface(labels.root); /* a drag, pinch or wheel that begins on a name moves the map too */ root.append(labels.root, who, now.mark, bar, utils, dock, sheet.root, toastEl);
  // The world is drawn finished, except where the state of the work is what one came to see: in Progress, on the flight along the line, and at the work sites (places.js)
  const asBuilt = () => over === 'progress' || flown() || over !== 'party' && !!cur?.building || !!live?.building;
  // Everything that depends on where the visitor is or on the size of the window is decided here
  function paint() { const r = riding(), n = narrow(), s = short(), far = atHome(), hot = hero.on, calm = !r && !open && !wish && !flown(); for (const [k, v] of [['narrow', n], ['wide', !n], ['short', s], ['riding', r], ['open', !!open], ['boarding', over === 'party' && !aboard()]]) root.classList.toggle(k, v);
    const inDock = !n && !s; if ((strip.root.parentNode === dock) !== inDock || !strip.root.parentNode) { (inDock ? dock : slot).append(strip.root); strip.size(); } strip.root.hidden = r && inDock;
    const on = over ? over : view in RIDES ? 'party' : cur ? 'places' : far || hot ? 'line' : ''; for (const b of bar.children) b.dataset.p === on ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
    trip.root.hidden = !r; home.hidden = !(calm && (far || hot)); who.hidden = home.hidden && !fly?.on; here.hidden = !(calm && !far && !hot); home.classList.toggle('hero', hot && !far); paint.far = far;
    if (!shot) { if (over !== 'progress') time.reset(); /* another date belongs to Progress alone, whichever way it was left */ ctx.build?.showProgress?.(asBuilt()); } if (r) trip.paint(); insets(); }
  ctx.bus.on('mode', () => paint()); ctx.bus.on('train', e => { if (typeof e === 'string' && e.startsWith('arrive:')) audio.chime(); }); new ResizeObserver(() => insets()).observe(dock);
  ctx.bus.on('resize', () => { paint(); strip.size(); labels.measure(); panels.progress.open(); sheet.layout(); });
  let hushed = false; ctx.bus.on('context', s => { if (s === 'lost' && audio.on) { hushed = true; toggleSound(false); } else if (s === 'back' && hushed) { hushed = false; if (!audio.on) toggleSound(false); } });
  ctx.bus.on('egg', e => { toast(e.text, 5200, e.title); if (/horn/i.test(e.id)) audio.horn(); else if (audio.on && e.isNew) audio.ting(); }); // the things in the driver's cab answer a tap
  // ---- keys, taps, links
  const bare = v => { root.classList.toggle('bare', v); insets(); };
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range') return; if (e.key === 'h' || e.key === 'H') bare(!root.classList.contains('bare')); else if (e.key === 'Escape' && settled /* in the coach: see hold() */) over || view !== 'line' ? route.back() : atHome() || go('line'); });
  let tap = null; const el = ctx.renderer.domElement; el.addEventListener('pointerdown', e => { tap = e.isPrimary ? [e.clientX, e.clientY, performance.now()] : null; });
  addEventListener('pointerdown', () => { if (!settled && page.classList.contains('drawing')) { hero.never(); finish(); } }, true); // any tap ends the opening
  el.addEventListener('pointerup', e => { if (!tap || Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > 9 || performance.now() - tap[2] > 600) return; tap = null; if (root.classList.contains('bare')) return bare(false); if (D.mode === 'cab') ctx.pickEgg?.(e.clientX, e.clientY); });
  const arrive = id => { settled || finish(); follow(id); };
  // ---- opening: the line draws itself north, then the interface settles in
  function finish() { if (settled) return; settled = true; setTimeout(() => { if (!location.hash && atHome()) hero.start(); }, 300); reveal = null; if (ctx.uniforms.uReveal) ctx.uniforms.uReveal.value = 1e9; strip.setReveal(1); page.classList.remove('opening', 'drawing'); root.classList.add('ready'); paint(); }
  paint(); route.start(id => { if (settled || ctx.ready) arrive(id); /* a link that arrives during the opening ends it */ }); if (shot) { root.classList.add('ready'); page.classList.remove('opening'); } else { if (ctx.uniforms.uReveal) ctx.uniforms.uReveal.value = 0; strip.setReveal(0); addEventListener('keydown', () => { if (!settled) hero.never(); finish(); }, { once: true });
    ctx.bus.on('ready', async () => { const curtain = window.LOADER?.open; if (curtain) { await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); /* the world has drawn its first picture */ await curtain(Array.from({ length: 26 }, (_, i) => { const p = line.at(line.length * i / 25); return labels.project(p.x, p.z, p.y); })); } if (settled) return; if (location.hash.length > 1) { overview(0); return arrive(route.id()); } if (D.reduced) { finish(); overview(0); return; } page.classList.add('drawing'); overview(2.2); reveal = .1; setTimeout(finish, 1300); /* a slow phone does not wait longer for the first button */ }); }
  let acc = 1; document.fonts?.ready.then(() => { strip.size(); labels.measure(); insets(); });
  // ?live: a picture without controls for a stream or a big screen, see live.js
  if (ctx.query.has('live')) ctx.bus.on('ready', () => import('./live.js').then(m => { finish(); live = m.makeLive({ ctx, api, places, today: now, root, page, fit, audio, toastEl }); }).catch(e => { ctx.errors.push(`live: ${e.message}`); console.error(e); }));
  return { places, api, time, labels, sheet, go, finish, get where() { return { view, over }; }, update(dt) {
    live?.update(dt); party?.update(dt); fly?.update(dt); time.update(dt); targetT -= dt;
    if (reveal !== null) { reveal += dt / 1.2; const k = clamp((reveal - .12) / .88, 0, 1), e = k * k * (3 - 2 * k); if (ctx.uniforms.uReveal) ctx.uniforms.uReveal.value = e * line.length; strip.setReveal(e); if (reveal > .3) page.classList.remove('opening'); if (reveal >= 1) finish(); }
    hero.update(dt); const r = riding(), names = settled && !r && !flown() && !root.classList.contains('bare'); now.place(names, labels); labels.update(names); acc += dt; if (acc < .066) return; acc = 0; route.stamp(); hold();
    if (!home.hidden) { const q = now.table.at(Date.now() / 1000), p = hero.place; setText(headT, p ? `${p.name} station` : `Today’s train ${now.where(q)}`); setText(headS, p ? `Today’s simulated train ${now.where(q)}` : `One train for everybody, simulated${q.v > 1 && innerWidth > 379 ? `. ${Math.round(q.v * 3.6)} km/h` : ''}`); }
    const s = r ? ctx.train.s : api.pos(), span = D.cur.d * .8; if (!strip.root.hidden && (strip.root.parentNode === dock || open === 'progress')) strip.update(ctx.clock.date, s, span, r, r ? ctx.train : now.table.at(Date.now() / 1000), over === 'progress'); if (open) panels[open].update(); if (r) trip.update(); audio.update(); refit(); if (!r && atHome() !== paint.far) paint();
    if (!here.hidden) { const p = places.at(s), on = D.off < 20000 && span < 90000; setText(here.firstChild, on ? p?.name || places.where(s) : 'Off the line'); setText(here.lastChild, on ? `Km ${(s / 1000).toFixed(1)}${places.whole(s, today) ? '' : '. Shown finished'}` : 'Tap Map to see the whole line'); }
    if (cur && !over && !D.trip && !r && (Math.abs(D.s - cur.s) > Math.max(6000, cur.pose.d * 1.5) || D.cur.d > Math.max(40000, cur.pose.d * 4)) && targetT < 0) stay();
  }, dispose() { root.replaceChildren(); } };
}
