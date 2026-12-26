// Chain pulling: what a player sees and presses. The rules and the messages are in chain-shared.js, the words in content.js (CHAIN), the styles in party.css (cp-, and those of Ticketless, tl-).
//   const cp = makeChainPulling({ session, coach: () => coach, host, stage, nameOf, tl })      const games = bothGames(tl, cp)
// It has the parts and the names of ticketless.js, and party.js talks to `games`: whichever is being played answers. Its banner, buttons and labels stand in the page only while a round is open, beside those of Ticketless.
// The Play tool belongs to Ticketless and opens cp.choose(): which of the two.
//
// Everything that lasts is read from S.state.cp again and again, so a reload needs no special care. Messages only make what happens once: the jolt, a sound, a bubble.
// The train: host.halt(true) lets this page's train brake to a stand when the chain is pulled, host.halt(false) lets it catch up. The shared train goes by the timetable all the time.
import { h, s, setText } from '../ui/dom.js';
import { coachOf, COACHES, HOME } from './coaches.js';
import { CHAIN as W, TICKETLESS, fill, find, nameOf as titleOf } from './content.js';
import { cardFile } from './sharecard.js';
import { rider } from './id.js';
import { CALM, CHAINS, HUSH, PAY, PULL, LO, HI, legAt } from './chain-shared.js';

const { hypot, max, min, ceil } = Math, clock = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`, signed = n => n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : '0';
const PICT = { // 20 x 20, the weight of the dock's icons
  chain: '<path d="M10 2v2.500M8.600 4.500h2.800v3.200H8.600zM10 7.700v2.600M5 17l2.200-6.500h5.600L15 17zM5 17h10"/>', walk: '<path d="M11 4.300a1.300 1.300 0 100-2.600 1.300 1.300 0 000 2.600zM10.500 6.500L7 8.500v3M10.500 6.500l-1 5 3 2.500 1 4M9.500 11.500L8 14.500l-3 3M11 8l1.500 2H15"/>',
  who: '<path d="M7.300 7.200a2.800 2.800 0 115 1.900c-1.100 1-2.300 1.400-2.300 3.200M10 15.500v.8"/>', pass: '<path d="M4 7h9l-2.500-2.500M16 13H7l2.500 2.500"/>', point: '<path d="M3 9h7.500M3 9v5.500h6.300c1.500 0 2.200-.9 2.200-2.300V9M10.500 9h5.300a1.200 1.200 0 000-2.500H8.500L6 4.500 3 6.500"/>', hush: '<path d="M6 8v4M10 5v10M14 8v4"/>',
};
const pict = n => { const e = s('svg', { viewBox: '0 0 20 20', class: 'icon', 'aria-hidden': 'true' }); e.innerHTML = PICT[n] || ''; return e; };
const show = (e, on) => { if (e.hidden === !!on) e.hidden = !on; }, btn = (text, on, cls = '') => h('button', { type: 'button', class: `btn ${cls}`, onclick: on }, h('span', { text }));

export function makeChainPulling({ session: S, coach, host = {}, stage = null, nameOf, tl = null }) {
  const st = S.state, still = matchMedia('(prefers-reduced-motion:reduce)'), now = () => S.now(), seat = () => st.you?.seat || 0, told = new Set(rider.get('cpTold') || []); let shell = {}, asked = -1e4, declined = 0, gone = 0;
  const say = o => { asked = performance.now(); return S.send({ t: 'cp', ...o }); }, note = (t, rank = 5) => { if (t) (shell.note || host.toast)?.(t, rank); };

  // ================================================================ who and where
  const T = () => st.cp || null, you = () => T()?.you || null, live = () => T()?.ph === 'ride' || T()?.ph === 'stop', playing = () => live() && !!you(), puller = () => you()?.role === 'puller', playerOf = n => T()?.players.find(p => p.seat === n && !p.out) || null;
  const joined = () => { const t = T(), me = seat(); return !!t && !!me && (live() ? !!t.you : t.ph === 'join' ? t.in.includes(me) : gone !== t.id && (!!t.you || t.in.includes(me))); };
  const person = n => { const p = coach()?.people?.[n]; return p?.on ? p : null; }, coachAt = n => { const p = person(n); return p ? coachOf(p.z) : null; }, coachName = i => TICKETLESS.coaches[COACHES[i]?.id] || COACHES[i]?.name || '';
  const called = n => { const p = st.seats.find(q => q.seat === n); return p?.sim ? TICKETLESS.names[p.bot] || nameOf(n) : p?.name?.text || nameOf(n); }, who = n => n === seat() ? TICKETLESS.you : called(n), names = l => l.map(called).join(', ');
  const others = i => T()?.players.filter(p => !p.out && p.seat !== seat() && coachAt(p.seat) === i).length || 0, here = () => stage?.drawn ? stage.drawn() : true, hushed = () => T()?.ph === 'stop' && now() < T().at + HUSH, alone = () => (T()?.players.filter(p => !p.sim && !p.out).length || 0) < 2;

  // ================================================================ the parts
  const bClock = h('b', { class: 'tl-clock' }), bTitle = h('b'), bLine = h('span'), banner = h('button', { type: 'button', class: 'tl-banner cp-banner', onclick: e => playing() && !here() ? shell.inside?.(true) : openPanel(T()?.ph === 'sum' && T().sum ? 'sum' : 'help', e.currentTarget) }, bClock, h('span', { class: 'tl-role' }, bTitle, bLine));
  const jBar = h('i'), jText = h('p'), join = h('div', { class: 'pt-offer cp-join', role: 'group', 'aria-label': W.join.title, hidden: true }, h('div', { class: 'pt-time', 'aria-hidden': true }, jBar), h('b', { text: W.join.title }), jText, h('div', { class: 'pt-two' }, btn(W.join.no, () => { declined = T()?.id || 0; say({ do: 'join', on: false }); paint(); }), btn(W.join.yes, () => say({ do: 'join', on: true }), 'main')));
  const arc = s('circle', { cx: 20, cy: 20, r: 16, pathLength: 100, class: 'tl-arc' }), mIcon = h('span', { class: 'tl-ico' }), mTitle = h('b'), mSub = h('small'), dial = s('svg', { viewBox: '0 0 40 40', class: 'tl-dial', 'aria-hidden': 'true' }, s('circle', { cx: 20, cy: 20, r: 16 }), arc);
  const main = h('button', { type: 'button', class: 'tl-main cp-main', 'aria-keyshortcuts': 'Space', onclick: () => { if (!cur.main?.hold) press(cur.main); }, onpointerdown: e => { if (!cur.main?.hold || !cur.main.on) return; try { main.setPointerCapture(e.pointerId); } catch { } grab(); }, onpointerup: () => letGo(), onpointercancel: () => letGo(), oncontextmenu: e => e.preventDefault() }, h('span', { class: 'tl-face', 'aria-hidden': true }, mIcon, dial), h('span', { class: 'tl-words' }, mTitle, mSub)), side = h('div', { class: 'tl-side' });
  const keysEl = h('div', { class: 'tl-keys', role: 'group', 'aria-label': W.name, hidden: true }, side, main), pad = h('div', { class: 'tl-pad cp-pad' }, join, keysEl), sBig = h('strong', { text: W.shout.big }), sSmall = h('b'), shout = h('div', { class: 'cp-shout', role: 'status', hidden: true }, sBig, sSmall), tags = h('div', { class: 'tl-tags cp-tags' }, shout);
  const mount = on => { if (!tl || on === banner.isConnected) return; if (on) { tl.banner.after(banner); tl.pad.after(pad); tl.tags.after(tags); } else for (const e of [banner, pad, tags]) e.remove(); };

  // ================================================================ what can be done now
  let cur = { main: null, side: [] }, headed = 0, sweep = 1; const lock = {}, free = k => !(lock[k] > performance.now()), take = (k, o) => { lock[k] = performance.now() + 900; say(o); paint(); };
  function press(o) { if (!o?.on) return; o.run?.(); paint(); }
  const goTo = i => { headed = i; shell.inside?.(); coach()?.goCoach?.(i); }, toChain = i => { headed = i; shell.inside?.(); coach()?.walkTo?.(CHAINS[i].sx, CHAINS[i].sz, true); };
  const nextCoach = c => { if (c <= LO) sweep = 1; else if (c >= HI) sweep = -1; return max(LO, min(HI, c + sweep)); };
  function atChain() { const c = coach(); if (c?.onChain) return c.onChain(); const p = person(seat()); return p ? +Object.keys(CHAINS).find(i => hypot(p.x - CHAINS[i].x, p.z - CHAINS[i].z) < 1.5) || 0 : 0; }
  function options() {
    const t = T(), y = you(), B = W.buttons, n = now(), out = { main: null, side: [] }; if (!t || !seat()) return out;
    if (t.ph === 'sum') { if (panelMode() !== 'sum' && !t.in.includes(seat()) && t.until > n && gone !== t.id && !sumDue) out.main = { id: 'chain', b: !y ? W.join.late : t.sum.last ? W.sum.more : W.sum.again, on: free('again'), run: () => again(true) }; return out; }
    if (!playing()) return out;
    const c = coachAt(seat()) ?? HOME, walking = !coach()?.steering && !!person(seat())?.path?.length, way = headed && walking ? headed : 0; if (!way && !holding) headed = 0;
    if (t.ph === 'ride') {
      const count = (i, k) => { const m = others(i); return fill(B[`${k}${m > 1 ? k === 'pull' ? 'Why' : 'In' : m ? 'One' : k === 'pull' ? 'Alone' : 'None'}`], { n: m, coach: coachName(i) }); };
      if (y.role === 'puller') {
        const at = atChain(), wait = ceil(t.at + CALM - n), next = nextCoach(c), pass = y.pass && { id: 'pass', b: B.pass, sub: B.passWhy, on: free('pass'), run: () => take('pass', { do: 'pass' }) };
        out.main = holding ? { id: 'chain', b: B.pulling, sub: count(at || c, 'pull'), on: true, hold: true, live: true } : way ? { id: 'walk', b: B.walking, sub: fill(B.walkingTo, { coach: coachName(way) }), on: false } : at && wait > 0 ? { id: 'chain', b: fill(B.soon, { sec: wait }), sub: B.soonWhy, on: false } : at ? { id: 'chain', b: B.pull, sub: count(at, 'pull'), on: free('pull'), hold: true, hot: true } : { id: 'chain', b: B.chain, sub: count(c, 'chain'), on: true, run: () => toChain(c) };
        if (!holding) out.side = [!way && { id: 'walk', b: B.other, sub: count(next, 'chain'), on: true, run: () => toChain(next) }, pass].filter(Boolean); return out;
      }
      const to = nextCoach(c); out.main = way && way !== c ? { id: 'walk', b: B.walking, sub: fill(B.walkingTo, { coach: coachName(way) }), on: false } : { id: 'walk', b: fill(B.walk, { coach: coachName(to) }), sub: B.walkWhy, on: true, run: () => goTo(to) }; return out;
    }
    if (hushed()) { out.main = { id: 'hush', b: B.hush, on: false }; return out; }
    if (y.point !== null) { out.main = { id: 'point', b: y.point ? fill(B.pointed, { who: called(y.point) }) : B.nobody, sub: B.wait, on: false }; if (y.says > 0) out.side = [{ id: 'who', b: B.who, on: true, run: () => openPanel('ask') }]; return out; }
    if (panelMode() !== 'ask') out.main = { id: 'who', b: y.role === 'puller' ? B.blame : B.who, sub: y.role === 'puller' ? B.blameWhy : B.whoWhy, on: true, run: () => openPanel('ask') }; return out;
  }
  // ---- the handle is held for PULL seconds: a thumb that slips has pulled nothing
  let holding = 0; const dialRun = sec => { arc.getAnimations?.().forEach(a => a.cancel()); if (sec) arc.animate?.([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: sec * 1000, fill: 'forwards' }); };
  function grab() { if (holding || !atChain()) return; holding = performance.now(); coach()?.tug?.(true); dialRun(PULL); navigator.vibrate?.(20); paint(); }
  function letGo() { if (!holding) return; holding = 0; coach()?.tug?.(false); dialRun(0); paint(); }
  function hold() { if (!holding) return; const at = atChain(); if (!at || T()?.ph !== 'ride' || !puller()) return letGo(); if (performance.now() - holding < PULL * 1000) return; holding = 0; dialRun(0); coach()?.report?.(); take('pull', { do: 'pull', coach: at }); }
  const busyKey = e => e.code !== 'Space' || !playing() || keysEl.hidden || document.activeElement?.closest?.('button:not(.cp-main),input,a,.pt-sheet');
  addEventListener('keydown', e => { if (busyKey(e)) return; e.preventDefault(); if (e.repeat) return; if (cur.main?.hold) { if (cur.main.on) grab(); } else press(cur.main); }); addEventListener('keyup', e => { if (e.code === 'Space' && holding) { e.preventDefault(); letGo(); } });

  const small = new Map();
  function paintKeys() {
    cur = options(); const o = cur.main; show(keysEl, o && (!playing() || here())); if (keysEl.hidden) return; setText(mTitle, o.b); setText(mSub, o.sub || ''); show(mSub, o.sub); if (main._i !== o.id) { main._i = o.id; mIcon.replaceChildren(pict(o.id)); } if (main.disabled !== !o.on) main.disabled = !o.on; main.classList.toggle('go', !!o.on); main.classList.toggle('hot', !!o.hot); main.classList.toggle('live', !!o.live);
    const seen = new Set(); cur.side.forEach((q, i) => { seen.add(q.id); let e = small.get(q.id); if (!e) { e = h('button', { type: 'button', class: 'tl-key', onclick: () => press(cur.side.find(z => z.id === q.id)) }, pict(q.id), h('span', {}, h('b'), h('small'))); small.set(q.id, e); } setText(e.children[1].firstChild, q.b); setText(e.children[1].lastChild, q.sub || ''); show(e.children[1].lastChild, q.sub); e.disabled = !q.on; if (side.children[i] !== e) side.insertBefore(e, side.children[i] || null); });
    for (const [k, e] of small) if (!seen.has(k)) e.remove(), small.delete(k); show(side, cur.side.length);
  }

  // ================================================================ the banner, the card
  let bKey = '', jKey = '';
  function roleNow() { const t = T(), y = you(); if (!y) return 'watch'; if (t.ph === 'ride') return y.role === 'puller' ? atChain() ? 'pullerAt' : 'puller' : 'rider'; if (hushed()) return y.role === 'puller' ? stood ? 'hushYouStill' : 'hushYou' : stood ? 'hushStill' : 'hush'; if (y.point !== null) return 'waiting'; if (y.role === 'puller') return 'guilty'; const e = y.seen, m = e?.mates.length || 0; return e?.here ? m > 1 ? 'here' : m ? 'hereOne' : 'hereNone' : m ? 'away' : 'awayNone'; }
  const TINT = { rider: 'wait', puller: 'wt', pullerAt: 'wt', hush: 'ring', hushYou: 'ring', hushStill: 'ring', hushYouStill: 'ring', guilty: 'wt', here: 'tt', hereOne: 'tt', hereNone: 'tt', away: 'pakka', awayNone: 'pakka' };
  function paintBanner() {
    const t = T(), me = seat(), on = !!t && !!me && (live() || joined()); show(banner, on); if (!on) { bKey = ''; return; } const left = max(0, ceil(t.until - now())); setText(bClock, clock(left)); banner.classList.toggle('last', t.ph === 'stop' && left <= 10); let k = 'wait', title, line;
    if (t.ph === 'join') { title = W.name; line = t.in.length > 1 ? fill(W.join.with, { n: t.in.length - 1, sec: left }) : fill(W.join.wait, { sec: left }); }
    else if (t.ph === 'sum') { title = t.sum.last ? W.sum.last : fill(W.sum.title, { n: t.n, of: t.of }); line = fill(t.in.includes(me) ? W.sum.in : t.sum.last ? W.sum.waitLast : W.sum.wait, { sec: left }); }
    else { const r = roleNow(), R = W.roles[r], e = you()?.seen; k = TINT[r] || 'wait'; title = fill(R.title, { n: t.n }); line = !here() ? shell.seated?.() === false ? TICKETLESS.away.out.replace(TICKETLESS.name, W.name) : TICKETLESS.away.loading.replace(TICKETLESS.name, W.name) : fill(R.line, { names: names(e?.mates || []), coach: coachName(e?.coach) }); }
    setText(bTitle, title); setText(bLine, line); if (bKey !== k) banner.dataset.k = bKey = k;
  }
  let pairIn = 0; const paired = t => { if (pairIn === t.id) return true; if (!shell.pair?.(t.by)) return false; pairIn = t.id; say({ do: 'join', on: true }); return true; }; // the two of a dare have both said yes already
  function paintCards() {
    const t = T(), me = seat(), ask = t?.ph === 'join' && me && !t.in.includes(me) && declined !== t.id && t.until > now() && st.status === 'aboard' && !paired(t), j = ask ? `${t.id}` : ''; show(join, ask);
    if (j !== jKey) { jKey = j; if (j) { setText(jText, fill(W.join.text, { who: called(t.by) })); const all = max(1, t.until - t.at), left = max(.1, t.until - now()); jBar.getAnimations?.().forEach(a => a.cancel()); jBar.animate?.([{ transform: `scaleX(${min(1, left / all)})` }, { transform: 'scaleX(0)' }], { duration: left * 1000, fill: 'forwards', easing: still.matches ? 'steps(8)' : 'linear' }); shell.floor?.(); } }
  }
  function paint() { mount(!!T()); paintBanner(); paintCards(); paintKeys(); if (panel.mode && shell.isOpen?.(panel)) panel.paint(); }

  // ================================================================ over the heads: what somebody says
  const over = new Map(), spot = { x: 0, y: 0, d: 0, visible: false };
  function bubble(n, text, sec = 5) { let e = over.get(n); if (!e) { const p = h('p', { class: 'tl-bubble' }), box = h('div', { class: 'tl-tag says' }, p); tags.append(box); over.set(n, e = { box, p, till: 0, on: false }); } setText(e.p, text); e.p.classList.add('on'); e.till = performance.now() + sec * 1000; }
  function moveTags() { const pn = performance.now(); let top = 0; for (const [n, e] of over) { let v = false; if (e.till > pn && stage) { stage.tag(n, spot); v = spot.visible; } else if (e.p.classList.contains('on')) e.p.classList.remove('on'); if (e.on !== v) { e.on = v; e.box.classList.toggle('on', v); } if (!v) continue; top ||= banner.isConnected ? banner.getBoundingClientRect().bottom - tags.getBoundingClientRect().top + 8 : 60; const w = e.box.offsetWidth / 2, x = max(w + 6, min(tags.clientWidth - w - 6, spot.x)), y = max(top + e.box.offsetHeight, min(spot.y - 24, shell.labelTop?.(n) ?? Infinity)); e.box.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; } }
  let shoutT = 0; function shoutNow(mine) { shell.quiet?.(); setText(sSmall, mine ? W.shout.you : W.shout.small); show(shout, true); clearTimeout(shoutT); shoutT = setTimeout(() => show(shout, false), 3400); shell.speak?.(mine ? W.shout.you : W.shout.small); }

  // ================================================================ the figures: who is in the game, the hat, where the simulated ones go, the handles, the train
  let dressed = false, limited = false, stopped = false; const legs = new Map(); let refusedAt = 0, bars = false; const limit = { lo: LO, hi: HI, shut: () => false, refuse() { const n = performance.now(); if (n - refusedAt < 2500) return; refusedAt = n; note(W.events.stay); } };
  const undress = p => { p.tl = false; p.hat?.(p.role || null); if (p.sim) p.slot = -1; };
  function figures() {
    const c = coach(), t = T(), halt = t?.ph === 'stop'; if (halt !== stopped) { stopped = halt; host.halt?.(halt); } if (!c?.people) return;
    if (playing() !== limited || limited && c.limit !== limit) { limited = playing(); if (limited) { c.report?.(); const i = c.here?.().coach; if (i < LO || i > HI) c.arrive ? c.arrive() : c.goCoach?.(HOME); } c.limit = limited ? limit : null; c.labelAt = limited ? shell.labelAt : null; host.plan?.hush?.(limited); }
    c.chains?.(!!t && t.ph !== 'join', t?.ph === 'ride' && puller()); if (bars !== limited) { bars = limited; c.bars?.(bars ? [LO - 1, HI].map(gate => ({ gate, text: TICKETLESS.labels.staff, kind: 'staff' })) : []); }
    const up = !!t && t.ph !== 'join' && !!seat(); if (!up) { if (dressed) { dressed = false; legs.clear(); for (const p of c.people) if (p?.tl) undress(p); } return; }
    dressed = true; for (const p of c.people) { if (!p?.on) continue; if (!playerOf(p.seat)) { if (p.tl) undress(p); continue; } if (!p.tl) { p.tl = true; p.hired = p.frozen = false; if (p.gest === 'dance') p.gt = 0; } p.hat?.(p.seat === t.hat ? 'samosa' : null); }
    if (!live()) return; const n = now(); for (const k in t.legs) { const q = +k, l = t.legs[k], p = person(q); if (!p) continue; if (legs.get(q) !== l) { const had = legs.get(q); legs.set(q, l); const a = legAt(l, n); if (!had && l.at < n - 1 && hypot(p.x - a.x, p.z - a.z) > 6) p.put?.(a.x, a.z, p.r || 0); if (n < l.to || hypot(p.x - l.x, p.z - l.z) > .5) c.send?.(q, l.x, l.z, l.v, l.x0 === l.x && l.z0 === l.z ? undefined : max(.1, l.to - n)); } else if (n > l.to + 1 && !p.path?.length && hypot(p.x - l.x, p.z - l.z) > 6) p.put?.(l.x, l.z, p.r || 0); }
  }
  // after the stop the view turns to who was with you
  function gaze() { const c = coach(); if (!c || !('gaze' in c)) return; let z = null; const at = T()?.ph === 'ride' && puller() ? atChain() : 0, hero = T()?.ph === 'sum' && T().sum?.why === 'caught' && T().sum.puller !== seat() ? person(T().sum.puller) : null; if (at) z = { x: CHAINS[at].x + 2, z: CHAINS[at].z - 1.6 }; else if (hero && coachAt(T().sum.puller) === coachAt(seat())) z = { x: hero.x, z: hero.z }; else if (T()?.ph === 'stop' && playing()) { const me = person(seat()), l = (you().seen?.mates || []).map(person).filter(Boolean); if (me && l.length) { const q = l.reduce((a, b) => hypot(b.x - me.x, b.z - me.z) < hypot(a.x - me.x, a.z - me.z) ? b : a); const d = q.z - me.z; z = { x: me.x + max(-1, min(1, (q.x - me.x) / (.3 * Math.abs(d) || 1))) * .3 * Math.abs(d), z: q.z }; } } c.gaze = z; }

  // ================================================================ the sheet: which game, how it goes, the questions, the result
  let pick = 0; const panel = { id: 'chain', free: true, get high() { return false; }, mode: '', title: W.name, el: h('div', { class: 'tl-sheet cp-sheet' }), key: '',
    paint() { const t = T(); if (this.mode === 'choose' || this.mode === 'start') return t ? shell.close?.() : this.mode === 'choose' ? paintChoose() : paintStart(); if (!t) return shell.close?.(); if (this.mode === 'sum') return paintSum(); if (this.mode === 'ask') return paintAsk(); paintHelp(); } };
  const panelMode = () => shell.isOpen?.(panel) ? panel.mode : '', fresh = (k, make) => { if (panel.key === k) return; panel.key = k; const top = panel.el.parentNode?.scrollTop; panel.el.replaceChildren(...make().filter(Boolean)); if (top && panel.el.parentNode) panel.el.parentNode.scrollTop = top; };
  function openPanel(mode, from) { if (shell.typing?.()) return; if (panelMode() === mode) return; panel.mode = mode; panel.key = ''; pick = 0; panel.title = mode === 'choose' ? W.choose.title : mode === 'ask' ? puller() ? W.ask.titleYou : W.ask.title : mode === 'sum' ? sumTitle() : W.name; shell.open?.(from); paint(); }
  function paintChoose() { fresh('choose', () => [h('div', { class: 'cp-choose' }, [[W.name, W.choose.chain, 'chain', begin], [TICKETLESS.name, W.choose.ticketless, 'ticket', () => { shell.close?.(); setTimeout(() => tl?.start?.(), 240); }]].map(([name, line, k, run]) => h('button', { type: 'button', class: `cp-game ${k}`, onclick: run }, h('b', { text: name }), h('span', { text: line }))))]); }
  function begin(from) { if (st.tl || st.cp) return; if (st.mode === 'coach' && st.kind === 'pub' && st.seats.filter(p => !p.sim).length > 1) return note(W.errors.shared); if (told.has('start')) { if (panelMode()) shell.close?.(); say({ do: 'start' }); } else if (panelMode() === 'choose') { panel.mode = 'start'; panel.key = ''; panel.paint(); } else openPanel('start', from?.nodeType ? from : undefined); }
  function paintStart() { fresh('start', () => [h('ul', { class: 'pt-lines tl-start' }, W.start.lines.map(x => h('li', { text: fill(x, { right: PAY.right, wrong: signed(PAY.wrong), away: PAY.away }) }))), st.seats.filter(p => !p.sim).length < 2 && h('p', { class: 'pt-hint', text: W.start.solo }), btn(W.start.go, () => { told.add('start'); rider.set('cpTold', [...told]); shell.close?.(); say({ do: 'start' }); }, 'main')]); }
  function paintHelp() { const p = playing(); fresh(`help ${p}`, () => [h('ul', { class: 'pt-lines' }, W.help.lines.map(x => h('li', { text: x }))), h('div', { class: 'tl-acts' }, h('div', { class: 'pt-two' }, p && btn(W.help.leave, () => { say({ do: 'quit' }); shell.close?.(); }), btn(p ? W.help.back : W.help.close, () => shell.close?.(), p ? 'main' : '')))]); }
  // ---- everybody with what you know of them; a tap chooses, the yellow button points
  function paintAsk() {
    const t = T(), y = you(); if (t.ph !== 'stop' || !y || !y.seen) return shell.close?.(); const e = y.seen, l = t.players.filter(p => !p.out && p.seat !== seat()).map(p => p.seat), could = n => e.here === e.mates.includes(n), words = n => t.says.filter(q => q.to === n), done = y.point !== null, open = y.role === 'puller' ? l : l.filter(could), rest = l.filter(n => !open.includes(n)), left = fill(W.ask.said, { n: y.says });
    fresh(`ask ${pick} ${done} ${y.says} ${l} ${t.says.length}`, () => {
      const card = n => h('button', { type: 'button', class: 'cp-one', 'aria-pressed': String(pick === n), onclick: () => { pick = pick === n ? 0 : n; paint(); } }, h('b', { text: called(n) }), h('span', { text: e.mates.includes(n) ? W.ask.withYou : W.ask.notWith }), ...words(n).slice(-3).map(q => h('em', { class: q.kind, text: fill(q.kind === 'vouch' ? W.ask.innocent : W.ask.guilty, { who: who(q.from) }) })));
      const of = kind => [...new Set(words(seat()).filter(q => q.kind === kind).map(q => q.from))], told_ = [['blame', 'accused'], ['vouch', 'cleared']].filter(([k]) => of(k).length).map(([k, w]) => h('p', { class: `cp-ofyou ${k}`, text: fill(W.ask[w], { names: names(of(k)) }) }));
      return [...told_, open.length > 0 && h('h3', { text: y.role === 'puller' ? W.ask.all : W.ask.can }), h('div', { class: 'cp-people' }, open.map(card)), rest.length > 0 && h('h3', { text: W.ask.cannot }), rest.length > 0 && h('div', { class: 'cp-people dim' }, rest.map(card)), !t.says.length && h('p', { class: 'pt-hint', text: W.ask.tip }),
        h('div', { class: 'tl-acts cp-acts' }, pick > 0 && y.says > 0 ? h('div', { class: 'pt-two' }, btn(W.ask.vouch, () => take('say', { do: 'say', seat: pick, kind: 'vouch' })), btn(W.ask.blame, () => take('say', { do: 'say', seat: pick, kind: 'blame' }))) : null, pick > 0 && y.says > 0 && h('p', { class: 'tl-next', text: left }), !done && (() => { const b = btn(pick ? fill(W.ask.point, { who: called(pick) }) : W.ask.pick, () => { if (!pick) return; const n = pick; shell.close?.(); take('point', { do: 'point', seat: n }); }, 'main'); b.disabled = !pick; return b; })(), !done && h('p', { class: 'tl-next', text: W.ask.pointWhy }), !done && !pick && btn(W.ask.none, () => { shell.close?.(); take('point', { do: 'point', seat: 0 }); }))]; });
  }
  const sumTitle = () => { const t = T(); return t?.sum?.last ? W.sum.last : fill(W.sum.title, { n: t?.n, of: t?.of }); };
  function again(on) { const t = T(); lock.again = performance.now() + 900; say({ do: t?.you ? 'again' : 'join', on }); if (!on) { gone = t?.id || 0; shell.close?.(); } paint(); }
  const aName = h('span'), aBtn = h('button', { type: 'button', class: 'btn main', onclick: () => again(true) }, aName), aText = h('p', { class: 'tl-next' }), aRow = h('div', { class: 'tl-acts' }, h('div', { class: 'tl-nextrow' }, aText, h('button', { type: 'button', class: 'pt-link', text: W.sum.leave, onclick: () => again(false) })), h('div', { class: 'pt-two' }, btn(TICKETLESS.dare.button, () => shell.dare?.(dareNow()), 'tl-dare'), aBtn));
  // ---- a dare, as in ticketless.js: the picture is drawn ahead, nobody is named
  function resultOf(t) { const z = t.sum, me = seat(), by = titleOf(st.seats.find(p => p.seat === me)?.name?.title), f = z.fingers.find(q => q.from === me); if (z.puller === me) return z.why === 'away' ? { k: 'away', by } : z.why === 'caught' ? { k: 'caught', by, text: find(W.announcements, z.line)?.text || '' } : z.why === 'ontime' ? { k: 'kept', by } : { k: 'watch' }; return !z.coach || !f?.to ? { k: 'watch' } : { k: f.to === z.puller ? 'right' : 'fooled', by }; }
  let picture = null; function drawAhead(t) { if (picture?.id === t.id) return; const o = resultOf(t), p = picture = { id: t.id, file: null }; if (o.k !== 'watch') setTimeout(() => cardFile({ ...o, k: `cp${o.k[0].toUpperCase()}${o.k.slice(1)}` }).then(f => { p.file = f; }).catch(e => console.warn('card', e.message)), 250); }
  const dareNow = () => { const t = T(), o = resultOf(t); return { game: 'cp', text: fill(W.dare[o.k], o), file: picture?.id === t.id ? picture.file : null }; };
  const table = l => h('ul', { class: 'tl-table' }, l.map(p => h('li', {}, h('span', { text: who(p.seat) }), h('b', { text: signed(p.total) }))));
  function paintSum() {
    const t = T(), z = t.sum, E = W.sum, me = seat(); if (!z || t.ph !== 'sum') return shell.close?.(); const mine = z.pay.find(p => p.seat === me), inn = t.in.includes(me), left = max(0, ceil(t.until - now())), him = z.puller === me, caught = z.why === 'caught'; drawAhead(t);
    fresh(`sum ${t.id}`, () => [h('div', { class: `pt-ticket tl-result cp-result ${mine?.total < 0 || him && caught ? 'bad' : ''}` }, h('strong', { class: 'cp-verdict', text: E[z.why] }), h('p', { class: 'tl-why', text: fill(z.coach ? him ? E.wasYou : E.was : z.why === 'left' ? E.gone : him ? E.keptYou : E.kept, { who: called(z.puller), coach: coachName(z.coach) }) }),
      z.line && h('p', { class: 'cp-quote', text: `“${find(W.announcements, z.line)?.text || ''}”` }), z.why === 'away' && h('p', { class: 'cp-small', text: E.tie }), mine && h('b', { class: 'tl-got', text: fill(E.got, { n: signed(mine.total) }) }), mine && h('ul', {}, Object.keys(PAY).filter(k => mine.parts[k]).map(k => h('li', {}, h('span', { text: E.parts[k] }), h('b', { text: signed(mine.parts[k]) }))), Object.values(mine.parts).some(Boolean) ? null : h('li', {}, h('span', { text: E.nothing })))),
      caught && h('p', { class: 'tl-goal cp-hat' }, h('b', { text: him ? E.hatYou : fill(E.hat, { who: called(z.puller) }) })), z.fingers.length > 0 && h('h3', { text: E.fingers }), z.fingers.length > 0 && h('ul', { class: 'cp-fingers' }, z.fingers.map(f => h('li', { class: f.to === z.puller ? 'right' : '' }, fill(E.finger, { who: who(f.from), whom: f.to ? f.to === me ? TICKETLESS.you.toLowerCase() : called(f.to) : E.nobody.toLowerCase() })))), z.totals.length > 1 && h('h3', { text: E.total }), z.totals.length > 1 && table(z.totals), aRow]);
    setText(aText, inn ? fill(E.in, { sec: left }) : [z.last ? '' : alone() ? t.n === 1 ? E.nextYou : E.nextSim : E.next, `${fill(z.last ? E.waitLast : E.wait, { sec: left })}.`].filter(Boolean).join(' ')); setText(aName, z.last ? E.more : E.again); show(aBtn, !inn); aBtn.disabled = !free('again');
  }

  // ================================================================ what happens
  let sumDue = 0, sumT = 0, role = '', stood = false; // stood: the train was at a platform when the chain was pulled
  S.on('cp', m => {
    const t = T(), me = seat(), E = W.events, y = you(); if (!me) return;
    switch (m.ev) {
      case 'open': host.sound?.('chime'); break;
      case 'ride': clearTimeout(sumT); sumDue = 0; legs.clear(); over.forEach(e => { e.till = 0; }); role = ''; headed = 0; for (const k in lock) delete lock[k]; shell.quiet?.(); shell.floor?.(); if (panelMode()) shell.close?.(); break;
      case 'you': if (!m.you) break; if (!role && t.ph === 'ride') { role = m.you.role; shell.inside?.(); const R = W.roles[role]; shell.speak?.(`${R.title}. ${R.line}`); if (role === 'puller') navigator.vibrate?.([40, 60, 40]); } else if (role !== m.you.role) { role = m.you.role; note(role === 'puller' ? E.drawn : E.passed); shell.speak?.(role === 'puller' ? E.drawn : E.passed); }
        if (m.you.seen && jolted !== t.id) { jolted = t.id; if (m.you.seen.here) coach()?.yank?.(m.you.seen.coach); shoutNow(m.you.role === 'puller'); } break;
      case 'stop': holding = 0; dialRun(0); headed = 0; shell.floor?.(); if (panelMode()) shell.close?.(); { const p = person(me); if (p?.path?.length) coach()?.walkTo?.(p.x, p.z, true); } { const v = host.train?.()?.kmh ?? 100; stood = v < 3; if (stood) host.sound?.('hush'); else { coach()?.jolt?.(max(.35, min(1, v / 60))); host.sound?.('screech'); setTimeout(() => host.sound?.('hush'), 4300); } } navigator.vibrate?.([200, 50, 120]); if (!t.you) shoutNow(false); break;
      case 'say': { const words = fill(E[m.kind], { whom: m.to === me ? E.you : called(m.to) }); bubble(m.from, words); if (coachAt(m.from) !== coachAt(me)) note(`${who(m.from)}: “${words}”`, 3); } coach()?.act?.(m.kind === 'vouch' ? 'no' : 'yes', m.from); break;
      case 'pointed': if (m.seat !== me) note(fill(E.pointed, { who: called(m.seat) }), 2); break;
      case 'left': if (m.seat !== me) note(fill(E.left, { who: called(m.seat) })); break;
      case 'sum': { const z = t.sum; over.forEach(e => { e.till = 0; }); host.sound?.(z.why === 'caught' ? 'caught' : 'chime'); if (z.line) bubble(z.puller, find(W.announcements, z.line)?.text || '', 6); if (panelMode()) shell.close?.(); if (t.you) { sumDue = t.id; clearTimeout(sumT); sumT = setTimeout(() => { sumDue = 0; if (T()?.id === t.id && T().ph === 'sum' && !panelMode()) openPanel('sum'); }, z.why === 'caught' && z.puller !== me && coachAt(z.puller) === coachAt(me) ? 3200 : 1100); } /* first the hat and the words, when they are here to be seen */ shell.speak?.(`${W.sum[z.why]} ${fill(z.puller === me ? W.sum.wasYou : W.sum.was, { who: called(z.puller), coach: coachName(z.coach) })}`); break; }
      case 'over': clearTimeout(sumT); sumDue = 0; if (panelMode()) shell.close?.(); break;
    }
    figures(); paint();
  });
  let jolted = 0;

  // ================================================================
  let last = 0, idle = true;
  function clean() { if (idle) return; idle = true; holding = 0; const c = coach(); if (c) { if (c.limit === limit) c.limit = c.labelAt = null; c.gaze = null; c.chains?.(false); if (bars) c.bars?.([]); for (const p of c.people || []) if (p?.tl) undress(p); } if (limited) host.plan?.hush?.(false); if (stopped) host.halt?.(false); limited = bars = stopped = dressed = false; legs.clear(); show(shout, false); if (panelMode() && panelMode() !== 'choose' && panelMode() !== 'start') shell.close?.(); paint(); }
  return {
    panel, wire(o) { shell = o || {}; }, banner, pad, tags, get open() { return !!T(); }, get busy() { return joined(); }, get playing() { return playing(); }, get owed() { return 0; }, get card() { return !join.hidden && join.isConnected; }, above: () => 0, shared: W.errors.shared,
    begin, choose(from) { openPanel('choose', from); },
    nameTag(n) { const t = T(); return t && t.ph !== 'join' && playerOf(n) ? { text: called(n), tt: false, face: !!st.seats.find(p => p.seat === n)?.sim } : null; },
    error(code) { return W.errors[code] || (performance.now() - asked < 1500 ? W.errors.phase : ''); },
    tap(n) { if (!playing() || n === seat()) return false; if (T().ph === 'stop' && !hushed() && playerOf(n) && you().seen) { openPanel('ask'); pick = n; paint(); return true; } shell.inside?.(); coach()?.goPerson?.(n); return true; },
    update() { if (!st.you || !T()) return clean(); idle = false; hold(); gaze(); moveTags(); const n = performance.now(); if (n - last < 125) return; last = n; figures(); paint(); },
  };
}

// The two games as one for party.js and index.js: the one that is being played answers. `all`: each is lent the shell by itself
export function bothGames(tl, cp) {
  const one = () => cp.open ? cp : tl; return { all: [tl, cp], banner: tl.banner, pad: tl.pad, tags: tl.tags, play: tl.play, start(from, game) { game === 'cp' ? cp.begin(from) : game === 'tl' ? tl.start(from) : cp.choose(from); }, get banners() { return [tl.banner, cp.banner.isConnected ? cp.banner : null]; }, get panel() { return one().panel; }, get busy() { return one().busy; }, get playing() { return one().playing; }, get owed() { return one().owed; }, get card() { return one().card; }, above: n => one().above(n), nameTag: n => one().nameTag(n), error: c => one().error(c), tap: n => one().tap(n), update(dt) { tl.update(dt); cp.update(dt); } };
}
