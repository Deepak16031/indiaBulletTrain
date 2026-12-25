// What each player sees and may do. `facts` is the same knowledge in a form
// that bots can read: it never holds more than the screen does.
import { crypticView } from './cryptic.mjs';
import { AWARD_WORDS, CALLS, DESIGNS, EXCUSES, roleText } from './content.mjs';
import {
  canStamp, coachExists, freeRiders, humansOf, inTunnel, isDue, isTT, label, LEFT, mayCheck, mayFake, RIGHT, ridersOf, roleOf, ticketless, ttGap, ttsOf,
} from './state.mjs';

export function view(state, id) {
  const seen = plainView(state, id);
  return state.params.cryptic ? crypticView(state, state.people[id], seen) : seen;
}

function plainView(state, id) {
  if (state.phase !== 'play') {
    const over = state.phase === 'over';
    return {
      over, screen: summaryScreen(state, over), facts: { role: 'summary', round: state.round },
      actions: over ? [] : [{ id: 'ok', label: 'go on to the next round', default: true }],
    };
  }
  const me = state.people[id];
  if (inTunnel(state)) return tunnelView(state, me);
  return { over: false, ...(isTT(state, me) ? ttView(state, me) : riderView(state, me)) };
}

// ---------- actions ----------

function walkActions(state, me) {
  const actions = [{ id: 'stay', label: 'stay here', default: true }];
  if (coachExists(state, me.coach + LEFT)) actions.push({ id: 'left', label: `walk to the ${state.coaches[me.coach + LEFT]}` });
  if (coachExists(state, me.coach + RIGHT)) actions.push({ id: 'right', label: `walk to the ${state.coaches[me.coach + RIGHT]}` });
  return actions;
}

const doors = (state, me) => [['left', LEFT], ['right', RIGHT]].filter(([, way]) => coachExists(state, me.coach + way));

function riderActions(state, me) {
  const { params } = state;
  if (me.caught) return caughtActions(state, me);
  const actions = walkActions(state, me);
  if (params.holdersSit && me.ticket) return actions;
  if (canStamp(me)) actions.push(stampAction(params));
  if (params.hiccups && me.ticket && mayFake(me)) {
    // The spec's modifier "hic=1", as actions of their own.
    actions.push(...actions.map((a) => ({ id: `hic-${a.id}`, label: `${a.label}, and fake a hiccup`, ...(a.args && { args: a.args }) })));
  }
  if (params.bolts && !me.bolted) {
    for (const [side, way] of doors(state, me)) {
      actions.push({ id: `bolt-${side}`, label: `run to the ${state.coaches[me.coach + way]}: no check can catch you in this step (once a round)` });
    }
  }
  const mates = freeRiders(state).filter((p) => p !== me && p.coach === me.coach);
  if (params.pass && me.ticket && mates.length && (params.passes === null || me.passesMade < params.passes)) {
    actions.push({ id: 'pass', label: params.passSign ? 'give your ticket to somebody here (the TT reads in which coach, not who)' : 'secretly give your ticket to somebody here', args: { name: mates.map((p) => p.name) } });
  }
  const others = freeRiders(state).filter((p) => p !== me);
  if (!me.tipped && others.length) {
    actions.push({ id: 'tip', label: tipLabel(params), args: { name: others.map((p) => p.name) } });
  }
  return actions;
}

const tipLabel = ({ points }) => 'secretly point the TT at somebody (once a round; the summary shows it). '
  + `If the TT catches them soon: +${points.samosa}${points.team ? `, but no +${points.team} for you` : ''}`;
const stampAction = (params) => ({
  id: 'stamp', label: `stay and stamp your card, +${params.points.stamp} chillar`, ...(params.designs && { args: { design: DESIGNS } }),
});

function caughtActions(state, me) {
  if (state.params.sitOut) return [{ id: 'stay', label: 'wait', default: true }];
  if (me.excuses) {
    return me.excuses.map((n, i) => ({ id: `excuse-${i + 1}`, label: `say to the whole train: "${EXCUSES[n]}"`, default: i === 0 }));
  }
  const actions = walkActions(state, me);
  if (canStamp(me)) actions.push(stampAction(state.params));
  if (me.blockedAt !== state.step - 1) {
    for (const [side, way] of doors(state, me)) {
      actions.push({ id: `block-${side}`, label: `block the door to the ${state.coaches[me.coach + way]} against the TT` });
    }
  }
  return actions;
}

function ttActions(state, me) {
  const actions = walkActions(state, me);
  const here = freeRiders(state).filter((p) => p.coach === me.coach && !p.sealedBy);
  if (here.length && mayCheck(state, me)) {
    actions.push({ id: 'check', label: `check the ticket of one rider here (wrong guess: ${state.params.points.wrong} chillar)`, args: { name: here.map((p) => p.name) } });
  }
  if (me.whistlesLeft) actions.push({ id: 'whistle', label: 'blow the whistle: SEETI! Nobody can walk out of this coach in this step' });
  return actions;
}

// ---------- hints ----------

const has = (actions, id) => actions.some((a) => a.id === id);
const hasBolt = (actions) => actions.some((a) => a.id.startsWith('bolt-'));

/**
 * [id, applies now, text]: at most 12 words each. What just went wrong comes
 * first, then what just became possible. A hint is shown on the first screen on
 * which it applies, or never; none repeats the role text.
 */
export function hintsFor(state, me) {
  const { params } = state;
  if (isTT(state, me)) {
    const actions = ttActions(state, me);
    const crowd = freeRiders(state).filter((p) => p.coach === me.coach).length;
    return [
      ['wrong', me.proven.length > 0 && me.checksLeft > 0, 'That check is gone. Watch a little longer before the next one.'],
      ['whistle', has(actions, 'whistle') && state.step > 0 && crowd > 1, 'Whistle = nobody walks out. Watch who hiccups, then check.'],
      ['next-door', me.hicsNextDoor.length > 0, params.fakes === 0 ? 'A hiccup next door. Go and look.' : 'A hiccup next door: real or fake? Go and look.'],
      ['flash', !params.ttBlind && params.stampsToSafe > 0 && !params.holdersSit && state.flashes.some((c) => c !== me.coach), 'Riders stamp for a ticket or for chillar. Go and look.'],
    ];
  }
  const actions = riderActions(state, me);
  const gap = ttGap(state, me);
  if (me.caught) {
    return [['block', gap !== null && actions.some((a) => a.id.startsWith('block-')), 'The TT is near: block a door, and a friend can run.']];
  }
  const seesTicketless = params.hiccups && ticketless(state).some((p) => p !== me && p.coach === me.coach);
  return [
    ['held', me.held && hasBolt(actions), 'Only "bolt" gets you out during a whistle.'],
    ['due', isDue(state, me), 'Your hiccup comes after your move. Be away from the TT.'],
    ['pass', has(actions, 'pass') && seesTicketless, 'Pass = give them your ticket. Then YOU hiccup.'],
    ['bolt', gap === 0 && state.step > 0 && hasBolt(actions) && !(params.ownTicket && me.ticket), 'The TT is here and can check. Bolt = no check catches you.'],
    ['fake', has(actions, 'hic-stay') && gap !== null && state.step > 0, 'The TT can hear you now: a good moment to fake.'],
    ['stamp', has(actions, 'stamp'), 'When you stamp, the TT sees in which coach. Then move on.'],
  ];
}

// ---------- screens ----------

/** What just happened, in at most three lines: whole train, this coach, next door. */
function newsLines(me) {
  const lines = ['train', 'coach', 'next'].map((where) => me.news.filter((n) => n.where === where).map((n) => n.text).join(' ')).filter(Boolean);
  if (!lines.length) lines.push('Nothing happened around you.');
  if (me.away) lines[0] = `While you looked away: ${lines[0]}`;
  return lines;
}

/** The coaches in a row. TTs also see each other here. */
function trainLine(state, me) {
  const others = isTT(state, me) ? ttsOf(state).filter((p) => p !== me) : [];
  return `Train: ${state.coaches.map((name, i) => {
    const caps = others.filter((p) => p.coach === i).map((p) => ` (TT ${label(p)})`).join('');
    return i === me.coach ? `[${name}, YOU${caps}]` : `${name}${caps}`;
  }).join(' - ')}`;
}
const hintLine = (me) => (me.hint ? [`Hint: ${me.hint}`] : []);

const clockLine = ({ params, round, step }) => `Round ${round} of ${params.rounds}, ${(params.steps - step) * params.tick} s left.`;

function headLines(state, me, role) {
  return [clockLine(state), ...roleText(role, state.params, { checksLeft: me.checksLeft, choosesExcuse: Boolean(me.excuses) })];
}

/** The news of the step before the tunnel, and the dark. */
function tunnelView(state, me) {
  const lines = [...newsLines(me), ...(isTT(state, me) ? planLines(state) : []), clockLine(state), 'Tunnel. The lights are out. Nobody can do anything.'];
  return {
    over: false, screen: lines.join('\n'), facts: { role: 'tunnel', round: state.round, step: state.step },
    actions: [{ id: 'wait', label: 'wait', default: true }],
  };
}

function riderView(state, me) {
  const { params } = state;
  const truth = roleOf(state, me);
  const role = truth === 'caught' || params.ownTicket ? truth : 'rider';
  const gap = ttGap(state, me);
  const due = role === 'wt' && isDue(state, me);
  const mates = ridersOf(state).filter((p) => p !== me && p.coach === me.coach).map((p) => mateFacts(state, me, p));
  const actions = riderActions(state, me);

  const lines = [...newsLines(me), ...headLines(state, me, role), trainLine(state, me)];
  lines.push(`Here with you: ${mates.map((m) => m.text).join(', ') || 'no other rider'}.`);
  const caps = [
    ...ttsOf(state).filter((tt) => tt.coach === me.coach).map((tt) => `${label(tt)}, the TT, is IN THIS COACH.`),
    ...ttsOf(state).filter((tt) => Math.abs(tt.coach - me.coach) === 1)
      .map((tt) => `Through the door you see the TT's cap: ${label(tt)} is in the ${state.coaches[tt.coach]}.`),
  ];
  if (caps.length) lines.push(caps.join(' '));
  lines.push(purseLine(state, me, role));
  if (role === 'wt' && params.hiccups && params.hicMode === 'clock') lines.push(due ? 'Hiccup next step: YES, right after your move.' : 'Hiccup next step: no.');
  return {
    screen: [...lines, ...hintLine(me)].join('\n'),
    actions,
    facts: {
      role, round: state.round, step: state.step, coach: me.coach, coaches: state.coaches.length, gap, due,
      hiccuped: me.heard.includes(me.name), heard: me.heard.filter((n) => n !== me.name), stamps: role === 'wt' ? me.stamps.length : null, public: publicNumbers(state),
      mates: mates.map(({ name, caught, bare }) => ({ name, caught, bare })),
    },
  };
}

/** Another rider in the same coach. bare = no ticket, null when the viewer cannot tell. */
function mateFacts(state, me, other) {
  const { params } = state;
  if (other.caught) return { name: other.name, caught: true, bare: null, text: `${label(other)} (caught, serves chai)` };
  if (!params.ownTicket) return { name: other.name, caught: false, bare: !other.ticket, text: `${label(other)} [${other.ticket ? 'TICKET' : 'NO TICKET'}]` };
  const sweats = !me.caught && !other.ticket;
  return { name: other.name, caught: false, bare: me.caught ? null : !other.ticket, text: `${label(other)}${sweats ? ' (a sweat drop: no ticket!)' : ''}` };
}

function purseLine(state, me, role) {
  const { params } = state;
  const parts = [`You have ${me.total + me.chillar} chillar (points).`];
  if (role === 'pakka' && params.hiccups && params.fakes) parts.push(`Fake hiccups left: ${me.fakesLeft}.`);
  if (role === 'wt' && params.stampsToSafe) parts.push(`Stamps: ${me.stamps.length} of ${params.stampsToSafe}${me.stamps.length ? ` (${me.stamps.map((c) => state.coaches[c]).join(', ')})` : ''}.`);
  const sits = params.holdersSit && me.ticket;
  if (!sits && !me.excuses && !(role === 'caught' && params.sitOut) && !canStamp(me)) parts.push('Stamped here already. Next stamp: another coach.');
  return parts.join(' ');
}

/** The TT's notebook: with limited fakes, how often somebody hiccuped is worth remembering. */
function hicNote({ params }, tt, rider) {
  const count = tt.notes[rider.name];
  return params.fakes !== null && count ? ` (${count} hiccup${count > 1 ? 's' : ''})` : '';
}

/** Tips and flashes reach the TT wherever they are. */
function planLines(state) {
  const lines = [];
  if (state.params.ttBlind || state.afterTunnel) return lines;
  const { coaches, flashes, tipsForTT } = state;
  if (tipsForTT.length) lines.push(tipsForTT.map((t) => `A tip from the ${coaches[t.coach]}: somebody points at ${t.shown}.`).join(' '));
  if (flashes.length) lines.push(`Your train plan flashes: somebody just stamped in the ${flashes.map((c) => coaches[c]).join(' and in the ')}.`);
  return lines;
}

function ttView(state, me) {
  const { params } = state;
  const riders = ridersOf(state).filter((p) => p.coach === me.coach);
  const flashes = params.ttBlind ? [] : state.flashes;
  const tips = params.ttBlind ? [] : state.tipsForTT;
  const next = doors(state, me).map(([side, way]) => ({ side, way, count: freeRiders(state).filter((p) => p.coach === me.coach + way).length }));

  const lines = [...newsLines(me), ...planLines(state)];
  lines.push(...headLines(state, me, 'tt'), trainLine(state, me));
  lines.push(`Here with you: ${riders.map((p) => `${label(p)}${p.caught ? ' (caught, serves chai)' : `${hicNote(state, me, p)}${p.sealedBy ? ' (checked)' : ''}`}`).join(', ') || 'nobody'}.`);
  lines.push(`Next door: ${next.map((n) => `${n.count} in the ${state.coaches[me.coach + n.way]}`).join(', ')}.`);
  const frozen = state.step > 0 && state.step <= me.frozenUntil;
  const whistles = params.whistle ? ` Whistles left: ${me.whistlesLeft}.` : '';
  lines.push(`You have ${me.total + me.chillar} chillar (points).${whistles}${frozen ? ' You must say sorry first: no check in this step.' : ''}${state.step === 0 ? ` You can check ${params.tunnels ? 'after the tunnel' : 'from the next step on'}.` : ''}${xrayText(state)}`);
  return {
    screen: [...lines, ...hintLine(me)].join('\n'),
    actions: ttActions(state, me),
    facts: {
      role: 'tt', round: state.round, step: state.step, coach: me.coach, coaches: state.coaches.length,
      here: riders.filter((p) => !p.caught && !p.sealedBy).map((p) => p.name),
      next: next.map(({ side, way, count }) => ({ side, coach: me.coach + way, count })),
      flashes: [...flashes], tips: tips.map(({ coach, name }) => ({ coach, name })),
      hicsHere: [...me.hicsHere], hicsNextDoor: [...me.hicsNextDoor], swaps: [...state.swaps], cleared: [...me.proven],
      ran: [...me.sawRun], caught: ridersOf(state).filter((p) => p.caught).map((p) => p.name), checksLeft: me.checksLeft, otherTTs: ttsOf(state).filter((p) => p !== me).map((p) => p.coach), public: publicNumbers(state),
      xray: params.xray ? ticketless(state).map((p) => ({ name: p.name, coach: p.coach })) : null,
    },
  };
}

/** Rules that every player of a second game knows. */
function publicNumbers({ params, ...state }) {
  return {
    steps: params.steps, hicMode: params.hiccups ? params.hicMode : 'none', hicP: params.hicP, hicEvery: params.hicEvery, fakes: params.fakes,
    wt: state.slots.length, riders: ridersOf(state).length,
  };
}

const xrayText = (state) => (state.params.xray
  ? ` No ticket: ${ticketless(state).map((p) => `${label(p)} in the ${state.coaches[p.coach]}`).join(', ')}.` : '');

/** What the others hear. Without free speech only the five calls get through. */
export const hear = (state, speaker, text) => (state.params.freeSpeech || CALLS.includes(text) ? text : null);

/** The house rule of the variant without free speech, told at the start of a round. */
export const callsRule = `House rule: you may only say ${CALLS.map((c) => `"${c}"`).join(' ')}`;

const signed = (n) => (n > 0 ? `+${n}` : String(n));

function summaryScreen(state, over) {
  const s = state.summary;
  const name = (id) => label(state.people[id]);
  const lines = [`ROUND ${state.round} IS OVER. ${s.why}`];
  lines.push(`No ticket: ${s.fates.map((f) => `${name(f.id)} (${f.text})`).join('; ')}.`);
  if (s.passes.length) lines.push(s.passes.map((p) => `${name(p.from)} gave a ticket to ${name(p.to)}${p.hero ? ' and saved them from the TT (Hero)' : ''}.`).join(' '));
  if (s.tips.length) lines.push(s.tips.map((t) => tipText(t, name)).join(' '));
  if (s.excuses.length) lines.push(`Excuses: ${s.excuses.map((e) => `${name(e.id)}: "${e.text}"`).join(' ')}`);
  lines.push('Chillar (points) of this round:');
  lines.push(...humansOf(state).map((p) => `  ${p.name} ${signed(p.chillar)}: ${partsText(p)}`));
  if (over) {
    const best = Math.max(...humansOf(state).map((p) => p.total));
    lines.push(`All rounds together: ${humansOf(state).map((p) => `${p.name} ${p.total}`).join(', ')}.`);
    lines.push(`Most chillar: ${humansOf(state).filter((p) => p.total === best).map((p) => p.name).join(' and ')}.`);
  } else {
    lines.push(`Next TT: ${s.nextTT}.`);
  }
  return lines.join('\n');
}

function tipText(tip, name) {
  const [from, to] = [name(tip.from), name(tip.to)];
  if (tip.paid) return `${from} sold out ${to} with a secret tip (Informer).`;
  if (tip.wasBare) return `${from} pointed the TT at ${to}, who had no ticket, but it led to no catch.`;
  return `${from} pointed the TT at ${to}, who had a ticket (Decoy).`;
}

/** "two catches (+20), a wrong check (-2)" */
function partsText(person) {
  const parts = Object.entries(person.awards).map(([kind, { times, points }]) => `${AWARD_WORDS[kind](times)} (${signed(points)})`);
  return parts.join(', ') || 'nothing this time';
}

// ---------- for spectators only: every secret is shown ----------

const BADGES = { tt: 'TT', wt: 'no ticket', pakka: 'ticket', caught: 'chai helper' };

export function spectate(state) {
  const { params } = state;
  const left = Math.max(0, params.steps - state.step) * params.tick;
  return {
    title: 'Ticketless',
    clock: `Round ${state.round} of ${params.rounds}, ${state.phase === 'play' ? `${left} s left` : 'over'}`,
    places: state.coaches.map((name, i) => ({ id: String(i), name })),
    people: Object.values(state.people).map((p) => {
      const role = roleOf(state, p);
      const badges = [BADGES[role], `${p.total + (state.phase === 'play' ? p.chillar : 0)} chillar`];
      if (role === 'tt') badges.push(`${p.checksLeft} checks`, ...(params.whistle ? [`${p.whistlesLeft} whistles`] : []));
      if (role === 'wt' && params.stampsToSafe) badges.push(`${p.stamps.length} of ${params.stampsToSafe} stamps`);
      if (isDue(state, p)) badges.push('hiccup next');
      if (role === 'pakka' && params.hiccups && p.fakesLeft !== null) badges.push(`${p.fakesLeft} fakes`);
      if (role !== 'tt' && role !== 'caught' && p.bolted) badges.push('has bolted');
      return { name: p.name, place: String(p.coach), role, badges, kind: p.sim ? 'sim' : 'human' };
    }),
    lines: state.phase === 'play' ? [...state.recent] : [...state.recent, ...summaryScreen(state, state.phase === 'over').split('\n')],
  };
}
