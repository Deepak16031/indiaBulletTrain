// The row of pictures on the first screen: one door for each thing there is to do.
// The pictures are made from the world itself: node tools/share-pictures.mjs --cards (tools/share.mjs says what each one shows).
import { h, setText, num } from './dom.js';
import { daysTo } from './today.js';
import { HALF } from '../core/timetable.js';
export function makeCards(ctx, api, now, puzzle) {
  const card = (id, title, sub, go, live) => { const t = h('b', { text: title }), s = h('span', { text: sub }), el = h('button', { type: 'button', class: `door c-${id}`, onclick: go },
    !ctx.query.has('live') && h('img', { src: `public/home/${id}.webp`, alt: '', width: 432, height: 288, decoding: 'async', draggable: 'false', onerror: e => e.currentTarget.remove() /* the words stand on the dark card */ }), live && h('i', { class: 'pulse', 'aria-hidden': true }), h('span', { class: 'door-t' }, t, s)); return { el, t, s }; };
  const film = card('film', 'The film', '508 km in 90 seconds', () => api.film()), train = card('today', 'Today’s train', 'Simulated', () => api.join(), true), cab = card('cab', 'Driver’s seat', 'Find the surprises', () => api.mode('cab')),
    party = card('party', 'Ride together', 'Friends, voice, chai', () => api.party(), true),
    first = card('first', '', 'to first trains (target)', e => api.panel('first', e.currentTarget)), quiz = card('puzzle', 'Daily puzzle', 'Where on the line is this?', () => puzzle.start());
  const place = (id, title, sub) => card(id, title, sub, () => api.place(id)), list = [party, film, train, cab, first, quiz, place('gantry', 'The gantry', '970 tonnes at a time'), place('surat', 'Surat station', 'Fly around it'), place('thane-creek', 'Under the creek', 'The tunnel, cut open')];
  const root = h('div', { class: 'rail', role: 'group', 'aria-label': 'Things to see and do' }, list.map(c => c.el));
  // a mouse wheel moves the row sideways; a trackpad already does
  root.addEventListener('wheel', e => { if (root.scrollWidth <= root.clientWidth || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; const was = root.scrollLeft; root.scrollLeft += e.deltaY; if (root.scrollLeft !== was) e.preventDefault(); }, { passive: false });
  // arrow keys walk along the row. Without this they would reach the map and fly it away from under the row
  root.addEventListener('keydown', e => { if (!/^Arrow/.test(e.key)) return; e.stopPropagation(); const i = list.findIndex(c => c.el === document.activeElement), n = list[i + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0)]; if (i < 0 || !n || n === list[i]) return; e.preventDefault(); n.el.focus({ preventScroll: true }); n.el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
  // the party train boards 18 minutes before it leaves; at 9 pm (Sabarmati) it is everyone's train
  const boards = () => { const t = Date.now() / 1000 + 19800, left = HALF - t % HALF; return left > 1080 ? 'Friends, voice, chai' : Math.round((t + left) % 86400) === 75600 ? `Everyone’s train, ${Math.max(1, Math.round(left / 60))} min` : `Boarding, ${Math.max(1, Math.round(left / 60))} min left`; };
  function paint() { const q = now.text(), d = daysTo(), E = ctx.eggs; setText(party.s, boards()); setText(train.s, q.sub); setText(first.t, d > 0 ? `${num(d)} days` : 'First trains'); setText(first.s, d > 0 ? 'to first trains (target)' : 'What was said, and when');
    setText(quiz.s, puzzle.done ? 'See your score' : 'Where on the line is this?'); setText(cab.s, E ? E.found.size ? `${E.found.size} of ${E.total} surprises found` : `${E.total} surprises to find` : 'Find the surprises'); }
  let acc = 1; return { root, paint, tick(dt) { acc += dt; if (acc < .5) return; acc = 0; paint(); } };
}
