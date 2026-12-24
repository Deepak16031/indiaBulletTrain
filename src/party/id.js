// Who you are on the party train: a random key that never leaves this browser except to the room server, and the name you picked.
// No account, no cookie, nothing on a server. Clearing the site's data makes you a new rider.
const KEY = 'line508.rider', CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 symbols: no 0, O, 1 or I
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const rand = n => crypto.getRandomValues(new Uint8Array(n));
let mem = null; // private windows may refuse storage: then the rider lasts as long as the page
function load() { if (mem) return mem; try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && typeof o.key === 'string' && /^[0-9a-f]{32}$/.test(o.key)) return mem = o; } catch { } return mem = { key: hex(rand(16)), since: Math.floor(Date.now() / 1000) }; /* kept in memory only: written down when the rider joins and something is set */ }
function save(o) { mem = o; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { } return o; }
export const rider = {
  get key() { return load().key; },
  get name() { const o = load(); return o.name || null; }, // { title, tag } in public coaches, plus { text } for private parties
  set name(n) { save({ ...load(), name: n }); },
  get agreed() { return load().agreed || 0; }, set agreed(v) { save({ ...load(), agreed: v }); }, // the version of the join notice this rider accepted
  get(k) { return load()[k]; }, set(k, v) { save({ ...load(), [k]: v }); },
};
// ---- party codes: made here, shown as XXXX-XXXX, kept in the address after the #. The server only ever sees a hash of it.
export const newCode = () => [...rand(8)].map(x => CODE[x & 31]).join('');
export const tidyCode = t => { const c = String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 8 && [...c].every(x => CODE.includes(x)) ? c : null; };
export const showCode = c => `${c.slice(0, 4)}-${c.slice(4)}`;
export const roomOf = async code => 'p' + hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('line508-party:' + code))).slice(0, 32);
// ---- the book you keep: station stamps, foods tasted, shifts worked. Only on this device.
const BOOK = 'line508.book';
export const book = { read() { try { return JSON.parse(localStorage.getItem(BOOK) || '{}') || {}; } catch { return {}; } }, add(kind, id) { const b = book.read(), a = b[kind] ||= []; if (!a.includes(id)) { a.push(id); try { localStorage.setItem(BOOK, JSON.stringify(b)); } catch { } return true; } return false; } };
