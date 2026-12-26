// The picture of a dare: one round of Ticketless on a ticket, 1080 x 1350, drawn on a canvas in this page with the site's own type. Nothing is fetched and nothing is sent: whoever plays hands it to the phone's share sheet.
//   const file = await cardFile({ k, n, of, text, by })     // k: the case, as in TICKETLESS.dare (content.js), or cpAway, cpCaught ...: CHAIN.dare     by: a title from the site's list     -> a PNG File
//   drawCard(canvas, o)                                     // the same without the file; the type must be loaded
import { TICKETLESS as W, CHAIN, fill } from './content.js';
const WIDE = 1080, HIGH = 1350, TAU = Math.PI * 2, INK = '#17201d', INK2 = '#46534c', PAPER = '#fff6df', RED = '#c8281b', GREEN = '#0b7a5c', NAVY = '#0b1620', BOARD = '#ffc91f', CAP = '#ff5a3c', SKIN = '#c9794a', FACE = '"Anek Latin","Helvetica Neue",Arial,sans-serif', P = W.poster, C = CHAIN.card;
// by case: the ground, the figure, the stamp and its ink, what is said large and small
const LOOK = {
  tt: { ground: CAP, who: 'tt', stamp: W.labels.caught, big: P.score, small: P.tt }, ttNone: { ground: '#5db4ee', who: 'tt', sad: true, stamp: P.none, ink: GREEN, big: P.score, small: P.ttNone },
  caught: { ground: BOARD, who: 'chai', stamp: W.labels.caught, big: '“{text}”', small: P.excuse }, caughtPlain: { ground: BOARD, who: 'chai', stamp: W.labels.caught, big: P.plain, small: P.plainSub },
  safe: { ground: '#3fe0c0', who: 'free', stamp: P.got, ink: GREEN, big: P.safe, small: P.never }, free: { ground: '#3fe0c0', who: 'free', stamp: P.got, ink: GREEN, big: P.free, small: P.never },
  away: { ground: '#3fe0c0', who: 'free', stamp: P.got, ink: GREEN, big: P.score, small: P.away }, none: { ground: CAP, who: 'tt', stamp: W.labels.caught, big: P.score, small: P.lost },
  // Chain pulling: the red handle in the hand, and on the head of the caught one a samosa
  cpAway: { game: CHAIN.name, ground: '#3fe0c0', who: 'chain', stamp: C.awayStamp, ink: GREEN, big: C.away, small: C.awaySub }, cpCaught: { game: CHAIN.name, ground: BOARD, who: 'chain', sad: true, stamp: C.caughtStamp, big: '“{text}”', small: C.caughtSub }, cpKept: { game: CHAIN.name, ground: '#5db4ee', who: 'chain', stamp: C.keptStamp, ink: GREEN, big: C.kept, small: C.keptSub },
  cpRight: { game: CHAIN.name, ground: '#3fe0c0', who: 'chain', stamp: C.rightStamp, ink: GREEN, big: C.right, small: C.rightSub }, cpFooled: { game: CHAIN.name, ground: CAP, who: 'chain', sad: true, bare: true, stamp: C.fooledStamp, big: C.fooled, small: C.fooledSub },
};
const box = (x, a, b, w, t, r, c) => { x.beginPath(); x.roundRect ? x.roundRect(a, b, w, t, r) : x.rect(a, b, w, t); if (c) { x.fillStyle = c; x.fill(); } }, disc = (x, a, b, r, c) => { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fillStyle = c; x.fill(); }, line = (x, c, w, ...p) => { x.beginPath(); p.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.strokeStyle = c; x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; x.stroke(); };
const set = (x, size, weight) => { x.font = `${weight} ${size}px ${FACE}`; }, say = (x, t, a, b, size, weight, c, align = 'left') => { set(x, size, weight); x.fillStyle = c; x.textAlign = align; x.textBaseline = 'alphabetic'; x.fillText(t, a, b); };
function lines(x, t, wide) { const out = []; let l = ''; for (const w of t.split(' ')) { const q = l ? `${l} ${w}` : w; if (l && x.measureText(q).width > wide) { out.push(l); l = w; } else l = q; } return [...out, l]; }
// the largest size at which the words fit, in lines of about the same length
function fit(x, t, wide, high, most, least = 40) { let z = most, L; for (; z >= least; z -= 4) { set(x, z, 800); L = lines(x, t, wide); if (L.length * z * 1.06 <= high && L.every(l => x.measureText(l).width <= wide)) break; } for (let w = wide; w > wide * .5; w -= 20) { const q = lines(x, t, w); if (q.length > L.length || q.some(l => x.measureText(l).width > wide)) break; L = q; } return { z, L }; }
// a rider as they stand in the coach: a square head, dots for eyes. y: the shoulders
function figure(x, cx, y, o) {
  const tt = o.who === 'tt', chai = o.who === 'chai', chain = o.who === 'chain', coat = tt ? NAVY : chai ? '#fff' : '#2f6fd0'; x.save(); x.translate(cx, y);
  box(x, -170, -20, 340, 330, 70, coat); if (tt) { line(x, '#fff', 40, [0, 0], [0, 60]); line(x, RED, 20, [0, 20], [0, 130]); for (const s of [-1, 1]) disc(x, s * 70, 120, 11, BOARD); } if (chai) for (const b of [70, 130]) disc(x, 0, b, 9, INK2);
  for (const s of [-1, 1]) disc(x, s * 172, -170, 36, SKIN); box(x, -168, -330, 336, 316, 74, SKIN); const down = chai || o.sad;
  if (tt) { box(x, -186, -420, 372, 128, [70, 70, 10, 10], NAVY); box(x, -186, -326, 372, 34, 0, BOARD); box(x, -150, -296, 300, 34, [0, 0, 60, 60], '#060d13'); say(x, 'TT', 0, -346, 62, 800, BOARD, 'center'); }
  else if (chai) { for (const [a, b, r] of [[-96, -400, 66], [0, -432, 82], [96, -400, 66]]) disc(x, a, b, r, '#fff'); box(x, -140, -400, 280, 100, 12, '#fff'); line(x, 'rgba(23,32,29,.16)', 6, [-60, -385], [-60, -325]); line(x, 'rgba(23,32,29,.16)', 6, [60, -385], [60, -325]); }
  else { box(x, -176, -360, 352, 116, [80, 80, 24, 24], '#1c120d'); box(x, -176, -300, 40, 110, 14, '#1c120d'); box(x, 136, -300, 40, 110, 14, '#1c120d'); }
  if (chain && o.sad && !o.bare) { x.beginPath(); x.moveTo(0, -520); x.lineTo(196, -312); x.quadraticCurveTo(0, -280, -196, -312); x.closePath(); x.fillStyle = '#e0a046'; x.fill(); x.lineJoin = 'round'; x.lineWidth = 14; x.strokeStyle = '#b8742a'; x.stroke(); box(x, -190, -318, 380, 34, 14, RED); for (const [a, b] of [[-40, -400], [48, -370], [6, -452]]) disc(x, a, b, 9, '#9a5a1c'); }
  for (const s of [-1, 1]) { disc(x, s * 66, -168, 19, INK); disc(x, s * 66 + 6, -175, 6, '#fff'); line(x, '#1c120d', 15, [s * 100, down ? -208 : -222 + (tt ? 6 : 0)], [s * 38, down ? -226 : tt ? -206 : -226]); }
  x.beginPath(); if (down) x.arc(0, -66, 40, Math.PI * 1.2, Math.PI * 1.8); else x.arc(0, -128, 62, .16 * Math.PI, .84 * Math.PI); x.strokeStyle = INK; x.lineWidth = 14; x.lineCap = 'round'; x.stroke();
  if (chai) { x.beginPath(); x.moveTo(136, -292); x.bezierCurveTo(160, -250, 176, -236, 176, -212); x.arc(148, -212, 28, 0, Math.PI); x.bezierCurveTo(120, -236, 122, -262, 136, -292); x.fillStyle = '#5db4ee'; x.fill(); }
  // what is held up: a glass of chai, the ticket with its stamps, the whistle
  x.translate(250, -60); if (chain) { line(x, coat, 66, [-100, 120], [-10, 40]); for (let b = -324; b < -90; b += 46) { x.beginPath(); x.ellipse(0, b, 11, 21, 0, 0, TAU); x.strokeStyle = '#e8eef2'; x.lineWidth = 9; x.stroke(); } line(x, RED, 24, [0, -80], [-62, 6], [62, 6], [0, -80]); disc(x, 0, 16, 40, SKIN); }
  else if (chai) { line(x, '#fff', 66, [-100, 120], [-10, 66]); disc(x, 0, 52, 40, SKIN); x.beginPath(); x.moveTo(-46, -90); x.lineTo(46, -90); x.lineTo(34, 60); x.lineTo(-34, 60); x.closePath(); x.fillStyle = '#b8672b'; x.fill(); x.lineWidth = 9; x.strokeStyle = '#fff'; x.stroke(); for (const s of [-18, 18]) { x.beginPath(); x.moveTo(s, -112); x.bezierCurveTo(s - 22, -140, s + 22, -156, s, -188); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 10; x.stroke(); } }
  else if (tt) { line(x, NAVY, 66, [-100, 120], [-10, 50]); disc(x, 0, 36, 40, SKIN); box(x, -20, -52, 104, 34, 8, BOARD); disc(x, 0, -14, 40, BOARD); disc(x, 0, -14, 15, NAVY); if (!o.sad) for (const [a, b, c, d] of [[96, -76, 130, -104], [104, -36, 146, -36], [44, -78, 52, -122]]) line(x, '#fff', 11, [a, b], [c, d]); }
  else { line(x, coat, 66, [-100, 120], [-10, 56]); x.rotate(.12); box(x, -58, -150, 150, 210, 12, PAPER); for (const b of [-104, -46, 12]) { x.beginPath(); x.arc(17, b, 21, 0, TAU); x.strokeStyle = '#3c3a94'; x.lineWidth = 7; x.stroke(); if (o.k === 'safe') line(x, '#3c3a94', 7, [8, b], [15, b + 8], [27, b - 8]); } disc(x, -44, 44, 36, SKIN); }
  x.restore();
}
function stamp(x, cx, cy, t, c) { set(x, 150, 800); const z = Math.min(150, 150 * 700 / x.measureText(t).width); set(x, z, 800); const w = x.measureText(t).width + 76, high = z * 1.06; x.save(); x.translate(cx, cy); x.rotate(-.075); box(x, -w / 2, -high / 2, w, high, 26, PAPER); x.lineWidth = 14; x.strokeStyle = c; x.stroke(); box(x, -w / 2 + 15, -high / 2 + 15, w - 30, high - 30, 14); x.lineWidth = 4; x.stroke(); say(x, t, 0, z * .33, z, 800, c, 'center'); x.restore(); }
export function drawCard(canvas, o) {
  canvas.width = WIDE; canvas.height = HIGH; const x = canvas.getContext('2d'), L = LOOK[o.k] || LOOK.free, M = 56, IN = 112, TOP = 660, CUT = 1128;
  x.fillStyle = '#06131d'; x.fillRect(0, 0, WIDE, HIGH); box(x, M, M, WIDE - 2 * M, HIGH - 2 * M, 36, PAPER);
  // the window: the ground in the colour of the case, rays, and the rider in it
  x.save(); box(x, M, M, WIDE - 2 * M, TOP - M, [36, 36, 0, 0]); x.clip(); x.fillStyle = L.ground; x.fillRect(0, 0, WIDE, TOP); x.fillStyle = 'rgba(255,255,255,.17)'; for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; x.beginPath(); x.moveTo(WIDE / 2, 420); x.arc(WIDE / 2, 420, 900, a, a + TAU / 28); x.fill(); } figure(x, WIDE / 2 - 20, L.who === 'chai' ? 598 : 566, { ...L, k: o.k }); x.restore();
  say(x, P.line, IN, 142, 58, 800, NAVY); say(x, L.game || W.name, WIDE - IN, 140, 40, 700, NAVY, 'right');
  stamp(x, WIDE / 2, TOP + 6, L.stamp, L.ink || RED);
  const big = fill(L.big, o), t = fit(x, big, WIDE - 2 * IN, 236, L.big === P.score ? 220 : 104), y = 780 + (236 - t.L.length * t.z * 1.06) / 2 + t.z * .82; t.L.forEach((l, i) => say(x, l, WIDE / 2, y + i * t.z * 1.06, t.z, 800, INK, 'center')); say(x, L.small, WIDE / 2, 1078, 44, 600, INK2, 'center');
  x.setLineDash([16, 14]); x.lineCap = 'butt'; x.beginPath(); x.moveTo(M + 40, CUT); x.lineTo(WIDE - M - 40, CUT); x.strokeStyle = 'rgba(23,32,29,.4)'; x.lineWidth = 5; x.stroke(); x.setLineDash([]); for (const a of [M, WIDE - M]) disc(x, a, CUT, 30, '#06131d');
  say(x, P.by, IN, 1184, 32, 600, INK2); const n = fit(x, o.by || '', WIDE - 2 * IN, 60, 56, 30); say(x, n.L[0], IN, 1236, n.z, 800, INK); say(x, P.made, IN, 1276, 29, 500, INK2); return canvas;
}
export async function cardFile(o) {
  try { await document.fonts?.load(`800 100px ${FACE}`); } catch { /* the device's own type then */ } const c = drawCard(document.createElement('canvas'), o); const blob = await new Promise(r => c.toBlob(r, 'image/png')); c.width = c.height = 0; /* a phone takes the memory back at once */ if (!blob) throw new Error('no picture'); return new File([blob], `line-508-${LOOK[o.k]?.game ? 'chain-pulling' : 'ticketless'}.png`, { type: 'image/png' });
}
