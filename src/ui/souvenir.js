// A picture to take home: the view on the screen as a boarding pass or a postcard, made in the browser. Nothing is sent anywhere, and the name a
// visitor types lives in one variable until the window closes. The world stands still while this is open.
//   openSouvenir(ctx, { place, ride, link }) -> promise, resolved when the window has closed
import { h, icon, setText, num, clamp, cap, MON, monthYear } from './dom.js';
import { NAMES } from './names.js';
import { curveDrop } from '../core/patch.js';
const { max, min, round, floor, ceil, sqrt, tan, atan, PI } = Math;
const SEA = '#06131d', SEA2 = '#0f2636', BOARD = '#ffc91f', INK = '#0b0a06', PAPER = '#f1eee6', WARM = '#f3ebdc', INK2 = '#c5d0d7';
const SIZES = { feed: [1080, 1350, 'Feed', '4:5'], story: [1080, 1920, 'Story', '9:16'], wide: [1920, 1080, 'Wide', '16:9'] };
const KINDS = { pass: 'Boarding pass', card: 'Postcard' };
// Where the view goes in each picture: x, y, width, height, how much of its foot the paper covers, and how much more when the pass carries a name
const VIEW = { pass: { feed: [0, 0, 1080, 830, 150, 104], story: [0, 0, 1080, 1310, 152, 104], wide: [0, 0, 1920, 740, 100, 96] }, card: { feed: [40, 40, 1000, 930, 60, 0], story: [40, 40, 1000, 1350, 70, 0], wide: [40, 40, 1840, 800, 60, 0] } };
const SEAT = { chase: 'Outside', cab: 'Driver’s seat', window: 'Window seat', nose: 'On the nose', track: 'Trackside', drone: 'With the drone' };
const SIMULATED = 'A simulated ride. No trains run on this line yet.', FINISHED = 'The line is shown finished. No trains run on it yet.', AS_BUILT = 'No trains run on this line yet.', CREDIT = ['Imagery: EOxCloudless by EOX, modified Copernicus Sentinel data 2016, CC BY 4.0', 'Map data © OpenStreetMap contributors'];

// ---- words and figures
const slugs = Object.values(NAMES), station = v => { const q = String(v?.id ?? v?.name ?? v ?? '').toLowerCase(), k = NAMES[q] || slugs.find(n => n.slug === q || n.en.toLowerCase() === q); return k || (v ? { en: String(v.name ?? v), hi: '', slug: null } : null); };
const india = t => { const d = new Date(t + 5.5 * 3600e3), H = d.getUTCHours(), p = n => String(n).padStart(2, '0'); return { date: `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`, time: `${H % 12 || 12}:${p(d.getUTCMinutes())} ${H < 12 ? 'am' : 'pm'}`, code: `${p(d.getUTCFullYear() % 100)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` }; };
// The stations' lines follow the design themes in progress.json; places with figures take them from there when the page runs
const LINES = {
  mumbai: 'Under Bandra Kurla Complex, where the line begins.', thane: 'A station designed after the waves of the Ulhas river.', virar: 'A station on a hill, designed after the mountain wind.', boisar: 'A station designed after the nets of Konkani fishermen.',
  vapi: 'A station designed around one idea: speed.', bilimora: 'Mango country, and a station designed after its orchards.', surat: 'The diamond city, and a station cut in facets.', bharuch: 'A station designed after woven cotton.',
  vadodara: 'A station designed after the banyan tree.', anand: 'Milk country, and a station designed after drops of milk.', ahmedabad: 'A station designed after kites and the stone lattice of Sidi Saiyyed.', sabarmati: 'The last stop, designed after Gandhi’s spinning wheel.',
  line: '508 km from Mumbai to Sabarmati,\nwith twelve stations.',
};
// "Casting yard: 40 m girders in rows" is a title and its caption
const split = n => { const m = /^(.+?)(?:: |, )(.+)$/.exec(n || ''); return m ? [m[1], m[2]] : [n]; };
function caption(p, id, data, on) { // on: ' in December 2026' when the picture shows another date, since these states are today's
  if (LINES[id]) return LINES[id]; if (!p) return ''; const E = data?.engineering || {}, len = p.len ? `${num(p.len)} m` : '';
  if (p.kind === 'river') { const top = (p.facts || []).some(f => /^Longest river bridge/.test(f)); return p.done ? `${len} across the ${p.river}, complete${on}.` : /design phase/.test(p.status) ? `${len} will cross the ${p.river}. Still being designed${on}.` : `${len} across the ${p.river}${top ? ', the longest river bridge on the line' : ''}. Still being built${on}.`; }
  if (id === 'undersea-tunnel') return E.tunnel?.length && E.tunnel?.undersea ? `${num(E.tunnel.length.value)} km of tunnel, ${num(E.tunnel.undersea.value, 1)} of them under Thane Creek.` : 'A tunnel that runs under Thane Creek.';
  if (p.kind === 'tunnel') return p.done ? `${len} through the hill, dug from end to end${on}.` : `${len} through the hill, still being dug${on}.`;
  if (p.kind === 'steel') return `${len} of steel.${p.sub ? ` ${cap(p.sub)}.` : ''}`;
  if (id === 'first-pier') return `The first full-height pier on the line. ${p.status}.`; if (id === 'first-girder') return `The first girder on the line. ${p.status}.`;
  const rest = split(p.name)[1] || p.sub; return rest ? `${cap(rest)}.` : '';
}
export function describe(ctx, { place, ride, link }) {
  const D = ctx.director, line = ctx.line, P = ctx.mods?.ui?.places, when = india(Date.now()), last = NAMES.sabarmati, own = place?.id && P?.by.get(place.id), whole = place?.id === 'line';
  // an open view near the line has a kilometre of its own; the line from space has none
  const near = !ride && !place && D.off < 20000 && D.cur.d < 90000 ? D.s / 1000 : null, km = ride?.km ?? (whole ? null : place?.km) ?? near, s = km === null ? null : km * 1000, called = place && (own?.kind === 'view' ? split(place.name)[0] : place.name);
  const st = own?.kind === 'station' ? NAMES[own.sid] : place && slugs.find(n => n.slug === place.id), from = station(ride?.from) || NAMES.bkc, to = station(ride?.to) || (!ride && st && st !== NAMES.bkc ? st : last), where = s === null ? 'The whole line' : called || P?.where(s) || `Km ${num(km, 1)}`;
  const kmh = ride && Number.isFinite(ride.kmh) ? round(ride.kmh) : null, kmText = km === null ? null : num(km, 1), now = ctx.build?.sched?.now ?? 2026.98, date = ctx.build?.progress ? ctx.clock.date : now /* a finished world has no other date */, off = date - now;
  const words = place && !whole ? caption(own, place.id, ctx.data, Math.abs(off) < .02 ? '' : ` in ${monthYear(now)}`) : ride ? (t => kmh ? `${kmh} km/h${t.replace(/^,? ?(?=from|seen)/, t.startsWith('seen') ? ', ' : ' ')}.` : `The view ${t.replace('seen ', '')}.`)({ cab: 'from the driver’s seat', window: 'from a window seat', nose: 'from the nose of the train', drone: 'seen from the drone', track: 'seen from beside the track' }[ride.view] || 'seen from outside') : s === null ? LINES.line : ctx.build?.progress ? (t => t ? `${t}.` : '')(P?.describe(s, date) || '') : `${num(km, 0)} km from Mumbai.`;
  const url = link || `${location.origin}${location.pathname}#${ride ? ride.view === 'cab' ? 'cab' : 'today' : place?.id || 'line'}`; let address = location.host; try { const u = new URL(url, location.href); address = u.host + u.pathname.replace(/index\.html$|s\/[^/]+\/$/, '').replace(/\/$/, ''); } catch { }
  return { ctx, ride, place, st, from, to, where, s, km, kmText, kmh, words, when, url, address, date, built: !!ctx.build?.progress /* the picture shows the line as it stands, not finished */, seat: ride ? SEAT[ride.view] || SEAT.chase : null,
    // a date other than today shows a model, and the picture has to say so by itself
    note: Math.abs(off) < .02 ? null : off > 0 ? `${monthYear(date)}, illustrative` : `${monthYear(date)}, modelled from reports`, number: `${when.code}-${String(km === null ? 5080 : round(km * 10)).padStart(4, '0')}`,
    title: s === null ? 'Mumbai to Ahmedabad' : called || where, file: `line-508-${(place?.id || (ride ? ride.view || 'ride' : 'line')).replace(/[^a-z0-9-]+/gi, '-')}` };
}

// ---- type on a canvas. The page's Devanagari and Gujarati files hold only the letters of the station names, so any other word is set whole in the device's own font
const LAT = '"Anek Latin"', SYS = '"Kohinoor Devanagari","Kohinoor Gujarati","Gujarati Sangam MN","Noto Sans Devanagari","Noto Sans Gujarati","Nirmala UI","Helvetica Neue",Arial,sans-serif';
const HAVE = /^[\s\u200c\u200dँंअआइईऊकचटठडणतदनपबभमयरलवसहािीुूेॉो्ંઅઆકચડણતદનપબભમયરલવસાિીુૂો્]*$/, face = s => `${LAT},${HAVE.test(s) ? '"Anek Devanagari","Anek Gujarati",' : ''}${SYS}`, STRETCH = ['', 'semi-condensed ', 'condensed '];
const pieces = s => typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(s)].map(q => q.segment) : Array.from(s);
const font = (x, s, size, weight, st = 0) => { x.font = `${weight} ${STRETCH[st]}${size}px ${face(s)}`; };
// one line that always fits: first at full size, then narrower letters, then smaller ones, and at the very end an ellipsis
function put(x, s, px, py, size, o = {}) {
  const w = o.w || 500, least = o.min || size * .6, wide = o.max || 1e9; let z = size, st = 0; font(x, s, z, w, st); const width = () => x.measureText(s).width;
  while (width() > wide && (st < 2 || z > least)) { if (st < 2) st++; else z = max(least, z - 1); font(x, s, z, w, st); }
  if (width() > wide) { const g = pieces(s); while (g.length > 1 && width() > wide) { g.pop(); s = g.join('').trimEnd() + '…'; } }
  x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.direction = 'ltr'; x.fillStyle = o.c || INK; const W = width(), left = o.a === 'right' ? px - W : o.a === 'center' ? px - W / 2 : px; x.fillText(s, left, py); return W;
}
function wrap(x, s, size, weight, wide) { font(x, s, size, weight); const out = []; let l = ''; for (const w of s.split(' ')) { const q = l ? `${l} ${w}` : w; if (l && x.measureText(q).width > wide) { out.push(l); l = w; } else l = q; } if (l) out.push(l); return out; }
// lines of about the same length, at the largest size that needs no more than `most` of them
function para(x, s, px, py, size, o) { const own = s.split('\n'); s = own.join(' '); let z = size, L = wrap(x, s, z, o.w, o.max); while (L.length > o.most && z > size * .6) L = wrap(x, s, z -= 2, o.w, o.max); for (let w = o.max; L.length > 1 && w > o.max * .5; w -= 12) { const t = wrap(x, s, z, o.w, w); if (t.length > L.length) break; L = t; } if (L.length === own.length && own.every(l => (font(x, l, z, o.w), x.measureText(l).width <= o.max))) L = own; L.forEach((l, i) => put(x, l, px, py + i * z * 1.2, z, { w: o.w, c: o.c, max: o.max })); return { size: z, lines: L.length, foot: py + (L.length - 1) * z * 1.2 }; }
const box = (x, a, b, w, t, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, t, r); else x.rect(a, b, w, t); };
const loadFonts = () => document.fonts ? Promise.race([Promise.allSettled([['500 40px "Anek Latin"', 'A'], ['700 40px "Anek Latin"', 'A'], ['700 40px "Anek Devanagari"', 'अ'], ['700 40px "Anek Gujarati"', 'અ']].map(a => document.fonts.load(...a))), new Promise(r => setTimeout(r, 4000))]) : Promise.resolve();

// ---- the line between two chainages: one clean line, or, when the picture shows it as it stands, solid where the deck is and dots where it is not
function drawLine(x, info, a, b, X, Y, W, u, ink) {
  const P = info.ctx.mods?.ui?.places, at = q => a + (b - a) * clamp((q - X) / W, 0, 1), lo = min(a, b), hi = max(a, b), pos = s => X + (s - a) / (b - a) * W; x.fillStyle = ink;
  for (let q = X, i = 0; q < X + W - .5; q += u, i++) { const p = P?.parts(at(q + u / 2), info.date), deck = !p || p.g || !info.built; if (deck) x.fillRect(q, Y, u + .4, u * 1.15); else if (i % 3 === 0) x.fillRect(q, Y + u * .1, u, u); }
  for (const t of info.ctx.line.stations) if (t.s > lo - 400 && t.s < hi + 400) { const c = clamp(pos(t.s), X + u * 1.6, X + W - u * 1.6); x.fillRect(c - u * 1.6, Y - u * 2.4, u * 3.2, u * 2.5); }
  if (info.s !== null && info.s >= lo - 400 && info.s <= hi + 400) { const c = clamp(pos(info.s), X + u * 2, X + W - u * 2), r = u * 2.7; x.beginPath(); x.moveTo(c, Y - u * 3.4); x.lineTo(c - r, Y - u * 3.4 - r * 1.5); x.lineTo(c + r, Y - u * 3.4 - r * 1.5); x.fill(); }
}
const arrow = (x, a, y, w, t) => { x.lineWidth = t; x.lineCap = 'butt'; x.lineJoin = 'miter'; x.strokeStyle = INK; x.beginPath(); x.moveTo(a, y); x.lineTo(a + w - t * .7, y); x.moveTo(a + w - t * 3.2, y - t * 2.7); x.lineTo(a + w - t * .7, y); x.lineTo(a + w - t * 3.2, y + t * 2.7); x.stroke(); };
function field(x, label, value, X, Y, W, k = 1, low = 0) { put(x, label, X, Y, 22 * min(k, 1), { w: 500, max: W, c: 'rgba(11,10,6,.72)' }); put(x, value, X, Y + 44 * k + low, 42 * k, { w: 700, max: W, min: 22 * k }); }
function dateTag(x, info, X, Y) { if (!info.note) return; font(x, info.note, 28, 600); const w = x.measureText(info.note).width + 44; x.fillStyle = 'rgba(6,19,29,.88)'; box(x, X, Y, w, 56, 28); x.fill(); put(x, info.note, X + 22, Y + 38, 28, { w: 600, c: WARM }); }
// the stations, when the view is the line from space: tags like the ones on the page, left of the line or right of it, whichever is free
function tags(x, view, V, foot) {
  if (!view.marks) return; const taken = [], k = V[2] > 1200 ? 1.15 : 1, z = 23 * k, th = 34 * k, free = q => q[0] > V[0] + 8 && q[2] < V[0] + V[2] - 8 && q[1] > V[1] + 8 && q[3] < foot - 6 && !taken.some(b => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1]);
  const all = view.marks.map(m => ({ n: m[0], X: V[0] + m[1] * V[2], Y: V[1] + m[2] * V[3] })).filter(m => m.X > V[0] && m.X < V[0] + V[2] && m.Y > V[1] && m.Y < foot - 12); for (const m of all) { x.fillStyle = '#000'; x.beginPath(); x.arc(m.X, m.Y, 10 * k, 0, 7); x.fill(); x.fillStyle = BOARD; x.beginPath(); x.arc(m.X, m.Y, 6.5 * k, 0, 7); x.fill(); }
  for (const m of all) { font(x, m.n, z, 700); const w = x.measureText(m.n).width + 22 * k; for (const s of [-1, 1]) { const a = s < 0 ? m.X - 26 * k - w : m.X + 26 * k, q = [a, m.Y - th / 2, a + w, m.Y + th / 2]; if (!free(q)) continue; taken.push(q); x.fillStyle = BOARD; x.fillRect(...q.slice(0, 2), w, th); x.fillRect(s < 0 ? a + w : m.X + 10 * k, m.Y - 1.5, 16 * k, 3); put(x, m.n, a + 11 * k, m.Y + z * .33, z, { w: 700 }); break; } }
}
const native = n => [n.gu, n.hi].filter(Boolean).join('  ');

// ---- the boarding pass
function drawPass(x, W, H, size, view, info, name) {
  const wide = size === 'wide', V = VIEW.pass[size], R = 26, r = 19; x.fillStyle = SEA; x.fillRect(0, 0, W, H); x.drawImage(view, V[0], V[1], V[2], V[3]); dateTag(x, info, 40, wide ? 40 : size === 'story' ? 250 : 40);
  const main = wide ? name ? 480 : 384 : name ? 544 : 440, stub = wide ? 520 : 156, X = wide ? 50 : 40, w = W - X * 2, tall = wide ? main : main + stub, foot = size === 'story' ? 1756 : H - (wide ? 62 : 72), Y = foot - tall, cut = wide ? X + w - stub : Y + main;
  tags(x, view, V, Y);
  // paper: a corner radius, and a bite on both ends of the tear line
  const paper = () => { x.beginPath(); const T = Y, B = Y + tall, Q = X + w; x.moveTo(X + R, T); if (wide) x.arc(cut, T, r, PI, 0, true); x.lineTo(Q - R, T); x.arc(Q - R, T + R, R, -PI / 2, 0); if (!wide) x.arc(Q, cut, r, -PI / 2, PI / 2, true); x.lineTo(Q, B - R); x.arc(Q - R, B - R, R, 0, PI / 2); if (wide) x.arc(cut, B, r, 0, PI, true); x.lineTo(X + R, B); x.arc(X + R, B - R, R, PI / 2, PI); if (!wide) x.arc(X, cut, r, PI / 2, -PI / 2, true); x.lineTo(X, T + R); x.arc(X + R, T + R, R, PI, PI * 1.5); x.closePath(); };
  x.save(); x.shadowColor = 'rgba(2,8,13,.5)'; x.shadowBlur = 46; x.shadowOffsetY = 14; x.fillStyle = BOARD; paper(); x.fill(); x.restore();
  x.save(); paper(); x.clip(); x.fillStyle = INK; if (wide) x.fillRect(cut, Y, stub, tall); else x.fillRect(X, cut, w, stub); x.restore();
  x.strokeStyle = BOARD; x.lineWidth = 4; x.lineCap = 'round'; x.setLineDash([.1, 13]); x.beginPath(); wide ? (x.moveTo(cut, Y + r + 12), x.lineTo(cut, Y + tall - r - 8)) : (x.moveTo(X + r + 12, cut), x.lineTo(X + w - r - 8, cut)); x.stroke(); x.setLineDash([]); x.lineCap = 'butt';
  // the main part
  const L = X + 38, M = wide ? cut - 44 : X + w - 38, mw = M - L; put(x, 'Line 508', L, Y + 54, 34, { w: 800 }); put(x, 'Boarding pass', M, Y + 54, 28, { w: 600, a: 'right' }); x.fillStyle = INK; x.fillRect(L, Y + 72, mw, 2.5);
  const gap = wide ? 210 : 150, half = (mw - gap) / 2, y1 = Y + (wide ? 190 : 206), big = wide ? 74 : 82; let z = big, st = 0; // both names in the same size
  for (const n of [info.from.en, info.to.en]) for (;;) { font(x, n, z, 700, st); if (x.measureText(n).width <= half) break; if (st < 1) st++; else z -= 2; if (z < 40) break; }
  const nm = (n, px, a) => { put(x, native(n), px, y1 - z * .94, 34, { w: 700, a, max: half }); font(x, n.en, z, 700, st); x.fillStyle = INK; const q = x.measureText(n.en).width; x.fillText(n.en, a === 'right' ? px - q : px, y1); }; nm(info.from, L); nm(info.to, M, 'right');
  arrow(x, L + mw / 2 - 46, y1 - z * .33, 92, 7); const a = info.ctx.line.stations.find(q => NAMES[q.id] === info.from), b = info.ctx.line.stations.find(q => NAMES[q.id] === info.to); drawLine(x, info, a && b && a !== b ? a.s : 0, a && b && a !== b ? b.s : info.ctx.line.length, L, y1 + 54, mw, 5, INK);
  if (info.built) put(x, `Solid is built, dots are ${info.note ? 'not built' : 'to come'}. The exact spots are modelled`, M, y1 + 98, 19, { w: 500, a: 'right', c: 'rgba(11,10,6,.72)' });
  const F = [info.ride ? ['Seat', info.seat] : info.st && info.to === info.st ? null : ['View', info.where], ['Km', info.kmText ?? '0 to 508'], info.kmh !== null && ['Speed', `${info.kmh} km/h`], ['Date', info.when.date], ['Time in India', info.when.time]].filter(Boolean);
  { let y = y1 + (wide ? 126 : 142); if (name) { field(x, 'Name', name, L, y, mw, 1.1, 6); y += wide ? 96 : 104; } const ws = { 5: [1.42, .8, 1.25, 1.4, 1.16], 4: [1.9, .95, 1.3, 1.12] }[F.length] || F.map(() => 1), sum = ws.reduce((q, v) => q + v, 0); let q = L; F.forEach((f, i) => { const c = mw * ws[i] / sum; field(x, f[0], f[1], q, y, c - 22, wide ? .92 : .86); q += c; }); }
  // the stub says what this is
  if (wide) { const l = cut + 44, sw = stub - 82; put(x, 'Souvenir,', l, Y + 88, 64, { w: 800, c: BOARD, max: sw }); put(x, 'not a ticket', l, Y + 152, 64, { w: 800, c: BOARD, max: sw }); para(x, info.ride ? SIMULATED : info.built ? AS_BUILT : FINISHED, l, Y + 200, 25, { w: 500, c: '#fff', max: sw, most: 2 }); put(x, `No. ${info.number}`, l, Y + tall - 34, 28, { w: 600, c: BOARD, max: sw }); }
  else { put(x, 'Souvenir, not a ticket', L, cut + 74, 58, { w: 800, c: BOARD, max: mw }); const n = put(x, `No. ${info.number}`, M, cut + 122, 26, { w: 600, c: BOARD, a: 'right' }); put(x, info.ride ? SIMULATED : info.built ? AS_BUILT : FINISHED, L, cut + 122, 26, { w: 500, c: '#fff', max: mw - n - 24 }); }
  const fy = foot + (wide ? 41 : 44), cw = put(x, info.address, X + 4, fy, 27, { w: 700, c: '#fff', max: wide ? 700 : w * .42, min: 18 }); if (wide) put(x, CREDIT.join('. '), X + w - 4, fy - 1, 17, { c: '#94a5b0', a: 'right', max: w - cw - 60 }); else CREDIT.forEach((t, i) => put(x, t, X + w - 4, fy - 12 + i * 21, 16, { c: '#94a5b0', a: 'right', max: w - cw - 40, min: 13 }));
}

// ---- the postcard
function round12(x, text, cx, cy, r, mid, size, flip) { font(x, text, size, 600); x.fillStyle = SEA2; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; const g = pieces(text), ws = g.map(c => x.measureText(c).width), all = ws.reduce((a, b) => a + b, 0), k = flip ? -1 : 1; let a = mid - k * all / 2 / r; g.forEach((c, i) => { a += k * ws[i] / 2 / r; x.save(); x.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.rotate(a + k * PI / 2); x.fillText(c, 0, 0); x.restore(); a += k * ws[i] / 2 / r; }); }
function postmark(x, info, cx, cy, r) {
  x.save(); x.translate(cx, cy); x.rotate(-.13); x.strokeStyle = SEA2; x.lineWidth = 3.2; for (const q of [r, r * .67]) { x.beginPath(); x.arc(0, 0, q, 0, PI * 2); x.stroke(); }
  round12(x, 'Line 508', 0, 0, r * .775, -PI / 2, r * .2); round12(x, 'Mumbai to Ahmedabad', 0, 0, r * .9, PI / 2, r * .165, true);
  put(x, info.when.date, 0, -r * .13, r * .235, { w: 700, a: 'center', c: SEA2, max: r * 1.2 }); put(x, info.when.time, 0, r * .12, r * .2, { w: 500, a: 'center', c: SEA2 }); put(x, info.kmText === null ? '508 km' : `Km ${info.kmText}`, 0, r * .37, r * .2, { w: 700, a: 'center', c: SEA2 });
  x.lineWidth = 3.2; for (let i = 0; i < 5; i++) { x.beginPath(); for (let q = 0; q <= 40; q++) { const X = -r * 1.04 - q * r * .021, Y = (i - 2) * r * .23 + Math.sin(q * .42) * r * .045; q ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke(); } x.restore();
}
function drawCard(x, W, H, size, view, info) {
  const wide = size === 'wide', V = VIEW.card[size], foot = V[1] + V[3], L = V[0] + 6, R = V[0] + V[2] - 6; x.fillStyle = PAPER; x.fillRect(0, 0, W, H); x.drawImage(view, V[0], V[1], V[2], V[3]); dateTag(x, info, V[0] + 26, size === 'story' ? 250 : V[1] + 26);
  tags(x, view, V, foot - 64);
  // the sign of the place stands on the edge of the picture: a station board, or a plate like the one in the panel
  const n = info.st, big = n ? 84 : 58, title = n ? n.en : info.title, most = wide ? 900 : 760; font(x, title, big, 700); const tw = min(most, x.measureText(title).width), scripts = n ? [n.gu, n.hi].filter(Boolean) : []; let sw = 0; if (n) { font(x, 'अ', 40, 700); sw = scripts.reduce((a, t) => { font(x, t, 40, 700); return a + x.measureText(t).width; }, (scripts.length - 1) * 34); }
  const pw = max(tw, sw, n ? 300 : 0) + 84, ph = n ? 172 : 104, px = V[0] + 36, py = foot - (n ? 104 : 60);
  x.save(); x.shadowColor = 'rgba(2,8,13,.4)'; x.shadowBlur = 26; x.shadowOffsetY = 8; x.fillStyle = n ? BOARD : SEA; box(x, px, py, pw, ph, 12); x.fill(); x.restore();
  if (n) { x.strokeStyle = INK; x.lineWidth = 2.6; box(x, px + 9, py + 9, pw - 18, ph - 18, 6); x.stroke(); let q = px + (pw - sw) / 2; for (const t of scripts) q += put(x, t, q, py + 62, 40, { w: 700 }) + 34; put(x, title, px + pw / 2, py + 138, big, { w: 700, a: 'center', max: most }); }
  else { put(x, title, px + 42, py + 71, big, { w: 700, max: most, c: '#fff' }); }
  const r = wide ? 86 : size === 'story' ? 138 : 116, cx = R - r - 6, top = py + ph, cy = wide ? foot + 100 : size === 'story' ? 1600 : min(top + 122, H - 84 - 116), left = wide ? px + pw + 60 : L; postmark(x, info, cx, cy, r);
  const room = cx - r * 1.95 - left - 26, c = para(x, info.words, left, wide ? foot + 78 : top + 78, wide ? 46 : size === 'story' ? 60 : 50, { w: 600, c: SEA, max: room, most: wide ? 2 : 4 });
  put(x, info.ride ? SIMULATED : info.built ? AS_BUILT : FINISHED, left, c.foot + (wide ? 44 : 52), 27, { c: '#4c5a64', max: room, min: 18 });
  const fy = size === 'story' ? 1836 : H - 34, aw = put(x, info.address, L, fy, 32, { w: 700, c: SEA, max: wide ? 760 : 430, min: 18 }); if (wide) put(x, CREDIT.join('. '), R, fy - 1, 17, { c: '#5c6871', a: 'right', max: R - L - aw - 40 }); else CREDIT.forEach((t, i) => put(x, t, R, fy - 21 + i * 21, 16, { c: '#5c6871', a: 'right', max: R - L - aw - 34, min: 13 }));
}

// ---- the camera
// One picture of the world in w x h pixels, of which the lowest `under` will be covered. What stood free on the screen fills what stays free in the
// picture: all of its height when that is the line from space, otherwise about as much of the world. It is read in the same task that drew it, because the canvas keeps nothing. Everything touched is put back, also after a failure.
function project(ctx) { // where the stations are in the picture, 0..1, as in labels.js; the ones that keep their name first
  const c = ctx.camera, V = c.matrixWorldInverse.elements, P = c.projectionMatrix.elements, first = ['bkc', 'ahmedabad', 'surat', 'vadodara', 'vapi', 'bharuch', 'sabarmati'], rank = s => (first.indexOf(s.id) + 99) % 99;
  return [...ctx.line.stations].sort((a, b) => rank(a) - rank(b)).map(s => { const a = ctx.line.at(s.s), X = a.x - ctx.origin.x - c.position.x, Z = a.z - ctx.origin.z - c.position.z, Y = max(a.y, a.ground) * ctx.uniforms.uExag.value - curveDrop(Math.hypot(X, Z)) - c.position.y, w = V[2] * X + V[6] * Y + V[10] * Z; return [NAMES[s.id].en, .5 - ((V[0] * X + V[4] * Y + V[8] * Z) * P[0] + w * P[8]) / w / 2, .5 + ((V[1] * X + V[5] * Y + V[9] * Z) * P[5] + w * P[9]) / w / 2]; });
}
const beat = () => new Promise(r => { const t = setTimeout(r, 90); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); });
export async function capture(ctx, w, h, under = 0, stop = () => false) {
  const { renderer: G, camera: C, director: D, quality: Q } = ctx, gl = G.getContext(), base = ctx.baseDpr || G.getPixelRatio(), size = G.getSize({ set(a, b) { this.x = a; this.y = b; return this; } }), ratio = G.getPixelRatio();
  if (!ctx.ready || gl.isContextLost()) throw new Error('no context');
  const most = ctx.mobile ? 1.3e6 : 2.1e6, k = min(1, sqrt(most / (w * h))), pw = round(w * k), ph = round(h * k), old = { dpr: Q.dpr, view: C.view && { ...C.view }, aspect: C.aspect, fov: C.fov, shift: { ...D.shift } }, I = D.inset, W = innerWidth, H = innerHeight;
  const fw = max(120, W - I.l - I.r), fh = max(120, H - I.t - I.b), free = h - under, far = D.mode === 'orbit' && D.cur.d > 6e4, rows = (far ? max(fh, sqrt(fw * fh * free / w)) : sqrt(fw * fh * free / w)) * h / free, real = D.update, mv = ctx.mods.train, going = mv?.move, ribs = [];
  ctx.scene.traverse(o => { const u = o.material?.uniforms?.uRes?.value; if (u?.isVector2 && !ribs.some(q => q[0] === u)) ribs.push([u, u.x, u.y]); });
  D.update = dt => { real.call(D, dt); C.fov = min(100, 2 * atan(tan(C.fov * PI / 360) * rows / H) * 180 / PI); C.aspect = w / h; if (under) C.setViewOffset(w, h, 0, under / 2, w, h); else C.clearViewOffset(); C.updateProjectionMatrix(); };
  let moved = false; const turned = () => { moved = true; }; addEventListener('resize', turned);
  const step = () => { G.setDrawingBufferSize((pw + .01) / base, (ph + .01) / base, base); Q.dpr = base; for (const [u] of ribs) u.set(rows * w / h * 1.6, rows * 1.6); /* the drawn line from space keeps its width in pixels: finer here than on a small screen */ for (const t of ctx.mods.terrain?.tiles?.values() || []) if (t.fade) t.fade.value = 1; ctx.step(0); };
  const out = document.createElement('canvas'); out.width = pw; out.height = ph; const x = out.getContext('2d', { willReadFrequently: false });
  try {
    if (going) mv.move = () => { }; for (let i = 0; i < 4 && gl.getError(); i++); // the train of the day follows the clock: it waits
    // ground that only this frame shows has to arrive, and the clouds need a few frames to lose their noise
    const t0 = performance.now(), need = C.position.y < 46e3 ? 14 : 3; for (let n = 0; n < 240; n++) { step(); if (gl.isContextLost()) throw new Error('context lost'); const calm = (!ctx.mods.terrain || ctx.mods.terrain.idle) && !(ctx.busy > 0); if (n >= need && (calm || performance.now() - t0 > 2600) || stop()) break; await beat(); }
    if (stop()) return null; step(); x.drawImage(G.domElement, 0, 0, pw, ph);
    const bad = gl.getError(); if (gl.isContextLost() || bad === gl.OUT_OF_MEMORY || bad === gl.INVALID_FRAMEBUFFER_OPERATION) throw new Error(`gl ${bad}`);
    const px = x.getImageData(0, ph >> 1, pw, 1).data; if (!px.some((v, i) => i % 4 < 3 && v > 0)) throw new Error('empty picture');
    if (far) out.marks = project(ctx);
    return out;
  } catch (e) { out.width = out.height = 0; throw e; } finally {
    removeEventListener('resize', turned); delete D.update; if (D.update !== real) D.update = real; if (going) mv.move = going; for (const [u, a, b] of ribs) moved ? u.set(innerWidth, innerHeight) : u.set(a, b); Q.dpr = old.dpr;
    G.setDrawingBufferSize(moved ? innerWidth : size.x, moved ? innerHeight : size.y, ratio); C.aspect = moved ? innerWidth / innerHeight : old.aspect; C.fov = old.fov; C.view = old.view; if (moved) D.shift.w = 0; /* the director sets its shift anew */ else Object.assign(D.shift, old.shift); C.updateProjectionMatrix(); still(ctx);
  }
}
// draws the resting world once more, so that the canvas behind the window is never empty
function still(ctx) { if (ctx.renderer.getContext().isContextLost()) return; const m = ctx.mods.train, f = m?.move; try { if (f) m.move = () => { }; ctx.step(0); } catch (e) { console.error('souvenir', e); } finally { if (f) m.move = f; } }

// ---- the window
const css = () => document.getElementById('souvenir-css') ? Promise.resolve() : new Promise(r => { const l = h('link', { id: 'souvenir-css', rel: 'stylesheet', href: new URL('./souvenir.css', import.meta.url).href, onload: r, onerror: r }); document.head.append(l); setTimeout(r, 4000); });
let current = null;
export function openSouvenir(ctx, what = {}) { return current ||= show(ctx, what || {}).finally(() => { current = null; }); }
async function show(ctx, what) {
  const back = document.activeElement, info = describe(ctx, what), gl = ctx.renderer.getContext(), mine = !ctx.paused; if (mine) ctx.paused = true; let lost = gl.isContextLost();
  const S = { kind: 'pass', size: 'feed', name: '' }; let view = null, viewKey = '', file = null, url = null, open = true, turn = 0, chain = Promise.resolve(), typing = 0, wanted = null;
  const paper = document.createElement('canvas'), canShare = (() => { try { return !!navigator.share && !!navigator.canShare?.({ files: [new File([new Uint8Array(1)], 'a.jpg', { type: 'image/jpeg' })] }); } catch { return false; } })();
  // ---- parts
  const choice = (label, list, get, set) => { const bs = list.map(([v, t, sub, say]) => h('button', { type: 'button', 'aria-label': say, onclick: () => { if (get() === v) return; set(v); paint(); make(); } }, t, sub && h('i', { 'aria-hidden': true, class: `shape ${v}` }))), e = h('div', { class: 'sv-seg', role: 'group', 'aria-label': label }, bs); e.paint = () => bs.forEach((b, i) => b.setAttribute('aria-pressed', String(list[i][0] === get()))); return e; };
  const kinds = choice('Kind of picture', Object.entries(KINDS), () => S.kind, v => { S.kind = v; }), sizes = choice('Size', Object.entries(SIZES).map(([k, q]) => [k, q[2], true, `${q[2]}, ${q[0]} by ${q[1]} pixels`]), () => S.size, v => { S.size = v; });
  const img = h('img', { alt: '', draggable: 'false' }), wait = h('p', { class: 'sv-wait' }), stage = h('div', { class: 'sv-stage' }, h('div', { class: 'sv-frame' }, img, wait)), status = h('p', { class: 'sv-status', role: 'status' });
  const input = h('input', { type: 'text', id: 'sv-name', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done', maxlength: 60, 'aria-describedby': 'sv-note', oninput: () => { S.name = clean(input.value); clearTimeout(typing); file = null; paint(); typing = setTimeout(make, 180); } });
  const nameRow = h('div', { class: 'sv-name' }, h('label', { for: 'sv-name', text: 'Name on the pass, if you like' }), input, h('p', { id: 'sv-note', class: 'sv-note', text: 'It stays on this device. It is only in the picture.' }));
  const share = canShare ? h('button', { type: 'button', class: 'sv-btn main', onclick: () => act('share') }, icon('out'), 'Share') : null, save = h('button', { type: 'button', class: `sv-btn ${canShare ? '' : 'main'}`, onclick: () => act('save') }, 'Save picture'), copy = h('button', { type: 'button', class: 'sv-btn', onclick: () => copyLink() }, 'Copy link');
  const title = h('h2', { id: 'sv-title', tabindex: -1, text: 'Take a picture home' }), shut = h('button', { type: 'button', class: 'sv-x', 'aria-label': 'Close', onclick: () => close() }, icon('close'));
  const sheet = h('div', { class: 'sv-sheet' }, h('header', {}, title, shut), stage, h('div', { class: 'sv-side' }, kinds, sizes, nameRow, h('div', { class: 'sv-acts' }, share, save, copy), status)), root = h('dialog', { class: 'sv', 'aria-labelledby': 'sv-title' }, sheet);
  const clean = s => s.replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  function paint() { kinds.paint(); sizes.paint(); nameRow.hidden = S.kind !== 'pass'; const [w, t] = SIZES[S.size]; stage.style.setProperty('--w', w); stage.style.setProperty('--h', t); root.dataset.size = S.size; for (const b of [share, save]) b?.setAttribute('aria-disabled', String(!file)); }
  const say = (t, bad) => { setText(status, t); status.classList.toggle('bad', !!bad); };
  // ---- making the picture. One at a time; a newer wish replaces an older one
  function make() { const me = ++turn; file = null; paint(); chain = chain.then(() => me === turn && open ? build(me) : null); return chain; }
  async function build(me) {
    const [W, H] = SIZES[S.size], V = VIEW[S.kind][S.size], under = V[4] + (S.name ? V[5] : 0), key = `${S.kind} ${S.size} ${under}`, fresh = key !== viewKey; if (fresh) { stage.classList.add('busy'); setText(wait, 'Taking the picture'); }
    try {
      if (fresh) { if (view) { view.width = view.height = 0; view = null; viewKey = ''; } const got = await capture(ctx, V[2], V[3], under, () => !open || me !== turn); if (!got) return; view = got; viewKey = key; }
      if (paper.width !== W || paper.height !== H) { paper.width = W; paper.height = H; } const x = paper.getContext('2d'); x.imageSmoothingQuality = 'high'; S.kind === 'pass' ? drawPass(x, W, H, S.size, view, info, S.name) : drawCard(x, W, H, S.size, view, info);
      const blob = await new Promise((r, no) => paper.toBlob(b => b ? r(b) : no(new Error('no file')), 'image/jpeg', .93)); if (me !== turn || !open) return;
      file = new File([blob], `${info.file}-${S.kind === 'pass' ? 'boarding-pass' : 'postcard'}-${S.size}.jpg`, { type: 'image/jpeg' }); const was = url; url = URL.createObjectURL(blob); img.src = url; img.alt = `${KINDS[S.kind]}: ${info.title}${info.kmText && !/^Km/.test(info.title) ? `, km ${info.kmText}` : ''}, ${info.when.date}, over a picture of the 3D view.`; try { await img.decode(); } catch { } if (was) URL.revokeObjectURL(was);
      if (me !== turn || !open) return; stage.classList.remove('busy', 'failed'); setText(wait, ''); if (status.classList.contains('bad')) say(''); paint(); const w = wanted; wanted = null; if (w) act(w);
    } catch (e) { console.warn('souvenir', e.message); if (!open || me !== turn) return; wanted = null; stage.classList.remove('busy'); stage.classList.add('failed'); lost = gl.isContextLost(); setText(wait, lost ? 'The 3D view is away for a moment, so there is no picture yet. It will be tried again when the view is back.' : 'The picture could not be made. Close this window and try again, or try another size.'); say(lost ? 'No picture yet' : 'No picture', true); }
  }
  // ---- what the buttons do. The file is ready before the tap, so that the share sheet opens inside it, which iOS asks for
  function act(k) {
    if (!file) { if (!stage.classList.contains('failed')) { wanted = k; say('One moment, the picture is nearly ready.'); } return; }
    if (k === 'save') { const a = h('a', { href: url, download: file.name }); root.append(a); a.click(); a.remove(); say(matchMedia('(pointer:coarse)').matches ? 'Saving. You can also press and hold the picture.' : 'Saving to your downloads.'); return; }
    say(''); let p; try { p = navigator.share({ files: [file], title: 'Line 508', text: `${info.title}. ${info.url}` }); } catch (e) { p = Promise.reject(e); }
    p.catch(e => { if (e.name === 'AbortError') return; say(e.name === 'NotAllowedError' ? 'The browser did not open the share menu. Tap Share again, or save the picture.' : 'Sharing did not work here. Save the picture instead.', true); });
  }
  async function copyLink() {
    let ok = false; try { await navigator.clipboard.writeText(info.url); ok = true; } catch { const t = h('textarea', { readonly: true, class: 'sv-copy', 'aria-hidden': true }); t.value = info.url; root.append(t); t.select(); try { ok = document.execCommand('copy'); } catch { } t.remove(); copy.focus({ preventScroll: true }); }
    say(ok ? 'Link copied.' : `Copy this link: ${info.url}`);
  }
  // ---- open, wait, close
  let done; const closed = new Promise(r => { done = r; }); function close() { if (!open) return; open = false; turn++; clearTimeout(typing); if (root.open) root.close(); done(); }
  const off = [ctx.bus.on('context', s => { lost = s !== 'back'; if (s === 'back' && open && !file) { stage.classList.remove('failed'); say(''); make(); } if (s === 'failed') close(); }), ctx.bus.on('resize', () => requestAnimationFrame(() => { if (open && !stage.classList.contains('busy')) still(ctx); }))];
  root.addEventListener('cancel', e => { e.preventDefault(); close(); }); root.addEventListener('close', () => close()); root.addEventListener('pointerdown', e => { if (e.target === root) close(); });
  // The page behind has keys of its own, so they stop here, also when a tap has taken the focus off every part. Tab is done by hand: Safari passes over buttons
  const keys = e => { if (!open || !root.isConnected) return; e.stopImmediatePropagation(); if (e.key === 'Enter' && e.target === input && !e.isComposing) input.blur(); if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); close(); return; } if (e.key !== 'Tab') return;
    const all = [...root.querySelectorAll('button,input')].filter(b => b.offsetParent), i = all.indexOf(document.activeElement); e.preventDefault(); all[i < 0 ? e.shiftKey ? all.length - 1 : 0 : (i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus(); };
  addEventListener('keydown', keys, true); off.push(() => removeEventListener('keydown', keys, true));
  try {
    await Promise.all([css(), loadFonts()]); document.body.append(root); paint(); if (root.showModal) root.showModal(); else root.setAttribute('open', ''); title.focus({ preventScroll: true }); make(); await closed; await chain;
  } finally {
    open = false; off.forEach(f => f()); root.remove(); if (url) URL.revokeObjectURL(url); for (const c of [paper, view]) if (c) c.width = c.height = 0; file = view = null; S.name = input.value = '';
    // a view that is still away is started by context.js, which remembers the pause: hand it back only then
    if (mine) { if (gl.isContextLost()) { const un = ctx.bus.on('context', s => { if (s === 'back') { un(); ctx.paused = false; } }); } else ctx.paused = false; }
    if (back?.isConnected) back.focus?.({ preventScroll: true });
  }
}
