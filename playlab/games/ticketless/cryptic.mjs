// Screens that explain nothing: the same knowledge as the plain screens, in codes.
import { freeRiders, humansOf, inTunnel, isTT, label, ridersOf, roleOf, ttsOf } from './state.mjs';

const SIDES = ['stay', 'left', 'right'];
const ACTIONS = [
  ...SIDES, 'stamp', 'check', 'whistle', 'tip', 'pass', ...[...SIDES, 'stamp'].map((id) => `hic-${id}`), 'bolt-left', 'bolt-right',
  'block-left', 'block-right', 'excuse-1', 'excuse-2', 'excuse-3', 'wait', 'ok',
];
// A real and a faked hiccup are one kind already in the news: nobody can tell them apart.
const EVENTS = [
  'stamp', 'hiccup-next-door', 'whistle', 'hiccup', 'caught', 'valid', 'bolt', 'excuse', 'stopped', 'tip', 'flash', 'check-bolted', 'caught-before',
  'blocked', 'safe', 'pass', 'pass-useless', 'tunnel', 'say-dropped', 'pass-sign', 'jolt', 'sealed',
];
const STATUS = { tt: 'S1', wt: 'S2', pakka: 'S3', caught: 'S4' };

/** A code must exist: a forgotten kind would otherwise show up as "E0". */
function code(letter, list, item) {
  const n = list.indexOf(item) + 1;
  if (!n) throw new Error(`No code for "${item}"`);
  return `${letter}${n}`;
}
const eventLine = (kind, names) => `${code('E', EVENTS, kind)}${names.length ? `: ${names.join(', ')}` : ''}`;

export function crypticView(state, me, plain) {
  const lines = [`Round ${state.round}.`];
  if (state.phase !== 'play') lines.push(...humansOf(state).map((p) => `${p.name} ${p.chillar} ${p.total}`));
  else {
    lines.push(...newsLines(state, me));
    if (!inTunnel(state)) lines.push(trainLine(state, me, plain.facts), peopleLine(state, me), numbersLine(state, me));
  }
  return { ...plain, screen: lines.join('\n'), actions: plain.actions.map((a) => ({ ...a, label: code('A', ACTIONS, a.id) })) };
}

function newsLines(state, me) {
  const news = me.news.filter((n) => n.kind !== 'start').map((n) => eventLine(n.kind, n.names));
  if (isTT(state, me) && !state.params.ttBlind && !state.afterTunnel) {
    news.push(...state.tipsForTT.map((t) => eventLine('tip', [state.coaches[t.coach], t.shown])));
    news.push(...state.flashes.map((c) => eventLine('flash', [state.coaches[c]])));
  }
  return news.length ? [news.join('. ')] : [];
}

/** The TT also sees how many free riders are next door. */
function trainLine(state, me, facts) {
  const counts = new Map((isTT(state, me) ? facts.next : []).map((n) => [n.coach, n.count]));
  return state.coaches.map((name, i) => (i === me.coach ? `[${name}]` : counts.has(i) ? `${name} ${counts.get(i)}` : name)).join(' - ');
}

function peopleLine(state, me) {
  const cap = isTT(state, me);
  const ownKnown = cap || me.caught || state.params.ownTicket;
  const parts = [`${me.name}${ownKnown ? ` ${STATUS[roleOf(state, me)]}` : ''}`];
  for (const tt of ttsOf(state)) {
    if (tt !== me && (cap || Math.abs(tt.coach - me.coach) <= 1)) parts.push(`${label(tt)} ${STATUS.tt} (${state.coaches[tt.coach]})`);
  }
  for (const p of ridersOf(state).filter((other) => other !== me && other.coach === me.coach)) {
    // As on the plain screens: the TT and the caught cannot see who has a ticket.
    const known = p.caught || !(cap || me.caught);
    const hics = cap && state.params.fakes !== null ? me.notes[p.name] : 0;
    parts.push([label(p), known && STATUS[roleOf(state, p)], hics && `x${hics}`].filter(Boolean).join(' '));
  }
  if (cap && state.params.xray) parts.push(...freeRiders(state).filter((p) => !p.ticket).map((p) => `${label(p)} ${STATUS.wt} (${state.coaches[p.coach]})`));
  return parts.join(', ');
}

/** Chillar, then what is left or collected. */
function numbersLine(state, me) {
  const numbers = [`N1 ${me.total + me.chillar}`];
  if (isTT(state, me)) numbers.push(`N2 ${me.checksLeft}`, `N3 ${me.whistlesLeft}`);
  else if (!me.caught && state.params.ownTicket) {
    if (me.ticket && me.fakesLeft !== null) numbers.push(`N4 ${me.fakesLeft}`);
    if (!me.ticket) numbers.push(`N5 ${me.stamps.length}`);
  }
  return numbers.join(', ');
}
