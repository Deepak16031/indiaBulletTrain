// Line 508 loading picture. Everything that moves is drawn in a worker, so it keeps moving while the page is busy.
// startLoader({ host, font }) -> { progress(0..1, label), canStart(f), finish(route) -> Promise, stats() }
// canStart: the world is good enough to look at, so "Tap to start" appears and calls f; the picture itself stays playful, a tap on it builds something

function stage(post, raf) {
  let B, F, W, W0, zm = 1, H, u, G, D, S, L, T, ty, calm, wide, pr = 1;
  let goal = 0, km = 0, cam = 0, v = 60, t = 0, last = 0, frame = 0, zone = 0, since = 0, ramp = null, end = 0, route, hop = -9, touched = -9, ghost = 1.6, nextSt = 0, waitSt = -1, slow = 0, stat = { n: 0, late: 0, max: 0, work: 0 };
  const TAU = Math.PI * 2, { sin, cos, min, max, floor, abs } = Math;
  const rnd = n => { n = sin(n * 127.1 + 3.7) * 43758.5453; return n - floor(n); }, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, k) => a + (b - a) * k, ease = x => (x = clamp(x), x * x * (3 - 2 * x)), back = x => (x = clamp(x) - 1, 1 + 2.4 * x * x * x + 1.4 * x * x);
  const hex = h => [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)), SEA = '#06131d', YEL = '#ffc91f', ORA = '#ff9d1c', CON = '#dedad1', TEAL = '#3fe0c0', BLU = '#5db4ee', WHI = '#fff', FUN = [YEL, TEAL, WHI, ORA, BLU, '#ff5a3c'];
  // one poster per region: km, sky, sun, then far ridge, near ridge, shape, lit side, back field, front field, accent, wire, cloud, gantry, water
  const Z = [
    [0, '0f2636', 'dedad1', '17384d', '1c4660', '081926', '16394f', '1b4257', '1b4257', 'ffc91f', '8fa5b1', '1b3f56', 'ffc91f', '2f86bd'],
    [26, 'ff9d1c', 'ffc91f', 'd9631e', 'a8432a', '45202c', '7a3029', '5e2a2c', '35202c', 'ffc91f', '06131d', 'ffb64f', '0f2636', '5db4ee'],
    [140, '5db4ee', 'ffffff', '3aa7b4', '229a8c', '0b4a4c', '14786a', '3fe0c0', '1fb899', 'ffc91f', '06131d', 'ffffff', 'ffc91f', '2f86d0'],
    [282, '27495e', '3d6b82', '1f3d50', '17404c', '0a222e', '14474a', '19594f', '12453f', '5db4ee', '8fa5b1', '1b3646', 'ffc91f', '5db4ee'],
    [350, 'ffc91f', 'ffffff', 'f7a51c', 'ea7f1f', '0f2636', 'b8441f', 'f2881c', 'd4621c', 'ffffff', '06131d', 'ffe28a', '0f2636', '2f86d0'],
    [462, '0f2636', 'ff9d1c', '1d3a4e', '5a2f35', '0a1a27', '7a3529', '26505a', '1b3d49', 'ffc91f', '8fa5b1', '24485e', 'ffc91f', '5db4ee']
  ], INK = [0, 1, 1, 0, 1, 0];
  const RIDGE = [[.35, .2], [1.4, 1.2], [.42, .3], [.3, .2], [.12, .08], [.2, .1]], AMP = [...RIDGE[0]];
  const FAR = [[0, 0, 0, 0, 0, 0, 1], [3], [3, 2, 3], [8, 8, 2], [4, 5, 4, 3], [0, 6, 7, 6]], MID = [[0, 0, 0, 2], [2, 2, 2, 3], [3, 3, 2, 3], [2, 3, 2], [5, 3, 4, 3], [7, 7, 6, 0]];
  const ST = [[0, 'Mumbai', 'मुंबई'], [28, 'Thane', 'ठाणे'], [65, 'Virar', 'विरार'], [105, 'Boisar', 'बोईसर'], [168, 'Vapi', 'वापी  વાપી'], [219, 'Bilimora', 'बिलीमोरा  બીલીમોરા'], [265, 'Surat', 'सूरत  સુરત'], [323, 'Bharuch', 'भरूच  ભરૂચ'], [398, 'Vadodara', 'वडोदरा  વડોદરા'], [448, 'Anand', 'आणंद  આણંદ'], [500, 'Ahmedabad', 'अहमदाबाद  અમદાવાદ'], [506, 'Sabarmati', 'साबरमती  સાબરમતી']];
  const RIV = [[72, 'Vaitarna', 2.4], [167, 'Daman Ganga', 1.4], [276, 'Tapi', 2], [318, 'Narmada', 4.5], [417, 'Mahi', 2], [503, 'Sabarmati', 2]];
  const pal = Z[0].slice(3).map(hex); let C = [], things = [], fx = [], signs = [], rivers = [], wipes = [], rows = [new Map, new Map], nextRiv = 0, sky = '#' + Z[0][1], sunS = { s: 1, v: 0 }, rainK = 0, thaw = 0;

  function size(m) {
    W = W0 = m.w; H = m.h; ty = m.ty; wide = W > H; pr = min(2, m.r, Math.sqrt(3.2e6 / (W * H)));
    u = min(H / 620, W / 370); G = H - max(.21 * H, wide ? 100 : 136); D = G - (wide ? 128 * u : min(128 * u, G - ty - 104 * u)); S = min(170 * u, .345 * W); L = 3.3 * S; T = G + 104 * u; px();
  }
  function px() { for (const c of [B, F]) { c.canvas.width = W0 * pr; c.canvas.height = H * pr; } }

  // ---- small drawing words
  let c, face = '"Helvetica Neue",Arial';
  const poly = (p, f) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.fillStyle = f; c.fill(); };
  const box = (x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
  const disc = (x, y, r, f) => { c.beginPath(); c.arc(x, y, max(0, r), 0, TAU); c.fillStyle = f; c.fill(); };
  const line = (p, w, f) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.lineWidth = w; c.strokeStyle = f; c.stroke(); };
  const at = (x, y, sx, sy, f) => { c.save(); c.translate(x, y); c.scale(sx, sy); f(); c.restore(); };
  const noise = x => { const i = floor(x); return mix(rnd(i), rnd(i + 1), ease(x - i)); };

  // ---- things that stand in the land, about 100 units high, origin at the foot
  const DRAW = [
    r => { const w = 20 + rnd(r) * 16, h = 62 + rnd(r + 1) * 42, k = floor(rnd(r + 2) * 4); box(-w, -h, w * 2, h, C[2]); box(w * .3, -h, w * .7, h, C[3]); if (k === 1) { box(-w * .6, -h - 14, w * 1.2, 14, C[2]); box(-1, -h - 34, 2, 22, C[2]); } if (k === 2) poly([-w, -h, w, -h - 16, w, -h], C[3]); if (k === 3) { box(-w * .5, -h - 9, w, 9, C[3]); box(-w * .2, -h - 17, w * .4, 9, C[2]); }
      c.beginPath(); for (let i = 0; i < 27; i++) if (rnd(r + i * 1.7) > .52) c.rect(-w + 5 + (i % 3) * (w - 5) * .62, -h + 7 + floor(i / 3) * 9, 5, 4); c.fillStyle = C[6]; c.fill(); },
    () => { c.beginPath(); for (let i = 1; i < 9; i++) { c.moveTo(0, -112 + i * 5); c.lineTo(-i * 12, -16); c.moveTo(0, -112 + i * 5); c.lineTo(i * 12, -16); } c.lineWidth = .8; c.strokeStyle = C[7]; c.stroke(); line([-17, 0, 0, -78, 0, -120, 0, -78, 17, 0], 6, C[3]); box(-105, -19, 210, 5, C[3]); },
    r => { const s = sin(t * 1.4 + r * 9) * (3 + rainK * 9) + (rnd(r) - .5) * 22 + rainK * 14, h = 74 + rnd(r + 1) * 24; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-2, -h * .6, s, -h); c.lineWidth = 5; c.strokeStyle = C[2]; c.stroke(); c.beginPath(); for (let i = 0; i < 8; i++) { const a = -Math.PI * (i / 7) + sin(t * 2 + i + r) * .07, x = cos(a) * 32, y = sin(a) * 20; c.moveTo(s, -h); c.quadraticCurveTo(s + x * .7, -h + y * 1.5 - 6, s + x + rainK * 9, -h + y + 13); } c.lineWidth = 6; c.stroke(); disc(s - 3, -h + 4, 4, C[3]); disc(s + 4, -h + 5, 4, C[3]); c.lineCap = 'butt'; },
    r => { const k = 1 + rnd(r) * .5; box(-4, -30, 8, 30, C[2]); disc(-20 * k, -40, 21, C[2]); disc(19 * k, -42, 23, C[2]); disc(0, -58, 28 * k, C[2]); disc(8, -64, 19 * k, C[3]); disc(24 * k, -48, 13, C[3]); c.beginPath(); for (let i = 0; i < 7; i++) c.rect(-26 + rnd(r + i) * 54, -66 + rnd(r * 2 + i) * 34, 4.5, 4.5); c.fillStyle = C[6]; c.fill(); },
    r => { poly([-3.5, 0, -1.6, -96, 1.6, -96, 3.5, 0], WHI); c.beginPath(); for (let i = 0; i < 3; i++) { const a = t * (1.1 + rnd(r)) + r + i * TAU / 3, x = cos(a), y = sin(a); c.moveTo(0, -97); c.lineTo(x * 16 - y * 4, -97 + y * 16 + x * 4); c.lineTo(x * 46, -97 + y * 46); } c.fillStyle = WHI; c.fill(); disc(0, -97, 4, C[2]); },
    () => { line([-15, 0, -13, -66], 4, C[2]); line([15, 0, 13, -66], 4, C[2]); line([-15, 0, 13, -32, -13, -64], 2, C[2]); line([15, 0, -13, -32, 13, -64], 2, C[2]); poly([-14, -62, 14, -62, 27, -74, 27, -92, 0, -104, -27, -92, -27, -74], C[2]); poly([5, -62, 14, -62, 27, -74, 27, -92, 5, -102], C[3]); },
    r => { poly([-9, 0, -5, -104, 5, -104, 9, 0], C[2]); poly([2, 0, 1, -104, 5, -104, 9, 0], C[3]); box(-5.5, -98, 11, 5, C[6]); box(-5.8, -86, 11.6, 5, C[6]); for (let i = 0; i < 4; i++) { const k = (t * .16 + i / 4 + r) % 1; disc(-k * 60 - 2, -108 - k * 34, (3 + k * 11) * min(1, (1 - k) * 3), C[8]); } },
    r => { const w = 24 + rnd(r) * 14, h = 40 + rnd(r + 1) * 28; box(-w, -h, w * 2, h, C[2]); box(w * .35, -h, w * .65, h, C[3]); box(-w - 3, -h - 4, w * 2 + 6, 5, C[3]); c.beginPath(); for (let i = 0; i < 9; i++) if (rnd(r + i * 3) > .35) { const x = -w + 7 + i % 3 * (w * .62), y = -h + 9 + floor(i / 3) * 17; c.rect(x, y + 3, 7, 8); c.arc(x + 3.5, y + 3, 3.5, 0, TAU); } c.fillStyle = C[6]; c.fill(); box(-w * .5, -h - 17, 3, 13, C[2]); disc(-w * .5 + 1.5, -h - 19, 3.2, C[2]); },
    () => { c.beginPath(); for (let i = -1; i < 2; i += 2) { c.moveTo(i * 45 - 44, -26); c.quadraticCurveTo(i * 45, -72, i * 45 + 44, -26); for (let j = -3; j < 4; j++) { c.moveTo(i * 45 + j * 11, -26); c.lineTo(i * 45 + j * 11, -49 + j * j * 1.9); } } c.lineWidth = 3; c.strokeStyle = C[3]; c.stroke(); box(-92, -28, 184, 5, C[3]); box(-93, -28, 6, 28, C[2]); box(-3, -28, 6, 28, C[2]); box(87, -28, 6, 28, C[2]); }
  ];

  // ---- the line itself
  const yAt = X => ramp === null ? T : mix(T, D, ease((X - ramp) / L));
  function spans(X0, front) {
    const f = front / S, n = floor(f), q = f - n, a = floor(X0 / S) - 1, b = floor((X0 + W) / S) + 2, first = ramp === null ? 1e9 : ramp + L * .5, g = 17 * u, ahead = W / S > 4 ? 2.1 : 1.3;
    const deck = (i, dx, dy) => { const x = i * S - X0 + dx, x2 = x + S - 2 * u, y = yAt(i * S) + dy, y2 = yAt(i * S + S) + dy; poly([x, y, x2, y2, x2, y2 + 6 * u, x2 - 2 * u, y2 + g, x + 1 * u, y + g, x, y + 6 * u], CON); poly([x, y + 6 * u, x2, y2 + 6 * u, x2 - 2 * u, y2 + g, x + 1 * u, y + g], '#aaa79f'); };
    for (let i = a; i < b; i++) { const X = i * S, p = f - i; if (X < first) continue; const up = back((p + ahead) / (ahead - 1)); if (up <= 0) continue;
      const x = X - X0, y = yAt(X) + g + (1 - up) * (G - yAt(X)); poly([x - 9 * u, G + 9, x - 9 * u, y + 24 * u, x - 23 * u, y + 7 * u, x - 23 * u, y, x + 23 * u, y, x + 23 * u, y + 7 * u, x + 9 * u, y + 24 * u, x + 9 * u, G + 9], CON); poly([x - 9 * u, G + 9, x - 9 * u, y + 24 * u, x - 23 * u, y + 7 * u, x - 23 * u, y, x - 2 * u, y, x - 2 * u, G + 9], '#aaa79f'); }
    const laid = n + (q > .42 ? 1 : 0), stop = laid * S; if (ramp === null) return { stop: 0, first };
    for (let i = a; i < min(b, laid); i++) if (i * S >= first - S) deck(i, 0, 0);
    if (n * S >= first + S * .4) { // the launching gantry: lowers one girder, then walks one span
      const walk = ease((q - .5) / .46), gx = (n + walk) * S - X0, y = yAt((n + walk) * S), Y = C[9], lo = y - 74 * u, hi = y - 96 * u, r = gx - .62 * S, e = gx + 1.62 * S;
      const low = ease((q - .06) / .36), dx = q > .42 ? gx + mix(-.62, 0, ease((q - .46) / .5)) * S : gx, dy = q > .42 ? -58 * u : -58 * u * (1 - low); if (q <= .42) { deck(n, 0, dy); } else { c.save(); c.translate(dx - (n + 1) * S + X0, 0); deck(n + 1, 0, dy); c.restore(); }
      for (const k of [.2, .8]) line([dx + k * S, lo, dx + k * S, y + dy], 1.5 * u, Y);
      line([r, lo, e, lo], 6 * u, Y); line([r + 12 * u, hi, e - 34 * u, hi, e, lo], 5 * u, Y); const z = [], m = 14; for (let i = 0; i <= m; i++) z.push(mix(r + 6 * u, e - 30 * u, i / m), i & 1 ? hi : lo); line(z, 2.5 * u, Y);
      box(gx - 5 * u, lo, 10 * u, y - lo, Y); box(gx + S - 5 * u, lo, 10 * u, y - lo + g, Y); box(gx - 14 * u, y - 5 * u, 28 * u, 5 * u, Y); box(gx + S - 13 * u, y + g - 6 * u, 26 * u, 6 * u, Y); box(gx + S * .5 - 12 * u, hi - 12 * u, 24 * u, 12 * u, Y); disc(gx + S * .5, hi - 16 * u, 4 * u, sin(t * 9) > 0 ? ORA : WHI);
    }
    c.beginPath(); let w = 0; for (let i = a; i < b; i++) { const X = (i + .5) * S, m = back((f - i - 1.45) / .4); if (X < first || m <= 0) continue; const x = X - X0, y = yAt(X); c.moveTo(x, y); c.lineTo(x, y - 60 * u * m); c.moveTo(x - 2 * u, y - 57 * u * m); c.lineTo(x + 17 * u, y - 51 * u * m); if (m > .9) w = X + 17 * u; }
    c.lineWidth = 2.6 * u; c.strokeStyle = C[7]; c.stroke();
    if (w) { c.beginPath(); for (let X = max(X0 - S, first); X <= w; X += S / 4) c.lineTo(X - X0, yAt(X) - 50 * u); c.lineWidth = 1.2 * u; c.stroke(); }
    return { stop, first };
  }
  function path(X0, a, b, off) { c.beginPath(); for (let X = a, k = 12 * u; ; X += k) { const x = min(X, b); c.lineTo(x - X0, yAt(x) + off); if (x >= b) break; } }

  function train(X0, X) {
    const lit = !INK[zone]; let i = 0;
    for (let x = X; x - X0 > -20 && i < 14; i++) {
      const len = (i ? 116 : 142) * u, y = yAt(x), y2 = yAt(x - len), j = t - hop - i * .07, up = j > 0 && j < .42 ? sin(j / .42 * Math.PI) * 17 * u : 0;
      c.save(); c.translate(x - X0, y - up - 2 * u); c.rotate(Math.atan2(y - y2, len)); c.scale(u, u);
      if (!i && lit) { c.globalAlpha = .28; poly([-12, -13, 170, -44, 170, 12], YEL); c.globalAlpha = 1; }
      const e = i ? -115 : -141; box(e + 12, -5, i ? 90 : 96, 5, '#3a4650');
      c.beginPath(); if (i) c.rect(e, -39, 114, 35); else { c.moveTo(e, -4); c.lineTo(-16, -4); c.quadraticCurveTo(0, -4, 0, -10); c.bezierCurveTo(-3, -17, -34, -25, -52, -33); c.quadraticCurveTo(-66, -39, -88, -39); c.lineTo(e, -39); } c.fillStyle = '#f6ecd2'; c.fill();
      if (i) { box(e, -39, 114, 10, '#ff6f1f'); box(e, -29, 114, 13, SEA); box(e, -14.5, 114, 2, '#ff6f1f'); }
      else { c.beginPath(); c.moveTo(-57, -35); c.quadraticCurveTo(-68, -39, -88, -39); c.lineTo(e, -39); c.lineTo(e, -29); c.lineTo(-86, -29); c.fillStyle = '#ff6f1f'; c.fill(); c.beginPath(); c.moveTo(-31, -23); c.lineTo(-57, -35.2); c.quadraticCurveTo(-68, -29, -88, -29); c.lineTo(e, -29); c.lineTo(e, -16); c.lineTo(-76, -16); c.quadraticCurveTo(-50, -17, -31, -23); c.fillStyle = SEA; c.fill(); c.beginPath(); c.moveTo(e, -13.5); c.lineTo(-74, -13.5); c.quadraticCurveTo(-46, -14, -26, -19); c.lineWidth = 2; c.strokeStyle = '#ff6f1f'; c.stroke(); poly([-9, -11, -25, -15.5, -25, -13], WHI); }
      c.beginPath(); for (let k = e + 8; k < (i ? -10 : -84); k += 11) c.rect(k, -26, 7.5, 7); c.fillStyle = lit ? YEL : '#a9d6ee'; c.fill();
      c.restore(); x -= len;
    }
  }

  // ---- what a finger can add
  function tap(x, y, drag, ghostly) {
    x /= zm; y = G + (y - G) / zm + pan(); touched = ghostly ? touched : t; const X = x + cam, water = rivers.some(r => X > r.x && X < r.x + r.w); if (!drag) fx.push({ k: 'ring', x, y, a: t });
    const nose = cam + noseAt; if (!drag && X < nose && abs(y - yAt(X) + 20 * u) < 32 * u) { hop = t; post({ horn: 1 }); return; }
    const r = Math.random() * 99;
    if (y > G - 4 * u) { if (drag && !ghostly && rnd(r) > .3) return; fx.push({ k: water ? 'boat' : 'auto', x: X, a: t, r, y: water ? G - 12 * u : G + 5 * u }); }
    else if (y > D - 74 * u) { const set = MID[zone], foot = G - rnd(r) * 24 * u, h = max(44 * u, foot - y); things.push({ d: set[floor(rnd(r + 1) * set.length)], X, y: foot, s: h / 100, g: 0, v: 5, r }); if (things.length > 70) things.shift(); }
    else { const k = ['fire', 'bird', 'kite', 'bolt', 'kite', rnd(r) > .5 ? 'fire' : 'kite'][zone]; if (k === 'kite' && fx.filter(f => f.k === k).length > 26) return; fx.push({ k, x, y, a: t, r }); }
    if (fx.length > 60) fx.shift(); if (!ghostly) post({ made: 1 });
  }
  const FX = {
    ring(f, a) { if (a > .35) return 1; c.beginPath(); c.arc(f.x, f.y, (8 + a * 110) * u, 0, TAU); c.lineWidth = (1 - a / .35) * 6 * u; c.strokeStyle = WHI; c.stroke(); },
    fire(f, a) { if (a > 1.3) return 1; const e = 1 - (1 - min(1, a / .8)) ** 3, w = 1 - max(0, a - .45) / .85; for (let k = 0; k < 3; k++) { const R = (74 - k * 22) * u * e, N = 14 - k * 3; c.beginPath(); for (let i = 0; i < N; i++) { const n = i / N * TAU + f.r + k * .3; c.moveTo(f.x + cos(n) * R * .55, f.y + sin(n) * R * .55 + a * a * 14 * u); c.lineTo(f.x + cos(n) * R, f.y + sin(n) * R + a * a * 26 * u); } c.lineCap = 'round'; c.lineWidth = 6 * u * w; c.strokeStyle = FUN[(floor(f.r) + k) % 6]; c.stroke(); c.lineCap = 'butt'; } },
    bird(f, a) { if (a > 3.5) return 1; c.beginPath(); for (let i = 0; i < 9; i++) { const o = rnd(f.r + i), n = o * 2.4 - 2.5, d = (22 + a * (90 + o * 80)) * u, x = f.x + cos(n) * d + a * 40 * u, y = f.y + sin(n) * d * .8, w = sin(a * 15 + i) * 6 * u, s = (7 + o * 5) * u; c.moveTo(x - s, y - w); c.quadraticCurveTo(x - s * .4, y - w * .8 - 2 * u, x, y); c.quadraticCurveTo(x + s * .4, y - w * .8 - 2 * u, x + s, y - w); } c.lineWidth = 3.4 * u; c.strokeStyle = zone === 1 ? SEA : WHI; c.stroke(); },
    bolt(f, a) { if (a > .55) return 1; const p = [f.x, -H * .4]; for (let i = 1; i < 9; i++) p.push(f.x + (rnd(f.r + i) - .5) * 70 * u, mix(-H * .4, D, i / 8)); c.lineJoin = 'miter'; line(p, (1 - a / .55) * 9 * u, YEL); line(p, (1 - a / .55) * 3 * u, WHI); },
    kite(f, a) { const g = back(a / .4), x = f.x - a * v * .1 + sin(a * 1.1 + f.r) * 16 * u, y = f.y + sin(a * 1.7 + f.r) * 9 * u - ease(a / 6) * 30 * u, s = (17 + rnd(f.r) * 11) * u * g, i = floor(f.r) % 6, n = .35 + sin(a * 1.3 + f.r) * .25; if (x < -60 || a > 14) return 1;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - 30 * u, mix(y, G, .7), x - 90 * u, G); c.lineWidth = .9 * u; c.strokeStyle = C[7]; c.stroke(); c.save(); c.translate(x, y); c.rotate(n); poly([0, -s, s * .8, 0, 0, s, -s * .8, 0], FUN[i]); poly([0, -s, s * .8, 0, 0, s], FUN[(i + 2) % 6]); poly([0, s * .8, s * .3, s * 1.4, -s * .3, s * 1.4], FUN[(i + 4) % 6]); c.restore(); },
    auto(f, a) { f.d = (f.d || 0) + dt * (v + (70 + 130 * rnd(f.r)) * u); const x = f.x - cam + f.d, y = f.y + abs(sin(a * 17)) * -2 * u; if (x > W + 80) return 1; if (!(x > -80)) return; const X = f.x + f.d, o = rivers.find(r => X > r.x && X < r.x + r.w), k = o ? (X - o.x) / o.w * Math.PI : 0; at(x, y - sin(k) * 74 * u, 1.15 * u, 1.15 * u, () => { if (o) c.rotate(-cos(k) * .4); const b = back(a / .3); c.scale(b, b); disc(-17, -6, 7, SEA); disc(22, -6, 7, SEA); poly([-29, -9, -29, -26, 24, -26, 31, -18, 32, -9], f.r % 2 > 1 ? '#19a889' : YEL); poly([-30, -25, -29, -42, -24, -46, 10, -46, 24, -25], '#02090e'); poly([8, -41, 19, -25, -4, -25, -4, -41], '#bfe3f4'); poly([-22, -39, -9, -39, -9, -25, -22, -25], '#bfe3f4'); disc(3, -31, 5, SEA); box(-3, -26, 12, 8, SEA); disc(-17, -6, 2.6, CON); disc(22, -6, 2.6, CON); disc(31, -17, 2.4, WHI); }); },
    boat(f, a) { const x = f.x - cam + a * 24 * u; if (x < -90) return 1; at(x, f.y + sin(a * 2.4) * 2 * u, u * back(a / .4), u * back(a / .4), () => { c.rotate(sin(a * 1.7) * .05); poly([-32, -8, 36, -11, 24, 5, -22, 5], '#7a3029'); poly([-32, -8, 36, -11, 34, -7, -30, -4], YEL); line([-2, -8, -2, -58], 2.4, SEA); poly([-20, -14, 30, -18, 4, -68], WHI); poly([4, -68, 30, -18, 8, -16], ORA); }); }
  };

  let dt = 0, noseAt = 0;
  const pan = () => calm ? 0 : (1 - ease(ramp === null ? 0 : (cam - ramp + S * .5) / (L * .5 + S * .5))) * 100 * u;

  function setZone(z) { zone = z; since = t; if (calm) sky = '#' + Z[z][1]; else wipes.push({ z, r: 0 }); sunS = { s: 0, v: 0 }; if (calm) post({ ink: INK[z] }); }

  function drawSky(e) {
    const W = W0;    c = B; c.setTransform(pr, 0, 0, pr, 0, 0); const sx = wide ? .66 * W : .62 * W, R = min(.4 * W, .31 * H), sy = (wide ? .56 * H : max(.56 * H, ty + R + 8 * u)) + (zone ? 1 : 0) * (1 - sin(Math.PI * clamp((km - Z[zone][0]) / ((zone < 5 ? Z[zone + 1][0] : 540) - Z[zone][0])))) * 46 * u, far = Math.hypot(W, H);
    box(0, 0, W, H, sky); const z0 = zone;
    if (!INK[zone] && !wipes.length) { c.beginPath(); for (let i = 0; i < 46; i++) { const s = 1 + rnd(i) * 1.6; c.rect((rnd(i * 3) * W * 1.1 - cam * .012 % W + W * 9) % (W * 1.1), rnd(i * 7) * H * .55, s, s); } c.fillStyle = C[7]; c.fill(); }
    if (wipes.length) { const w0 = wipes[0].z - 1; disc(sx, sy, R, '#' + Z[w0][2]); }
    for (const w of wipes) { disc(sx, sy, w.r ? w.r + 26 * u : 0, '#' + Z[w.z - 1][2]); disc(sx, sy, w.r, '#' + Z[w.z][1]); w.r += dt * (R * 1.6 + w.r * 3.4) * (1 + v / 500); if (!w.i && w.r > R * 1.35) { w.i = 1; post({ ink: INK[w.z] }); } }
    if (wipes.length && wipes[0].r > far) sky = '#' + Z[wipes.shift().z][1];
    if (calm) sunS.s = 1; else if (!wipes.length || wipes[wipes.length - 1].r > R * 1.5) { sunS.v += (150 * (1 - sunS.s) - 15 * sunS.v) * dt; sunS.s += sunS.v * dt; }
    disc(sx, sy, R * sunS.s, '#' + Z[zone][2]);
    if (!zone) { const f = '#c9c5ba'; disc(sx - R * .4 * sunS.s, sy - R * .35, R * .17, f); disc(sx + R * .28, sy - R * .55, R * .1, f); disc(sx + R * .45, sy - R * .1, R * .2, f); }
    c.lineCap = 'round'; for (let i = 0; i < 7; i++) { const s = .6 + rnd(i + 5) * 1.3, P = W + 320 * u, x = P - ((cam * .05 * s + t * 7 * s * (1 + rainK * 4) + rnd(i) * P) % P) - 160 * u, y = H * (.05 + .42 * rnd(i * 3.3)), h = 13 * u * s; line([x, y, x + 78 * u * s, y], h, C[8]); line([x + 30 * u * s, y - h * .8, x + 104 * u * s, y - h * .8], h, C[8]); } c.lineCap = 'butt';
    if (e > 0) { const k = ease((e - .12) / .62), r = R + (far - R) * k * k; c.globalCompositeOperation = 'destination-out'; disc(sx, sy, k ? r : 0, WHI); c.globalCompositeOperation = 'source-over'; const w = (1 - k) * 34 * u; if (k > 0 && w > .3) { c.beginPath(); c.arc(sx, sy, r + w / 2, 0, TAU); c.lineWidth = w; c.strokeStyle = YEL; c.stroke(); } return [sx, sy, k ? r : 0]; }
  }

  function row(m, kx, cell, foot, set, big) {
    const X0 = cam * kx, a = floor(X0 / cell) - 1, b = floor((X0 + W) / cell) + 2;
    for (const j of m.keys()) if (j < a) m.delete(j);
    for (let j = a; j < b; j++) { let o = m.get(j); if (!o) m.set(j, o = { z: zone, g: t < .1 ? .75 + rnd(j) * .25 : .1, v: 0 });
      if (o.z !== zone && t - since > rnd(j * 5) * .35) { o.g -= dt * 7; if (o.g < .04 || calm) { o.z = zone; o.g = calm ? 1 : .05; o.v = 2; } } else { o.v += (130 * (1 - o.g) - 13 * o.v) * dt; o.g += o.v * dt; }
      const s = set[o.z], r = j * 7.3 + kx, d = s[floor(rnd(r) * s.length)]; if (rnd(r + 4) < (o.z === 1 ? .35 : .08)) continue;
      const h = (o.z ? .74 : 1) * big * (.72 + rnd(r + 2) * .5); at((j + .2 + rnd(r + 1) * .6) * cell - X0, foot, h, h * max(0, o.g), () => DRAW[d](r)); }
  }

  function tick(now) {
    raf(tick); now /= 1e3; const gap = last ? now - last : .016; last = now; dt = min(.05, gap); t += dt; frame++; stat.n++; if (gap > .03) stat.late++; stat.max = max(stat.max, gap); const w0 = performance.now();
    const want = goal * 508, d = want - km, was = km, e = end ? max(0, (now - end) / 1.15) : 0; km = end ? min(508, km + max(d * 9, 420) * dt) : min(want, km + max(d * (2.6 + d / 160), min(d, 2)) * dt); if (km > 507.6) km = 508; if (floor(km) !== floor(was)) post({ k: floor(km) });
    const rate = (km - was) / max(dt, .001), up = ramp === null || cam + .56 * W < ramp + L * 1.2; if (!end) v += ((58 + min(1000, 7 * rate) + (up ? 90 : 0)) * u - v) * min(1, dt * 3); if (!calm) cam += v * dt;
    if (!calm && !up) zm += ([1, .9, 1, .72, .84, 1][zone] - zm) * min(1, dt * .55); W = W0 / zm;
    let z = 0; while (z < 5 && km >= Z[z + 1][0]) z++; if (z > zone && !end) setZone(zone + 1);
    const k = min(1, dt * (calm ? 3 : 7)); for (let i = 0; i < pal.length; i++) { const h = hex(Z[zone][i + 3]); for (let j = 0; j < 3; j++) pal[i][j] += (h[j] - pal[i][j]) * k; C[i] = `rgb(${pal[i].map(Math.round)})`; } for (const i of [0, 1]) AMP[i] += (RIDGE[zone][i] - AMP[i]) * k * .7; rainK += ((zone === 3 && !calm ? 1 : 0) - rainK) * k * .5;
    if (ramp === null && (km > 9 || calm)) ramp = calm ? -L - S : cam + .84 * W;
    let front = cam + .56 * W; if (calm) front = mix(.3 * W, W * 1.02 + 1.6 * S, km / 508); noseAt = calm ? min(front - .62 * S, W * 2) : (wide ? .56 * W - .56 * S : .56 * W - .52 * S) + sin(t * .8) * 3 * u; if (e) noseAt += (e * 1.5) ** 2 * W;
    if (nextRiv < RIV.length && km > RIV[nextRiv][0]) { const r = RIV[nextRiv++], x = cam + W + 40 * u, l = rivers[rivers.length - 1]; if (!l || l.x + l.w + S < x) rivers.push({ x, w: r[2] * S, n: r[1] }); } rivers = rivers.filter(r => r.x + r.w > cam - 40);
    if (nextSt < 12 && km >= ST[nextSt][0]) waitSt = nextSt++; const ls = signs[signs.length - 1]; if (waitSt >= 0 && (!ls || calm || ls.x - cam < (wide ? .5 : .1) * W)) { if (calm) signs = []; signs.push({ x: cam + (waitSt && !calm ? .7 : .3) * W, g: waitSt ? 0 : 1, v: 0, i: waitSt }); waitSt = -1; }
    if (!calm && !end && t > ghost && t - touched > 3) { ghost = t + 1.1 + Math.random(); const { random } = Math, p = random(); tap(W0 * (.3 + random() * .65), p < .4 ? H * (.06 + .18 * random()) : p < .75 ? D + random() * 60 * u - pan() : G + 9 - pan(), 1, 1); }

    let hole = 0; if (end || wipes.length || calm || frame & 1 || frame < 4) hole = drawSky(e);
    c = F; c.setTransform(pr, 0, 0, pr, 0, 0); c.clearRect(0, 0, W0, H); c.translate(0, G * (1 - zm)); c.scale(zm, zm); const p = pan(), fall = e ? ease((e - .1) / .6) ** 2 * H * 1.6 : 0; if (fall < H * 1.55) land(p, fall, front, e);
    if (e) { c.setTransform(pr, 0, 0, pr, 0, 0); finale(e, hole, front); if (e >= 1) { post({ done: 1 }); raf = () => { }; } }
    const work = performance.now() - w0; stat.work += work; slow = mix(slow, max(work, gap > .022 && gap < .1 ? 20 : 0), .03); if (slow > 15 && pr > 1 && t > 1.5) { pr = max(1, pr * .8); slow = 0; px(); } if (frame === 1) post({ first: 1 });
  }

  function land(p, fall, front, e) {
    const X0 = cam, base = G - 34 * u, tall = min(1.5 * u, (G - ty - 62 * u) / 190), hill = (kx, amp, f, seed, wl) => { c.beginPath(); c.moveTo(-2, G); for (let x = -2, st = 9 * u; x < W + st; x += st) { const n = noise((x + cam * kx) / (wl * u) + seed), m = noise((x + cam * kx) / (wl * .27 * u) + seed * 3); c.lineTo(x, base - amp * (.18 + .82 * clamp(n * 1.9 - .5) * (.86 + .14 * floor(m * 3) / 2)) * (G - ty) * (wide ? .56 : .74)); } c.lineTo(W + 20, G); c.fillStyle = f; c.fill(); };
    c.save(); c.translate(0, -p + fall * .8);
    hill(.07, AMP[0], C[0], 3, 150); row(rows[0], .2, 74 * u, base, FAR, tall * 1.06); hill(.26, AMP[1] * .8, C[1], 40, 120); box(-2, base - 1, W + 4, 40 * u, C[4]); row(rows[1], .5, 96 * u, base + 8 * u, MID, tall);
    c.translate(0, fall * .2); box(-2, G - 15 * u, W + 4, 24 * u, C[5]); c.beginPath(); for (let i = -1, w = 46 * u, o = cam % w; i * w < W + w; i++) { const x = i * w - o; c.moveTo(x, G - 7 * u); c.lineTo(x + 20 * u, G - 7 * u); } c.lineWidth = 2.4 * u; c.strokeStyle = C[4]; c.stroke();
    const creek = ramp === null ? cam + W * 2 : ramp + L * .12, wet = zone || ramp !== null ? rivers.concat(calm ? [] : { x: -W, w: creek + W }) : [{ x: -W, w: creek + W }];
    for (const r of wet) { const a = max(-60, r.x - X0), b = min(W + 60, r.x + r.w - X0); if (b < a) continue; poly([a + 16 * u, G - 33 * u, b - 26 * u, G - 33 * u, b, G + 3, a, G + 3], C[10]); c.beginPath(); for (let i = floor((a + X0) / (38 * u)); i * 38 * u - X0 < b - 50 * u; i++) { const x = i * 38 * u - X0 + sin(t + i) * 6 * u; if (x > a + 26 * u) { const y = G - (6 + rnd(i) * 22) * u; c.moveTo(x, y); c.lineTo(x + (8 + rnd(i * 2) * 15) * u, y); } } c.lineWidth = 2 * u; c.strokeStyle = 'rgba(255,255,255,.55)'; c.stroke(); }
    things = things.filter(o => { const x = o.X - X0; if (x < -90 * u) return 0; o.v += (170 * (1 - o.g) - 13 * o.v) * dt; o.g += o.v * dt; at(x, o.y, o.s * (.6 + .4 * o.g), o.s * o.g, () => DRAW[o.d](o.r)); return 1; });
    // the plan ahead is a line of light, as in the world that follows
    if (!e) { path(X0, calm ? front : max(front, tbm()), X0 + W + 20, 0); c.setLineDash([12 * u, 9 * u]); c.lineWidth = 4 * u; c.strokeStyle = INK[zone] ? SEA : ORA; c.lineDashOffset = X0 % (21 * u); if (ramp !== null) c.stroke(); c.setLineDash([]); }
    const built = spans(X0, front);
    // the earth is cut open, so the piles, the river beds and the tunnel show
    box(-2, G + 2, W + 4, H, SEA); c.beginPath(); for (let i = floor(X0 / (60 * u)) - 1; i * 60 * u < X0 + W; i++) if (rnd(i) > .4) { const x = i * 60 * u - X0, y = G + (34 + rnd(i * 3) * 190) * u, w = (18 + rnd(i * 5) * 50) * u; c.moveTo(x, y); c.lineTo(x + w, y); } c.lineWidth = 5 * u; c.lineCap = 'round'; c.strokeStyle = '#0c202d'; c.stroke(); c.lineCap = 'butt';
    for (const r of wet) { const a = r.x - X0, b = a + r.w, q = 42 * u; if (b < 0 || a > W) continue; c.beginPath(); c.moveTo(a, G + 2); c.bezierCurveTo(a + 30 * u, G + q, a + 50 * u, G + q, max(a + 80 * u, -9), G + q); c.lineTo(min(b - 80 * u, W + 9), G + q); c.bezierCurveTo(b - 50 * u, G + q, b - 30 * u, G + q, b, G + 2); c.fillStyle = C[10]; c.fill(); c.fillStyle = 'rgba(6,19,29,.38)'; c.fill();  }
    c.beginPath(); for (let i = floor(X0 / S) - 1; i * S < X0 + W + S; i++) if (i * S > built.first && front / S - i > -2.4) { const x = i * S - X0, h = 58 * u * clamp(front / S - i + 2.4); for (const o of [-12, 0, 12]) { c.moveTo(x + o * u, G + 9 * u); c.lineTo(x + o * u, G + 9 * u + h); } c.rect(x - 19 * u, G + 4 * u, 38 * u, 6 * u); } c.lineWidth = 4 * u; c.strokeStyle = '#24465a'; c.stroke();
    for (const r of wet) { const a = r.x - X0, b = a + r.w; if (r.n) { c.font = `600 expanded ${17 * u}px ${face},sans-serif`; c.fillStyle = WHI; c.textAlign = 'center'; c.fillText(r.n, (a + b) / 2, G + 27 * u); } }
    const head = tbm(); if (!calm && (ramp === null || X0 < ramp + L)) { c.save(); c.beginPath(); c.rect(-9, G + 2, W + 18, H); c.clip(); path(X0, X0 - 40, head, -22 * u); c.lineWidth = 66 * u; c.strokeStyle = CON; c.stroke(); c.lineWidth = 56 * u; c.strokeStyle = '#1c4055'; c.stroke(); c.setLineDash([2 * u, 26 * u]); c.lineDashOffset = X0; c.strokeStyle = '#2c5a73'; c.stroke(); c.setLineDash([]);
      const y = yAt(head), y2 = yAt(head - 60 * u), g = 1 - clamp((cam + .84 * W - head) / (60 * u)); c.translate(head - X0, y - 22 * u); c.rotate(Math.atan2(y - y2, 60 * u)); c.scale(u * g, u * g); box(-86, -36, 80, 72, YEL); box(-86, -36, 80, 14, '#ffe07a'); box(-62, -36, 5, 72, SEA); box(-34, -36, 5, 72, SEA); box(-8, -39, 12, 78, CON); c.beginPath(); for (let i = 0; i < 7; i++) { const o = (i / 7 + t * .7) % 1 * 78 - 39; c.moveTo(4, o - 5); c.lineTo(12, o); c.lineTo(4, o + 5); } c.fillStyle = ORA; c.fill(); for (let i = 0; i < 6; i++) { const o = (t * 1.7 + i / 6) % 1; disc(14 + o * 20, (rnd(i) - .5) * 70 + o * 9, 4 * (1 - o), '#6d8494'); } c.restore(); }
    if (e < .35) { path(X0, max(X0 - 20, -1e6), calm ? built.stop : ramp === null ? head - 70 * u : min(max(built.stop, min(head, ramp + L * .5)), front + S), 0); c.lineWidth = 4 * u; c.strokeStyle = TEAL; c.stroke(); }
    if (e < .6) train(X0, X0 + noseAt);
    signs = signs.filter(s => { const x = s.x - X0, [, en, lo] = ST[s.i]; s.v += (150 * (1 - s.g) - 14 * s.v) * dt; s.g = calm ? 1 : s.g + s.v * dt; c.font = `800 expanded ${31 * u}px ${face},sans-serif`; const w = max(c.measureText(en).width, 96 * u) / 2 + 17 * u; if (x < -w - 9) return 0; c.save(); c.beginPath(); c.rect(-9, 0, W + 18, G + 3); c.clip(); c.translate(x, G + (1 - s.g) * 110 * u); box(-w + 14 * u, -40 * u, 6 * u, 44 * u, SEA); box(w - 20 * u, -40 * u, 6 * u, 44 * u, SEA); box(-w - 3 * u, -101 * u, w * 2 + 6 * u, 76 * u, SEA); box(-w, -98 * u, w * 2, 70 * u, YEL); c.fillStyle = '#000'; c.textAlign = 'center'; c.fillText(en, 0, -38 * u); c.font = `700 ${17 * u}px "Anek Devanagari","Anek Gujarati","Kohinoor Devanagari","Noto Sans Devanagari",sans-serif`; c.fillText(lo, 0, -74 * u); c.restore(); return 1; });
    fx = fx.filter(f => !FX[f.k](f, t - f.a));
    if (rainK > .03) { c.beginPath(); for (let i = 0; i < 80 * rainK; i++) { const s = .7 + rnd(i) * .6, y = (rnd(i * 3) * H + t * 900 * s) % (H * 1.2) - H * .34, x = (rnd(i * 5) * W * 1.4 - t * 210 * s - cam * .3 + 1e6 * W) % (W * 1.3); c.moveTo(x, y); c.lineTo(x - 7 * u * s, y + 30 * u * s); } c.lineWidth = 1.5 * u; c.strokeStyle = 'rgba(190,226,248,.6)'; c.stroke(); }
    if (v > 420 * u && !e && !calm) { c.beginPath(); for (let i = 0; i < 9; i++) { const y = D - (rnd(i) * 150 - 30) * u, x = W * 1.3 - (rnd(i * 3) * W + t * v * 2.2) % (W * 1.6); c.moveTo(x, y); c.lineTo(x + 90 * u, y); } c.lineWidth = 2 * u; c.strokeStyle = 'rgba(255,255,255,.6)'; c.stroke(); }
    c.restore();
  }
  const tbm = () => ramp === null ? cam + .84 * W : min(cam + .84 * W, ramp + L * .42);

  // ---- the ending: the sun opens onto the world, and the railway bends into its true shape on the map
  function finale(e, hole, front) {
    if (hole[2]) { c.globalCompositeOperation = 'destination-out'; disc(hole[0], hole[1], hole[2] - H * .25, WHI); c.globalCompositeOperation = 'source-over'; }
    const n = route.length - 1, m = i => ease((e - .2 - .12 * i / n) / .42), cut = 1 - ease((e - .8) / .2), p = pan(), k = ease((e - .2) / .4); c.beginPath(); c.lineJoin = c.lineCap = 'round';
    if (e > .06) for (let i = 0; i <= n; i++) { const x0 = mix(-.15, 1.15, i / n) * W0, a = m(i); if (i / n > cut + .001) break; c.lineTo(mix(x0, route[i][0], a), mix(G + (yAt(x0 / zm + cam) - p - G) * zm, route[i][1], a)); }
    c.lineWidth = mix(4 * u, 4, k); c.strokeStyle = k > .5 ? WHI : TEAL; c.stroke(); disc(route[0][0], route[0][1], back((e - .55) / .25) * 6.5, SEA); disc(route[0][0], route[0][1], back((e - .55) / .25) * 4.5, YEL); c.lineCap = 'butt';
  }

  return m => {
    if (m.b) { B = m.b.getContext('2d'); F = m.f.getContext('2d'); calm = m.calm; size(m); if (m.font && typeof FontFace !== 'undefined' && self.fonts && self.fonts.add) { const f = new FontFace('Anek Latin', `url(${m.font})`, { weight: '300 800', stretch: '75% 125%' }); f.load().then(x => { self.fonts.add(x); face = '"Anek Latin"'; }, () => { }); } tick(performance.now()); }
    else if (m.w) { const o = W; size(m); if (abs(o - W) > 40) { signs = []; rivers = []; things = []; if (ramp !== null) { ramp = cam - L - W; } } }
    else if (m.p !== undefined) goal = max(goal, m.p);
    else if (m.tap) tap(m.tap[0], m.tap[1], m.drag);
    else if (m.end) { goal = 1; route = m.end; end = performance.now() / 1e3; v = max(v, 500 * u); }
    else if (m.stat) post({ stat: { ...stat, work: stat.work / stat.n, pr } });
  };
}

const LINES = [
  'India’s bullet train line, Mumbai to Ahmedabad, at real scale.',
  'The line is built for 320 km an hour. Your internet is doing its best.',
  'One girder is 40 m long and weighs 970 tonnes. Please lift with your knees.',
  'The first 21 km run under Mumbai. Window seat, no view.',
  '461 km of piers are standing. Not one has asked for a chai break.',
  '378 km of deck is up. Walk it and one vada pav will not be enough.',
  '508 km, 12 stations, zero “side please”.',
  '116 km of track is laid, and nobody said “bas, five minutes”.',
  'Vaitarna gets the longest river bridge, 2.3 km. The fish were not consulted.',
  'Everything you are about to see is at real scale. Only this wait is exaggerated.',
  'A tunnel under the creek, bridges over the rivers, traffic jams nowhere.',
  'Narmada coming up. Hands inside. Phone also inside.',
  'Finish your thepla early. At 320 km an hour, Surat comes quickly.'
];
// where the real line lies in the first picture from space: x from the middle and y from the top, in thousandths of the height
const ROUTE = [8, 624, 21, 618, 16, 606, 6, 597, 3, 583, 3, 569, 5, 555, 9, 542, 14, 529, 15, 515, 17, 501, 17, 488, 12, 476, 13, 462, 12, 450, 14, 437, 14, 424, 19, 411, 26, 401, 27, 389, 20, 379, 10, 370, 0, 362, -8, 352, -13, 340];
const KM = [0, 28, 65, 105, 168, 219, 265, 323, 398, 448, 500, 506];
const CSS = `.ld{position:fixed;inset:0;z-index:20;overflow:hidden;color:#fff;background:#0f2636;font:500 17px/1.32 "Anek Latin","Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;cursor:pointer;--g:16px}
.ld canvas{position:absolute;inset:0;width:100%;height:100%;display:block}.ld p{margin:0}
.ld-t{position:absolute;margin:0;left:calc(var(--g) + env(safe-area-inset-left,0px));top:calc(18px + env(safe-area-inset-top,0px));font-size:23px;line-height:1.1;font-weight:700;font-stretch:118%;letter-spacing:-.01em;white-space:nowrap;transform-origin:0 0;transform:translate(0,30vh) scale(3.05);transition:color .2s}
.ld-t.ink{color:#06131d}
.ld-b{position:absolute;left:calc(var(--g) + env(safe-area-inset-left,0px));right:calc(var(--g) + env(safe-area-inset-right,0px));bottom:calc(14px + env(safe-area-inset-bottom,0px));transition:opacity .25s,transform .4s cubic-bezier(.5,0,1,1);pointer-events:none}
.ld-w{min-height:2.64em;max-width:27em;display:flex;align-items:flex-end;text-wrap:balance}.ld-w span{transition:opacity .3s,transform .45s cubic-bezier(.23,1,.32,1)}.ld-w .out{opacity:0;transform:translateY(8px)}
.ld-r{position:relative;height:4px;margin:12px 0 7px;background:#24465a}.ld-r i{position:absolute;inset:0;background:#3fe0c0;transform-origin:0 0;transform:scaleX(0);transition:transform .25s linear}.ld-r b{position:absolute;top:-2px;width:4px;height:8px;margin-left:-2px;background:#ffc91f}
.ld-s{display:flex;justify-content:space-between;gap:14px;font-size:14px;color:#c5d0d7;font-variant-numeric:tabular-nums;white-space:nowrap}.ld-s span:first-child{overflow:hidden;text-overflow:ellipsis}.ld-s span+span{color:#ffc91f;font-weight:700;transition:opacity .4s}
.ld-h{display:flex;align-items:flex-end;justify-content:space-between;gap:20px}.ld-n{flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:12px}
.ld-p{color:#ffc91f;font-size:34px;line-height:.86;font-weight:700;font-stretch:112%;font-variant-numeric:tabular-nums;letter-spacing:-.01em;white-space:nowrap;animation:ld-p 2s infinite}.ld-p small{font-size:.56em;font-weight:600;margin-left:.08em}
@keyframes ld-p{0%,46%{opacity:1;animation-timing-function:ease-in-out}72%{opacity:.45;animation-timing-function:ease-in-out}100%{opacity:1}}
.ld-go{pointer-events:auto;display:none;min-height:46px;padding:0 19px;border:0;border-radius:4px;background:#ffc91f;color:#000;font-family:inherit;font-size:17px;line-height:1;font-weight:700;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent}.ld-go.on{display:block;animation:ld-go .35s cubic-bezier(.23,1,.32,1)}.ld-go:active{transform:scale(.97)}.ld-go:focus-visible{outline:3px solid #fff;outline-offset:2px}
@keyframes ld-go{from{opacity:0;transform:translateY(8px)}}
.ld-v{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.ld.go{background:none;pointer-events:none}.go .ld-t{color:#fff;transition-delay:.42s;text-shadow:0 0 14px rgba(3,10,16,.55),0 1px 2px rgba(3,10,16,.5)}.ld.go .ld-b{opacity:0;transform:translateY(40px);transition-delay:.3s}.go .ld-p{animation:none}.go .ld-go{visibility:hidden}
@media(min-width:760px){.ld{--g:24px;font-size:20px}.ld-t{font-size:27px;top:calc(15px + env(safe-area-inset-top,0px));font-stretch:125%;transform:translate(clamp(0px,3vw,56px),30vh) scale(4.6)}.ld-s{font-size:15px}.ld-b{bottom:calc(20px + env(safe-area-inset-bottom,0px))}}
@media(max-height:519px){.ld{font-size:16px}.ld-w{min-height:1.32em;max-width:none}.ld-b{bottom:calc(10px + env(safe-area-inset-bottom,0px))}.ld-r{margin:8px 0 5px}}
@media(min-width:760px) and (max-height:519px){.ld-t{transform:translate(0,20vh) scale(3)}}
@media(max-height:620px) and (max-width:759px){.ld{font-size:16px}}
@media(prefers-reduced-motion:reduce){.ld.go{opacity:0;transition:opacity .5s}.ld-w .out{transform:none}.ld-p,.ld-go.on{animation:none}}`;

function startLoader({ host = document.body, font } = {}) {
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, el = document.createElement('div'), $ = q => el.querySelector(q); el.className = 'ld';
  el.innerHTML = `<style>${CSS}</style><canvas></canvas><div class="ld-t" aria-hidden="true">Line <span>0</span></div><canvas></canvas><div class="ld-b"><div class="ld-h"><p class="ld-w" aria-hidden="true"><span>${LINES[0]}</span></p><div class="ld-n"><button type="button" class="ld-go">Tap to start</button><div class="ld-p" aria-hidden="true"><span>0</span><small>%</small></div></div></div><div class="ld-r" role="progressbar" aria-label="Loading Line 508" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i>${KM.map(k => `<b style="left:${k / 5.08}%"></b>`).join('')}</div><p class="ld-s" aria-hidden="true"><span>Loading</span><span>Tap to build</span></p><p class="ld-v" role="status"></p></div>`;
  host.appendChild(el);
  const num = $('.ld-t span'), title = $('.ld-t'), bar = $('.ld-r'), fill = $('.ld-r i'), words = $('.ld-w span'), foot = $('.ld-s span'), hint = $('.ld-s span+span'), live = $('.ld-v'), pct = $('.ld-p span'), go = $('.ld-go');
  const t0 = performance.now(), info = { first: 0, mode: 'worker' }; let label = '', value = 0, km = 0, send, worker, done, made = 0, spoke = -1, told = 0, wi = 0, queue = [], statCb, audio;
  const box = () => { const r = title.getBoundingClientRect(); return { w: el.clientWidth, h: el.clientHeight, r: devicePixelRatio || 1, ty: r.top + r.height * .86 }; };
  const hear = m => {
    if (m.k !== undefined) { km = m.k; num.textContent = km; fill.style.transform = `scaleX(${km / 508})`; const p = Math.floor(km / 5.08); if (p !== told) { told = p; bar.setAttribute('aria-valuenow', p); bar.setAttribute('aria-valuetext', `${km} of 508 km`); say(); } }
    if (m.ink !== undefined && !done) title.classList.toggle('ink', !!m.ink); if (m.made) { made++; } if (m.horn) horn(); if (m.first) info.first = performance.now() - t0; if (m.done && done) done(); if (m.stat && statCb) statCb({ ...m.stat, ...info });
  };
  const say = () => { foot.textContent = label; pct.textContent = told; const q = Math.floor(told / 25); if (q > spoke) { spoke = q; live.textContent = `Loading, ${told} percent. ${label}`; } };
  // paint in a worker; if the page may not have one, paint here
  const fresh = () => { for (const c of el.querySelectorAll('canvas')) c.replaceWith(document.createElement('canvas')); };
  const begin = (post, move) => { const [b, f] = el.querySelectorAll('canvas'), x = move ? [b.transferControlToOffscreen(), f.transferControlToOffscreen()] : [b, f]; post({ b: x[0], f: x[1], calm, font: font && new URL(font, location.href).href, ...box() }, move ? x : undefined); send = post; for (const q of queue) send(q); queue = []; };
  const local = () => { if (info.mode === 'page') return; info.mode = 'page'; if (worker) worker.terminate(); fresh(); const h = stage(hear, f => requestAnimationFrame(f)); begin(m => h(m)); };
  try {
    if (!HTMLCanvasElement.prototype.transferControlToOffscreen) throw 0;
    worker = new Worker(URL.createObjectURL(new Blob([`const h=(${stage})(m=>postMessage(m),f=>requestAnimationFrame(f));onmessage=e=>h(e.data)`], { type: 'text/javascript' }))); worker.onerror = local; worker.onmessage = e => hear(e.data); begin((m, x) => worker.postMessage(m, x), true);
  } catch (_) { local(); }
  const tell = m => send ? send(m) : queue.push(m);
  // fingers
  let down = null; const xy = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const press = e => { down = xy(e); tell({ tap: down }); if (hint.style.opacity !== '0') { hint.style.opacity = '0'; setTimeout(() => hint.remove(), 500); } }, move = e => { if (!down) return; const p = xy(e); if (Math.hypot(p[0] - down[0], p[1] - down[1]) > 26) { down = p; tell({ tap: p, drag: 1 }); } }, lift = () => { down = null; };
  el.addEventListener('pointerdown', press); el.addEventListener('pointermove', move); addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  let begun = null; const enter = e => { if (begun && e.key === 'Enter' && e.target !== go) begun(); }; go.addEventListener('pointerdown', e => e.stopPropagation()); addEventListener('keydown', enter); // the button starts; it builds nothing
  const resize = () => tell(box()); addEventListener('resize', resize);
  function horn() { try { audio = audio || new AudioContext(); const n = audio.currentTime, g = audio.createGain(); g.connect(audio.destination); g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(.07, n + .03); g.gain.setValueAtTime(.07, n + .28); g.gain.linearRampToValueAtTime(0, n + .5); for (const f of [392, 494, 587]) { const o = audio.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(g); o.start(n); o.stop(n + .52); } } catch (_) { } }
  // one line of talk at a time, long enough to read
  let told2 = 0; const talk = setInterval(() => { let s; if (made > 11 && !told2) { told2 = 1; s = `You have added ${made} things to the landscape. The engineers are adjusting the map.`; } else s = LINES[wi = (wi + 1) % LINES.length]; words.classList.add('out'); setTimeout(() => { words.textContent = s; words.classList.remove('out'); }, 300); }, 4600);
  return {
    el, since: t0, canStart(f) { begun = () => { begun = null; go.disabled = true; f(); }; go.onclick = () => begun?.(); go.classList.add('on'); hint.style.opacity = '0'; /* one invitation at a time */ live.textContent = 'The map is ready. Tap to start, or wait for the rest.'; },
    progress(p, l) { value = Math.max(value, Math.min(1, p)); if (l !== undefined) label = l; say(); tell({ p: value }); },
    finish(route) {
      clearInterval(talk); el.classList.add('go'); title.classList.remove('ink'); live.textContent = 'Loaded'; const h = el.clientHeight, w = el.clientWidth, r = route || ROUTE.reduce((a, n, i) => (i & 1 ? a[a.length - 1].push(n * h / 1000) : a.push([w / 2 + n * h / 1000]), a), []); tell({ end: r });
      return new Promise(ok => { let o = 0; done = () => { if (o++) return; removeEventListener('resize', resize); removeEventListener('keydown', enter); removeEventListener('pointerup', lift); removeEventListener('pointercancel', lift); if (worker) worker.terminate(); el.remove(); ok(); }; setTimeout(done, 1200); });
    },
    stats: () => new Promise(ok => { statCb = ok; tell({ stat: 1 }); })
  };
}
window.startLoader = startLoader;
