// Where everybody is: a tiny plan of the train on the status plate (eight cells: yellow is you, white is people you ride with), the sheet that opens from it,
// the name of a coach as you enter it, and the dark moment of a long way. Tapping a coach or a person walks you there (src/party/lounge.js, goCoach and goPerson).
//   const t = makeTrainPlan({ session, coach: () => coach, host, nameOf })      t.strip, t.panel, t.over: party.js puts them in place      t.wire(coach)   t.update()
//   t.hush(on): the plan shows nobody but you and the sheet only the three coaches of the game, for Ticketless      t.flash(i, ms = 3000): coach i flashes, by the attribute data-flash on its cell and on its row in the sheet
import { h, setText } from '../ui/dom.js';
import { COACHES, HOME } from './coaches.js';
import { LO, HI } from './ticketless-shared.js';
const T = { title: 'The train', hint: 'Tap a coach or a person to walk there.', you: 'You', plan: 'Plan of the train. You are in: {name}', go: 'Walk to: {name}', here: 'You are here: {name}', person: 'Walk to {who}, in: {name}', coach: 'Coach {n} of 8', opening: 'Opening', front: 'Front', sims: 'simulated passengers: {n}' };
const fill = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k]);
export function makeTrainPlan({ session: S, coach, host, nameOf }) {
  const st = S.state, cells = COACHES.map(() => h('i')), strip = h('span', { class: 'pt-strip', role: 'img' }, cells);
  const big = h('b'), small = h('span'), name = h('div', { class: 'pt-where', role: 'status' }, big, small), dark = h('div', { class: 'pt-dark', 'aria-hidden': true }); let timer = 0;
  function say(t, sub, ms) { setText(big, t); setText(small, sub); name.classList.add('on'); clearTimeout(timer); if (ms) timer = setTimeout(() => name.classList.remove('on'), ms); }
  const go = f => { const c = coach(); panel.close?.(); if (!c) return; host.view('seat'); f(c); };
  const rows = COACHES.map(c => { const dots = h('span', { class: 'pt-dots', 'aria-hidden': true }), b = h('button', { type: 'button', class: 'pt-cgo', onclick: () => go(q => q.goCoach(c.i)) }, h('b', { text: c.name }), dots), who = h('div', { class: 'pt-cwho' }), li = h('li', {}, b, who); li.style.setProperty('--c', c.color); return { c, li, b, dots, who, key: '' }; });
  const panel = { id: 'train', title: T.title, el: h('div', {}, h('p', { class: 'pt-hint', text: T.hint }), h('ol', { class: 'pt-train' }, rows.map(r => r.li))), close: null, paint() { draw(true); }, focus: () => rows[look().me].b };
  function look() { const c = coach(), at = c?.here?.() || { coach: HOME, people: [] }, in_ = COACHES.map(() => ({ friends: [], sims: 0 })); if (!hushed) for (const p of st.seats) { const i = at.people.find(q => q.seat === p.seat)?.coach ?? HOME; if (p.sim) in_[i].sims++; else if (p.seat !== st.you?.seat) in_[i].friends.push(p.seat); } return { me: at.coach, in_ }; }
  let hushed = false; const flashes = COACHES.map(() => 0), dark_ = i => { clearTimeout(flashes[i]); flashes[i] = 0; delete cells[i].dataset.flash; delete rows[i].li.dataset.flash; };
  let was = ''; function draw(open) { const { me, in_ } = look(), key = me + in_.map(q => q.friends.length ? 1 : 0).join(''); if (key !== was) { was = key; cells.forEach((e, i) => { e.className = i === me ? 'me' : in_[i].friends.length ? 'on' : ''; }); strip.setAttribute('aria-label', fill(T.plan, { name: COACHES[me].name })); } if (!open) return;
    for (const r of rows) { const out = hushed && (r.c.i < LO || r.c.i > HI); if (r.li.hidden !== out) r.li.hidden = out; if (out) continue; const q = in_[r.c.i], here = r.c.i === me, k = `${here}|${q.sims}|${q.friends.map(s => s + nameOf(s))}`; if (k === r.key) continue; r.key = k; r.li.classList.toggle('me', here); r.b.setAttribute('aria-label', fill(here ? T.here : T.go, { name: r.c.name }) + (q.sims ? `, ${fill(T.sims, { n: q.sims })}` : '')); r.dots.replaceChildren(...Array.from({ length: q.sims }, () => h('i')));
      r.who.replaceChildren(...(here ? [h('span', { class: 'you', text: T.you })] : []), ...q.friends.map(s => h('button', { type: 'button', text: nameOf(s), 'aria-label': fill(T.person, { who: nameOf(s), name: r.c.name }), onclick: () => go(c => c.goPerson(s)) }))); } }
  let last = 0; return { strip, panel, over: [dark, name],
    hush(on) { if (hushed === !!on) return; hushed = !!on; was = ''; if (st.you) draw(true); },
    flash(i, ms = 3000) { if (!cells[i]) return; dark_(i); cells[i].dataset.flash = rows[i].li.dataset.flash = ''; flashes[i] = setTimeout(() => dark_(i), ms); },
    update() { const t = performance.now(); if (t - last < 250 || !st.you) return; last = t; draw(false); },
    wire(c) { c.onCoach = i => say(COACHES[i].name, fill(T.coach, { n: i + 1 }), 2200); c.onDoor = on => { if (on) say(T.opening, '', 0); else name.classList.remove('on'); }; c.onFade = (on, i) => { dark.classList.toggle('on', on); if (on) say(COACHES[i].name, fill(T.coach, { n: i + 1 }), 0); else say(COACHES[i].name, fill(T.coach, { n: i + 1 }), 1600); }; },
    reset() { dark.classList.remove('on'); name.classList.remove('on'); was = ''; hushed = false; for (const c of COACHES) dark_(c.i); } };
}
