// The musical idea. Key: Sa = G (G4 392 Hz). Scale: raga Hamsadhwani, G A B D F# (Sa Re Ga Pa Ni), which opens a concert: every note agrees with every other.
// The signature, five notes with the beat of wheels over a rail joint: B4-D5, F#5-A5, G5 (Ga-Pa, Ni-Re, Sa): da-dum, da-dum, daa. On a struck string like a santoor; Re slides into Sa.
// The ride is the train playing its track like a piano roll: a step every 10 m, a da-dum every 40 m, a phrase every 1280 m, so the tempo IS the speed (104 beats a minute at 249 km/h).
// The motor sings up the same scale while it pulls and down while it brakes, in three gears, and is silent at cruise. A soft pad moves between G, B minor 7 (always in a tunnel) and D.
// Map and platform: a tanpura (D4 G4 G4 G3) now and then, with long silences. Phrases without a melody and phrases with wheels only keep twenty minutes light.
// The strings, the drone and the pad are worked out once into small buffers, so a note costs two nodes. The only noise is a faint breath of air.
// On from the start. Browsers keep a page silent until it has been touched, so it begins with the first tap, click or key.
// Whoever turns it off keeps it off on the next visit. A hidden tab is silent.
// iPhone: a page's sound counts as "ambient" and the ring switch silences it, so while sound is on the page asks for "playback", as a video does (navigator.audioSession,
// Safari only). With the party's microphone on it must be "play-and-record" or the microphone is refused. A call, the lock screen or another app "interrupts" the sound, and
// only a new tap brings it back: arm() listens for that tap from the moment the sound stops.
export function makeAudio(ctx) {
  const KEY = 'line508-sound', stored = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  let A = null, rec = false, on = !ctx.query.has('shot') && stored() !== 'off', N = {};
  const phone = ctx.mobile, session = () => { try { const s = navigator.audioSession, t = rec ? 'play-and-record' : on ? 'playback' : 'auto'; if (s && s.type !== t) s.type = t; } catch { } };
  // ---- notes: degrees of the scale, 0 = G4, 5 = G5, -5 = G3
  const SCALE = [392, 440, 493.88, 587.33, 739.99], hz = d => SCALE[(d % 5 + 5) % 5] * 2 ** Math.floor(d / 5), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const hash = n => { n = Math.imul(n ^ 0x3d, 0x9e3779b1); n ^= n >>> 15; n = Math.imul(n, 0x85ebca6b); return ((n ^ n >>> 13) >>> 0) / 4294967296; };
  const SIGN = [[0, 2], [1, 3], [4, 4], [5, 6], [8, 5]] /* [beat, degree] */, REPLY = [[[0, 4], [1, 6], [4, 5]], [[0, 5], [1, 4], [4, 3]], [[0, 2], [1, 3], [4, 5]], [[0, 7], [1, 6], [4, 4], [5, 5]]];
  const CHORDS = [[-5, -2, 2, 4], [-3, -1, 1, 3], [-4, -2, 1, 4]], TURNS = [0, 0, 1, 0, 2, 2, 1, 0];
  const LADDER = [[2, 3, 4, 5, 6, 7, 8], [1, 2, 3, 4, 6, 7, 8], [-1, 1, 3, 4, 6, 8, 9]];
  // ---- instruments, drawn once. A partial is [frequency, loudness, seconds to fall by 60 dB]
  const SR = 22050, G5 = SCALE[0] * 2, G3 = SCALE[0] / 2;
  const buffer = (sec, fill) => { const b = A.createBuffer(1, Math.round(SR * sec), SR), d = b.getChannelData(0); fill(d, d.length); let m = 0; for (const x of d) m = Math.max(m, Math.abs(x)); for (let i = 0; i < d.length; i++) d[i] /= m; return b; };
  const struck = (sec, soft, parts) => buffer(sec, (d, n) => { for (const [f, a, fall] of parts) { const w = 2 * Math.PI * f / SR, r = 10 ** (-3 / (fall * SR)), c = 2 * r * Math.cos(w), q = r * r; let y1 = 0, y2 = -a * Math.sin(w) / r; for (let i = 0; i < n; i++) { const y = c * y1 - q * y2; d[i] += y; y2 = y1; y1 = y; } } const up = soft * SR, end = SR * .06; for (let i = 0; i < up; i++) d[i] *= .5 - .5 * Math.cos(Math.PI * i / up); for (let i = 0; i < end; i++) d[n - 1 - i] *= i / end; });
  const MAKE = {
    // three strings a hair apart, struck an eighth of the way along: the slow shimmer of a santoor
    string: () => struck(2.2, .0015, [0, .0011, -.0008].flatMap(k => [1, 2, 3, 4, 5, 6, 7, 9].map(n => [G5 * n * (1 + k) * Math.sqrt(1 + .00012 * n * n), Math.sin(n * Math.PI / 8) / n ** 1.15, 2.6 / (1 + .55 * (n - 1))]))),
    // a felt mallet on a wooden bar: the wheels
    bar: () => struck(.9, .003, [[SCALE[0], 1, .8], [SCALE[0] * 2, .3, .5], [SCALE[0] * 4, .2, .16], [SCALE[0] * 6, .05, .07]]),
    thump: () => struck(.3, .004, [[98, 1, .22], [196, .35, .12]]),
    // a tanpura's buzz: the light runs down through the overtones after the pluck
    drone: () => buffer(6, (d, n) => { const S = 64; for (let k = 1; k <= 16; k++) { const w = 2 * Math.PI * G3 * k * 1.0002 ** k / SR, c = 2 * Math.cos(w), at = .12 + 1.5 * (1 - k / 16) ** 1.4; let y1 = 0, y2 = -Math.sin(w), e0 = 0; for (let i = 0; i < n; i += S) { const t = (i + S) / SR, e1 = Math.min(1, t / .012) * k ** -.75 * (.3 * Math.exp(-t * (1 + k * .22)) + .8 * Math.exp(-(((t - at) / (.35 + at * .5)) ** 2)) * Math.exp(-t * .7)) * Math.min(1, (6 - t) / .8); for (let j = 0; j < S && i + j < n; j++) { const y = c * y1 - y2; d[i + j] += y * (e0 + (e1 - e0) * j / S); y2 = y1; y1 = y; } e0 = e1; } } }),
    // many voices on one note, a loop of 5 s without a seam (every line fits it a whole number of times)
    pad: () => buffer(5, (d, n) => { for (let k = 1; k <= 7; k++) for (let j = -2; j <= 2; j++) { const w = 2 * Math.PI * (Math.round(SCALE[0] * k * 5) + j * (k > 3 ? 2 : 1)) / 5 / SR, c = 2 * Math.cos(w), p = Math.random() * 6.283, a = k ** -1.5 * [1, .3, .12][Math.abs(j)]; let y1 = a * Math.sin(p - w), y2 = a * Math.sin(p - 2 * w); for (let i = 0; i < n; i++) { const y = c * y1 - y2; d[i] += y; y2 = y1; y1 = y; } } }),
    air: () => buffer(4, (d, n) => { for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const m = 4000; for (let i = 0; i < m; i++) d[i] = d[i] * Math.sqrt(i / m) + d[n - m + i] * Math.sqrt(1 - i / m); }) };
  const B = {}; let ready = false;
  const gain = (v, to) => { const g = A.createGain(); g.gain.value = v; g.connect(to); return g; }, filter = (type, f, q, to) => { const F = A.createBiquadFilter(); F.type = type; F.frequency.value = f; F.Q.value = q; F.connect(to); return F; };
  function build() {
    A = new (window.AudioContext || window.webkitAudioContext)(); const lim = A.createDynamicsCompressor(); lim.threshold.value = -14; lim.knee.value = 12; lim.ratio.value = 8; lim.attack.value = .004; lim.connect(A.destination);
    // a small speaker plays next to nothing below 300 Hz and only wastes its strength on it
    N.duck = gain(1, phone ? filter('highpass', 170, .7, gain(1.5, lim)) : lim); N.out = gain(0, N.duck); A.onstatechange = () => { if (on && A.state !== 'running') arm(); };
    N.bus = gain(1, N.out); const ir = A.createBuffer(2, A.sampleRate * 2, A.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < d.length; i++) { y += ((Math.random() * 2 - 1) - y) * .3; d[i] = y * Math.exp(-i / A.sampleRate * 3.6); } } const rev = A.createConvolver(); rev.buffer = ir; N.wet = gain(0, N.out); N.bus.connect(rev).connect(N.wet);
    N.tone = filter('lowpass', 2400, .3, N.bus); N.play = gain(1, N.tone); N.side = [-.4, .4].map(p => { if (!A.createStereoPanner) return N.play; const s = A.createStereoPanner(); s.pan.value = p; s.connect(N.play); return s; });
    N.pad = gain(0, N.padF = filter('lowpass', 900, .3, N.bus)); N.air = gain(0, N.bus); N.airF = filter('bandpass', 600, .8, N.air);
    N.sing = gain(0, filter('lowpass', 2600, .3, N.bus)); N.motor = A.createOscillator(); N.motor.setPeriodicWave(A.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, .5, .22, .2, .06, .07]))); N.motor.frequency.value = hz(0); N.motor.connect(N.sing); N.motor.start();
    // one instrument at a time, so that the first tap does not wait for them
    const todo = Object.keys(MAKE), next = () => { const k = todo.shift(); if (k) { B[k] = MAKE[k](); setTimeout(next, 0); return; } N.voices = CHORDS[0].map(d => { const s = loop(B.pad, N.pad); s.playbackRate.value = hz(d) / SCALE[0]; return s; }); loop(B.air, N.airF); ready = true; }; setTimeout(next, 0);
  }
  const loop = (buf, to) => { const s = A.createBufferSource(); s.buffer = buf; s.loop = true; if (buf === B.air) s.loopEnd = buf.duration - 4000 / SR; s.connect(to); s.start(0, Math.random() * 3); return s; };
  const hit = (buf, rate, t, amp, to, from) => { const s = A.createBufferSource(), g = gain(amp, to); s.buffer = buf; if (from) { s.playbackRate.setValueAtTime(from, t); s.playbackRate.setTargetAtTime(rate, t + .03, .022); } else s.playbackRate.value = rate; s.connect(g); s.start(t); };
  const string = (d, t, amp, to = N.bus, from) => hit(B.string, hz(d) / G5, t, amp, to, from && hz(from) / G5), bar = (d, t, amp, to = N.play) => hit(B.bar, hz(d) / SCALE[0], t, amp, to), drone = (d, t, amp) => hit(B.drone, hz(d) / G3, t, amp, N.bus);
  // a line of the melody: u = one beat in seconds
  const line = (notes, t, u, amp, to) => { for (const [b, d] of notes) string(d, t + b * u, amp * (b % 4 ? .8 : 1), to); };
  // ---- the signature. A second of santoor roll under the last note, the drone below
  let signed = -99, want = false;
  function chime() { if (!on || !A) return; if (!ready) { want = true; return; } const t = A.currentTime + .06, u = .185; if (t - signed < 3) return; signed = t;
    for (const [b, d] of SIGN) { const at = t + b * u * 1.06; string(d, at, b === 8 ? .3 : b % 4 ? .24 : .27, N.bus, b === 8 && 6); bar(d - 5, at, .085, N.bus); }
    const e = t + 8 * u * 1.06; for (let i = 1; i < 12; i++) string(i % 2 ? 0 : 5, e + .1 + i * .078, .075 * (1 - i / 13)); string(8, e + 1.12, .07); drone(-5, t, .13); drone(-2, e, .1);
    N.play.gain.setTargetAtTime(.3, t - .05, .08); N.play.gain.setTargetAtTime(1, e + 1.1, .7); }
  // one-shot sounds that a tap in the cab asked for: they play even while the ambient sound is off
  async function shot(notes, type, cut, vol = 1) { try { if (!A) build(); if (A.state !== 'running') await A.resume(); const F = A.createBiquadFilter(), g = A.createGain(), t0 = A.currentTime + .03; F.type = 'lowpass'; F.frequency.value = cut; g.gain.value = .9 * vol; F.connect(g).connect(A.destination); let end = 0; for (const [dt, len, amp, ...fs] of notes) for (const f of fs) { const o = A.createOscillator(), q = A.createGain(), t = t0 + dt; o.type = type; o.frequency.value = f; q.gain.setValueAtTime(0, t); q.gain.linearRampToValueAtTime(amp, t + .015); q.gain.setValueAtTime(amp, t + len * .7); q.gain.exponentialRampToValueAtTime(.0005, t + len); o.connect(q).connect(F); o.start(t); o.stop(t + len + .02); end = Math.max(end, dt + len); } setTimeout(() => { g.disconnect(); if (!on) A.suspend(); }, end * 1000 + 300); } catch { } }
  // a truck horn's little tune, and a small bell for a find
  const horn = v => shot([[0, .13, .07, 392, 493.9], [.16, .13, .07, 392, 493.9], [.32, .3, .075, 587.3, 740], [.68, .13, .07, 493.9, 587.3], [.84, .55, .08, 392, 493.9]], 'sawtooth', 1700, v), ting = () => shot([[0, .5, .08, 1174.7], [.09, .7, .07, 1568]], 'sine', 6000);
  const set = (p, v, k = .25) => p.setTargetAtTime(v, A.currentTime, k);
  const FIRST = ['pointerup', 'touchend', 'click', 'keydown'];
  function arm() { for (const e of FIRST) addEventListener(e, start, true); }
  async function start() { if (!on || document.hidden) return; try { session(); if (!A) build(); if (A.state !== 'running') await A.resume(); if (!on || A.state !== 'running') return; set(N.out.gain, .8, .5); for (const e of FIRST) removeEventListener(e, start, true); } catch { } }
  arm(); if (navigator.userActivation?.hasBeenActive) start(); // the loading picture was already played with
  document.addEventListener('visibilitychange', () => { if (!A || !on) return; if (document.hidden) A.suspend(); else { arm(); start(); } }); // an iPhone may leave resume() waiting for ever, so the tap is listened for first
  // the party train: somebody in the coach is talking, so the train steps back (k 0..1); and the small sounds of the game
  const duck = k => { if (A && N.duck) set(N.duck.gain, 1 - .78 * Math.min(1, Math.max(0, k)), k > .3 ? .06 : .35); };
  // the sounds of Ticketless glide: a note is [start, seconds, loudness, from Hz, to Hz]. trill = [Hz, how far]: the pea in the guard's whistle. They only join a sound that is running already, nobody's tap asked for them
  function glide(notes, vol, type, cut, trill) { if (!A || A.state !== 'running') return; const F = filter('lowpass', cut, .3, A.destination), g = gain(.9 * vol, F), t0 = A.currentTime + .02; let pea = null, left = notes.length; if (trill) { pea = A.createOscillator(); pea.frequency.value = trill[0]; pea.start(t0); }
    for (const [dt, len, amp, a, b] of notes) { const o = A.createOscillator(), q = gain(0, g), t = t0 + dt, up = Math.min(.012, len / 5); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len * .8); q.gain.setValueAtTime(0, t); q.gain.linearRampToValueAtTime(amp, t + up); q.gain.setValueAtTime(amp, t + len * .55); q.gain.exponentialRampToValueAtTime(.0005, t + len); if (pea) { pea.connect(gain(trill[1], o.frequency)); pea.connect(gain(amp * .45, q.gain)); } o.connect(q); o.start(t); o.stop(t + len); o.onended = () => { if (!--left) { pea?.stop(); F.disconnect(); } }; } }
  const PLAY = { horn, chime: () => chime(), stamp: v => shot([[0, .09, .1, 196, 98], [0, .05, .05, 587.3]], 'triangle', 900, v), coin: v => shot([[0, .22, .04, 1975.5], [.06, .3, .035, 2349.3]], 'sine', 7000, v),
    hiccup: v => glide([[0, .08, .16, 400, 980], [.11, .1, .11, 1250, 560]], v, 'triangle', 4200), whistle: v => glide([[0, .6, .05, 2150, 2350], [0, .6, .035, 2560, 2790]], v, 'triangle', 6000, [34, 130]),
    screech: v => glide([[0, 3.6, .035, 2300, 900], [.05, 3.5, .03, 2960, 1180], [.1, 3.7, .10, 190, 48], [3.95, .3, .22, 150, 45]], v, 'triangle', 5200, [23, 60]), hush: v => glide([[0, 1.5, .05, 1400, 220], [.2, 1.3, .03, 2100, 300]], v, 'triangle', 2400),
    thunk: v => glide([[0, .17, .3, 260, 70], [0, .04, .12, 1100, 300], [.07, .05, .06, 640, 380]], v, 'triangle', 2600), caught: v => glide([[0, .13, .1, 739.99, 739.99], [.14, .13, .1, 587.33, 587.33], [.28, .48, .13, 440, 392]], v, 'triangle', 3000) };
  // vol: 1 in your own coach, less from next door; the caller decides
  const play = (kind, vol = 1) => { if (on && vol > 0 && !document.hidden) PLAY[kind]?.(vol); };
  // the party's dance on the rug (party/statue.js): a garba in six, on the same scale. It stops dead when the signal turns red, and that silence is the game
  let D6 = null; const RIFF = [5, 7, 8, 7, 5, 6, 5, 3, 5, 2, 3, 4]; function dance(on_) { if (!A || !ready) return; if (on_ && on) { N.dance ||= gain(0, N.out); N.dance.gain.cancelScheduledValues(A.currentTime); N.dance.gain.setTargetAtTime(1, A.currentTime, .01); D6 = { n: 0, at: A.currentTime + .05 }; set(N.play.gain, .12, .05); } else if (N.dance) { D6 = null; N.dance.gain.setTargetAtTime(0, A.currentTime, .012); set(N.play.gain, 1, 1.2); } }
  const garba = now => { for (; D6.at < now + .25; D6.n++, D6.at += .138) { const i = D6.n % 12, t = D6.at, r = i % 6; if (r === 0 || r === 3) { hit(B.bar, r ? .75 : .5, t, r ? .2 : .3, N.dance, r ? .95 : .72); if (!phone) hit(B.thump, r ? 1.2 : .9, t, .3, N.dance); } if (r === 2 || r === 5) hit(B.bar, 4, t, .09, N.dance); if (r === 4) hit(B.bar, 1.5, t, .1, N.dance); if (D6.n % 24 < 21 && (r !== 1 || i > 6)) string(RIFF[i] + (D6.n % 48 > 23 ? 1 : 0), t, r ? .1 : .16, N.dance); } };
  // a train the other way: the air swells for a second and a chord falls a tone, as a passing horn does
  ctx.bus?.on?.('train', k => { if (k !== 'pass' || !on || !A || !ready || ctx.director.mode === 'orbit') return; const t = A.currentTime, g = N.air.gain; g.cancelScheduledValues(t); g.setTargetAtTime(.05, t, .12); g.setTargetAtTime(.004, t + .7, .3); for (const [d, a] of [[0, .1], [2, .08], [3, .07]]) { hit(B.bar, hz(d) / SCALE[0], t + .05, a, N.bus); hit(B.bar, hz(d) / SCALE[0] * .89, t + .55, a * .8, N.bus); } });
  // the party's microphone: true just before it is asked for, false once it is closed
  const record = k => { k = !!k; if (k !== rec) { rec = k; session(); } };
  // ---- the track as a piano roll: step n (10 m) sounds at time t, gap = seconds to the next step, k = speed 0..1
  let chord = 0; const turn = c => { chord = c; CHORDS[c].forEach((d, i) => set(N.voices[i].playbackRate, hz(d) / SCALE[0], .3)); };
  function step(n, t, gap, k, tun) {
    const phrase = n >> 7, i = n & 127, beat = n & 3, rest = (phrase & 3) === 3 && k > .5, busy = rest ? 0 : k < .3 ? 3 : 1 + (hash(phrase) * 3 | 0), L = LADDER[chord], loud = .6 + .4 * k;
    if (!(n & 63)) { const c = tun ? 1 : TURNS[n >> 6 & 7]; if (c !== chord) turn(c); }
    if (!beat && !(rest && n & 4)) { const u = Math.min(gap, .19), a = (n & 7 ? .12 : .155) * loud, d = CHORDS[chord][n & 8 ? 1 : 0] + 5; bar(d, t, a); bar(d + (n & 16 ? 3 : 2), t + u, a * .72); if (!phone) { hit(B.thump, 1, t, a * .8, N.play); hit(B.thump, 1, t + u, a * .5, N.play); } }
    else if (beat && !rest && (beat === 2 || busy > (beat === 3 ? 1 : 2))) { const b = n >> 4, w = ((n + (hash(b) * 6 | 0)) % 12 + 12) % 12, up = w < 7 ? w : 12 - w; bar(L[up], t, (beat === 2 ? .105 : .078) * loud * (.75 + .5 * hash(n)), N.side[n >> 1 & 1]); if (k > .75 && beat === 2 && n & 4) bar(L[up] + 5, t, .03, N.side[n >> 3 & 1]); }
    const u = clamp(gap, .13, .2); if (i === 32 && (phrase & 3) === 1) line(SIGN, t, u, .12); else if ((i === 0 || i === 64) && !rest && hash(n) < .6) line(REPLY[hash(n + 1) * 4 | 0], t, u, .085);
  }
  // three gears of the motor: [from m/s, m/s for each note, first degree]
  const GEARS = [[0, 1.3, -2], [10.4, 2.6, 0], [31.2, 6, 1]];
  const S = { at: 0, ph: 0, n: null, note: null, slow: 0, calm: 0, verse: 0, drop: 0, ride: false, tun: false, run: 0 };
  return { record, get on() { return on; }, chime, horn, ting, start, duck, play, dance,
    async toggle(keep = true) { on = !on; if (keep) try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { } session(); if (on) { S.calm = 0; arm(); if (!A) build(); await A.resume(); set(N.out.gain, .8, .5); } else if (A) { set(N.out.gain, 0, .12); setTimeout(() => { if (!on) A.suspend(); }, 600); } return on; },
    update() { if (!on || !A || !ready || A.state !== 'running') return; const D = ctx.director, T = ctx.train, now = (D6 && garba(A.currentTime), A.currentTime), dt = Math.min(.5, now - S.at), ride = D.mode !== 'orbit' && !!T, v = ride ? T.v : 0, k = Math.min(1, v / 78), tun = !!(ride && ctx.under), wetDay = ctx.env.weather === 'monsoon' && !tun && (ride || (D.alt || 1000) < 9000); S.at = now;
      if (ride && !S.ride || want) { want = false; chime(); S.calm = Math.max(S.calm, now + 6); } S.ride = ride;
      if (v > 2.5) { const at = T.s * T.dir / 10, off = at - S.ph; if (S.n === null || T.warp === 1 && Math.abs(off) > 3) { S.ph = at; S.n = Math.ceil(at); } else S.ph += v * dt / 10 + (T.warp === 1 ? off * dt * .3 : 0); // counted on the sound's own clock, so that an uneven picture cannot make the beat uneven
        for (let t; (t = now + (S.n - S.ph) * 10 / v) < now + .3; S.n++) if (t > now + .002) step(S.n, t, 10 / v, k, tun); S.calm = Math.max(S.calm, now + 4); }
      else { S.n = null; if (now > S.calm) { const t = now + .1, a = ride ? .8 : 1; [-2, 0, 0, -5].forEach((d, i) => drone(d, t + i * 1.15 + Math.random() * .06, a * (.15 - .015 * i))); if (S.verse % 3 === 0) line(S.verse % 2 ? REPLY[Math.random() * 4 | 0] : [[0, 2], [1, 3], [4, 5]], t + 2.4, .22, .07); S.verse++; S.calm = t + 11 + Math.random() * 7; } }
      if (tun !== S.tun) { S.tun = tun; turn(tun ? 1 : 0); if (v > 10 && now - S.run > 8) { S.run = now; for (let i = 0; i < 6; i++) string(tun ? 7 - i : 3 + i, now + .03 + i * .07, .05 + .006 * i); } } // light: a run of strings up into the day, down into the dark
      if (wetDay) { if (now > S.drop) { string(8 + (Math.random() * 6 | 0), now + .01, .012 + .02 * Math.random() ** 2, N.side[Math.random() * 2 | 0]); S.drop = now - Math.log(1 - Math.random()) * .22; } } // rain falls on the strings
      if (now < S.slow) return; S.slow = now + .1; const inside = D.mode !== 'orbit' && !/^(chase|drone|track|nose)$/.test(D.mode), acc = ride ? T.acc || 0 : 0, swell = .8 + .2 * Math.sin(now / 11) * Math.sin(now / 29);
      if (ride) { const g = GEARS[v < 10.4 ? 0 : v < 31.2 ? 1 : 2], x = clamp((v - g[0]) / g[1], 0, 7.9), y = g[2] + (x | 0); if (y !== S.note && Math.abs(x % 1 - .5) < .45) { S.note = y; set(N.motor.frequency, hz(y), .05); } }
      set(N.sing.gain, v > .3 ? .06 * clamp((Math.abs(acc) - .04) / .3, 0, 1) * (1 - .7 * k) * (acc < 0 ? .7 : 1) : 0, .3);
      set(N.pad.gain, ride ? swell * (.032 + .012 * k) : .016 * Math.max(0, Math.sin(now / 9)), .8); set(N.padF.frequency, 700 + 1500 * k, .5); set(N.tone.frequency, (1500 + 3300 * k) * (inside ? .75 : 1) * (tun ? .7 : 1));
      set(N.air.gain, (ride ? .035 * k * k * (inside ? .45 : 1) * (tun ? 1.5 : 1) : .002) + (wetDay ? .006 : 0), .4); set(N.airF.frequency, 450 + 650 * k); set(N.wet.gain, tun ? .5 : .22, .3); } };
}
