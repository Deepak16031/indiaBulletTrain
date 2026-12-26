// The party train: what people see. Boarding, the coach (top bar, the bay, one line of log, the dock), its sheets, and every trouble state.
// It talks to the session (what is true), the host (camera, share sheet, souvenir), the stage (3D, may be null) and talk (voice, may be null).
// The call cards and role pads are src/party/calls.js: this file only gives their root its place above the dock.
//
//   const party = makeParty({ session, host, stage, talk, mount, calls, tl })     // tl: the game Ticketless (ticketless.js), may be null
//   party.open(code?)   the boarding card; with a code, that private party       party.close()   step off and go away
//   party.update(dt)    every frame: moves name tags, and four times a second the countdowns
//   party.aboard        party.on('open' | 'close', fn)       party.show('chart' | 'menu' | 'say' | 'log' | 'you' | 'voice')
//
// Work per frame is transforms only. Everything else is written on the session's `change`, at most once per animation frame, and on the 4 Hz tick.
import { h, icon, setText } from '../ui/dom.js';
import * as route from '../ui/route.js';
import { clockText, makeTimetable } from '../core/timetable.js';
import { ROUTE } from './route.js';
import { textOf, scheduleOf } from './engine.js';
import { WELCOME, RULES, ROLES, TITLES, SAY, MENU, BOTS, STAMPS, STATIONS, TICKETLESS, CHAIN, fill, find, pick, nameOf, cleanTag, stationName } from './content.js';
import { rider, book, newCode, tidyCode, showCode } from './id.js';
import { departures, ride, readLink, linkOf as planLink, invite, saveCalendar } from './plan.js';

// ---- texts that content.js does not have (candidates to move there)
// what everybody has to know before other people are there: two short lines beside the button. The rest is in the house rules, and what the microphone means is said where it is turned on
const FINE = ['Others see this name. Don’t use your real one.', 'Play money only. Never share an OTP or pay.'], MADE = 'Independent fan model, not by or for NHSRCL. Train and passengers are simulated.';
const HOUSE = { title: 'House rules', lines: [
  'Be kind. No insults, threats, or hate about religion, caste, gender, region or language.',
  'Nothing sexual. Ever.',
  'Keep private things private: no full names, numbers, addresses or schools.',
  'Don’t record or share other riders’ voices without asking.',
  'Play money only. Never ask for or send real money or OTPs. Roles are a game; nobody here is railway staff.',
  'This site records nothing you say or do. Other riders could still record their screen.',
  'Nobody watches these trains live. You can mute anyone and leave at any time.',
] };
const VOICE = { title: 'Talk with your party', lines: [
  'Only people with your party code can hear you. Share it only with people you know.',
  'Voice goes straight from phone to phone. People in your party can find out your IP address: roughly where you are and your internet provider, not your name or address.',
  'This site records nothing. Anyone in the party could still record.',
  'Under 18? Ask a parent or guardian first.',
], yes: 'Turn my mic on', no: 'Only listen', invite: '{who} is here. Talk with mic and speaker?', inviteN: '{who} are here. Talk with mic and speaker?', join: '{who} has voice on. Talk along?', joinN: '{who} have voice on. Talk along?',
  denied: 'Your browser blocks the microphone here. You can still listen. To talk, allow it in the browser’s site settings and try again.', error: 'Couldn’t use the microphone.', none: 'No microphone found. You can still listen.',
  held: 'Your mic is paused by the phone. It will come back by itself.', blocked: 'The browser is holding back the sound.', hear: 'Tap to hear the coach',
  failed1: 'Can’t connect to 1 person. Retrying…', failed: 'Can’t connect to {n} people. Retrying…', failedAll: 'Voice can’t connect on this network. Try Wi-Fi.', publicNone: 'Talking is for private parties. One-tap lines work in every coach.',
  voiceOn: 'Voice is on.', off: 'Turn voice off', offNote: 'Voice is off. Tap Talk to come back.', list: 'Voice', micOn: 'Turn mic on', micOff: 'Turn mic off', see: 'See who can talk, or mute a person.', nobody: 'Nobody else has voice on yet', with: 'On voice: {who}', speaks: '{who} is speaking', speakN: '{who} are speaking', two: '{a} and {b}', more: '{a} and {n} others',
  is: { off: 'Voice off', listens: 'Only listening', mic: 'Mic on', speaks: 'Speaking', muted: 'Muted for you', failed: 'Can’t connect' }, mute: 'Mute', unmute: 'Unmute' };
// why the Talk button cannot simply talk: what to say, and the one way on
const WHY = {
  pub: { title: 'Talk with friends', text: ['Talking with mic and speaker is for friends, so it needs a private party.', 'Start one and send the link. You move to a coach of your own, and you can talk as soon as a friend gets on.'], yes: 'Start a private party' },
  alone: { title: 'Bring friends', text: ['A party has a coach of its own. Send the link: friends who open it get on with you.', ...FINE], yes: 'Send the link' },
  solo: { title: 'Talk with friends', text: ['You ride without a connection right now, so nobody can hear you.', 'When the connection is back, friends can talk here with mic and speaker.'], yes: 'Try again' },
  off: { title: 'Voice is switched off', text: ['Nobody can talk by voice right now. One-tap lines work in every coach.'], yes: 'Say a line' },
  muted: { title: 'Your mic is muted', text: ['Two riders have muted you, so the coach has muted your mic for this trip. One-tap lines still work.'], yes: 'Say a line' },
};
const T = {
  board: 'Get on the train', start: 'Bring friends', have: 'I have a code', look: 'Or alone:', outside: 'Outside', cab: 'In the cab', alone: 'Inside the coach', statue: 'Walk through eight coaches, order chai, play small games, talk with friends.', talkToo: 'Talk on board with mic and speaker.', boardParty: 'Get on with them', joinParty: 'Join the party', back: 'Back',
  ride: 'Ride together', party: 'Bring friends', codeTitle: 'Enter a party code', codeLabel: 'Party code or link', codeBad: 'A code has 8 letters and numbers, like K7QP-2MXD.', codeHint: 'Paste the code or the whole link.',
  plan: 'Plan a ride for later', planTitle: 'Plan a ride', planWho: 'Who is coming', friends: 'My friends', all: 'Everyone', allNote: 'Everyone’s train: the 9 pm from Sabarmati, every night. More people, fuller coaches.', friendsNote: 'Your friends get a link with a party code. Only people with the link can join.', allPick: 'Everyone’s train', planDoors: 'India time. Board from {time}.', planYours: '{time} for you', planShare: 'Share the invite', planCal: 'Add to calendar', planCalDone: 'Calendar file saved', trains: 'Trains', laterTitle: 'You’re invited', laterAll: 'Everyone’s train', laterIn: 'Leaves in {time}', laterDoors: '{day}, India time. Board from {time}.', laterNow: 'Ride the train running now', dh: '{d} d {h} h', hm: '{h} h {m} min',
  as: 'Travelling as', another: 'Another title', list: 'Choose from the list', listTitle: 'Pick a title', letters: 'Initials, if you like', own: 'Your name in the party, up to 16 letters',
  share: 'Share', copy: 'Copy', copied: 'Copied', copyNo: 'Could not copy. Press and hold the code.', send: 'Send the link', shareTitle: 'Line 508', shareText: 'Ride this train with me. It is simulated, the company is real.',
  leaves: 'Leaves in {time}', near: 'Running, near {station}', at: 'Standing at {station}', from: 'The {time} from {station}', to: '{a} to {b}', simTrain: 'Simulated train',
  waiting: 'Finding your seat', cancel: 'Cancel', leave: 'Leave', close: 'Close', retry: 'Try again', reload: 'Reload', here: 'Ride here instead',
  movedTitle: 'One seat, one tab', versionTitle: 'A newer train is here', offTitle: 'The coach did not open', offText: 'Part of the page did not load. Check the connection and try again.',
  soloOff: 'Cannot reach the shared coaches. This one is yours, with a simulated crew.', soloFull: 'Every shared coach is full. This one is yours, with a simulated crew.',
  next: 'Next', arriving: 'Arriving', standing: 'Now at', chillar: '{n} chillar', play: 'play money', inTime: 'in {time}', kmh: '{n} km/h', arrived: 'Arrived',
  you: 'You', bay: 'Your bay', seat: 'Seat {n}', simPerson: 'Simulated passenger, played by the computer. A person who boards takes this seat.', noJob: 'No job right now', ridesAs: 'On duty as {role}',
  order: 'Order', chart: 'Chart', say: 'Say', talk: 'Talk', hushed: 'Muted', voiceOn: 'Voice on', mic: { off: 'Mic off', asking: 'Asking', on: 'Mic on', held: 'Paused', denied: 'Blocked', none: 'No mic', error: 'Mic error' }, job: 'Take a job', jobNext: '{role} in {time}', jobDrawn: '{role}, hand up', jobSoon: '{role}, soon',
  views: { seat: 'Inside', outside: 'Outside', drone: 'Drone', cab: 'Cab' }, react: 'React', invite: 'Invite', way: 'Boarding: the Adda, coach 5', waySlow: 'The coach is still loading', aloneTip: 'Just you and a simulated crew.', nameB: 'Name', jobRests: 'Your {role} job pauses during the game and comes back after it.', walk: 'You are in the yellow ring. Tap the floor to walk, a seat to sit, the small train at the top for all eight coaches.', walkKeys: 'You are in the yellow ring. Walk with W A S D or click the floor. Click a seat to sit, the small train at the top for all eight coaches.', view: 'View: {now}. Change to {next}', viewGroup: 'View',
  chartTitle: 'Reservation chart', crew: 'Crew', riders: 'Passengers', prepared: 'Chart prepared', drawn: 'The first crew is drawn in {time}', simStaff: 'Simulated staff', left: '{time} left', free: 'Free now', raise: 'Raise hand', lower: 'Lower hand', down: 'Step down', nextYou: 'You’re next, about {time}', soon: 'You’re next, any moment', handUp: 'Your hand is up', wait1: '1 waiting', waitN: '{n} waiting', lock: 'Back in {time}', awayNow: 'Away for a moment', log: 'Coach log', logEmpty: 'Nothing has happened yet.',
  menuTitle: 'Pantry menu', forBay: 'Chai for the bay', forBayN: '{n} glasses', yours: 'On the way to you, about 20 seconds', treat: '{item} for the bay', stock: '{n} left', sold: 'Sold out', purse: 'You have {n} chillar', linkTitle: 'Send this to your friends', linkDo: 'Tap Copy, or press and hold the link. Then paste it to your friends.', linkHold: 'Press and hold the link to copy it, then paste it to your friends.', linkOut: 'Link copied. Paste it to your friends.', linkPic: 'Save the picture', inHand: '{item}, in your hand. {line}', purseOwed: '+{n} from this round comes when it ends.',
  sayTitle: 'Say to the coach', horn: 'Horn please ({n})', hornOwn: 'Sound the horn', hornSent: 'The cab has been asked for the horn',
  up: 'Take it', pass: 'Pass', upNow: '{role} until {time}. Good luck.', earned: 'You earned {n} chillar in play money.', stepped: 'You stepped down as {role}.',
  rename: 'Change name', save: 'Save name', saved: 'Name changed', stamps: 'Your stamp book', stampsN: '{n} of 12 stations', muteLines: 'Their one-tap lines are hidden for you as well.', codeNow: 'Party code',
  doneTitle: 'Arrived at {station}', doneSub: 'Thank you for travelling.', doneStamps: 'Stamps', doneMoney: 'Chillar, play money', doneShifts: 'Shifts worked', doneBest: 'Best stop', doneFood: 'Foods tasted', doneTickets: 'Ticketless rides', pass_: 'Take the boarding pass', stay: 'Stay for the return trip', best: '{m} m at {station}', plus: '+{n}', payStamp: '+{n} chillar, play money',
};
const ERR = { slow: 'One moment, please.', wait: 'One moment, please.', broke: 'Not enough chillar for that.', stock: 'The pantry has run out of that.', orders: 'The pantry already has three orders from you.', busy: 'Somebody has just asked for the horn.', holding: 'You already hold that job.', locked: 'You can take that job again in a minute.', cool: 'You have just stepped down. Give it a few seconds.', muted: 'The coach has muted your mic for this trip.', item: 'That is no longer on the menu.' };
const VIEWS = ['seat', 'outside', 'drone'], DUTY = { driver: 'cab', tt: 'seat', pantry: 'seat' }, MOVES = [['wave', 'Wave'], ['dance', 'Dance'], ['clap', 'Clap'], ['cheers', 'Cheers'], ['jump', 'Jump'], ['yes', 'Nod'], ['no', 'Shake head']], SHIFT = 180, IST = 19800, OFFER_TTL = 20;
const MARKS = { // 20 x 20, the weight of the site's own icons
  turn: '<path d="M5 16V8.5a4.5 4.5 0 0 1 9 0V14M10.8 11l3.2 3.2 3.2-3.2"/>',
  wave: '<path d="M6.500 10.500 4.800 7.600a1.200 1.200 0 0 1 2.100-1.200l2 3.400M8.900 9.800 6.600 5.700a1.200 1.200 0 0 1 2.100-1.200l2.500 4.200M11.200 8.700 9.300 5.400a1.200 1.200 0 0 1 2.100-1.200l3.100 5.500.6-2a1.200 1.200 0 0 1 2.300.7l-.9 5.200a5 5 0 0 1-8.800 2.300l-3-4.100a1.200 1.200 0 0 1 1.800-1.500M3 4.500 2.200 3M15 3.400l.8-1.500"/>',
  micoff: '<path d="M12.600 9.500V5.100a2.600 2.600 0 00-5.100-.7M7.400 8v1.100a2.600 2.600 0 003.900 2.200M4.300 9.300a5.700 5.700 0 009 4.600M15.700 9.300c0 .8-.1 1.500-.4 2.100M10 15v2.600M3 3l14 14"/>',
  glass: '<path d="M5 6.500h10l-1.200 10.700H6.200zM5.500 10.500h9M8 4.200c0-1 1-1 1-2M11.500 4.200c0-1 1-1 1-2"/>', chart: '<path d="M4 3h12v14H4zM4 7h12M8 7v10M10.500 10.300h3M10.500 13.600h3"/>', say: '<path d="M3 4h14v9.500H9.500L6 16.800v-3.300H3z"/>',
  shuffle: '<path d="M2.500 6h3l7 8.500h5M2.500 14.500h3l1.700-2.100M10.500 8.400L12.500 6h5M15 3.500L17.500 6 15 8.500M15 12l2.500 2.500L15 17"/>',
  seat: '<path d="M6 3h5.500l1 8H15v3H6.500zM7 14v3M14 14v3"/>', window: '<rect x="3" y="4" width="14" height="12" rx="3"/><path d="M3 12.500l4-3 3 2 3.500-3.500L17 11"/>', drone: '<path d="M7.500 8.300h5v3.600h-5zM7.500 8.700 4.700 6.600M12.500 8.700l2.800-2.100M7.500 11.500l-2.800 2.100M12.500 11.500l2.800 2.100"/><ellipse cx="4.500" cy="5.800" rx="2.900" ry="1.300"/><ellipse cx="15.500" cy="5.800" rx="2.900" ry="1.300"/><ellipse cx="4.500" cy="14.400" rx="2.900" ry="1.300"/><ellipse cx="15.500" cy="14.400" rx="2.900" ry="1.300"/>', outside: '<path d="M2.500 14.500V6.200c0-.8.6-1.400 1.400-1.400h5.600c4 0 6.500 3.600 8 7.300.5 1.300-.2 2.400-1.600 2.400zM2.500 10h9.800M2 17.300h16"/>',
};
const mark = n => { if (!MARKS[n]) return icon(n); const e = icon('close'); e.innerHTML = MARKS[n]; return e; };
const mmss = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const soon = s => s >= 120 ? `${Math.round(s / 60)} min` : mmss(s);
const roleOf = id => ROLES.find(r => r.id === id)?.label || '';
const attr = (e, k, v) => { if (v == null || v === false) { if (e.hasAttribute(k)) e.removeAttribute(k); } else if (e.getAttribute(k) !== String(v === true ? '' : v)) e.setAttribute(k, v === true ? '' : v); };
const show = (e, on) => { if (e.hidden === !!on) e.hidden = !on; };
const btn = (text, on, cls = '', ...kids) => h('button', { type: 'button', class: `btn ${cls}`, onclick: on }, ...kids, h('span', { text }));
const label = (b, t) => setText(b.lastChild, t);
// keeps the nodes of a list, so that a repaint never takes the focus away
function keyed(box, items, key, make, paint) {
  const had = box._k ||= new Map(), seen = new Set();
  items.forEach((it, i) => { const k = key(it); seen.add(k); let e = had.get(k); if (!e) had.set(k, e = make(it)); paint(e, it); if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null); });
  for (const [k, e] of had) if (!seen.has(k)) { e.remove(); had.delete(k); }
}
let css = null; // resolves when the stylesheet is there: nothing is shown before, or the card would flash unstyled
const styles = () => css ||= new Promise(done => { const l = h('link', { rel: 'stylesheet', href: new URL('./party.css', import.meta.url).href, onload: done, onerror: done }); document.head.append(l); });

export function makeParty({ session: S, host, stage = null, talk = null, mount, calls = null, game, train = null, tl = null }) {
  const ready = styles();
  const st = S.state, table = makeTimetable(ROUTE.stations), L = new Map(), still = matchMedia('(prefers-reduced-motion:reduce)');
  const emit = t => { for (const f of L.get(t) || []) f(); };
  const personName = p => !p ? '' : p.sim ? find(BOTS, p.bot)?.name || RULES.simulated : p.name?.text || nameOf(p.name?.title, p.name?.tag);
  const humans = () => st.seats.filter(p => !p.sim), me = () => st.you && st.seats.find(p => p.seat === st.you.seat), riding = () => !!st.you && /^(aboard|reconnecting|ended)$/.test(st.status);
  const muted = new Set(); // seats this rider has muted
  let opened = false, view = 'seat', earned = 0, stampTimer = 0;

  // ================================================================ one polite voice for screen readers: the most important line of each moment
  const live = h('p', { class: 'pt-live', 'aria-live': 'polite', role: 'status' }); let saying = null;
  function speak(text, rank = 1) { if (!text) return; if (saying) { if (rank > saying.rank) { saying.text = text; saying.rank = rank; } return; } saying = { text, rank }; setTimeout(() => { live.textContent = saying.text; saying = null; }, 140); }

  // ================================================================ the sheet
  const sTitle = h('h2', { tabindex: -1, id: 'pt-title' }), sX = h('button', { type: 'button', class: 'pt-x', onclick: () => dismiss() }, icon('close')), sBody = h('div', { class: 'pt-body' });
  const sheetEl = h('div', { class: 'pt-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pt-title', hidden: true }, h('header', {}, sTitle, sX), sBody), scrim = h('div', { class: 'pt-scrim', hidden: true, onclick: () => { if (panel && !panel.stay) dismiss(); } });
  let panel = null, opener = null, hiding = 0;
  function sheet(p, from) {
    if (!panel) opener = from || document.activeElement;
    clearTimeout(hiding); const free = !!p.free; /* a sheet of a running game: the dock and the plan stay in reach */ panel = p; sheetEl.className = `pt-sheet pt-is-${p.id}${free ? ' pt-free' : ''}${p.high ? ' pt-high' : ''}${p.paper ? ' pt-paper' : ''}${p.mid ? ' pt-mid' : ''}${sheetEl.classList.contains('in') ? ' in' : ''}`; setText(sTitle, p.title); sX.replaceChildren(icon(p.back ? 'prev' : 'close')); sX.setAttribute('aria-label', p.back ? T.back : T.close); sBody.replaceChildren(p.el); sBody.scrollTop = 0; p.paint?.();
    if (!sheetEl.classList.contains('in')) { /* hidden, or still on its way out */ sheetEl.hidden = false; sheetEl.offsetWidth; /* start of the entrance */ sheetEl.classList.add('in'); } if (scrim.hidden !== free || !scrim.classList.contains('in')) { scrim.hidden = free; scrim.offsetWidth; scrim.classList.toggle('in', !free); }
    const entry = p.mid && !riding(); sheetEl.setAttribute('aria-modal', String(!entry && !free)); /* the site's bar stays in reach beside the boarding card */ if (entry) p.back ? route.step(() => panel?.back?.()) : route.unstep();
    hud.inert = !free; (p.focus?.() || sTitle).focus({ preventScroll: true });
  }
  function hide(back = true) {
    if (!panel) return; panel = null; sheetEl.classList.remove('in'); scrim.classList.remove('in'); hud.inert = false; hiding = setTimeout(() => { sheetEl.hidden = scrim.hidden = true; }, 170);
    if (back) { const o = opener; if (o?.isConnected && o !== document.body && !o.closest('[hidden]')) o.focus({ preventScroll: true }); } opener = null;
  }
  // the cross, the scrim and Escape: a sheet goes away; the boarding card goes back a step or closes the party
  function dismiss() { if (!panel) return; if (panel.mid && !riding() && route.on()) route.back(); else if (panel.back) panel.back(); else if (panel.mid) api.close(); else hide(); }
  const keys = e => {
    if (!opened) return;
    if (e.key === 'Escape' && panel) { e.preventDefault(); e.stopImmediatePropagation(); return dismiss(); }
    if (e.key === 'Tab' && panel && !panel.free && !(route.on() && panel.mid && !riding())) { const f = [...sheetEl.querySelectorAll('button,input,a[href],[tabindex="0"]')].filter(x => !x.disabled && !x.closest('[hidden]')); if (!f.length) return; const a = document.activeElement, i = f.indexOf(a); if (e.shiftKey ? i <= 0 : i < 0 && !sheetEl.contains(a) || i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
  };
  addEventListener('keydown', keys, true);

  // ================================================================ your name
  const mine = { ...(rider.name || { title: pick(TITLES, Math.floor(Math.random() * TITLES.length)).id, tag: '' }) };
  const nameNow = pvt => { const n = { title: mine.title, tag: cleanTag(mine.tag) }, t = String(mine.text || '').trim().slice(0, 16); if (t) { if (pvt) n.text = t; } return n; };
  const keep = () => { rider.name = { ...nameNow(true) }; };
  function nameField({ onList }) { // the title with its two ways to change it, the letters, and in a private party a name of your own
    const title = h('b', { class: 'pt-title' }), tag = h('input', { type: 'text', class: 'pt-tag', maxlength: 3, size: 3, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'ABC', 'aria-label': `${T.letters}. ${WELCOME.platform.name}` });
    tag.addEventListener('input', () => { const v = cleanTag(tag.value); if (v !== tag.value) tag.value = v; mine.tag = v; });
    const own = h('input', { type: 'text', class: 'pt-own', maxlength: 16, autocomplete: 'off', spellcheck: 'false', 'aria-label': T.own }), ownBox = h('label', { class: 'pt-ownbox' }, h('span', { text: T.own }), own);
    own.addEventListener('input', () => { mine.text = own.value; });
    const shuffle = h('button', { type: 'button', class: 'pt-shuffle', 'aria-label': T.another, onclick: () => { let n; do n = pick(TITLES, Math.floor(Math.random() * TITLES.length)).id; while (n === mine.title); mine.title = n; paint(); speak(find(TITLES, n).text, 2); } }, mark('shuffle'));
    const el = h('div', { class: 'pt-name' }, ownBox, h('div', { class: 'pt-name-row' }, h('div', { class: 'pt-name-text' }, h('span', { class: 'pt-small', text: T.as }), title), shuffle), h('div', { class: 'pt-name-row pt-low' }, h('button', { type: 'button', class: 'pt-link', onclick: () => onList() }, T.list), h('label', { class: 'pt-tagbox' }, h('span', { class: 'pt-small', text: T.letters }), tag)));
    let pvt = false; function paint(p = pvt) { pvt = p; setText(title, (find(TITLES, mine.title) || TITLES[0]).text); if (document.activeElement !== tag) tag.value = cleanTag(mine.tag); if (document.activeElement !== own) own.value = mine.text || ''; show(ownBox, pvt); }
    return { el, paint };
  }
  function titlesPanel(done, mid) {
    const list = h('ul', { class: 'pt-titles' }, TITLES.map(t => h('li', {}, h('button', { type: 'button', 'aria-pressed': String(t.id === mine.title), onclick: () => { mine.title = t.id; done(); } }, t.text))));
    return { id: 'titles', title: T.listTitle, el: list, back: done, mid, focus: () => list.querySelector('[aria-pressed=true]') };
  }

  // ================================================================ boarding
  const tk = { route: h('b', { class: 'pt-route' }), when: h('p', { class: 'pt-when' }), code: h('p', { class: 'pt-code' }), talk: h('p', { class: 'pt-many pt-talk', text: T.talkToo }), many: h('p', { class: 'pt-many', hidden: true }) }, name = nameField({ onList: () => sheet(titlesPanel(() => boarding(at), true)) });
  const ticket = h('div', { class: 'pt-ticket' }, h('div', { class: 'pt-stub' }, h('p', { class: 'pt-print' }, h('span', { text: 'Line 508' }), h('span', { text: T.simTrain })), tk.route, tk.when, h('p', { class: 'pt-made', text: MADE }), tk.many, tk.code, tk.talk), h('div', { class: 'pt-perf', 'aria-hidden': true }), h('div', { class: 'pt-counter' }, name.el), h('i', { class: 'pt-punch', 'aria-hidden': true }));
  const acts = h('div', { class: 'pt-acts' }), words = h('div', { class: 'pt-words' }), boardEl = h('div', { class: 'pt-boarding' }, ticket, words, acts);
  const codeIn = h('input', { type: 'text', class: 'pt-codein', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'XXXX-XXXX', 'aria-describedby': 'pt-codehint', 'aria-label': T.codeLabel }), codeHint = h('p', { class: 'pt-hint', id: 'pt-codehint', text: T.codeHint });
  const lines = l => h('ul', { class: 'pt-lines' }, l.map(t => h('li', { text: t })));
  const codeOf = v => tidyCode(v) || tidyCode((String(v).match(/party=([A-Za-z0-9-]+)/) || [])[1]);
  const linkOf = c => `${location.origin}${location.pathname}#party${c ? `=${showCode(c)}` : ''}`;
  const share = (c, more) => host.share({ title: T.shareTitle, text: T.shareText, url: linkOf(c), ...more });
  async function copy(b, text) { let ok = true; try { await navigator.clipboard.writeText(text); } catch { ok = false; } if (!ok) return setText(codeHint, T.copyNo), speak(T.copyNo, 2), host.toast?.(T.copyNo); label(b, T.copied); speak(T.copied, 2); setTimeout(() => label(b, T.copy), 1600); }
  const shareRow = c => { const cp = btn(T.copy, () => copy(cp, linkOf(c)), 'pt-line2'); return h('div', { class: 'pt-two' }, btn(T.share, () => share(c), 'pt-line2', icon('out')), cp); };
  const away = () => route.on() ? route.back() : api.close(), look = (id, t) => h('a', { href: `#${id}`, class: 'pt-look', onclick: e => { if (route.on()) { e.preventDefault(); route.jump(id); } } }, t);
  const fine = h('div', { class: 'pt-fine' }, FINE.map(t => h('p', { text: t })), h('button', { type: 'button', class: 'pt-link', onclick: () => boarding('rules') }, HOUSE.title)); let rulesFrom = 'home', at = 'home', first = 'home' /* the page it opened with: from there the cross closes the card */, want = null, party = null, planned = 0, planAll = false; // planned: the departure (seconds) somebody has been invited to, or is choosing
  const far = s => s >= 86400 ? fill(T.dh, { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600) }) : s >= 3600 ? fill(T.hm, { h: Math.floor(s / 3600), m: Math.floor(s % 3600 / 60) }) : soon(s);
  // ---- a ride for later: a small departure board, who comes, and an invitation
  const planList = h('div', { class: 'pt-trains', role: 'radiogroup', 'aria-label': T.trains }), planNote = h('p', { class: 'pt-hint' });
  const planWho = h('div', { class: 'pt-pick', role: 'group', 'aria-label': T.planWho }, [[false, T.friends], [true, T.all]].map(([v, t]) => h('button', { type: 'button', 'data-v': String(v), onclick: () => { planAll = v; if (v) planned = (departures(S.now(), 9).find(r => r.everyone) || {}).dep || planned; paintPlan(); } }, t)));
  const planned_ = () => ride(planned, S.now()), planCode = () => planAll ? null : party;
  function paintPlan() {
    const list = departures(S.now(), 8); if (!list.some(r => r.dep === planned)) planned = ((planAll && list.find(r => r.everyone)) || list[0]).dep;
    planList.replaceChildren(...list.map(r => { const on = r.dep === planned, b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(on), tabindex: on ? 0 : -1, onclick: () => { planned = r.dep; if (!r.everyone) planAll = false; paintPlan(); planList.querySelector('[aria-checked=true]')?.focus({ preventScroll: true }); } }, h('b', { text: r.time }), h('span', { class: 'pt-t-to', text: `${r.from} to ${r.to}` }), h('span', { class: 'pt-t-day', text: r.everyone ? `${r.day}. ${T.allPick}` : r.yours ? `${r.day}. ${fill(T.planYours, { time: r.yours })}` : r.day })); b.classList.toggle('all', r.everyone); return b; }));
    for (const b of planWho.children) attr(b, 'aria-pressed', String((b.dataset.v === 'true') === planAll)); setText(planNote, `${fill(T.planDoors, { time: planned_().doors })} ${planAll ? T.allNote : T.friendsNote}`);
  }
  planList.addEventListener('keydown', e => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...planList.children], i = l.findIndex(b => b.getAttribute('aria-checked') === 'true'); l[(i + d + l.length) % l.length].click(); });
  const sendPlan = () => { const r = planned_(), c = planCode(); host.share({ title: T.shareTitle, text: invite(r, c), url: planLink(c, r.dep) }); }, toCalendar = c => { try { saveCalendar(planned_(), c, S.now()); speak(T.planCalDone, 2); host.toast?.(T.planCalDone); } catch (e) { console.error('calendar', e); } };
  const scene = h('figure', { class: 'pt-scene' }, h('img', { src: new URL('../../public/home/party.webp', import.meta.url).href, alt: 'Riders on the rug of the lounge coach', width: 432, height: 288, decoding: 'async', draggable: 'false', onerror: () => { scene.remove(); } }), h('figcaption', { text: T.statue }));
  const boardPanel = { id: 'board', mid: true, stay: true, title: T.ride, el: boardEl, paint: paintTicket };
  function boarding(pane = 'home') {
    at = pane; const pvt = pane === 'start' || pane === 'link' || pane === 'wait' && want?.kind === 'pvt' || pane === 'code' || pane === 'later' && !!party; boardPanel.back = { start: () => boarding(), plan: () => boarding('start'), later: null, link: () => boarding(), code: () => boarding('start'), rules: () => boarding(rulesFrom), wait: () => cancel() }[pane] || null; if (pane === first) boardPanel.back = null;
    show(ticket, !/^(rules|code|plan|moved|version|off)$/.test(pane)); show(tk.code, (pane === 'start' || pane === 'link' || pane === 'later' || pane === 'wait') && pvt); show(name.el, pane !== 'later'); show(tk.talk, !tk.code.hidden && pane !== 'wait'); ticket.classList.toggle('pt-punched', pane === 'wait'); ticket.inert = pane === 'wait'; ticket.parentNode?.classList.toggle('at-start', pane === 'start'); words.replaceChildren(); if (/^(home|start|link)$/.test(pane)) { rulesFrom = pane; words.append(fine); } let title = T.ride, a = [], focus = null;
    name.paint(pvt);
    const main = (t, f, ...k) => btn(t, f, 'main', ...k);
    if (pane !== 'home' && pane !== 'link') scene.remove(); else if (scene.parentNode !== boardEl) boardEl.prepend(scene); /* the coach that is waiting */
    if (pane === 'home') { a = [main(T.board, () => go({ kind: 'pub', from: 'home' })), btn(T.start, () => { party = newCode(); boarding('start'); }), h('p', { class: 'pt-looks' }, h('span', { text: T.look }), look('today', T.outside), look('cab', T.cab), look('party=in', T.alone))]; }
    else if (pane === 'plan') { title = T.planTitle; paintPlan(); words.append(planWho, planNote, planList); a = [h('div', { class: 'pt-two' }, main(T.planShare, sendPlan), btn(T.planCal, () => toCalendar(planCode())))]; focus = planWho.firstChild; }
    else if (pane === 'later') { title = party ? T.laterTitle : T.laterAll; a = [main(T.planCal, () => toCalendar(party)), btn(T.laterNow, () => { planned = 0; boarding(party ? 'link' : 'home'); })]; }
    else if (pane === 'start') { title = T.party; words.append(h('p', { class: 'pt-hint', text: WELCOME.platform.codeNote })); a = [shareRow(party), main(T.boardParty, () => go({ kind: 'pvt', code: party, from: 'start' })), h('div', { class: 'pt-links' }, h('button', { type: 'button', class: 'pt-link', onclick: () => boarding('code') }, T.have), h('button', { type: 'button', class: 'pt-link', onclick: () => { planned = 0; planAll = false; boarding('plan'); } }, T.plan))]; }
    else if (pane === 'link') { title = T.laterTitle; a = [main(T.joinParty, () => go({ kind: 'pvt', code: party, from: 'link' }))]; }
    else if (pane === 'code') { title = T.codeTitle; setText(codeHint, T.codeHint); codeHint.classList.remove('bad'); codeIn.value = ''; words.append(codeIn, codeHint); focus = codeIn; const ok = () => { const c = codeOf(codeIn.value); if (!c) { setText(codeHint, T.codeBad); codeHint.classList.add('bad'); speak(T.codeBad, 3); codeIn.focus(); return; } party = c; boarding('link'); }; codeIn.onkeydown = e => { if (e.key === 'Enter') ok(); }; a = [main(T.joinParty, ok)]; }
    else if (pane === 'rules') { title = HOUSE.title; words.append(lines(HOUSE.lines)); a = [btn(T.back, () => boarding(rulesFrom))]; }
    else if (pane === 'wait') { a = [h('p', { class: 'pt-wait' }, h('i', { 'aria-hidden': true }), h('span', { text: T.waiting })), btn(T.cancel, () => cancel())]; speak(T.waiting, 2); }
    else { const [t, text, act, f] = { moved: [T.movedTitle, WELCOME.errors.otherTab, T.here, () => again()], version: [T.versionTitle, WELCOME.errors.version, T.reload, () => location.reload()], off: [T.offTitle, T.offText, T.retry, () => again()] }[pane]; title = t; words.append(h('p', { class: 'pt-say', text })); a = [main(act, f), btn(T.leave, away)]; speak(text, 3); }
    boardPanel.title = title; boardPanel.focus = () => focus || (pane === 'wait' ? acts.lastChild : null); acts.replaceChildren(...a); sheet(boardPanel);
  }
  function paintTicket() {
    if (ticket.hidden) return; const now = S.now(); if (at === 'later') { if (S.tripOf() >= planned) { planned = 0; return boarding(party ? 'link' : 'home'); /* the doors have opened while they waited */ } const r = planned_(); setText(tk.route, fill(T.to, { a: r.from, b: r.to })); setText(tk.when, `${fill(T.from, { time: r.time, station: r.from })}. ${fill(T.laterDoors, { day: r.day, time: r.doors })}${r.yours ? ` ${fill(T.planYours, { time: r.yours })}.` : ''}`); if (party) setText(tk.code, showCode(party)); show(tk.many, true); setText(tk.many, fill(T.laterIn, { time: far(r.dep - now) })); return; }
    const tr = scheduleOf(S.tripOf()), a = tr.stops[0], z = tr.stops.at(-1); setText(tk.route, fill(T.to, { a: stationName(a.id), b: stationName(z.id) }));
    let w; if (now < tr.dep) w = fill(T.leaves, { time: soon(tr.dep - now) }); else { const on = tr.stops.find(s => s.arr && now >= s.arr && s.dep && now < s.dep), near = tr.stops.reduce((b, s) => { const d = Math.abs((s.arr || s.dep) - now); return !b || d < b.d ? { s, d } : b; }, null); w = fill(on ? T.at : T.near, { station: stationName((on || near.s).id) }); }
    setText(tk.when, `${fill(T.from, { time: clockText(tr.dep), station: stationName(a.id) })}. ${w}`); if (party) setText(tk.code, showCode(party));
    const n = host.aboard?.(); show(tk.many, n > 0); if (n > 0) setText(tk.many, fill(WELCOME.platform.aboard, { n }));
  }
  const go = w => { want = w; join(); };
  // alone: no card at all, straight into the coach with the simulated crew. Name and invitation are offered inside
  function join(alone) { keep(); direct = !!alone; if (!alone) boarding('wait'); muted.clear(); byWhom = pal = 0; greeted.clear(); S.join({ kind: want.kind, code: want.code || null, name: nameNow(want.kind === 'pvt') }); }
  let direct = false; const again = () => { want ||= { kind: st.kind || 'pub', code: st.code, from: 'home' }; join(); };
  function cancel() { S.leave(); boarding(want?.from || 'home'); }
  function leave() { talk?.leave(); api.close(); }
  // out of a shared coach into a party of one's own: the share sheet opens inside the tap, and the new coach is there when it closes
  function newParty(more) { party = newCode(); want = { kind: 'pvt', code: party, from: 'start' }; join(); share(party, more); /* still inside the tap; the new coach is on its way, so a sheet of ours waits for it, see link() */ }

  // ---- a dare after a round of Ticketless: the link of this party, or of a new one. The link holds the code and nothing else, so who dared is said in the coach, with a one-tap line, as soon as the friend is there
  const DARE = 'line508-dare', GAME = 'line508-dare-game'; let daredGame = 'tl', dareGame = 'tl'; /* which game I dared to, and which one the two of us are up to */ let dared = '' /* the party a friend has been dared into; a phone may load this page again meanwhile */, byWhom = 0 /* the seat that has dared me */, pal = 0 /* the friend who has come */, dareAt = 0, saidAt = -1e4, sayT = 0; const greeted = new Set(); try { dared = sessionStorage.getItem(DARE) || ''; daredGame = sessionStorage.getItem(GAME) || 'tl'; } catch { }
  function dare({ game = 'tl', ...more }) { daredGame = game; const own = st.mode === 'coach' && st.kind === 'pvt'; if (own) { for (const p of others()) greeted.add(p.seat); share(st.code, more); } else newParty(more); dared = own ? st.code : party; try { sessionStorage.setItem(DARE, dared); sessionStorage.setItem(GAME, game); } catch { } }
  function greet() { if (!dared || dared !== st.code || st.mode !== 'coach' || st.status !== 'aboard') return; for (const p of others()) { if (greeted.has(p.seat)) continue; greeted.add(p.seat); pal = p.seat; dareGame = daredGame; dareAt = performance.now(); clearTimeout(sayT); sayT = setTimeout(() => { saidAt = performance.now(); S.send({ t: 'say', line: daredGame === 'cp' ? 'dare-chain' : 'dare' }); }, Math.max(150, saidAt + 3300 - performance.now())); speak(TICKETLESS.dare.aboard, 5); } }
  S.on('leave', m => greeted.delete(m.seat)); S.on('tl', m => { if (m.ev === 'play' && st.tl?.riders.some(r => r.seat === st.you?.seat) || m.ev === 'play' && st.tl?.tt === st.you?.seat) byWhom = pal = 0; }); S.on('cp', m => { if (m.ev === 'ride' && st.cp?.players.some(p => p.seat === st.you?.seat)) byWhom = pal = 0; });
  // the words of the dare that waits for Play, or ''
  function dareText() { if (st.tl !== null || st.cp || st.status !== 'aboard') return ''; const D = TICKETLESS.dare, here = n => n && others().find(p => p.seat === n), now = performance.now(), q = now - Math.max(dareAt, boardedAt) < 120000; if (q && here(byWhom)) return fill(dareGame === 'cp' ? CHAIN.dare.welcome : D.welcome, { who: personName(here(byWhom)) }); if (q && here(pal)) return D.aboard; return st.mode === 'coach' && st.kind === 'pvt' && want?.from === 'link' && humans().length < 2 && now - boardedAt < 25000 ? D.alone : ''; }

  // ================================================================ aboard: the top
  const nx = { lead: h('span', { class: 'pt-lead' }), name: h('b'), sub: h('span', { class: 'pt-sub' }) }, plate = h('button', { type: 'button', class: 'pt-plate', onclick: e => api.show('train', e.currentTarget) }, h('p', {}, nx.lead, nx.name), nx.sub, train?.strip);
  const cash = h('b'), delta = h('i', { class: 'pt-delta', 'aria-hidden': true }), purse = h('button', { type: 'button', class: 'pt-purse', onclick: e => api.show('menu', e.currentTarget) }, cash, h('span', { text: T.play }), delta), off = btn(T.leave, leave, 'pt-leave');
  const inv = h('button', { type: 'button', class: 'pt-inv', 'aria-label': WELCOME.solo.invite.split('. ')[0], onclick: e => bring(e) }, icon('out'), h('span', { text: T.invite })), tip = h('p'), tipB = btn('', e => tipDo?.(e), 'pt-tipb'), tipN = btn(T.nameB, e => person(st.you.seat, e.currentTarget), 'pt-tipb'), tips = h('div', { class: 'pt-tip' }, tip, tipN, tipB), vWho = h('button', { type: 'button', class: 'pt-onair', hidden: true, onclick: e => api.show('voice', e.currentTarget) }, icon('sound'), h('span')); let tipDo = null, boardedAt = 0;
  const top = h('div', { class: 'pt-top' }, h('div', { class: 'pt-bar' }, plate, inv, purse, off), tips, vWho);
  // the way in: while the view flies to the coach there is this one line and nothing to press
  const wayB = btn(T.leave, leave), way = h('div', { class: 'pt-way' }, h('b', { text: T.way }), h('span'), wayB); let flying = 0, owedLink = false; /* a new party still has to be shown its link, once it is inside */
  const line = h('button', { type: 'button', class: 'pt-log', onclick: e => { const f = lineGo; if (!f) return api.show('log', e.currentTarget); quiet_(); f(); } }, h('span')); let lineGo = null; /* a line about a place walks you there */ line.setAttribute('aria-label', T.log);
  const stampEl = h('div', { class: 'pt-stamped', hidden: true }), tags = h('div', { class: 'pt-tags', 'aria-hidden': true });
  // the newest line: something addressed to the rider stays for three seconds before the coach's chatter may replace it
  let lineTimer = 0, firm = 0, lineRank = 0;
  function note(text, own = false, rank = own ? 3 : 1, aloud = true, go = null) { if (!text || flying) return; const t = performance.now(); if (aloud) speak(text, rank); if (!own && (t < firm || tl?.playing) || own && t < firm && rank < lineRank) return; /* in a round only the round has the line, and what matters more is read first */ lineRank = rank; lineGo = go; line.classList.toggle('go', !!go); if (own) firm = t + 3000; setText(line.firstChild, text); line.classList.toggle('own', own); line.classList.add('on'); clearTimeout(lineTimer); lineTimer = setTimeout(() => line.classList.remove('on'), own ? 7000 : 5500); }
  function quiet_() { clearTimeout(lineTimer); firm = 0; lineGo = null; line.classList.remove('on'); }
  const short = p => p.seat === st.you?.seat ? T.you : p.sim ? '' : p.name?.text?.split(/\s+/)[0] || p.name?.tag || nameOf(p.name?.title).split(' ')[0];
  const bring = e => { if (st.mode === 'solo' && st.why === 'asked') { whyP.why = 'alone'; return sheet(whySays('alone'), e?.currentTarget); } share(st.kind === 'pvt' ? st.code : null); };
  function paintTip() { // who you ride with when there is nobody else yet
    if (flying) return show(tips, false); const dare_ = tl && dareText(); tips.classList.toggle('dare', !!dare_); if (dare_) { show(tips, true); show(tipN, false); setText(tip, dare_); label(tipB, TICKETLESS.tool.play); tipDo = e => tl.start(e.currentTarget, byWhom || pal ? dareGame : ''); return; } const alone = humans().length < 2, y = st.you, lone = st.mode === 'solo' && st.why && st.why !== 'asked', on = alone && !y.role && st.status !== 'reconnecting' && (lone || performance.now() - boardedAt < 25000); show(tips, on); if (!on) return; const mine_ = st.mode === 'solo' && st.why === 'asked'; show(tipN, mine_);
    const solo = st.mode === 'solo', lost = solo && st.why && st.why !== 'asked', free = (st.cap || 6) - humans().length;
    if (mine_) { setText(tip, T.aloneTip); label(tipB, T.start); tipDo = bring; }
    else if (lost) { setText(tip, st.why === 'full' ? (want?.kind === 'pvt' ? `${WELCOME.errors.fullPrivate} ${T.soloFull.split('. ')[1]}` : T.soloFull) : T.soloOff); label(tipB, T.retry); tipDo = again; }
    else if (st.kind === 'pvt') { setText(tip, `${T.codeNow} ${showCode(st.code)}. ${fill(WELCOME.solo.inviteN, { n: free }).split('. ')[0]}.`); label(tipB, T.share); tipDo = () => share(st.code); }
    else { setText(tip, `${WELCOME.solo.alone}. ${(free === 5 ? WELCOME.solo.invite : fill(WELCOME.solo.inviteN, { n: free })).split('. ')[0]}.`); label(tipB, T.send); tipDo = () => share(null); }
  }
  function paintBar() {
    const p = st.phase, y = st.you, now = S.now(); if (!p || !y) return; const k = host.train?.()?.kmh || 0; let lead = T.next, id = p.next, sub = '', sign = false;
    if (p.p === 'boarding') { lead = T.standing; id = p.station; sub = fill(T.leaves, { time: soon(p.dep - now) }); sign = true; }
    else if (p.p === 'running') sub = `${fill(T.inTime, { time: soon(p.arr - now) })}, ${fill(T.kmh, { n: Math.round(k) })}`;
    else if (p.p === 'approach') { lead = T.arriving; sub = `${fill(T.inTime, { time: soon(p.arr - now) })}, ${fill(T.kmh, { n: Math.round(k) })}`; sign = true; }
    else if (p.p === 'station') { lead = T.standing; id = p.station; sub = fill(T.leaves, { time: mmss(p.dep - now) }); sign = true; }
    else { lead = T.arrived; id = p.station; sub = T.doneSub; sign = true; }
    setText(nx.lead, lead); setText(nx.name, stationName(id) || ''); setText(nx.sub, st.status === 'reconnecting' ? 'Reconnecting' /* the note below says the rest */ : sub); plate.classList.toggle('sign', sign && st.status !== 'reconnecting');
    const w = y.wallet + (tl?.owed || 0); /* the stamps of this round are paid at its end, and shown at once */ setText(cash, fill(T.chillar, { n: w })); attr(purse, 'aria-label', `${fill(T.chillar, { n: w })}, ${T.play}. ${T.menuTitle}`);
  }

  // ================================================================ aboard: the bottom
  const tool = (m, on, cls = '') => h('button', { type: 'button', class: `pt-tool ${cls}`, onclick: on }, m, h('span', { class: 'pt-tl' }));
  const mic = tool(mark('mic'), e => micTap(e), 'pt-mic'), dOrder = tool(mark('glass'), e => api.show('menu', e.currentTarget)), dChart = tool(mark('chart'), e => api.show('chart', e.currentTarget), 'pt-job'), dSay = tool(mark('wave'), () => { moves.hidden = !moves.hidden; attr(dSay, 'aria-expanded', String(!moves.hidden)); }), dView = tool(mark('seat'), () => setView(viewNext()), 'pt-view');
  const seg = h('div', { class: 'pt-seg', role: 'group', 'aria-label': T.viewGroup }); setText(dOrder.lastChild, T.order); setText(dSay.lastChild, T.react);
  const moves = h('div', { class: 'pt-moves', role: 'group', 'aria-label': T.react, hidden: true }, MOVES.map(([k, t]) => h('button', { type: 'button', text: t, onclick: () => { stage?.move?.(k); } })), h('button', { type: 'button', class: 'say', onclick: e => api.show('say', e.currentTarget) }, mark('say'), h('span', { text: T.say })));
  // the thumb stick, for touch screens: as far as the thumb goes, so fast one walks
  const knob = h('i', { 'aria-hidden': true }), about = h('button', { type: 'button', class: 'pt-turn', 'aria-label': 'Turn round', onclick: () => stage?.turn?.(), onpointerdown: e => e.stopPropagation() }, mark('turn'), h('span', { text: 'Turn' })), stick = h('div', { class: 'pt-stick' }, knob, about); { let id = null, x0 = 0, y0 = 0; const R = 44, set = (x, y) => { const l = Math.hypot(x, y), k = l > R ? R / l : 1; knob.style.transform = `translate(${x * k}px,${y * k}px)`; stage?.stick?.(x * k / R, -y * k / R); }, end = e => { if (e.pointerId !== id) return; id = null; stick.classList.remove('held'); knob.style.transform = ''; stage?.stick?.(0, 0); };
    stick.addEventListener('pointerdown', e => { if (id !== null) return; e.preventDefault(); e.stopPropagation(); id = e.pointerId; stick.setPointerCapture?.(id); const b = stick.getBoundingClientRect(); x0 = b.left + b.width / 2; y0 = b.top + b.height / 2; stick.classList.add('held'); set(e.clientX - x0, e.clientY - y0); }); stick.addEventListener('pointermove', e => { if (e.pointerId === id) set(e.clientX - x0, e.clientY - y0); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(t, end); }
  const dock = h('div', { class: 'pt-dock', role: 'toolbar', 'aria-label': 'Coach' }, mic, dOrder, dChart, dSay, tl?.play, dView, seg);
  const viewList = () => st.you?.role === 'driver' ? ['cab', ...VIEWS] : VIEWS, viewNext = () => { const l = viewList(); return l[(l.indexOf(view) + 1) % l.length]; };
  function setView(v) { view = v; hud.classList.toggle('inside', v === 'seat'); host.view?.(v); paintDock(); }
  const waitFor = role => { const R = st.roles?.[role], i = R?.queue?.indexOf(st.you.seat) ?? -1; return i < 0 || !R.ends ? null : Math.max(0, R.ends - S.now()) + i * SHIFT; };
  function paintDock() {
    const y = st.you; if (!y) return; const R = y.role && st.roles?.[y.role], w = y.queue ? waitFor(y.queue) : null; dock.inert = st.status !== 'aboard'; hud.classList.toggle('tl-on', !!tl?.playing); dock.classList.toggle('grey', st.status === 'reconnecting');
    setText(dChart.lastChild, y.role ? `${roleOf(y.role)} ${R?.ends ? mmss(R.ends - S.now()) : ''}`.trim() : y.queue ? w === null ? fill(T.jobDrawn, { role: roleOf(y.queue) }) : w > 0 ? fill(T.jobNext, { role: roleOf(y.queue), time: mmss(w) }) : fill(T.jobSoon, { role: roleOf(y.queue) }) : T.job); dChart.classList.toggle('main', !y.role && !y.queue && !y.offer && !talk?.blocked && !tl?.card && !tips.classList.contains('dare')); show(dChart, !tl?.busy); /* jobs rest while you play Ticketless */ attr(dChart, 'aria-label', `${T.chart}. ${dChart.lastChild.textContent}`);
    { const why = voiceWhy(), live = !why && talk.listening, s = talk?.state || 'off', m = live && s !== 'on' ? 'micoff' : 'mic'; setText(mic.lastChild, live ? T.mic[s] : why === 'muted' ? T.hushed : T.talk); if (mic._m !== m) { mic._m = m; mic.replaceChild(mark(m), mic.firstChild); } attr(mic, 'aria-pressed', live ? String(s === 'on') : null); mic.className = `pt-tool pt-mic ${live ? s : ''}${live && talk.speaking ? ' talking' : ''}`; }
    setText(dView.lastChild, T.views[viewNext()]); /* where a tap leads, as on every other button */ attr(dView, 'aria-label', fill(T.view, { now: T.views[view], next: T.views[viewNext()] })); const vi = viewNext() === 'cab' ? 'outside' : viewNext(); if (dView._v !== vi) { dView._v = vi; dView.replaceChild(mark(vi), dView.firstChild); }
    keyed(seg, viewList(), v => v, v => h('button', { type: 'button', onclick: () => setView(v), text: T.views[v] }), (b, v) => attr(b, 'aria-pressed', String(v === view)));
  }
  // ---- voice. The Talk button is always there: where it cannot talk it says why, see WHY
  const vText = h('p'), vBtn = btn('', e => vDo?.(e), 'pt-tipb'), vNo = h('button', { type: 'button', class: 'pt-x', 'aria-label': T.close, onclick: () => { asked = true; queue(); } }, icon('close')), vBar = h('div', { class: 'pt-voice', hidden: true }, vText, vBtn, vNo); let vDo = null, vSaid = '', asked = false /* the invitation comes once each time one boards */, askedAt = 0, spoke = '', spokeAt = 0;
  const voiceWhy = () => talk?.can ? '' : st.you?.muted ? 'muted' : st.mode === 'solo' ? /^(full|asked)$/.test(st.why) ? 'pub' : 'solo' : st.kind === 'pvt' ? 'off' : 'pub', hushed = p => p.muted || muted.has(p.seat) || talk?.peers.get(p.seat)?.muted, others = () => humans().filter(p => p.seat !== st.you?.seat);
  const callOf = p => short(p) || personName(p), listOf = l => l.length < 2 ? callOf(l[0]) : l.length === 2 ? fill(VOICE.two, { a: callOf(l[0]), b: callOf(l[1]) }) : fill(VOICE.more, { a: callOf(l[0]), n: l.length - 1 });
  async function micTap(e) { if (voiceWhy() || !talk.listening && (st.kind !== 'pvt' || !rider.get('voiceOk'))) return api.show('voice', e.currentTarget); asked = true; await talk.toggle(); queue(); }
  const hush = seat => { const on = !muted.has(seat); on ? muted.add(seat) : muted.delete(seat); talk.mute(seat, on); queue(); panel?.paint?.(); };
  function paintVoice() {
    let t = '', b = '', f = null, no = false; const why = voiceWhy(), live = !why && talk.listening, near = why ? [] : others(), on = near.filter(p => p.voice); if (live) { const s = talk.state, n = talk.failed || 0, all = n > 0 && n >= talk.peers.size;
      if (talk.blocked) { t = VOICE.blocked; b = VOICE.hear; f = () => talk.unlock(); } else if (s === 'denied' || s === 'none' || s === 'error') { t = VOICE[s]; b = T.retry; f = () => talk.toggle(); } else if (s === 'held') t = VOICE.held; else if (n) { t = all ? VOICE.failedAll : n === 1 ? VOICE.failed1 : fill(VOICE.failed, { n }); b = T.retry; f = () => talk.retry(); } }
    else if (!asked && !tl?.playing && near.length && st.status === 'aboard' && performance.now() - boardedAt > 1200) { askedAt ||= performance.now(); if (performance.now() - askedAt > 45000) asked = true; else { const l = on.length ? on : near; t = fill(VOICE[(on.length ? 'join' : 'invite') + (l.length > 1 ? 'N' : '')], { who: listOf(l) }); b = T.talk; f = micTap; no = true; } }
    show(vBar, t); if (t) { setText(vText, t); show(vBtn, b); if (b) label(vBtn, b); show(vNo, no); vBtn.classList.toggle('main', live && !!talk.blocked); vDo = f; } if (t !== vSaid) { vSaid = t; if (t) speak(t, 3); }
    show(vWho, live); if (live) { const now = performance.now(), l = on.filter(p => talk.peers.get(p.seat)?.speaking && !hushed(p)); if (l.length) { spoke = fill(l.length > 1 ? VOICE.speakN : VOICE.speaks, { who: listOf(l) }); spokeAt = now; } const say = now - spokeAt < 1200; /* a pause between two words is no silence */ setText(vWho.lastChild, say ? spoke : on.length ? fill(VOICE.with, { who: listOf(on) }) : VOICE.nobody); vWho.classList.toggle('talking', say); attr(vWho, 'aria-label', `${vWho.lastChild.textContent}. ${VOICE.see}`); }
  }
  // ---- "You're up"
  const oText = h('p'), oDoes = h('p', { class: 'pt-small' }), oBar = h('i'), offer = h('div', { class: 'pt-offer', role: 'group', 'aria-label': WELCOME.shift.up, hidden: true }, h('div', { class: 'pt-time', 'aria-hidden': true }, oBar), h('b', { text: WELCOME.shift.up }), oText, oDoes, h('div', { class: 'pt-two' }, btn(T.pass, () => S.send({ t: 'hand', role: null })), btn(T.up, () => S.send({ t: 'accept' }), 'main'))); let offerId = '';
  function paintOffer() { const o = st.status === 'aboard' && st.you?.offer, id = o && o.until > S.now() ? `${o.role}${o.until}` : ''; if (id === offerId) return; offerId = id; show(offer, id); if (!id) return; const role = roleOf(o.role); setText(oText, fill(WELCOME.shift.offer, { role })); setText(oDoes, find(ROLES, o.role).does); speak(`${WELCOME.shift.up}. ${fill(WELCOME.shift.offer, { role })}`, 5);
    const left = Math.max(.1, o.until - S.now()); oBar.getAnimations?.().forEach(a => a.cancel()); oBar.animate([{ transform: `scaleX(${Math.min(1, left / OFFER_TTL)})` }, { transform: 'scaleX(0)' }], { duration: left * 1000, fill: 'forwards', easing: still.matches ? 'steps(10)' : 'linear' }); floor(); }
  const foot = h('div', { class: 'pt-foot' }, tl?.pad, vBar, offer, calls?.root, game?.pad, moves, dock), hud = h('div', { class: 'pt-hud inside', hidden: true }, way, train?.over, tags, tl?.tags, top, tl?.banner, line, game?.banner, stampEl, stick, foot);
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (!vBar.hidden) hud.style.setProperty('--vbar', `${Math.round(hud.clientHeight - vBar.getBoundingClientRect().top)}px`); }).observe(foot); // the thumb stick stands above it
  // something with a clock on it has arrived: a sheet must not hide it, unless the rider is typing
  const typing = () => document.activeElement?.tagName === 'INPUT' && sheetEl.contains(document.activeElement);
  for (const g of tl?.all || (tl ? [tl] : [])) g.wire({ open: from => sheet(g.panel, from), close: () => { if (panel === g.panel) hide(); }, isOpen: p => panel === p, typing, floor: () => floor(), inside: again => { if (view !== 'seat' || again) setView('seat'); }, seated: () => view === 'seat', note: (t, rank, go) => note(t, true, rank, true, go), quiet: quiet_, gain, labelAt: (x, y) => labelAt(x, y), labelTop: s => { const e = tagEls.get(s); return e?._v ? e._y - 24 : null; }, speak: t => speak(t, 5), dare, pair: seat => !flying && !!seat && (seat === byWhom || seat === pal) });
  function floor() { if (panel && !panel.mid && !typing()) hide(false); }

  // ================================================================ the chart
  const cHead = h('p', { class: 'pt-chead' }), cStamp = h('p', { class: 'pt-prepared', text: T.prepared }), cRoles = h('ul', { class: 'pt-crew' }), cList = h('ol', { class: 'pt-riders' }), cHint = h('p', { class: 'pt-chint' });
  const chart = { id: 'chart', title: T.chartTitle, paper: true, el: h('div', { class: 'pt-chart' }, h('div', { class: 'pt-ctop' }, h('div', {}, cHead, cHint), cStamp), cRoles, h('h3', { text: T.riders }), cList, h('button', { type: 'button', class: 'pt-link', onclick: () => api.show('log') }, T.log)),
    paint() {
      const y = st.you, p = st.phase, now = S.now(); if (!y || !st.roles) return; const before = p?.p === 'boarding' && now < p.chart, tr = scheduleOf(st.dep);
      setText(cHead, `${fill(T.from, { time: clockText(st.dep), station: stationName(tr.stops[0].id) })}`); setText(cHint, before ? fill(T.drawn, { time: soon(p.chart - now) }) : fill(T.to, { a: stationName(tr.stops[0].id), b: stationName(tr.stops.at(-1).id) })); show(cStamp, !before);
      keyed(cRoles, ROLES.filter(r => r.shift), r => r.id, r => { const b = btn('', () => { const q = st.you, R = st.roles[r.id]; if (R.seat === q.seat) S.send({ t: 'drop' }); else if (R.queue.includes(q.seat)) S.send({ t: 'hand', role: null }); else S.send({ t: 'hand', role: r.id }); }, 'pt-ink'); return h('li', {}, h('div', {}, h('b', { text: r.label }), h('span', { class: 'pt-holder' }), h('span', { class: 'pt-state' })), b); },
        (li, r) => { const R = st.roles[r.id], b = li.lastChild, own = R.seat === y.seat, q = R.queue.includes(y.seat), lock = (y.lock?.[r.id] || 0) - now, w = q ? waitFor(r.id) : null, n = R.queue.length;
          setText(li.firstChild.children[1], own ? T.you : R.seat ? personName(st.seats.find(s => s.seat === R.seat)) : T.simStaff);
          setText(li.firstChild.children[2], q ? w === null ? T.handUp : w > 0 ? fill(T.nextYou, { time: mmss(w) }) : T.soon : [R.away && T.awayNow, R.seat && R.ends ? fill(T.left, { time: mmss(R.ends - now) }) : !R.seat && !before ? T.free : '', n ? n === 1 ? T.wait1 : fill(T.waitN, { n }) : ''].filter(Boolean).join(', ') || r.does);
          label(b, own ? T.down : q ? T.lower : lock > 0 ? fill(T.lock, { time: mmss(lock) }) : T.raise); attr(b, 'aria-label', `${b.lastChild.textContent}: ${r.label}`); b.disabled = !own && !q && lock > 0 || st.status !== 'aboard'; li.classList.toggle('own', own || q); });
      keyed(cList, st.seats, s => `${s.seat}${s.sim ? 's' : ''}`, s => h('li', {}, h('button', { type: 'button', onclick: () => person(s.seat) }, h('b', { text: String(s.seat) }), h('span'), h('small'))), (li, s) => { const k = li.firstChild.children; setText(k[1], personName(s)); setText(k[2], s.seat === y.seat ? T.you : s.sim ? RULES.simulated : [s.role && roleOf(s.role), s.voice && T.voiceOn].filter(Boolean).join(', ')); li.classList.toggle('sim', !!s.sim); });
    } };

  // ================================================================ the menu
  const allItems = [...MENU.staples, ...MENU.regional, ...MENU.specials], itemOf = id => allItems.find(i => i.id === id) || { name: id, line: '' };
  const mPurse = h('p', { class: 'pt-hint' }), mList = h('ul', { class: 'pt-menu' }), mBayN = h('span', { class: 'pt-small' }), mBayB = btn('', () => S.send({ t: 'order', item: 'cutting-chai', treat: true })), mBay = h('div', { class: 'pt-forbay' }, h('div', {}, h('b', { text: T.forBay }), mBayN), mBayB), mOpen = h('ul', { class: 'pt-open' }), mOpenBox = h('div', {}, h('h3', { text: T.yours }), mOpen);
  const menu = { id: 'menu', title: T.menuTitle, el: h('div', {}, mPurse, mList, mBay, mOpenBox, h('p', { class: 'pt-hint pt-play', text: `${RULES.money}.` })),
    paint() {
      const y = st.you, M = st.menu; if (!y || !M) return; setText(mPurse, `${fill(T.purse, { n: y.wallet })}.${tl?.owed ? ` ${fill(T.purseOwed, { n: tl.owed })}` : ''}`); const live = st.status === 'aboard';
      keyed(mList, M.items, i => i.id, i => { const d = itemOf(i.id), b = btn(T.order, () => S.send({ t: 'order', item: i.id }), 'pt-buy'); attr(b, 'aria-label', `${T.order}: ${d.name}, ${fill(T.chillar, { n: i.price })}, ${T.play}`); return h('li', {}, h('div', {}, h('p', { class: 'pt-item' }, h('b', { text: d.name }), h('i', { 'aria-hidden': true }), h('b', { class: 'pt-price' })), h('p', { class: 'pt-small', text: d.line }), h('p', { class: 'pt-small pt-stock' })), b); },
        (li, i) => { const k = li.firstChild; setText(k.firstChild.lastChild, String(i.price)); setText(k.lastChild, i.stock === 0 ? T.sold : i.stock != null ? fill(T.stock, { n: i.stock }) : ''); show(k.lastChild, i.stock != null); li.lastChild.disabled = !live || i.stock === 0 || y.wallet < i.price; });
      const chai = M.items.find(i => i.id === 'cutting-chai'), n = st.seats.length; show(mBay, chai); if (chai) { setText(mBayN, fill(T.forBayN, { n })); label(mBayB, fill(T.chillar, { n: chai.price * n })); attr(mBayB, 'aria-label', `${T.forBay}, ${fill(T.chillar, { n: chai.price * n })}, ${T.play}`); mBayB.disabled = !live || y.wallet < chai.price * n; }
      const mineO = st.orders.filter(o => o.seat === y.seat && !o.sim); show(mOpenBox, mineO.length); keyed(mOpen, mineO, o => o.id, o => h('li', {}, mark('glass'), h('span', { text: o.treat ? fill(T.treat, { item: itemOf(o.item).name }) : itemOf(o.item).name })), () => { });
    } };

  // ================================================================ say, log, voice
  const sList = h('ul', { class: 'pt-says' }), sNo = h('p', { class: 'pt-hint', text: VOICE.publicNone }), sHorn = btn('', () => { S.send({ t: 'horn' }); if (st.you.role !== 'driver' && st.you.wallet > 0) note(T.hornSent, true); hide(); }, 'pt-horn');
  const sayP = { id: 'say', title: T.sayTitle, el: h('div', {}, sList, h('div', { class: 'pt-hornrow' }, sHorn, h('span', { class: 'pt-small', text: RULES.money })), sNo),
    paint() { if (!st.you) return; const now = S.now(), s = table.at(now).s, hr = Math.floor((now + IST) / 3600) % 24, k = new Set(['any']); if (/boarding|station|approach/.test(st.phase?.p)) k.add('station'); if (hr >= 19 || hr < 6) k.add('night'); if (ROUTE.tunnels.some(t => s >= t.s0 && s <= t.s1)) k.add('tunnel');
      keyed(sList, SAY.filter(l => k.has(l.when)).sort((a, b) => (a.when === 'any') - (b.when === 'any')), l => l.id, l => h('li', {}, h('button', { type: 'button', onclick: () => { S.send({ t: 'say', line: l.id }); hide(); } }, l.text)), () => { });
      const d = st.you.role === 'driver'; label(sHorn, d ? T.hornOwn : fill(T.horn, { n: 1 })); show(sHorn.nextSibling, !d); sHorn.disabled = !d && st.you.wallet < 1; show(sNo, st.kind === 'pub' && !talk?.can); } };
  const gList = h('ol', { class: 'pt-loglist' }), gNone = h('p', { class: 'pt-hint', text: T.logEmpty }), logP = { id: 'log', title: T.log, el: h('div', {}, gList, gNone), paint() { show(gNone, !st.log.length); const n = st.log.length + ':' + (st.log.at(-1)?.at || 0); if (logP.n === n && gList.firstChild) return; logP.n = n; gList.replaceChildren(...[...st.log].reverse().map(l => h('li', {}, h('time', { text: clockText(l.at).replace(/ [ap]m$/, '') }), h('span', { text: textOf(l.src, l.id, l.v) })))); } };
  const voiceIn = async mic => { rider.set('voiceOk', 1); asked = true; const p = mic ? talk.toggle() : talk.join(); /* inside the tap */ hide(); await p; queue(); };
  const voiceP = { id: 'voice', title: VOICE.title, el: h('div', { class: 'pt-stack' }, lines(VOICE.lines), h('div', { class: 'pt-acts' }, btn(VOICE.yes, () => voiceIn(true), 'main', icon('mic')), btn(VOICE.no, () => voiceIn(false)))) };
  const wText = h('div', { class: 'pt-stack' }), wBtn = btn('', () => { const w = whyP.why; if (w === 'pub' || w === 'alone') newParty(); else if (w === 'solo') again(); else sheet(sayP); }, 'main'), whyP = { id: 'why', title: '', el: h('div', { class: 'pt-stack' }, wText, h('div', { class: 'pt-acts' }, wBtn)) };
  // who has voice on, and the way to stop hearing somebody
  const lList = h('ul', { class: 'pt-vlist' }), lNote = h('p', { class: 'pt-hint', text: RULES.voice.muteNote }), listP = { id: 'voices', title: VOICE.list, el: h('div', { class: 'pt-stack' }, lList, lNote, btn(VOICE.off, () => { talk.leave(); hide(); note(VOICE.offNote, true); })),
    paint() { if (voiceWhy() || !talk.listening) return hide(); show(lNote, others().length); keyed(lList, [me(), ...others()].filter(Boolean), p => p.seat, p => h('li', {}, h('div', {}, h('b'), h('span')), btn('', () => p.seat === st.you.seat ? talk.toggle() : hush(p.seat))), (li, p) => { const y = p.seat === st.you.seat, r = talk.peers.get(p.seat), hu = !y && hushed(p), on = talk.state === 'on', k = y ? on ? talk.speaking ? 'speaks' : 'mic' : 'listens' : hu ? 'muted' : !p.voice ? 'off' : r?.state === 'failed' ? 'failed' : r?.speaking ? 'speaks' : r?.hasMic ? 'mic' : 'listens';
      setText(li.firstChild.firstChild, y ? T.you : personName(p)); setText(li.firstChild.lastChild, VOICE.is[k]); li.dataset.k = k; label(li.lastChild, y ? on ? VOICE.micOff : VOICE.micOn : hu ? VOICE.unmute : VOICE.mute); attr(li.lastChild, 'aria-label', y ? null : `${hu ? VOICE.unmute : VOICE.mute}: ${personName(p)}`); }); } };
  const whySays = w => { const W = WHY[w]; whyP.why = w; whyP.title = W.title; wText.replaceChildren(...W.text.map(t => h('p', { text: t }))); label(wBtn, W.yes); return whyP; }, voicePanel = () => { const w = voiceWhy(); return w ? whySays(w) : talk.listening ? listP : voiceP; };
  // where the browser has no share sheet: ours, with what would have been sent. It stays until it is closed, and leads back to what was open
  const kSays = h('p', { class: 'pt-linksays', role: 'status' }), kText = h('p'), kLink = h('b'), kBox = h('div', { class: 'pt-linktext' }, kText, kLink), kPic = h('img', { class: 'pt-linkpic', alt: '' }), kSave = h('a', { class: 'btn', text: T.linkPic, download: 'line-508-ticketless.png' }), kCopy = btn(T.copy, () => copyLink(), 'main'), linkP = { id: 'link', title: T.linkTitle, el: h('div', { class: 'pt-stack' }, kSays, kBox, kPic, h('div', { class: 'pt-acts' }, h('div', { class: 'pt-two' }, kSave, kCopy))) }; let linkNow = null, kUrl = '';
  function copyLink() { const o = linkNow; host.copy?.([o.text, o.url].filter(Boolean).join(' ')).then(ok => { if (o === linkNow) setText(kSays, ok ? T.linkOut : T.linkHold); }); }
  function openLink() { const on = riding(), was = panel; linkP.mid = !on; linkP.back = !on ? () => boarding(at) : was && was === tl?.panel ? () => sheet(was) : null; sheet(linkP); }
  const rulesP = { id: 'rules', title: HOUSE.title, el: h('div', { class: 'pt-stack' }, lines(HOUSE.lines), h('ul', { class: 'pt-lines' }, RULES.notices.slice(0, 2).map(n => h('li', { text: n.text })))) };

  // ================================================================ one person, or yourself
  let who = 0; const pSeat = h('span', { class: 'pt-token big' }, h('b')), pWhat = h('p'), pStamps = h('ul', { class: 'pt-book' }), pBook = h('div', {}, h('h3', { text: T.stamps }), pStamps), pName = nameField({ onList: () => sheet(titlesPanel(() => person(who))) });
  const pSave = btn(T.save, () => { keep(); S.send({ t: 'name', name: nameNow(st.kind === 'pvt') }); note(T.saved, true); hide(); }, 'main'), pMute = btn('', () => hush(who)), pNote = h('p', { class: 'pt-hint', text: `${RULES.voice.muteNote} ${T.muteLines}` }), pInvite = btn(T.send, () => share(st.kind === 'pvt' ? st.code : null), 'main', icon('out')), pCode = h('p', { class: 'pt-hint' }), pRules = h('button', { type: 'button', class: 'pt-link', onclick: () => sheet(rulesP) }, HOUSE.title), pLooks = h('button', { type: 'button', class: 'pt-link', hidden: !host.graphics, onclick: () => { const g = host.graphics(); g.update(); sheet({ id: 'graphics', title: g.title, el: g.el, back: () => person(who) }); } }, 'Graphics'), pPaper = h('div', { class: 'pt-namecard' }, pName.el);
  const personP = { id: 'person', title: '', el: h('div', { class: 'pt-stack' }, h('div', { class: 'pt-personrow' }, pSeat, pWhat), pPaper, pSave, pBook, pCode, pMute, pNote, pInvite, pRules, pLooks),
    paint() {
      const p = st.seats.find(s => s.seat === who), y = who === st.you?.seat; if (!p) return hide(); setText(sTitle, personP.title = y ? T.you : personName(p)); pSeat.style.setProperty('--hue', (who * 47 + 200) % 360); pSeat.classList.toggle('sim', !!p.sim); setText(pSeat.firstChild, String(who));
      setText(pWhat, p.sim ? T.simPerson : `${y ? `${personName(p)}. ` : ''}${p.role ? fill(T.ridesAs, { role: roleOf(p.role) }) : T.noJob}.${p.muted && y ? ` ${RULES.voice.coachMuted}` : ''}${p.voice && !y ? ` ${VOICE.voiceOn}` : ''}`);
      show(pPaper, y); show(pSave, y); show(pBook, y); show(pRules, y); show(pLooks, y && host.graphics); show(pMute, !y && !p.sim && talk); show(pNote, !y && !p.sim && talk); show(pInvite, p.sim); show(pCode, y && st.kind === 'pvt' && st.code); if (st.code) setText(pCode, `${T.codeNow}: ${showCode(st.code)}`); const m = muted.has(who); label(pMute, m ? RULES.voice.unmute : RULES.voice.mute); attr(pMute, 'aria-pressed', String(m));
      if (y) { const got = new Set([...(book.read().stamps || []), ...st.you.stamps]); setText(pBook.firstChild, `${T.stamps}, ${fill(T.stampsN, { n: got.size })}`); keyed(pStamps, STATIONS, s => s, s => h('li', { text: stationName(s) }), (li, s) => li.classList.toggle('got', got.has(s))); } } };
  function person(seat, from) { who = seat; const p = st.seats.find(s => s.seat === seat); if (!p) return; if (seat === st.you.seat) pName.paint(st.kind === 'pvt'); personP.title = seat === st.you.seat ? T.you : personName(p); sheet(personP, from); }

  // ================================================================ the end of the trip
  const eRows = h('dl', { class: 'pt-sums' }), eBook = h('ul', { class: 'pt-book' }), done = { id: 'done', mid: true, stay: true, title: '', el: h('div', { class: 'pt-boarding' }, h('div', { class: 'pt-ticket pt-punched' }, h('div', { class: 'pt-stub' }, h('p', { class: 'pt-print' }, h('span', { text: 'Line 508' }), h('span', { text: T.simTrain })), h('b', { class: 'pt-route' }), h('p', { class: 'pt-when', text: T.doneSub }), eBook), h('div', { class: 'pt-perf', 'aria-hidden': true }), h('div', { class: 'pt-counter' }, eRows), h('i', { class: 'pt-punch', 'aria-hidden': true })), h('div', { class: 'pt-acts' }, btn(T.pass_, () => host.souvenir?.(), 'main'), h('div', { class: 'pt-two' }, btn(T.stay, () => { want ||= { kind: st.kind === 'pvt' ? 'pvt' : 'pub', code: st.code, from: 'home' }; boarding('wait'); S.next(); }), btn(T.leave, leave)))) };
  function ended() {
    clearTimeout(stampTimer); stampEl.hidden = true;
    const s = st.summary, tr = scheduleOf(st.dep), a = stationName(tr.stops[0].id), z = stationName(tr.stops.at(-1).id); done.title = fill(T.doneTitle, { station: z }); setText(done.el.querySelector('.pt-route'), fill(T.to, { a, b: z })); const got = new Set(s?.stamps || st.you?.stamps || []);
    eBook.replaceChildren(...STATIONS.map(i => h('li', { class: got.has(i) ? 'got' : null, text: stationName(i) }))); const row = (k, v) => [h('dt', { text: k }), h('dd', { text: String(v) })];
    eRows.replaceChildren(...(s ? [row(T.doneStamps, got.size), row(T.doneMoney, s.chillar), row(T.doneShifts, s.shifts), row(T.doneFood, s.tasted?.length || 0), s.best && row(T.doneBest, fill(T.best, { m: Math.abs(s.best.m).toFixed(1), station: stationName(s.best.station) })), s.bluffs ? row(T.doneTickets, s.bluffs) : null] : [row(T.doneStamps, got.size), row(T.doneMoney, st.you?.wallet ?? 0)]).filter(Boolean).flat()); sheet(done); speak(done.title, 5);
  }

  // ================================================================ what happens in the coach
  const word = { shift: m => {
    const role = roleOf(m.role);
    if (m.ev === 'up') { earned = 0; setView(DUTY[m.role]); if (panel?.id === 'chart') hide(false); note(fill(T.upNow, { role, time: clockText(m.ends) }), true, 4); }
    else if (m.ev === 'renewed') note(WELCOME.shift.renewed, true, 4);
    else if (m.ev === 'queued') { const w = waitFor(m.role); note(w ? fill(WELCOME.shift.next, { role, time: mmss(w) }) : fill(WELCOME.shift.queued, { role }), true, 4); }
    else { if (view === DUTY[m.role]) setView('seat'); note(m.ev === 'over' ? `${fill(WELCOME.shift.over, { role })}${earned > 0 ? ` ${fill(T.earned, { n: earned })}` : ''}` : WELCOME.shift[m.ev], true, 4); } } };
  S.on('shift', word.shift);
  S.on('wallet', m => { if (st.you?.role && m.d > 0 && m.why !== 'stamp') earned += m.d; gain(m.d - (m.why === 'ticketless' ? tl?.owed || 0 : 0)); });
  function gain(d) { if (!d) return; setText(delta, d > 0 ? fill(T.plus, { n: d }) : `−${-d}`); delta.getAnimations?.().forEach(a => a.cancel()); delta.animate(still.matches ? [{ opacity: 1 }, { opacity: 1, offset: .8 }, { opacity: 0 }] : [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none', offset: .15 }, { opacity: 1, transform: 'none', offset: .8 }, { opacity: 0, transform: 'translateY(-4px)' }], { duration: 1500, easing: 'cubic-bezier(.23,1,.32,1)' }); }
  S.on('welcome', () => { muted.clear(); for (const s of st.you?.mutes || []) muted.add(s); for (const s of st.you?.stamps || []) book.add('stamps', s); if (st.status === 'ended') return; if (panel?.mid || direct) { direct = false; quiet_(); flying = performance.now(); hud.classList.add('fly'); show(wayB, false); setText(way.children[1], ''); setView(DUTY[st.you?.role] || 'seat'); hide(false); hud.hidden = false; speak(T.way, 5); if (!host.arriving?.()) land(); } });
  // the view is inside: now the controls and the welcome come
  function land() { flying = 0; hud.classList.remove('fly'); boardedAt = performance.now(); asked = false; askedAt = 0; spokeAt = -1e4; const k = host.train?.()?.kmh || 0, at = boardedAt; setTimeout(() => { if (riding() && boardedAt === at && view === 'seat' && !tl?.busy) note(matchMedia('(pointer:coarse)').matches ? T.walk : T.walkKeys); }, 4500); if (byWhom || pal) speak(dareText(), 5); /* the dare stands above: no welcome beside it */ else if (st.status === 'aboard') note(st.phase?.p === 'boarding' ? WELCOME.platform.hands : k > 5 ? fill(WELCOME.late, { kmh: Math.round(k) }) : WELCOME.lateStanding, true, 4); if (owedLink) { owedLink = false; openLink(); } else if (!panel) dChart.focus({ preventScroll: true }); queue(); }
  S.on('full', () => { if (st.kind === 'pub') host.toast?.(WELCOME.errors.full); });
  S.on('log', m => { if (told && told.key === `${m.src} ${m.id}` && performance.now() - told.at < 2500) return; /* the call card has just said it to this rider */ if (m.v?.name && muted.has(m.v.seat)) return; note(textOf(m.src, m.id, m.v), false, 1, m.src === 'LOG'); });
  S.on('said', m => { if (muted.has(m.seat) || m.sim && tl?.playing) return; /* no small talk over the hiccups */ if ((m.line === 'dare' || m.line === 'dare-chain') && m.src === 'SAY' && st.kind === 'pvt' && m.seat !== st.you?.seat) { byWhom = m.seat; dareGame = m.line === 'dare' ? 'tl' : 'cp'; dareAt = performance.now(); queue(); if (!flying) speak(dareText(), 5); return; } const p = st.seats.find(s => s.seat === m.seat), who = m.pa ? roleOf('announcer') : m.seat === st.you?.seat ? T.you : m.sim ? find(BOTS, m.bot)?.name || RULES.simulated : personName(p); note(`${who}: ${textOf(m.src, m.line, {})}`, false, 2); const e = tagEls.get(m.seat); if (e && !m.pa) { setText(e.lastChild, textOf(m.src, m.line, {})); e.classList.add('says'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('says'), 5000); } });
  S.on('fx', m => { if (m.kind === 'chart') note(WELCOME.platform.chart, true, 4); });
  let told = null; S.on('result', m => { if (m.call && m.line) told = { key: `${m.line.src} ${m.line.id}`, at: performance.now() }; if (!m.order) return; if (m.item) book.add('foods', m.item); for (const p of m.treat ? st.seats : [st.you]) stage?.act?.(/chai|doodh|shake/.test(m.item) ? 'chai' : 'plate', p.seat); /* it is in your own hand, whoever brought it; a treat is in everybody's */ note(fill(T.inHand, { item: itemOf(m.item).name, line: m.line ? textOf(m.line.src, m.line.id, m.v) : '' }).trim(), true, 4); });
  S.on('err', m => { const text = tl?.error(m.code) || ERR[m.code]; if (text) { note(text, true, 5); if (panel && panel.id !== 'board') host.toast?.(text); } });
  // a job rests while its holder plays Ticketless, and the cap is gone: said once a game
  let restSaid = ''; for (const k of ['tl', 'cp']) S.on(k, () => { const r = st.you?.role, g = st[k]; if (!g || g.ph !== 'play' && g.ph !== 'ride' || !r || restSaid === k + g.id) return; restSaid = k + g.id; setTimeout(() => note(fill(T.jobRests, { role: roleOf(r) }), true, 6), 60); });
  S.on('stamp', m => { book.add('stamps', m.station); const s = find(STAMPS, m.station), n = new Set([...(book.read().stamps || []), ...st.you.stamps]).size, text = textOf('LOG', 'stamp', { station: m.station, n });
    if (tl?.playing) return note(`${text} ${fill(T.payStamp, { n: m.pay })}`, true); // the large card would lie over the game: one line, the rest is in the book
    stampEl.replaceChildren(h('div', { class: 'pt-seal' }, h('b', { text: stationName(m.station) }), h('span', { text: clockText(S.now()) })), h('div', {}, h('b', { text }), h('p', { text: s?.fact || '' }), h('p', { class: 'pt-pay', text: fill(T.payStamp, { n: m.pay }) }))); stampEl.hidden = false; stampEl.classList.remove('in'); requestAnimationFrame(() => requestAnimationFrame(() => stampEl.classList.add('in'))); clearTimeout(stampTimer); stampTimer = setTimeout(() => { stampEl.classList.remove('in'); stampTimer = setTimeout(() => { stampEl.hidden = true; }, 200); }, 9000); speak(text, 4); });
  S.on('call', () => floor());
  S.on('status', s => { if (!opened) return; if (s === 'moved' || s === 'version' || s === 'off') { hud.hidden = true; boarding(s); } else if (s === 'reconnecting') { if (panel && !panel.mid) hide(false); note(WELCOME.errors.reconnecting, true, 5); } });
  S.on('end', () => ended());

  // ================================================================ painting
  let due = 0, last = 0, warned = 0, logAt = 0, solid = []; const out = { x: 0, y: 0, visible: false }, tagEls = new Map();
  // the nearest name stands where it belongs, one that would lie over it moves up; none behind the banner of a game or the line of the log, none cut off at the edge
  const names = []; function placeNames() { names.sort((a, b) => a._d - b._d); const W = hud.clientWidth; names.forEach((e, i) => { const w = e._w || 50, gap = tl?.playing ? 36 : 25; /* in a round a name is there to be tapped: room for a thumb */ let x = w * 2 < W - 8 ? Math.max(w + 4, Math.min(W - w - 4, e._x)) : e._x, y = e._y; for (let k = 0; k < i; k++) { const o = names[k]; if (Math.abs(o._x - x) < (o._w || 50) + w + 2 && y > o._y - gap - o._up && y - gap - e._up < o._y) { y = o._y - gap - o._up; k = -1; } } for (const r of solid) if (y - 24 < r.bottom + 3 && y > r.top && x + w > r.left && x - w < r.right) y = r.bottom + 27; e._x = x; e._y = y; e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; }); }
  // whom a tap means, in a round: the nearest name with what stands over it, else the nearest figure. Never what lies behind them: that would be the floor of the next coach
  const labelAt = (x, y) => {
    let best = 0, d0 = 1; const m = innerHeight / (innerWidth < innerHeight ? 1.4 : 1.06); for (const [s, e] of tagEls) { if (!e._v || s === st.you?.seat) continue; const h = 18 + e._up / 2, d = Math.max(Math.abs(x - e._x) / ((e._w || 50) + 10), Math.abs(y - (e._y - 10 - e._up / 2)) / (h + 2)); if (d < d0) { d0 = d; best = s; } } if (best) return best;
    for (const [s, e] of tagEls) { if (!e._v || s === st.you?.seat) continue; const k = m / Math.max(1.2, e._d || 4), d = Math.hypot((x - e._hx) / Math.max(24, k * .42), (y - e._hy - k * .62) / Math.max(30, k * .8)); if (d < d0) { d0 = d; best = s; } } return best;
  };
  function queue() { if (!due) due = requestAnimationFrame(() => { due = 0; paint(); }); }
  function paint() {
    if (!opened) return; const on = riding(); show(hud, on); if (on) { paintTip(); if (st.status === 'ended' && panel?.id !== 'done' && !panel?.mid) ended(); if (stage) keyed(tags, st.seats, p => `${p.seat}${p.sim ? 's' : 'p'}`, p => { const e = h('p', { class: 'pt-over' }, h('span'), h('b')); tagEls.set(p.seat, e); return e; }, (e, p) => { const y = p.seat === st.you.seat, pr = talk?.peers.get(p.seat), hush = p.muted || muted.has(p.seat) || pr?.muted, inn = tl?.nameTag(p.seat); /* in a round everybody has a name to point at */ setText(e.firstChild, inn ? inn.text : p.role ? `${roleOf(p.role)}${p.sim ? '' : `, ${short(p)}`}` : p.sim ? '' : short(p)); /* simulated passengers carry no name: touch one to read who it is */ e.classList.toggle('duty', inn ? inn.tt : !!p.role); e.classList.toggle('cap', !!inn?.tt); e.classList.toggle('face', !!inn?.face && !inn.tt); e.classList.toggle('inn', !!inn); e.classList.toggle('you', y); e.classList.toggle('hush', !!hush && !y); e.classList.toggle('voice', !y && !!p.voice); e.classList.toggle('mic', !y && !!pr?.hasMic); e.classList.toggle('talking', !!(y ? talk?.speaking : pr?.speaking && !hush)); });
      for (const [s, e] of tagEls) if (!e.isConnected) tagEls.delete(s); }
    tick();
  }
  function tick() { if (riding()) { paintBar(); paintDock(); paintVoice(); paintOffer(); const y = st.you, e = y.role && st.roles?.[y.role]?.ends, l = e - S.now(); if (e && l <= 30 && l > 25 && warned !== e) { warned = e; note(WELCOME.shift.left, true, 4); } } panel?.paint?.(); }
  S.on('change', greet); S.on('change', queue); talk?.on(queue); if (train) train.panel.close = () => hide();
  const root = h('section', { class: 'pt', 'aria-label': T.ride, hidden: true }, hud, scrim, sheetEl, live); mount?.append(root);
  const quiet = () => /[?&](live|shot|calm)\b/.test(location.search);
  const api = {
    root, ready, get aboard() { return riding(); }, on(t, f) { (L.get(t) || L.set(t, new Set()).get(t)).add(f); return () => L.get(t).delete(f); },
    note: text => note(text, true, 6), // the answer to something just pressed: before any welcome
    unlink(url) { if (linkNow?.url !== url) return; owedLink = false; if (panel === linkP) linkP.back ? linkP.back() : hide(); },
    link(o) { linkNow = o; setText(kSays, T.linkDo); setText(kText, o.text || ''); setText(kLink, o.url); if (kUrl) URL.revokeObjectURL(kUrl); kUrl = o.file ? URL.createObjectURL(o.file) : ''; show(kPic, kUrl); show(kSave, kUrl); if (kUrl) { kPic.src = kSave.href = kUrl; } if (flying || st.status === 'connecting') owedLink = true; else openLink(); if (o.auto) copyLink(); },
    back() { if (!panel) return false; dismiss(); return true; }, // Back and Escape while riding, see hold() in ui.js
    open(code) { if (quiet()) return; const from = document.activeElement; opened = true; root.hidden = false; emit('open'); ready.then(() => { if (!opened) return; if (riding()) return paint(); const l = readLink(code, S.now()); party = l.code; planned = l.dep > S.tripOf() ? l.dep : 0; const friends = code === 'friends'; if (friends) party = newCode(); if (code === 'in') { want = { kind: 'solo', from: 'home' }; opener = from; return join(true); } first = planned ? 'later' : friends ? 'start' : code && !/^dep=/.test(code) ? party ? 'link' : 'code' : 'home'; boarding(first); opener = from; if (code && !party && !/^dep=/.test(code)) { setText(codeHint, T.codeBad); codeHint.classList.add('bad'); } }); },
    close() { if (!opened) return; const was = riding(); if (st.status !== 'idle') S.leave(); hide(); opened = false; flying = 0; hud.hidden = true; stampEl.hidden = true; muted.clear(); view = 'seat'; setTimeout(() => { if (!opened) root.hidden = true; }, 170); if (was) host.view?.('outside'); emit('close'); },
    show(id, from) { const p = { chart, menu, say: sayP, log: logP, voice: id === 'voice' && riding() ? voicePanel() : null, train: train?.panel }[id]; if (!riding()) return; if (id === 'you') person(st.you.seat, from); else if (p) sheet(p, from); }, person,
    update() {
      if (!opened) return; const t = performance.now(); if (flying && riding()) { if (!host.arriving?.()) land(); else if (t - flying > 3500) { host.cut?.(); if (!host.arriving?.() || t - flying > 6000 /* Mute, Leave and the rest are never kept from anybody for longer */) land(); else { setText(way.children[1], T.waySlow); show(wayB, true); /* nobody is kept: the way out comes with the bad news */ } } } if (t - last > 250) { last = t; tick(); }
      if (stage && !hud.hidden) { if (t - logAt > 200) { logAt = t; solid = [...(tl?.banners || [tl?.banner]), line].filter(q => q && !q.hidden && (q !== line || q.classList.contains('on'))).map(q => q.getBoundingClientRect()); for (const e of tagEls.values()) e._w = e.offsetWidth / 2; } names.length = 0; for (const [seat, e] of tagEls) { stage.tag(seat, out); const v = !!out.visible; if (e._v !== v) { e._v = v; e.classList.toggle('on', v); } if (v) { e._d = out.d || 0; e._x = e._hx = out.x; e._y = e._hy = out.y; e._up = tl?.above(seat) || 0; names.push(e); } } placeNames(); }
    },
  };
  return api;
}
