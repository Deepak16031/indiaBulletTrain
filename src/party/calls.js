// The call cards of the party train: what one rider sees and touches when the game asks for something.
//
//   const calls = makeCalls({ session, host, stage });   // the contract is in the ui-spec, "How the parts fit"
//   calls.root          one element; the shell puts it just above its dock (it fills the width it is given and grows upwards)
//   calls.update(dt)    once per frame. Draws only what needs a clock: the brake ring and the glass while it fills
//   calls.busy          true while a card is open or its result is still being read
//   calls.chip          the button that opens the rider's own hidden ticket. It lives in `root`; the shell may move it next to its wallet
//
// One card at a time. Of several open calls the one that ends first is on top; it is never swapped while a finger is pouring or a
// ring is closing. The driver's pad (Horn, Power, Coast, Brake, Wipers) is not a card: it stays for the whole shift, always in the same place.
// Times: what is shown comes from session.now(), what is measured from the time stamp of the touch itself, so a slow frame costs nobody a metre.
// Sounds: 'tap' and 'coin' are played from here, and 'horn' when Horn answers a card. A horn the whole coach hears, and the chime, come back
// from the engine as `fx`: whoever listens to those plays them (index.js), so that nobody hears them twice.
import { h, s, icon, setText, clamp, MON } from '../ui/dom.js';
import { BRAKE, clockText } from '../core/timetable.js';
import { textOf, scheduleOf } from './engine.js';
import { DRIVER, TICKETS, PANTRY, ROLES, MENU, RULES, WELCOME, STATION_NAMES, nameOf, fill, find } from './content.js';

// ---- the few words content.js does not have
const T = {
  more: '{n} more', right: 'Right', wrong: 'Wrong', missed: 'Missed', was: 'It was {label}.',
  hornreq: 'Seat {seat} asks for the horn', wait: 'Not yet. Wait for the ring.', toGo: '{n} m to go', onMark: 'On the mark', off: '{m} m off',
  doors: 'Doors closing at {station}', depart: 'Depart',
  ticketOf: 'Ticket', today: 'This train', seats: '50 seats', seat: 'Seat', berth: 'Upper berth', seatN: 'Seat {seat}', honest: 'Honest ticket', caught: 'Caught', slipped: 'Slipped past', waved: 'Waved on', later: 'You find out soon.',
  ttHere: 'The TT is at your seat', yours: 'Your ticket', free: 'Got away with it', youWaved: 'The TT waved you on.', sees: 'What the TT sees', close: 'Close',
  serves: 'One pour fills all {n}', side: 'Pour the chai that goes with it', downCoach: 'Further down the coach', grades: { perfect: 'Perfect', short: 'Short', over: 'Over', off: 'Way off' }, trolley: 'The trolley served it without you.',
  flag: 'Wave the green flag', flagLate: 'So close', flagOther: 'Another hand was quicker.', flagDone: 'Off we go', onAir: 'On the speakers', self: 'The first line went out by itself.',
};
// ---- numbers to tune
const HOLD = 1600, HOLD_LONG = 2600, HOLD_BUSY = 900;  // ms a result stays: an ordinary one, one with a truth to read, any while another call waits
const GUARD = 180;               // ms after a card appears in which a touch cannot have been meant for it
const LOST = 3;                  // s after the end of a call, or after an answer, before we stop waiting for its result
const FILL = .5;                 // glasses per second: the middle of the band (0.8) is reached after 1.6 s
const SLIP_TAP = 140;            // ms: a shorter press on the pour button is a tap, not a pour
const HORN_COOL = 8;             // s, the engine's HORN_GAP
const EARLY = 2.5;               // s before the mark at which the brake starts to listen (earlier would score the worst stop anyway)
const R_MARK = 30, R_GAP = 42, R_TAU = 1.7, R_DRAWN = 71.5; // the ring, in units of a 160 dial (and s): its last second is a steady 20. Drawn once and scaled: no layout, no repaint
const CAB = new Set(['card', 'vigil', 'brake', 'depart', 'hornreq']);
const LIQUID = { 'cutting-chai': '#b9743a', 'tomato-soup': '#c8452b', 'masala-doodh': '#f0dfae', 'chikoo-shake': '#c79b72', 'aam-ras': '#f2a51e' };

const ITEMS = [...MENU.staples, ...MENU.regional, ...MENU.specials], itemOf = id => find(ITEMS, id) || { id, name: id };
const shortName = id => itemOf(id).name.split(/ with | \(/)[0];
const station = id => STATION_NAMES[id] || id, code = id => station(id).slice(0, 3);
const dayText = sec => { const d = new Date((sec + 19800) * 1000); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const signed = n => n > 0 ? `+${n}` : `\u2212${-n}`;
const does = id => find(ROLES, id)?.does || '';
const svg = (box, cls, html) => { const e = s('svg', { viewBox: box, class: cls, 'aria-hidden': 'true' }); e.innerHTML = html; return e; }; // constant drawings only
const PICT = {
  horn: '<path d="M3 9.500v5h3l9 4.500V5L6 9.500z"/><path d="M18.500 9a4.500 4.500 0 010 6"/>',
  power: '<path d="M13 3L6 13.500h5L10.500 21 18 10.500h-5.500z"/>',
  coast: '<path d="M3 9c3-3 6-3 9 0s6 3 9 0M3 15.500c3-3 6-3 9 0s6 3 9 0"/>',
  brake: '<circle cx="12" cy="12" r="5"/><path d="M4.500 5.500a10 10 0 000 13M19.500 5.500a10 10 0 010 13"/>',
  wipers: '<path d="M3 17a11 11 0 0118 0M12 18L7 8.500"/><circle cx="12" cy="18.500" r="1.300"/>',
  calm: '<path d="M5 5.500h14v7H5zM14.500 5.500v7"/><path d="M8 20v-3.500c0-1.500 1-2 2.500-2H16"/>',
  pockets: '<path d="M5 5h14v9.500a5 5 0 01-5 5h-4a5 5 0 01-5-5zM5 9h14"/><path d="M10.300 12.800a1.800 1.800 0 113 1.300c-.8.500-1.300.8-1.300 1.700"/>',
  asleep: '<circle cx="11" cy="13" r="8"/><path d="M6.500 12.500q1.500 1.500 3 0M12.500 12.500q1.500 1.500 3 0M9.500 17h3M18 3h4l-4 4.500h4"/>',
  ticket: '<path d="M3 7h18v3.200a1.900 1.900 0 000 3.700V17H3v-3.100a1.900 1.900 0 000-3.700z"/><path d="M15 7.500v1.300M15 11.400v1.300M15 15.300v1.300"/>',
};
const pict = n => svg('0 0 24 24', 'pc-pict', PICT[n] || '');
const MARK = { ok: '<path d="M5 12.500l4.500 4.500L19 7"/>', no: '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>', mid: '<path d="M5.500 12h13"/>' };
const mark = tone => svg('0 0 24 24', `pc-mark is-${tone}`, MARK[tone]);
const coin = n => h('b', { class: 'pc-pay' + (n < 0 ? ' is-less' : '') }, svg('0 0 16 16', 'pc-coin', '<circle cx="8" cy="8" r="6.800"/><circle cx="8" cy="8" r="2.600"/>'), signed(n));

function style() { if (document.querySelector('link[data-pc]')) return; document.head.append(h('link', { rel: 'stylesheet', href: new URL('./calls.css', import.meta.url).href, 'data-pc': true })); }

export function makeCalls({ session: S, host = {}, stage = null }) {
  style();
  const st = S.state, sound = k => { try { host.sound?.(k); } catch { } }, act = (k, seat) => { try { stage?.act?.(k, seat); } catch { } };
  const live = h('p', { class: 'pc-live', 'aria-live': 'polite' }), slip = h('div', { class: 'pc-slip', hidden: true }), slot = h('div', { class: 'pc-slot' });
  const say = t => { if (t) setText(live, t); };
  const seatName = n => { const p = st.seats?.find(q => q.seat === n); return p?.name ? p.name.text || nameOf(p.name.title, p.name.tag) : fill(T.seatN, { seat: n }); };
  const me = () => ({ seat: st.you?.seat, name: st.you?.name });
  const isDriver = () => st.you?.role === 'driver';
  let cur = null;                      // the card on top: see show()
  const gone = new Set();              // calls we gave up on, or answered from the side: they never come (back) on top
  const later = new Map();             // human passengers waved on: the truth comes with a second result of the same call

  // ------------------------------------------------------------------------------------------------ pieces
  const timer = () => h('div', { class: 'pc-time' }, h('i'));
  // The bars run on the compositor: one animation each, no work per frame
  function drain(bar, c) { const i = bar.firstChild, left = Math.max(0, c.at + c.ttl - S.now()); i.getAnimations?.().forEach(a => a.cancel()); i.animate([{ transform: `scaleX(${clamp(left / c.ttl, 0, 1)})` }, { transform: 'scaleX(0)' }], { duration: Math.max(1, left * 1000), fill: 'forwards' }); }
  const freeze = bar => bar.firstChild.getAnimations?.().forEach(a => a.pause());
  // now: the answer is the touch itself (timed answers), not the release
  function button(cls, { now = false, on, key, label }, ...kids) {
    const b = h('button', { type: 'button', class: cls, 'aria-keyshortcuts': key, 'aria-label': label }, ...kids);
    b.fire = on;
    if (now) { b.addEventListener('pointerdown', e => { if (e.button) return; b.touched = e.timeStamp; on(e); }); b.addEventListener('click', e => { if (e.detail === 0 && !(e.timeStamp - b.touched < 900)) on(e); }); } // detail 0: a keyboard or a screen reader
    else b.addEventListener('click', on);
    b.addEventListener('contextmenu', e => e.preventDefault());
    return b;
  }
  const hint = k => h('kbd', { class: 'pc-key-hint', 'aria-hidden': 'true' }, k);
  function resultView({ tone, word, line, more, pay }) {
    return h('div', { class: `pc-result is-${tone}` }, mark(tone), h('div', { class: 'pc-said' }, h('p', { class: 'pc-word' }, word && h('strong', { text: word }), pay ? coin(pay) : null), more && h('p', { class: 'pc-truth', text: more }), line && h('p', { class: 'pc-line', text: line })));
  }

  // ------------------------------------------------------------------------------------------------ a ticket, and the train to hold it against
  const known = k => ({ platform: 'platform', souvenir: 'souvenir' })[k];
  function ticket(tk, no) {
    const odd = known(tk.kind), berth = tk.cls === 'berth';
    return h('div', { class: 'pc-paper' + (odd ? ` is-${odd}` : '') },
      h('div', { class: 'pc-paper-main' },
        h('p', { class: 'pc-paper-top' }, h('span', { text: odd ? find(TICKETS.faults, odd).label : T.ticketOf }), no ? h('span', { text: no }) : null),
        h('p', { class: 'pc-trip' }, h('b', { text: station(tk.from) }), odd === 'platform' ? null : [svg('0 0 20 10', 'pc-to', '<path d="M1 5h17M14 1l4 4-4 4"/>'), h('b', { text: station(tk.to) })]),
        h('p', { class: 'pc-when', text: `${dayText(tk.train)}, ${clockText(tk.train)}` })),
      h('div', { class: 'pc-stub' }, h('span', { text: berth ? T.berth : T.seat }), h('b', { text: tk.seat })));
  }
  // The line in running order, left to right. Filled: behind us. The arrow is the train.
  function lineStrip() {
    const tr = scheduleOf(st.dep), ph = st.phase || {}, n = tr.stops.length - 1, standing = ph.p === 'station' || ph.p === 'boarding' || ph.p === 'ended', behind = standing ? ph.i || 0 : Math.max(0, (ph.i || 1) - 1), x = i => (i + .5) / (n + 1) * 100, at = x(behind + (standing ? 0 : .5));
    const last = tr.stops[behind], next = tr.stops[Math.min(n, behind + 1)];
    return h('div', { class: 'pc-strip', role: 'img', 'aria-label': `${T.today}: ${dayText(tr.dep)}, ${clockText(tr.dep)}, ${station(tr.stops[0].id)} to ${station(tr.stops[n].id)}. ${station(last.id)}, then ${station(next.id)}. ${T.seats}` },
      h('p', { class: 'pc-strip-top' }, h('b', { text: `${T.today}: ${dayText(tr.dep)}, ${clockText(tr.dep)}` }), h('span', { text: T.seats })),
      h('div', { class: 'pc-track' }, h('i', { class: 'pc-done', style: `width:${at}%` }), tr.stops.map((q, i) => h('span', { class: 'pc-stop' + (i <= behind ? ' is-behind' : '') + (i === behind || i === behind + 1 ? ' is-near' : ''), style: `left:${x(i)}%` }, h('i'), h('em', { text: code(q.id) }))), h('span', { class: 'pc-train', style: `left:${at}%` }, svg('0 0 16 12', '', '<path d="M1 1h8l6 5-6 5H1z"/>'))));
  }

  // ------------------------------------------------------------------------------------------------ the driver's desk
  const COOL = h('i', { class: 'pc-cool' });
  const keys = new Map(DRIVER.controls.map((k, i) => { const b = button('pc-key', { now: true, key: String(i + 1), on: e => key(k.id, e) }, h('i', { class: 'pc-lamp' }), pict(k.id), h('span', { text: k.label }), k.id === 'horn' && COOL, hint(i + 1)); return [k.id, b]; }));
  const deskTime = timer(), deskMore = h('span', { class: 'pc-more', hidden: true }), screen = h('div', { class: 'pc-screen', hidden: true }), over = h('div', { class: 'pc-over', hidden: true }), padBox = h('div', { class: 'pc-pad', role: 'group', 'aria-label': find(ROLES, 'driver').label }, [...keys.values()]);
  const desk = h('div', { class: 'pc-desk', hidden: true }, deskTime, screen, h('div', { class: 'pc-pads' }, padBox, over), deskMore); deskTime.hidden = true;
  let coolUntil = 0;
  function cool() { coolUntil = performance.now() + HORN_COOL * 1000; keys.get('horn').classList.add('is-cool'); COOL.getAnimations?.().forEach(a => a.cancel()); const a = COOL.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: HORN_COOL * 1000, fill: 'forwards' }); a.onfinish = () => keys.get('horn').classList.remove('is-cool'); }
  function blip(b, cls = 'is-hit') { b.classList.add(cls); setTimeout(() => b.classList.remove(cls), 160); }
  // The horn outside a horn call: for whoever asked, if somebody did, or just because
  function honk() {
    const ask = open().find(c => c.kind === 'hornreq' && c !== cur?.c);
    if (ask) { if (S.send({ t: 'answer', call: ask.id, pick: 'horn' }) !== false) { gone.add(ask.id); sound('tap'); cool(); lamps(); } return; }
    if (performance.now() < coolUntil) return blip(keys.get('horn'), 'is-no');
    if (S.send({ t: 'horn' }) === false) return offline();
    sound('tap'); cool();
  }
  function key(id, e) {
    const b = keys.get(id), k = cur && CAB.has(cur.c.kind) ? cur : null; blip(b);
    if (k?.state === 'open' && k.c.kind === 'brake') return id === 'brake' ? k.stop(e) : id === 'horn' ? honk() : undefined;
    if (k?.state === 'open' && !early(k, e) && k.c.kind !== 'depart') {
      if (k.c.kind === 'hornreq') { if (id !== 'horn') return blip(b, 'is-no'); sound('tap'); cool(); return answer(k, 'horn', b, e); }
      sound(id === 'horn' ? 'horn' : 'tap'); return answer(k, id, b, e);
    }
    if (id === 'horn') honk(); else sound('tap');
  }
  // What is lit: every lamp while a question is open, only Brake while the ring closes, the horn's when somebody asks for it
  function lamps() {
    const k = cur && CAB.has(cur.c.kind) && cur.state === 'open' ? cur.c.kind : '', asked = open().some(c => c.kind === 'hornreq');
    desk.dataset.on = k; for (const [id, b] of keys) b.classList.toggle('is-lit', k === 'card' || k === 'vigil' || (k === 'brake' && id === 'brake') || (id === 'horn' && asked));
  }

  const make = {
    card: k => ask(k, textOf('DRIVER.calls', k.c.card, k.c.v)),
    vigil: k => ask(k, textOf('DRIVER', 'vigilance'), 'is-vigil'),
    hornreq: k => ask(k, fill(T.hornreq, { seat: k.c.seat })),
    depart(k) {
      const b = button('pc-big', { now: true, key: 'Space', on: e => { if (k.state !== 'open' || early(k, e)) return; sound('tap'); answer(k, 'go', b, e); } }, T.depart, hint('Space'));
      const doors = h('div', { class: 'pc-doors' }, h('i'), h('i')), left = Math.max(1, (k.c.at + k.c.ttl - S.now()) * 1000);
      k.doors = [...doors.children].map((d, i) => d.animate([{ transform: `translateX(${i ? 78 : -78}%)` }, { transform: 'none' }], { duration: left, fill: 'forwards' }));
      over.replaceChildren(b); k.main = b; k.text = fill(T.doors, { station: station(k.c.station) });
      return h('div', { class: 'pc-ask' }, doors, h('p', { class: 'pc-q', text: k.text }));
    },
    // The ring reaches the mark at `target`. It comes in fast, hangs, and spends its last second at a pace that can be followed.
    brake(k) {
      const ring = svg('0 0 160 160', 'pc-ring', `<circle cx="80" cy="80" r="${R_DRAWN}"/>`), dial = svg('0 0 160 160', 'pc-dial', `<circle cx="80" cy="80" r="77" class="pc-dial-rim"/><circle cx="80" cy="80" r="${R_MARK}" class="pc-dial-mark"/><path d="M80 ${80 - R_MARK - 7}v14M80 ${80 + R_MARK - 7}v14M${80 - R_MARK - 7} 80h14M${80 + R_MARK - 7} 80h14" class="pc-dial-ticks"/>`);
      const b = button('pc-dial-box', { now: true, key: 'Space', label: find(DRIVER.controls, 'brake').label, on: e => k.stop(e) }, dial, ring), count = [3, 2, 1].map(() => h('i')), dist = h('p', { class: 'pc-dist' }), q = h('p', { class: 'pc-q', text: k.text = textOf('DRIVER.calls', 's-on-mark', { station: k.c.station }) });
      let lit = -1;
      k.main = b; k.locked = () => true;
      k.tick = now => {
        if (k.state !== 'open') return;
        const left = k.c.target - now, gap = left > 0 ? R_GAP * (1 - Math.exp(-left / R_TAU)) : Math.max(-R_MARK + 3, left * R_GAP / R_TAU);
        ring.style.transform = `scale(${((R_MARK + gap) / R_DRAWN).toFixed(4)})`;
        const n = left > 3 ? 0 : left > 2 ? 1 : left > 1 ? 2 : 3; if (n !== lit) { lit = n; count.forEach((c, i) => c.classList.toggle('is-lit', i < n)); dial.classList.toggle('is-close', n === 3); }
        setText(dist, left > 0 ? fill(T.toGo, { n: Math.ceil(BRAKE * left * left / 2) }) : '');
      };
      k.stop = e => {
        if (k.state !== 'open') return;
        const at = S.now() - Math.max(0, performance.now() - e.timeStamp) / 1000, off = at - k.c.target;
        if (off < -EARLY) { setText(q, T.wait); clearTimeout(k.back); k.back = setTimeout(() => setText(q, k.text), 1200); return; }
        clearTimeout(k.back); k.tick(at); sound('tap'); answer(k, 'brake', b, e, Math.round(off * 1000));
      };
      return h('div', { class: 'pc-ask is-brake' }, b, h('div', { class: 'pc-stopping' }, q, dist, h('div', { class: 'pc-count', 'aria-hidden': 'true' }, count)));
    },

    // ---------------------------------------------------------------------------------------------- the TT
    ticket(k) {
      const c = k.c, human = !c.tk;
      const acts = TICKETS.actions.map((a, i) => button(`pc-answer is-${a.id}`, { key: String(i + 1), on: e => { if (early(k, e)) return; sound('tap'); answer(k, a.id, acts[i], e); } }, a.label, hint(i + 1)));
      act('ticket', c.seat ?? c.tk.seat);
      if (human) { const v = { seat: c.seat, name: c.name }; k.text = textOf('TICKETS.reactions.tt', c.react, v); k.top = h('div', { class: 'pc-person' }, h('span', { class: 'pc-face', style: `--hue:${(c.seat * 47 + 200) % 360}` }, pict(c.react)), h('div', {}, h('p', { class: 'pc-note', text: fill(T.seatN, v) }), h('p', { class: 'pc-q', text: k.text }))); return card(k, [k.top], acts); }
      k.paper = ticket(c.tk); k.strip = h('div', { class: 'pc-under' }, lineStrip());
      k.text = c.tk.kind === 'ticket' ? `${station(c.tk.from)} to ${station(c.tk.to)}, ${dayText(c.tk.train)}, ${clockText(c.tk.train)}, ${(c.tk.cls === 'berth' ? T.berth : T.seat).toLowerCase()} ${c.tk.seat}` : find(TICKETS.faults, c.tk.kind)?.label;
      return card(k, [k.paper, k.strip], acts);
    },
    react(k) {
      const y = st.you?.ticket, tt = k.c.tt, bad = y && !y.ok;
      const acts = k.c.reactions.map((id, i) => { const r = find(TICKETS.reactions, id); return button('pc-answer is-react', { key: String(i + 1), on: e => { if (early(k, e)) return; sound('tap'); k.react = id; answer(k, id, acts[i], e); } }, pict(id), h('span', { text: r?.label || id }), hint(i + 1)); });
      k.text = T.ttHere;
      return card(k, [h('p', { class: 'pc-head' }, h('b', { text: k.text }), h('span', { text: tt == null ? RULES.simulated : seatName(tt) })), y ? h('div', { class: 'pc-mine' + (bad ? ' is-bad' : '') }, mark(bad ? 'no' : 'ok'), h('p', { text: deal(y) })) : null], acts, 'is-three');
    },

    // ---------------------------------------------------------------------------------------------- the pantry
    pour(k) {
      const c = k.c, drink = LIQUID[c.item], lo = +c.c - c.hw, hi = +c.c + c.hw, y = v => 118 - 104 * v, glass = svg('0 0 104 132', 'pc-glass', `<clipPath id="pc-g${+c.id}"><path d="M21 12h62l-9 106H30z"/></clipPath><path class="pc-steel" d="M13 5h78l-11 122H24z"/><path class="pc-hollow" d="M21 12h62l-9 106H30z"/><g clip-path="url(#pc-g${+c.id})"><rect class="pc-stream" x="49" y="6" width="6" height="112"/><rect class="pc-tea" x="16" y="118" width="72" height="104"/><rect class="pc-band" x="16" y="${y(hi)}" width="72" height="${104 * (hi - lo)}"/></g><path class="pc-ridge" d="M12 5h80M23.500 121h57"/><path class="pc-tick" d="M8 ${y(hi)}h13M8 ${y(lo)}h13M83 ${y(hi)}h13M83 ${y(lo)}h13"/>`);
      const tea = glass.querySelector('.pc-tea'), b = h('button', { type: 'button', class: 'pc-big is-pour', 'aria-keyshortcuts': 'Space' }, h('span', { text: PANTRY.labels.pour }), hint('Space'));
      tea.style.fill = drink || LIQUID['cutting-chai'];
      let from = 0; const level = t => clamp((t - from) / 1000 * FILL, 0, 1), paint = v => { tea.style.transform = `translateY(${(-104 * v).toFixed(2)}px)`; };
      k.main = b; k.locked = () => !!from;
      k.down = e => { if (k.state !== 'open' || from) return; from = e.timeStamp; b.classList.add('is-down'); glass.classList.add('is-pouring'); sound('tap'); };
      k.up = e => { if (!from) return; const held = e.timeStamp - from, v = level(e.timeStamp); from = 0; b.classList.remove('is-down'); glass.classList.remove('is-pouring'); if (k.state !== 'open') return; if (held < SLIP_TAP) { paint(0); return pump(); } paint(v); answer(k, Math.round(v * 1000) / 1000, b, e, Math.round(held)); };
      k.tick = () => { if (from && k.state === 'open') paint(level(performance.now())); };
      b.addEventListener('pointerdown', e => { if (e.button) return; try { b.setPointerCapture(e.pointerId); } catch { } k.down(e); });
      for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, e => k.up(e)); b.addEventListener('contextmenu', e => e.preventDefault());
      b.addEventListener('click', e => { if (e.detail === 0) from ? k.up(e) : k.down(e); }); // a screen reader cannot hold: one press starts, the next one stops
      const who = c.seat ? fill(T.seatN, { seat: c.seat }) : T.downCoach, words = c.line ? textOf('PANTRY.orders', c.line, { item: c.item, seat: c.seat }) : null;
      k.text = `${itemOf(c.item).name}${c.n > 1 ? ` × ${c.n}` : ''}, ${who}`;
      k.rail = h('div', { class: 'pc-rail', role: 'group', 'aria-label': PANTRY.labels.order, hidden: true }); k.order = h('div', { class: 'pc-order' }, h('p', { class: 'pc-item' }, h('b', { text: itemOf(c.item).name }), c.n > 1 ? h('span', { class: 'pc-times', text: `× ${c.n}` }) : null), h('p', { class: 'pc-note', text: c.n > 1 ? `${who}. ${fill(T.serves, { n: c.n })}` : who }), words ? h('p', { class: 'pc-words', text: words }) : null, drink ? null : h('p', { class: 'pc-words', text: T.side }));
      return card(k, [k.rail, h('div', { class: 'pc-pouring' }, glass, k.order)], [b], 'is-one');
    },

    // ---------------------------------------------------------------------------------------------- one-shots
    announce(k) {
      k.text = does('announcer');
      const acts = k.c.lines.map((id, i) => button('pc-answer is-speech', { key: String(i + 1), on: e => { if (early(k, e)) return; sound('tap'); answer(k, id, acts[i], e); } }, h('span', { text: textOf('ANNOUNCE', id) }), hint(i + 1)));
      k.top = h('p', { class: 'pc-head' }, h('b', { text: k.text }), h('span', { text: station(k.c.station) }));
      return card(k, [k.top], acts, 'is-lines');
    },
    flag(k) {
      const b = button('pc-big is-flag', { now: true, key: 'Space', on: e => { if (k.state !== 'open' || early(k, e)) return; sound('tap'); answer(k, 'wave', b, e); } }, T.flag, hint('Space')); k.main = b; k.text = T.flag;
      return card(k, [h('div', { class: 'pc-guard' }, svg('0 0 72 64', 'pc-flag', '<path class="pc-pole" d="M10 4v58"/><path class="pc-cloth" d="M12 6c14-6 26 7 52 0v30c-26 7-38-6-52 0z"/>'), h('div', {}, h('p', { class: 'pc-q', text: station(k.c.station) }), h('p', { class: 'pc-note', text: does('guard') })))], [b], 'is-one');
    },
  };
  const ask = (k, text, cls = '') => { k.text = text; return h('div', { class: `pc-ask ${cls}` }, h('i', { class: 'pc-beacon' }), h('p', { class: 'pc-q', text })); };
  // The common card: what is asked above, the answers under the thumb. The result takes the place of the answers, so nothing jumps
  function card(k, top, acts, cls = '') { k.acts = acts; k.time = timer(); k.more = h('span', { class: 'pc-more', hidden: true }); k.box = h('div', { class: `pc-do ${cls}` }, h('div', { class: 'pc-answers' }, acts)); return h('article', { class: `pc-card is-${k.c.kind}` }, k.time, h('div', { class: 'pc-in' }, h('div', { class: 'pc-top' }, top), k.box), k.more); }
  const deal = y => y.fault ? textOf('TICKETS.faults.deal', y.fault, y.v) : textOf('TICKETS.valid', 'deal');

  // ------------------------------------------------------------------------------------------------ the queue
  const ends = c => c.at + c.ttl;
  const open = () => [...st.calls.values()].filter(c => make[c.kind] && !gone.has(c.id) && ends(c) + LOST > S.now()).sort((a, b) => ends(a) - ends(b));
  const early = (k, e) => e.type === 'pointerdown' || e.pointerType ? e.timeStamp - k.shown < GUARD : false;
  let guard = false;
  function pump() {
    if (guard) return; guard = true;
    try {
      const list = open();
      if (cur && cur.state !== 'done' && !list.some(c => c.id === cur.c.id)) leave();          // taken away without a word (a fresh snapshot, a lost line)
      const top = list.find(c => S.now() < ends(c)) || null;                                     // one that is over only waits for its result
      if (!cur) { if (top && !host.playing?.()) show(top); } /* nothing covers a round of Statue!; a passenger loses nothing by it */
      else if (cur.state === 'done') { if (top && top.id !== cur.c.id && !cur.rushed) { cur.rushed = true; stay(cur, Math.max(0, cur.until - performance.now())); } }
      else if (cur.state === 'open' && top && top.id !== cur.c.id && !cur.locked?.() && !(cur.c.kind === 'pour' && top.kind === 'pour') && ends(top) < ends(cur.c)) { leave(true); show(top); }
      if (cur?.c.kind === 'pour') rail(list);
      const rest = cur ? list.filter(c => c.id !== cur.c.id).length : 0;
      const more = cur && (cur.more || deskMore); if (more) { more.hidden = !rest || (cur.c.kind === 'pour' && !cur.rail.hidden); if (rest) setText(more, fill(T.more, { n: rest })); }
      desk.hidden = !(cur ? CAB.has(cur.c.kind) : isDriver()); desk.classList.toggle('is-idle', !cur); lamps(); chipState();
    } finally { guard = false; }
  }
  // The orders side by side: a tap brings one to the counter
  function rail(list) {
    const pours = list.filter(c => c.kind === 'pour'), box = cur.rail, many = pours.length > 1 && cur.state !== 'done', sig = many ? pours.map(c => c.id).join() : '';
    box.hidden = !many; if (box.sig === sig) return; box.sig = sig;
    box.replaceChildren(...(many ? pours : []).map(c => { const t = timer(), b = h('button', { type: 'button', class: 'pc-tab', 'aria-pressed': String(c.id === cur.c.id), onclick: () => { if (cur?.c.id === c.id || cur?.state !== 'open' || cur.locked()) return; sound('tap'); leave(true); show(c); pump(); } }, h('b', { text: shortName(c.item) + (c.n > 1 ? ` × ${c.n}` : '') }), h('span', { text: c.seat ? fill(T.seatN, { seat: c.seat }) : T.downCoach }), t); drain(t, c); return b; }));
  }
  function show(c) {
    const k = cur = { c, state: 'open', shown: performance.now() }, inside = root.contains(document.activeElement);
    const el = k.el = make[c.kind](k);
    if (CAB.has(c.kind)) {
      k.time = deskTime; screen.replaceChildren(el); screen.hidden = false; over.hidden = c.kind !== 'depart'; padBox.classList.toggle('is-under', c.kind === 'depart'); desk.hidden = false; for (const b of keys.values()) b.classList.remove('is-picked', 'is-right', 'is-wrong');
    } else { slot.append(el); if (inside) (k.main || k.acts[0]).focus({ preventScroll: true }); }
    k.time.hidden = c.kind === 'brake'; drain(k.time, c); panel(false); say(k.text); k.tick?.(S.now()); root.classList.add('is-on');
  }
  function leave(swap = false) {
    const k = cur; if (!k) return; cur = null; clearTimeout(k.leaving); clearTimeout(k.back);
    if (CAB.has(k.c.kind)) { k.doors?.forEach(a => a.cancel()); screen.hidden = true; screen.replaceChildren(); over.hidden = true; over.replaceChildren(); padBox.classList.remove('is-under'); deskTime.hidden = true; for (const b of keys.values()) b.classList.remove('is-picked', 'is-right', 'is-wrong'); }
    else { const el = k.el; if (el.contains(document.activeElement)) document.activeElement.blur(); el.inert = true; if (swap) el.remove(); else { el.classList.add('is-out'); setTimeout(() => el.remove(), 170); } }
    root.classList.remove('is-on');
  }
  function answer(k, pick, b, e, ms) {
    if (k.state !== 'open') return;
    k.state = 'sent'; k.pick = pick; k.sentAt = S.now(); b?.classList.add('is-picked'); k.el.classList.add('is-sent'); freeze(k.time); k.doors?.forEach(a => a.pause()); lamps();
    if (S.send({ t: 'answer', call: k.c.id, pick, ms: ms ?? Math.max(0, Math.round(e.timeStamp - k.shown)) }) === false) { reopen(k); offline(); }
  }
  // The answer did not get through: the card is open again, as long as it lasts
  function reopen(k) { if (k !== cur || k.state !== 'sent') return; k.state = 'open'; k.el.classList.remove('is-sent'); for (const b of root.querySelectorAll('.is-picked')) b.classList.remove('is-picked'); drain(k.time, k.c); k.doors?.forEach(a => a.play()); lamps(); }
  const offline = () => note({ tone: 'mid', line: WELCOME.errors.reconnecting });

  // ------------------------------------------------------------------------------------------------ results
  // What a result says: { tone: ok | no | mid, word, line, more, pay }
  function verdict(k, m) {
    const kind = k.c.kind, line = m.line ? textOf(m.line.src, m.line.id, { seat: k.c.seat, name: k.c.name, ...m.v }) : '', pay = m.pay, v = { ...me() };
    if (m.void) return { tone: 'mid', line: line || textOf('LOG', 'withdrawn') };
    if (m.why === 'missed') return { tone: 'no', word: T.missed, more: truth(m), line: line || ({ brake: () => textOf('DRIVER.fail', 'fail-1'), hornreq: () => textOf('DRIVER.fail', 'fail-1'), ticket: () => textOf('TICKETS.results.missed', 'missed-4', { seat: k.c.seat, name: k.c.name }), pour: () => T.trolley, react: () => textOf('TICKETS.reactions.tt', 'calm', v), announce: () => T.self, flag: () => textOf('LOG', 'guardSim') }[kind]?.() ?? '') };
    switch (kind) {
      case 'brake': { const o = { m: m.m.toFixed(1), station: k.c.station }, on = m.m < .5; return { tone: m.m < 1 ? 'ok' : 'mid', word: on ? T.onMark : fill(T.off, o), pay, line: on ? textOf('DRIVER.stop.mark', 'mark-1', o) : m.sign < 0 ? textOf('DRIVER.stop.short', 'short-1', o) : textOf('DRIVER.stop.past', 'past-1', o) }; }
      case 'ticket': if (m.why === 'later') return { tone: 'mid', word: T.waved, line: T.later };
        return { tone: m.ok ? 'ok' : 'no', word: m.fault ? (m.ok ? T.caught : T.slipped) : T.honest, more: truth(m), pay, line };
      case 'pour': return { tone: m.grade === 'perfect' ? 'ok' : m.grade === 'off' ? 'no' : 'mid', word: T.grades[m.grade] || '', pay, line };
      case 'react': return { tone: 'mid', word: T.sees, line: textOf('TICKETS.reactions.tt', k.react || 'calm', v) };
      case 'announce': return { tone: 'ok', word: T.onAir, pay };
      case 'flag': return m.ok ? { tone: 'ok', word: T.flagDone, pay, line: textOf('LOG', 'guard', v) } : { tone: 'mid', word: T.flagLate, line: T.flagOther };
      case 'hornreq': return { tone: 'ok', word: T.right, pay, line: textOf('LOG', 'horn', { seat: k.c.seat, name: st.seats?.find(p => p.seat === k.c.seat)?.name }) };
      default: return { tone: m.ok ? 'ok' : 'no', word: m.ok ? T.right : T.wrong, pay, line };
    }
  }
  const truth = m => m.fault ? textOf('TICKETS.faults.tell', m.fault, m.fv) : '';
  function finish(k, m) {
    k.state = 'done'; k.el.classList.add('is-done'); k.time.hidden = true;
    const o = k.said = verdict(k, m), c = k.c, view = k.view = resultView(o);
    if (CAB.has(c.kind)) {
      const right = c.kind === 'card' && !m.ok && !m.void ? find(DRIVER.calls, c.card)?.answer : null, hit = keys.get(k.pick);
      if (right) { keys.get(right)?.classList.add('is-right'); o.more = fill(T.was, { label: find(DRIVER.controls, right).label }); view.querySelector('.pc-word').append(h('span', { class: 'pc-was', text: o.more })); }
      if (hit && c.kind !== 'brake') hit.classList.add(m.ok ? 'is-right' : 'is-wrong');
      if (c.kind === 'brake') k.el.lastChild.replaceWith(view); else k.el.replaceWith(k.el = view); over.hidden = true; padBox.classList.remove('is-under');
    } else if (c.kind === 'announce') { k.top.replaceWith(view); }
    else { if (m.fault !== undefined && c.tk && !m.void) k.paper.append(h('span', { class: `pc-stamp is-${m.fault ? 'bad' : 'good'}`, text: m.fault ? find(TICKETS.faults, m.fault)?.label : T.honest })); if (c.kind === 'flag' && m.ok) k.el.classList.add('is-waving'); k.box.append(view); }
    for (const b of k.acts || []) b.disabled = true;
    if (m.pay > 0) sound('coin');
    if (c.kind === 'pour' && !m.void && !m.why) act('chai', c.seat);
    if (c.kind === 'ticket' && m.why === 'later') later.set(c.id, c);
    // A tap sends the result away: a tap of its own. In a solo coach the result is there before the finger that answered has left the glass
    let own = false; view.addEventListener('pointerdown', () => { own = true; }); view.addEventListener('click', e => { if (cur === k && (own || e.detail === 0)) next(); });
    say([o.word, o.more, o.line].filter(Boolean).join('. ').replace(/([.!?])\. /g, '$1 ')); lamps(); stay(k, o.more || c.kind === 'brake' || c.kind === 'react' ? HOLD_LONG : HOLD);
  }
  function next() { leave(); pump(); }
  function stay(k, ms) { k.until = performance.now() + ms; clearTimeout(k.leaving); const busy = open().some(c => c.id !== k.c.id && S.now() < ends(c)); k.leaving = setTimeout(() => { if (cur === k) next(); }, busy ? Math.min(ms, HOLD_BUSY) : ms); }

  // ------------------------------------------------------------------------------------------------ outside the cards: a slip, and the rider's own ticket
  let slipT = 0, outcome = null;
  function note(o) { slip.replaceChildren(resultView(o)); slip.hidden = false; slip.classList.remove('is-in'); requestAnimationFrame(() => slip.classList.add('is-in')); clearTimeout(slipT); slipT = setTimeout(() => { slip.hidden = true; slip.replaceChildren(); }, 3600); }
  // Your hidden ticket had its moment. The coach log gets the sentence right after it: the same words are used here
  function outcomeOf(m) {
    const bad = st.you?.ticket && !st.you.ticket.ok, v = me(), pool = { caught: ['catch', 'catch-1'], sorry: ['falseCatch', 'false-4'], bluff: ['bluff', 'bluff-2'] }[m.how];
    const o = { tone: { caught: 'no', sorry: 'ok', bluff: 'ok', waved: 'mid' }[m.how] || 'mid', word: { caught: T.caught, sorry: T.honest, bluff: T.free, waved: T.waved }[m.how], pay: m.pay, line: pool ? textOf(`TICKETS.results.${pool[0]}`, pool[1], v) : bad ? T.later : T.youWaved };
    if (m.pay > 0) sound('coin'); outcome = { o, at: performance.now(), k: cur?.c.kind === 'react' && cur.state === 'done' ? cur : null }; tellOutcome();
  }
  function tellOutcome() { const { o, k } = outcome; say(`${o.word}. ${o.line}`); if (k && k === cur) { const v = resultView(o); k.view.replaceWith(v); k.view = v; stay(k, HOLD_LONG); } else note(o); }
  const chip = h('button', { type: 'button', class: 'pc-chip', hidden: true, 'aria-expanded': 'false', 'aria-label': T.yours, onclick: () => panel(sheet.hidden) }, pict('ticket'), h('span', { text: T.yours }), h('i', { class: 'pc-new', hidden: true }));
  const sheet = h('div', { class: 'pc-sheet', hidden: true, role: 'dialog', 'aria-label': T.yours, tabindex: '-1' }), side = h('div', { class: 'pc-side' }, chip);
  function panel(on) {
    const y = st.you?.ticket; if (!y?.tk) on = false; if (sheet.hidden === !on) return;
    if (!on) { const back = sheet.contains(document.activeElement); sheet.hidden = true; root.classList.remove('is-open'); sheet.replaceChildren(); chip.setAttribute('aria-expanded', 'false'); if (back) chip.focus({ preventScroll: true }); return; }
    sheet.replaceChildren(h('p', { class: 'pc-head' }, h('b', { text: T.yours }), h('button', { type: 'button', class: 'pc-close', 'aria-label': T.close, onclick: () => panel(false) }, icon('close'))), ticket(y.tk, y.no), h('div', { class: 'pc-mine' + (y.ok ? '' : ' is-bad') }, mark(y.ok ? 'ok' : 'no'), h('p', { text: deal(y) })));
    sheet.hidden = false; root.classList.add('is-open'); chip.setAttribute('aria-expanded', 'true'); chip.lastChild.hidden = true; sheet.focus({ preventScroll: true });
  }
  function chipState() { const y = st.you?.ticket; chip.hidden = !y?.tk; if (chip.hidden) panel(false); }

  // ------------------------------------------------------------------------------------------------ wiring
  const root = h('div', { class: 'pc' }, live, side, sheet, slip, slot, desk);
  const off = [
    S.on('call', pump), S.on('change', pump), S.on('welcome', () => { gone.clear(); later.clear(); if (cur && cur.state !== 'done' && !st.calls.has(cur.c.id)) leave(); }),
    S.on('ticket', m => { chipState(); chip.lastChild.hidden = !m.tk; if (!sheet.hidden) panel(false); }),
    S.on('result', m => {
      if (m.ticket) return outcomeOf(m);
      if (!m.call) return;
      if (cur?.c.id === m.call && cur.state !== 'done') { if (m.why === 'missed' || m.void) freeze(cur.time); return finish(cur, m); }
      const c = later.get(m.call); if (c) { later.delete(m.call); const o = verdict({ c }, m); say(`${o.word}. ${o.line}`); if (m.pay > 0) sound('coin'); return note(o); }
      if (m.pay > 0) sound('coin');                                                              // the horn, granted from the side
    }),
    S.on('log', m => { if (!outcome || performance.now() - outcome.at > 1500 || !String(m.src).startsWith('TICKETS.results.') || m.v?.sim || m.v?.seat !== st.you?.seat) return; outcome.o.line = textOf(m.src, m.id, m.v); tellOutcome(); outcome = null; }),
    S.on('fx', m => { if (m.kind !== 'flag' || !m.seat || cur?.c.kind !== 'flag' || cur.state !== 'done' || m.seat === st.you?.seat) return; const p = cur.view.querySelector('.pc-line'); if (p) setText(p, textOf('LOG', 'guard', { seat: m.seat, name: st.seats?.find(q => q.seat === m.seat)?.name })); }),
    S.on('err', m => { if (cur?.state !== 'sent') return; if (m.code === 'nocall') { gone.add(cur.c.id); next(); } else if (m.code === 'slow' || m.code === 'pick') reopen(cur); }),
  ];
  // Keys: 1 to 5 pick an answer, Space is the big one. Only while there is something to answer, and never away from a text field or somebody else's button
  function keydown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || !root.isConnected) return; const t = e.target, own = root.contains(t);
    if (e.key === 'Escape' && !sheet.hidden) { e.stopPropagation(); return panel(false); }
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable) return;
    const k = cur?.state === 'open' ? cur : null, n = +e.key, go = e.key === ' ' || e.key === 'Enter';
    if (n >= 1 && n <= 5) { const b = !desk.hidden ? (over.hidden ? [...keys.values()][n - 1] : null) : k?.acts?.length > 1 ? k.acts[n - 1] : null; if (!b) return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) b.fire(e); return; }
    if (!go || !k?.main) return; if (t.closest?.('button,a,[role=button]') && !(own && (t === k.main || desk.contains(t)))) return;
    if (desk.contains(t) && t.classList.contains('pc-key') && t !== keys.get('brake')) return; // a focused key is itself
    e.preventDefault(); e.stopPropagation(); if (e.repeat) return; if (k.down) k.down(e); else k.main.fire(e);
  }
  function keyup(e) { if ((e.key === ' ' || e.key === 'Enter') && cur?.up) { if (cur.locked()) { e.preventDefault(); e.stopPropagation(); } cur.up(e); } }
  const blur = () => cur?.up?.({ timeStamp: performance.now() });
  addEventListener('keydown', keydown, true); addEventListener('keyup', keyup, true); addEventListener('blur', blur);
  chipState(); pump();

  let slow = 0;
  return {
    root, chip,
    get busy() { return !!cur; },
    update(dt = 0) {
      if (cur?.tick) cur.tick(S.now());
      if ((slow += dt) < .25) return; slow = 0;
      if (!cur) { if (st.calls.size) pump(); return; }
      const now = S.now(), left = ends(cur.c) - now;
      if (cur.state === 'open') { if (left <= 0) { cur.el.classList.add('is-sent'); if (cur.up) cur.up({ timeStamp: performance.now() }); } if (left < -LOST) { gone.add(cur.c.id); next(); } }
      else if (cur.state === 'sent' && now - cur.sentAt > LOST) { if (left > .5) reopen(cur); else { gone.add(cur.c.id); next(); } }
    },
    destroy() { off.forEach(f => f()); removeEventListener('keydown', keydown, true); removeEventListener('keyup', keyup, true); removeEventListener('blur', blur); clearTimeout(slipT); leave(true); root.remove(); chip.remove(); },
  };
}
