// What the Worker, the coach host and the train dispatcher share, as plain functions: nothing here knows about Cloudflare,
// so `node server/unit.mjs` can test all of it. No game rules live here: those are the engine's (server/engine.js).
// The train's times come from the same modules the page uses, so the server and every browser agree.
import { makeTimetable, HALF, TURN } from '../src/core/timetable.js';
import { ROUTE } from '../src/party/route.js';
import { Z_MIN, Z_MAX, SEAT_MAX } from '../src/party/coaches.js';

export const PUB_CAP = 6, PVT_CAP = 8;         // seats in a public coach, in a private party
export const COACHES_MAX = 40;                 // public coaches of one train: c1..c40
export const TRAIN_CAP = 300;                  // people aboard one train, all coaches together
export const OPEN_BEFORE = 1800;               // s before the departure from which a coach can be joined (boarding starts about 19 min before)
export const CLOSE_AFTER = 240;                // s after the arrival at which the Worker stops letting people in (the engine closes its room at the same moment)
export const HARD_STOP = 4 * 3600;             // s after the departure at which whatever is left of a coach or a train is deleted
export const FAR = 120;                        // s without a wake-up ahead that count as a long sleep: the state is written before it
export const END_LINGER = 300;                 // s after the engine's `end` at which the coach is deleted at the latest (the engine's own `closed` comes first)
export const HELLO = 15;                       // s a socket may stay without `hello`
export const MSG_MAX = 16384, KILL_MAX = 65536; // bytes: a message that is refused, a message that closes the socket
export const STRIKES = 5;                      // messages no honest client sends, before the socket is closed
export const BUCKET = [150, 50], DROPS = [300, 5]; // per socket: [burst, per second] of messages let through; of messages dropped before it is closed
export const MOVES = [8, 5], EMOTES = [3, 1];  // per socket: [burst, per second] of `mv` and `em` passed on; more are dropped
export const FLOOR_X = 2.4, FLOOR_Z = [Z_MIN, Z_MAX]; // m: where a rider can be, across and along all eight coaches of the walkable train (0 is the middle of the Adda)
export const SAVE = 50;                        // s at least between two writes of a coach's state to storage
export const SOCKETS_SPARE = 4;                // sockets a coach takes beyond its seats (a second tab on its way in, a socket yet to say hello)
export const ADDR_UPGRADES = [120, 2];         // per address and Worker isolate: [burst, per second] of coach sockets and seat requests
export const ADDR_BOARDS = [40, 600];          // per address and train: boardings, in how many seconds
export const ADDR_ABOARD = 16;                 // people at the same time from one address on one train (a family, an office, a phone network's shared address)
export const PICK_HOLD = 10;                   // s the dispatcher counts a seat it has just pointed somebody to
export const ICE_TTL = 3600, ICE_EVERY = 60;   // s a TURN credential lives; s at least between two for one rider
export const STUN = [{ urls: ['stun:stun.cloudflare.com:3478'] }];
export const TURN_API = 'https://rtc.live.cloudflare.com/v1/turn/keys/';
export { HALF, TURN };

// --- time ---------------------------------------------------------------------------------------------------------
const table = makeTimetable(ROUTE.stations), trips = new Map();
// The trip that leaves at `dep` (seconds since 1970), or null when no train leaves then.
export function tripOf(dep) {
  if (!Number.isSafeInteger(dep) || dep <= 0) return null;
  if (trips.has(dep)) return trips.get(dep);
  const q = table.at(dep); if (q.dep !== dep) return null;
  const order = [...ROUTE.stations].sort((a, b) => q.dir * (a.s - b.s));
  const trip = { dep, arr: Math.round(q.arr * 1000) / 1000, dir: q.dir, from: order[0].id, to: order[order.length - 1].id };
  if (trips.size > 64) trips.clear(); trips.set(dep, trip); return trip;
}
// The departure of the trip that is running, or was the last to run, at `sec`
export function tripAt(sec) { const q = table.at(sec); return q.waiting ? q.dep - HALF : q.dep; }
// 'early' | 'open' | 'gone': may a coach of this trip be joined at `sec`
export const windowOf = (trip, sec) => sec < trip.dep - OPEN_BEFORE ? 'early' : sec >= trip.arr + CLOSE_AFTER ? 'gone' : 'open';
// The next `n` trains that are not over yet, the one on the line first
export function nextTrips(sec, n = 3) { const out = []; for (let dep = tripAt(sec); out.length < n; dep += HALF) { const t = tripOf(dep); if (windowOf(t, sec) !== 'gone') out.push(t); } return out; }

// --- who and where ------------------------------------------------------------------------------------------------
export const KEY = /^[A-Za-z0-9_-]{22,128}$/; // the rider's key: 16 random bytes or more, as hex or base64url
const hex = (buf, n) => { const h = new Uint8Array(buf); let s = ''; for (let i = 0; i < n; i++) s += h[i].toString(16).padStart(2, '0'); return s; };
const sha = text => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
// The rider inside a coach: the first 16 hex digits of SHA-256 over the key's text. Neither the key nor this ever leaves the server.
export const pidOf = async key => hex(await sha(key), 8);
// /api/coach/<departure>/<c + number | p + 32 hex>. A private party is named by a hash of its code, made in the browser.
export function parseCoach(pathname) {
  const m = /^\/api\/coach\/(\d{9,11})\/(c([1-9]\d{0,2})|p[0-9a-f]{32})$/.exec(pathname); if (!m) return null;
  if (m[3] && +m[3] > COACHES_MAX) return null;
  return { dep: +m[1], coach: m[2], kind: m[3] ? 'pub' : 'pvt', n: m[3] ? +m[3] : 0, cap: m[3] ? PUB_CAP : PVT_CAP };
}
// What the dispatcher calls a coach. A public one by its name; a private one by a mark from which the party cannot be joined.
export const markOf = async at => at.kind === 'pub' ? at.coach : 'p' + hex(await sha('line508-mark:' + at.coach), 5);
// An address as it is counted: an IPv4 address whole, of an IPv6 address the first 64 bits (one line, one phone).
export function addrKey(ip) {
  if (typeof ip !== 'string' || !ip || ip.length > 64) return 'none';
  if (!ip.includes(':')) return ip;
  const [head, tail = ''] = ip.toLowerCase().split('::'), a = head.split(':').filter(Boolean), b = tail.split(':').filter(Boolean);
  const full = [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return full.slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}
// The address is never stored and never logged. Where it must be counted, this mark stands for it: it differs from train to train.
export const addrMark = async (ip, dep) => hex(await sha(`line508-addr:${dep}:${addrKey(ip)}`), 6);

// --- the dispatcher's pick ----------------------------------------------------------------------------------------
// coaches: [{ n, humans, seats }] of public coaches, seats = seats taken. The coach for a newcomer: the one with the most
// people that still has a free seat, so that people meet; the lowest number wins a tie; with nobody anywhere, the lowest number with a free seat. 0: none.
export function pickCoach(coaches, cap = PUB_CAP, max = COACHES_MAX) {
  let best = 0, most = 0; const known = new Map();
  for (const c of coaches) { known.set(c.n, c); if (c.n >= 1 && c.n <= max && c.seats < cap && c.humans < cap && (c.humans > most || (c.humans === most && most > 0 && c.n < best))) { best = c.n; most = c.humans; } }
  if (best) return best;
  for (let n = 1; n <= max; n++) { const c = known.get(n); if (!c || (c.seats < cap && c.humans < cap)) return n; }
  return 0;
}

// --- limits -------------------------------------------------------------------------------------------------------
// A token bucket. b: { n, at } (filled on first use), now in ms. True when one more may pass.
export function take(b, now, [size, perSec]) {
  if (b.at === undefined) { b.n = size; b.at = now; }
  b.n = Math.min(size, b.n + Math.max(0, now - b.at) / 1000 * perSec); b.at = now;
  if (b.n < 1) return false; b.n -= 1; return true;
}
export const shortMark = m => m ? String(m).slice(0, 4) : null; // enough to count with, too little to find anybody by
export const bytes = s => { let n = s.length; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c > 0x7f) n += c > 0x7ff ? 2 : 1; } return n; }; // UTF-8 size

// --- riders on the floor ------------------------------------------------------------------------------------------
// Passed from rider to rider by the host; the engine never hears of them. Only what is checked here goes on to the others.
const WAYS = new Set(['walk', 'stand', 'sit', 'run']), GESTURES = new Set(['wave', 'yes', 'no', 'jump', 'dance', 'clap', 'cheers', 'sit']);
const cm = v => Math.round(v * 100) / 100, within = (v, lo, hi) => cm(Math.max(lo, Math.min(hi, v)));
// The place in an `mv`, made safe, or null when the message is no use
export function moveOf(m) {
  if (![m?.x, m?.z, m?.r].every(Number.isFinite) || !WAYS.has(m.a) || !Number.isInteger(m.s) || m.s < -1 || m.s > SEAT_MAX) return null;
  return { x: within(m.x, -FLOOR_X, FLOOR_X), z: within(m.z, ...FLOOR_Z), r: cm(Math.atan2(Math.sin(m.r), Math.cos(m.r))), a: m.a, s: m.s };
}
export const gestureOf = m => GESTURES.has(m?.k) ? m.k : null;

// --- switches -----------------------------------------------------------------------------------------------------
// The owner's switches (plain vars in wrangler.jsonc) as the page hears them. Voice among strangers needs relays: no TURN keys, no public voice.
export function flagsOf(env) {
  const party = env?.PARTY === 'on', voice = party && env?.VOICE === 'on', turn = !!(env?.TURN_KEY_ID && env?.TURN_KEY_TOKEN);
  return { party, voice, publicVoice: voice && env?.PUBLIC_VOICE === 'on' && turn, turn };
}
// Test hooks exist only where the variable TEST_HOOKS is "1" AND the address is this computer.
// The repo sets the variable nowhere: `node server/test.mjs` passes it to `wrangler dev` on the command line.
export function hooksOn(env, url) { return env?.TEST_HOOKS === '1' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname); }
// skew: ms added to the clock of a coach and its train; save, linger, hello: seconds instead of SAVE, END_LINGER, HELLO;
// cap: people instead of TRAIN_CAP; boards: boardings per address instead of ADDR_BOARDS[0]; addr: an address to count this socket under
export function testOpts(q) {
  const o = {}, num = (k, lo, hi) => { const v = Number(q.get(k)); if (q.has(k) && q.get(k) !== '' && Number.isFinite(v) && v >= lo && v <= hi) o[k] = v; };
  num('skew', -4e12, 4e12); num('save', 0, 3600); num('linger', 0, 3600); num('hello', 0, 600); num('cap', 0, 1e4); num('boards', 0, 1e4);
  if (/^[a-z0-9.:]{1,40}$/.test(q.get('addr') || '')) o.addr = q.get('addr');
  return o;
}
