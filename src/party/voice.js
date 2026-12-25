// Party voice: the people in one coach talk to each other. A peer-to-peer WebRTC audio mesh, one RTCPeerConnection per other person.
// No imports, no AudioContext, nothing thrown at the caller: every expected failure becomes a state the interface can show.
//
//   const voice = makeVoice({
//     me,                    my id (string)
//     send(to, data),        hand a JSON blob to the server for peer `to`; may be lossy, slow, duplicated or reordered
//     relayOnly,             true: talk through relays only, so that the others never see this device's address (public coaches)
//     iceServers,            default: two public STUN servers. Without TURN some pairs on mobile data will never connect (see setIceServers)
//     onChange(),            something the interface shows has changed: a peer's state/speaking/muted/hasMic, micState, speaking, blocked, skipped.
//                            Coalesced to one call per turn. Levels do NOT fire it: read .level when you draw
//     onDuck(k),             k 0..1, smoothed: how much somebody audible is speaking. Lower the site's own sound by it, e.g. gain = base * (1 - .6 * k)
//     maxPeers,              default 7
//   });
//   voice.setPeers(ids)      everyone I should be connected to right now (any iterable; my own id is ignored). Cheap: call it as often as you like
//   voice.signal(from, data) a blob arrived from the server. Anything may be passed in, it never throws
//   voice.unlock()           call inside a tap or click: allows playback (see "Playback"). Safe to call on every tap while voice.blocked
//   await voice.mic(on)      true: asks for the microphone, from a gesture. false: stops sending and releases the device; listening goes on.
//                            Resolves to whether the microphone is now on. Never rejects
//   voice.micState           'off' | 'asking' | 'on' | 'held' | 'denied' | 'none' | 'error'
//                            held: on, but the system has taken the microphone for now (phone call, another app); it comes back by itself
//                            none: no microphone found.  error: busy or broken, or lost and not recovered; a tap on the mic button tries again
//   voice.mute(id, bool)     stop hearing one person, on this device only; remembered if they leave and come back
//   voice.volume(id, 0..1)   0 is mute. In between needs voice.canVolume: an iPhone ignores per-element volume, so there it is all or nothing
//   voice.deafen(bool)       hear nobody
//   voice.peers              Map id -> { state: 'new'|'connecting'|'connected'|'failed', speaking, level: 0..1, muted, volume, hasMic }. Live objects: read, do not write
//                            failed is not final: it is tried again by itself, with a growing pause. voice.retry() tries now
//   voice.speaking, voice.level   am I speaking (needs at least one connected peer: the level is read from the sender's own statistics)
//   voice.blocked            true while the browser refuses to play: show "tap to hear" and call unlock() from that tap
//   voice.deaf, voice.duck, voice.canVolume
//   voice.skipped            ids not connected because the mesh is full (see "Mesh limit")
//   await voice.stats()      { id: { state, rtt (ms), loss (0..1), inKbps, outKbps, local, remote ('host'|'srflx'|'prflx'|'relay'), text } } for a debug line.
//                            Rates are measured between two calls, so the first call has none
//   voice.setIceServers(list) new STUN/TURN entries (TURN credentials expire): used from the next attempt of every peer, failed ones go at once
//   voice.retry()            stop waiting and try everyone who is not connected
//   voice.close()            leave: closes everything, releases the microphone, removes every element, timer and listener
//                            (a connection that was still gathering candidates is closed up to 5 s later, by a one-shot timer of its own: see bury)
//   voice.debug              counters and handles for the checker and a debug line; not for the interface
//
// Signalling. The server only relays blobs, so each side of a pair numbers its own incarnation (`s`) and echoes the other's (`r`):
//   { s, r, hi }  "here I am": sent when a link starts and again, more and more slowly, until the other side is known (hi = attempt number)
//   { s, r, d }   an SDP offer or answer;  { s, r, c: [...] } ICE candidates, batched;  { s, r, m, n } my microphone is on (1) or off (0), numbered;  { s, r, bye }
// A connection belongs to one (s, r) pair. A blob for an older pair is dropped, a newer `s` means the other side started again and so do we.
// That is what makes late and duplicated blobs, reloads, and quick leave-and-return harmless.
//
// Negotiation is "perfect negotiation" from the WebRTC specification: the smaller id is polite and gives way when two offers cross.
// One addition: only the impolite side creates the audio transceiver (and so the first offer). addTransceiver() on both sides would give
// two audio lines whenever the offers cross, because a remote offer never reuses a transceiver that was not made by addTrack().
// Later offers (ICE restarts) come from either side, often from both at once, and that is where the politeness is needed.
//
// Microphone. The transceiver is sendrecv from the start with no track, so listening needs no permission and turning the microphone
// on or off is replaceTrack(): no new offer. mic(false) stops the track, because that alone turns off the browser's recording indicator
// and people must be able to trust it. The price is paid on the next mic(true): getUserMedia again, 0.1 to 0.5 s before the first word
// goes out (about a second with a Bluetooth headset), on an iPhone a short glitch in what is playing while the audio session changes
// mode, and in browsers that do not remember the permission, the prompt again. A soft mute (track.enabled = false) would be instant but
// leaves the indicator on. People turn the microphone on to say something and off when done, so the honest indicator wins.
//
// Data. Opus mono, capped at 24 kbit/s, DTX, in-band FEC, 40 ms packets.
//   24 kbit/s: enough for wideband speech with room left for the FEC copy (below about 16 the copy starves the speech; above 32 speech gains nothing).
//   DTX: a silent microphone costs about 1 kbit/s instead of the full rate, and in a coach of eight most are silent most of the time.
//   40 ms packets: at the default 20 ms the IP/UDP/SRTP headers cost about 20 kbit/s per stream, as much as the speech. 40 ms halves that for 20 ms of delay.
// The encoder reads these from the other side's SDP and only the bitrate has an API (RTCRtpSender.setParameters, used as well), so the remote
// description is edited on its way in. That needs no cooperation from the other browser, and the description we create ourselves is never touched.
//
// Playback. One <audio> element per person, fed the remote track directly. Not WebAudio, although the site has an AudioContext, because:
//   - Chrome plays nothing from a remote WebRTC track inside WebAudio unless the track is also attached to a media element,
//     and what goes through WebAudio can fall outside the echo canceller's reference: the others then hear themselves;
//   - an iPhone silences WebAudio when the ringer switch is on silent, but not media elements;
//   - an iPhone "interrupts" an AudioContext when the page goes to the background or a call comes in, and it stays so until resumed in a gesture.
//   onRecord(true) comes just before the microphone is asked for and onRecord(false) when it is closed: an iPhone needs the page in another sound mode for each.
//   So no second AudioContext is made here and the site's own (src/ui/audio.js) is left alone. Give onDuck to lower it while somebody speaks.
//   Autoplay: a page may not start sound before a tap. Chrome then allows every later play(); an iPhone allows only the elements that were
//   started inside a tap. So unlock() starts a pool of elements on a silent clip, one per possible person, and they are reused for whoever joins later.
//   While the microphone is on, both browsers allow playback anyway. When play() is refused, voice.blocked turns true.
//   Coming back from the background, a device change, an interruption: every element is played again, and blocked says if that needs a tap.
//   Known and accepted on an iPhone: while these elements play, the site's WebAudio is heard with the ringer on silent too; with the microphone on,
//   the system switches to call mode (quieter, voice-band sound for everything on the page).
//
// Who is speaking. Each RTP packet carries the sender's audio level, and receiver.getSynchronizationSources() returns the latest one
// synchronously: no analyser, no FFT, no promise. Polled ten times a second, with a slow fall for meters; "speaking" needs two loud looks
// close together and ends after 0.7 s without one, so a name neither lights up on a click nor flickers between words.
// Where a browser gives no level there, the receiver's statistics are polled three times a second instead.
// My own level comes from the sender's statistics (media-source), five times a second: no analyser on the microphone either.
//
// Checked by tools/voice-check.mjs (real browsers, numbers from getStats; silent by default).
//
// Mesh limit. Built for 7 other people: every extra listener is one more encoder and one more upload. setPeers() connects the first
// `maxPeers` ids (those already connected keep their place) and lists the rest in voice.skipped. Both sides must then agree on who is in,
// which only the server can guarantee by keeping a coach at 8; a skipped peer that still lists us just keeps sending small hellos.

const STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }];
const LIMIT = 7, BITRATE = 24000, PTIME = 40;
const OPUS = { usedtx: 1, useinbandfec: 1, stereo: 0, maxaveragebitrate: BITRATE };
const TICK = 100;                             // ms between looks at levels and deadlines
const HELLO = 1000, HELLO_MAX = 20000;        // first and slowest pause between hellos
const CONNECT = 15000;                        // from knowing the other side to being connected
const NUDGE = 4000;                           // an offer without an answer is sent again after this long, then after twice as long
const GRACE = 4000;                           // a 'disconnected' link often heals by itself: wait this long before an ICE restart
const RESTART = 10000, ICE_TRIES = 2;         // time for one ICE restart, and how many before starting over
const BACKOFF = 1000, BACKOFF_MAX = 30000;    // pause before starting over: doubles each time
const STABLE = 10000;                         // connected this long: the failures before it are forgiven
const FRESH = 350, ON = .3, OFF = .2, ATTACK = 300, HANG = 700;   // speaking: level thresholds (0..1 scale below) and debounce in ms
const GRAVE = 5000;                           // longest wait for candidate gathering to end before closing anyway (see bury)
const EARLY_TTL = 10000, EARLY_MAX = 40;      // blobs from somebody setPeers() has not named yet are kept this long

let lastSid = 0;                              // per page, not per voice: a voice made right after another was closed must still count upward
const newSid = () => (lastSid = Math.max(Date.now(), lastSid + 1));
const now = () => performance.now();
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
// RFC 6464 levels are linear amplitude here (1 = full scale). Speech sits around .03, so show decibels: -50 dB -> 0, -10 dB -> 1
const scale = a => a > 0 ? clamp((20 * Math.log10(a) + 50) / 40) : 0;

// Closing a connection. Chrome (seen in 159) keeps a closed RTCPeerConnection alive for ever when close() lands while an
// icegatheringstatechange event is on its way (the event's task holds a strong reference and is then never run): about one in five of the
// connections closed in the middle of a handshake. So one that is still gathering candidates, or about to, is silenced now and closed when the
// gathering is over, or after GRAVE ms. Kept per page, not per voice, so that close() does not have to cut it short.
const flying = new WeakMap();   // connection -> setLocalDescription calls in flight (each one starts a round of gathering)
let graves = 0;
function bury(pc) {
  const quiet = () => !flying.get(pc) && (pc.iceGatheringState === 'complete' || !pc.localDescription);
  const close = () => { try { pc.close(); } catch { } };
  if (quiet()) return close();
  try { for (const s of pc.getSenders()) s.replaceTrack(null).catch(() => { }); } catch { }   // nothing of ours goes out in the meantime
  graves++; let timer = setTimeout(done, GRAVE);
  function done() { if (!timer) return; clearTimeout(timer); timer = 0; pc.onicegatheringstatechange = null; close(); graves--; }
  pc.onicegatheringstatechange = () => { if (quiet()) done(); };
}

// The other side's SDP, changed so that OUR encoder sends mono Opus with DTX and FEC, capped, in 40 ms packets
export function tuneSdp(sdp) {
  try {
    let out = sdp;
    for (const [, pt] of sdp.matchAll(/^a=rtpmap:(\d+) opus\/48000/gim)) {
      const re = new RegExp(`^a=fmtp:${pt} ([^\\r\\n]*)`, 'm'), m = out.match(re), kv = new Map();
      if (m) for (const p of m[1].split(';')) { const i = p.indexOf('='), k = (i < 0 ? p : p.slice(0, i)).trim(); if (k) kv.set(k, i < 0 ? null : p.slice(i + 1).trim()); }
      for (const k in OPUS) kv.set(k, OPUS[k]);
      const line = `a=fmtp:${pt} ` + [...kv].map(([k, v]) => v == null ? k : `${k}=${v}`).join(';');
      out = m ? out.replace(re, () => line) : out.replace(new RegExp(`^(a=rtpmap:${pt} opus\\/48000[^\\r\\n]*)(\\r?\\n)`, 'im'), (_, a, nl) => a + nl + line + nl);
    }
    return out.split(/^(?=m=)/m).map(sec => !sec.startsWith('m=audio') ? sec : /^a=ptime:/m.test(sec) ? sec.replace(/^a=ptime:\d+/m, `a=ptime:${PTIME}`) : sec.replace(/(\r?\n)$/, `$1a=ptime:${PTIME}$1`)).join('');
  } catch { return sdp; }
}

// 0.1 s of silence as a WAV: something to "play" inside a tap, which is what makes an iPhone accept the element later
let silence = '';
const silentClip = () => {
  if (silence) return silence;
  const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (at, s) => { for (let i = 0; i < s.length; i++) b[at + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44);
  return silence = 'data:audio/wav;base64,' + btoa(String.fromCharCode(...b));
};

export function makeVoice(o = {}) {
  const me = String(o.me ?? ''), limit = Math.max(1, o.maxPeers || LIMIT);
  const links = new Map(), peers = new Map(), prefs = new Map(), early = new Map(), pool = [], barred = new Set(), subs = [];
  const dbg = { pcs: 0, made: 0, els: 0, offers: 0, glare: 0, errors: 0, last: '' };
  const own = { speaking: false, level: 0 }, ownGate = {}, ownStat = { at: 0, busy: false, e: 0, d: 0 };
  const config = () => ({ iceServers: ice, bundlePolicy: 'max-bundle', iceTransportPolicy: o.relayOnly ? 'relay' : 'all' });
  let ice = o.iceServers || STUN, closed = false, timer = 0, lastTick = 0, dirty = false;
  let deaf = false, blocked = false, canVolume = true, host = null, duck = 0, skipped = [];
  let micState = 'off', want = false, track = null, held = false, asking = null, regainAt = 0, regainN = 0, devAt = 0, micN = 0;

  // ---------------------------------------------------------------- small things
  // What went wrong last, for the debug line. Nothing is logged: a voice chat on a bad network fails in small ways all the time
  const note = (where, e) => { dbg.errors++; dbg.last = `${where}: ${e?.name || ''} ${e?.message || e}`.slice(0, 200); };
  const call = (f, ...a) => { try { const r = f?.(...a); r?.catch?.(e => note('callback', e)); } catch (e) { note('callback', e); } };
  const changed = () => { if (dirty || closed) return; dirty = true; queueMicrotask(() => { dirty = false; if (!closed) call(o.onChange); }); };
  const set = (L, state) => { if (L.pub.state !== state) { L.pub.state = state; changed(); } };
  const post = (L, m) => { m.s = L.sid; if (L.rsid) m.r = L.rsid; call(o.send, L.id, m); };
  const hello = (L, t = now()) => { post(L, { hi: L.tries + 1 }); L.helloAt = t + L.gap * (.8 + .4 * Math.random()); L.gap = Math.min(L.gap * 2, HELLO_MAX); };
  const tell = L => { if (L.pc && L.rsid) post(L, { m: track ? 1 : 0, n: ++micN }); };   // numbered: the server may deliver an older one later
  const audible = L => !deaf && !L.pub.muted && L.pub.volume > 0;
  // The timer runs only while there is something to watch
  const pace = () => { const need = !closed && (links.size || want || devAt); if (need && !timer) { lastTick = now(); timer = setInterval(tick, TICK); } else if (!need && timer) { clearInterval(timer); timer = 0; } };
  const listen = (target, type, fn) => { if (!target?.addEventListener) return; target.addEventListener(type, fn); subs.push(() => target.removeEventListener(type, fn)); };

  // ---------------------------------------------------------------- playback
  const element = () => { const el = pool.pop(); if (!el) return fresh(); el.removeAttribute('src'); return el; };
  function fresh() {
    let el; if (!host) { host = document.createElement('div'); host.hidden = true; host.dataset.voice = ''; (document.body || document.documentElement).appendChild(host); }
    el = document.createElement('audio'); el.playsInline = true; el.setAttribute('playsinline', '');
    if (!dbg.els) try { el.volume = .5; canVolume = el.volume === .5; el.volume = 1; } catch { canVolume = false; }   // an iPhone keeps 1
    host.appendChild(el); dbg.els++; return el;   // in the document: a detached element is not reliably resumed after the page was in the background
  }
  function play(el) {
    let p; try { p = el.play(); } catch (e) { note('play', e); }
    const done = no => { if (no && el.srcObject) barred.add(el); else barred.delete(el); const b = barred.size > 0; if (b !== blocked) { blocked = b; changed(); } };
    // AbortError only means the source was changed while starting; NotAllowedError is the autoplay rule
    if (p?.then) p.then(() => done(false), e => { if (e?.name === 'NotAllowedError') done(true); }); else done(false);
  }
  function tone(L) { const el = L.el; if (!el) return; el.muted = !audible(L); if (canVolume) try { el.volume = clamp(L.pub.volume); } catch { } }
  function hear(L, t) {
    if (!t || L.heard === t) return; L.heard = t; L.el ||= element();
    try { L.el.srcObject = new MediaStream([t]); } catch (e) { return note('attach', e); }   // our own stream: the track arrives without one
    tone(L); play(L.el);
  }
  function silenceEl(L) { const el = L.el; L.heard = null; if (!el) return; barred.delete(el); try { el.pause(); el.srcObject = null; } catch { } }
  function release(L) { const el = L.el; silenceEl(L); L.el = null; if (!el) return; if (pool.length < limit) pool.push(el); else { el.remove(); dbg.els--; } }
  function replay() { for (const L of links.values()) if (L.el && L.heard && (L.el.paused || barred.has(L.el))) play(L.el); if (!barred.size && blocked) { blocked = false; changed(); } }

  // ---------------------------------------------------------------- one link = one other person
  function link(id) {
    const p = prefs.get(id) || {};
    const L = { id, polite: me < id, sid: newSid(), rsid: 0, pc: null, tr: null, el: null, heard: null, chain: Promise.resolve(),
      making: false, ignore: false, cands: [], out: [], outT: 0, nudge: 0, tries: 0, iceTries: 0, gap: HELLO, helloAt: 0, hiAt: 0, hold: 0, due: 0, okAt: 0,
      ts: 0, tsAt: 0, micN: 0, micAt: 0, gate: {}, stat: { at: 0, busy: false, e: 0, d: 0, n: 0 }, prev: null,
      pub: { state: 'new', speaking: false, level: 0, muted: !!p.muted, volume: p.volume ?? 1, hasMic: false } };
    links.set(id, L); peers.set(id, L.pub); hello(L);
    const kept = early.get(id); early.delete(id);
    if (kept) { const t = now(); for (const k of kept) if (t - k.t < EARLY_TTL && links.get(id) === L) take(L, k.m); }
    return L;
  }
  function hush(L, gone) { const p = L.pub; if (p.speaking || (gone && p.hasMic)) changed(); p.speaking = false; if (gone) p.hasMic = false; p.level = 0; L.gate = {}; L.ts = L.tsAt = 0; L.prev = null; }
  // Close the connection of a link, keep the link (and its element: the next connection of the same person plays through it)
  function shut(L) {
    if (L.outT) { clearTimeout(L.outT); L.outT = 0; } L.out = []; L.cands = []; L.due = L.nudge = 0; L.making = L.ignore = false;
    const pc = L.pc; if (!pc) return; L.pc = L.tr = null;
    pc.onnegotiationneeded = pc.onicecandidate = pc.onconnectionstatechange = pc.oniceconnectionstatechange = null;
    bury(pc); dbg.pcs--;
    silenceEl(L); hush(L, true);
  }
  function drop(L) { if (L.rsid) post(L, { bye: 1 }); shut(L); release(L); links.delete(L.id); peers.delete(L.id); changed(); }
  function open(L) {
    shut(L);
    let pc; try { pc = new RTCPeerConnection(config()); } catch (e) { note('new connection', e); return fail(L); }
    dbg.pcs++; dbg.made++; L.pc = pc; L.iceTries = 0; L.micN = 0; L.due = now() + CONNECT; set(L, 'connecting');
    pc.onnegotiationneeded = () => offer(L, pc);
    pc.onicecandidate = e => { const c = e.candidate; if (!c || !c.candidate || L.pc !== pc) return;
      L.out.push({ candidate: c.candidate, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex, usernameFragment: c.usernameFragment });
      L.outT ||= setTimeout(() => { L.outT = 0; if (L.pc === pc && L.out.length) post(L, { c: L.out.splice(0) }); }, 40); };   // a burst of candidates is one blob
    pc.onconnectionstatechange = pc.oniceconnectionstatechange = () => health(L, pc);
    if (!L.polite) try { carry(L, pc.addTransceiver('audio', { direction: 'sendrecv' })); } catch (e) { note('transceiver', e); fail(L); }
  }
  // This transceiver is the one audio line of the link: send through it if the microphone is on, and listen to it
  function carry(L, tr) { L.tr = tr; if (tr.direction !== 'sendrecv') tr.direction = 'sendrecv'; if (track) tr.sender.replaceTrack(track).catch(e => note('send', e)); }
  // Give up on this connection and start over later, with a longer pause each time. The new number tells the other side to start over too
  function fail(L) {
    shut(L); L.tries++; L.sid = newSid(); L.rsid = 0; L.gap = HELLO;
    L.hold = L.helloAt = now() + Math.min(BACKOFF_MAX, BACKOFF * 2 ** (L.tries - 1)) * (.75 + .5 * Math.random()); set(L, 'failed');
  }
  function mend(L, pc) {
    if (L.iceTries >= ICE_TRIES || !pc.remoteDescription || !pc.restartIce) return fail(L);   // nothing negotiated yet: an ICE restart has nothing to restart
    L.iceTries++; L.due = now() + RESTART; set(L, 'connecting');
    try { pc.restartIce(); } catch (e) { note('restart', e); fail(L); }   // both sides usually do this at once: the politeness sorts it out
  }
  function health(L, pc) {
    if (L.pc !== pc) return;
    const c = pc.connectionState, i = pc.iceConnectionState;   // connectionState is missing in older Firefox
    if (c === 'failed' || i === 'failed') mend(L, pc);
    else if (c === 'disconnected' || i === 'disconnected') { if (L.pub.state === 'connected') { L.due = now() + GRACE; set(L, 'connecting'); hush(L); } }
    else if (c === 'connected' || (!c && (i === 'connected' || i === 'completed'))) { if (L.pub.state !== 'connected') { L.due = 0; L.okAt = now(); set(L, 'connected'); tell(L); cap(L); hear(L, L.tr?.receiver.track); if (L.el?.paused) play(L.el); } }
  }

  // ---------------------------------------------------------------- negotiation
  const plain = d => ({ type: d.type, sdp: d.sdp });
  // setLocalDescription() with no argument makes the right offer or answer in one step; very old browsers want it spelled out
  const local = async (pc, type) => { flying.set(pc, (flying.get(pc) || 0) + 1);
    try { await pc.setLocalDescription(); } catch (e) { if (!(e instanceof TypeError)) throw e; await pc.setLocalDescription(await (type === 'offer' ? pc.createOffer() : pc.createAnswer())); }
    finally { flying.set(pc, flying.get(pc) - 1); } };
  async function offer(L, pc) {
    if (L.pc !== pc) return;
    try { L.making = true; await local(pc, 'offer'); if (L.pc !== pc || pc.signalingState !== 'have-local-offer' || pc.localDescription?.type !== 'offer') return;   // taken back meanwhile: nothing to send
      dbg.offers++; L.nudge = now() + NUDGE; post(L, { d: plain(pc.localDescription) }); }
    catch (e) { note('offer', e); } finally { L.making = false; }
  }
  async function describe(L, pc, d) {
    if ((d.type !== 'offer' && d.type !== 'answer') || typeof d.sdp !== 'string') return;
    const clash = d.type === 'offer' && (L.making || pc.signalingState !== 'stable');
    if (clash) dbg.glare++;
    L.ignore = !L.polite && clash; if (L.ignore) return;                             // impolite: my offer stands, theirs is dropped
    if (d.type === 'answer' && pc.signalingState !== 'have-local-offer') return;     // a late or repeated answer
    d = { type: d.type, sdp: tuneSdp(d.sdp) };
    if (clash) { const [, r] = await Promise.allSettled([pc.setLocalDescription({ type: 'rollback' }), pc.setRemoteDescription(d)]); if (r.status === 'rejected') throw r.reason; }   // polite: take mine back
    else await pc.setRemoteDescription(d);
    if (L.pc !== pc) return;
    for (const c of L.cands.splice(0)) await candidate(L, pc, c);
    if (d.type === 'offer') {
      if (!L.tr) { const tr = pc.getTransceivers().find(t => t.receiver?.track?.kind === 'audio'); if (tr) carry(L, tr); }   // their offer made the audio line: use it to send too
      await local(pc, 'answer'); if (L.pc !== pc) return; post(L, { d: plain(pc.localDescription) });
    }
    cap(L);
  }
  async function candidate(L, pc, c) {
    if (!c || typeof c !== 'object' || typeof c.candidate !== 'string') return;
    if (!pc.remoteDescription) { if (L.cands.length < 64) L.cands.push(c); return; }   // came before its description: keep it
    try { await pc.addIceCandidate({ candidate: c.candidate, sdpMid: c.sdpMid ?? undefined, sdpMLineIndex: c.sdpMLineIndex ?? undefined, usernameFragment: c.usernameFragment ?? undefined }); }
    catch (e) { if (!L.ignore) note('candidate', e); }   // candidates of an offer we ignored are expected to fail
  }
  async function apply(L, pc, m) {
    if (L.pc !== pc) return;
    try { if (m.d && typeof m.d === 'object') await describe(L, pc, m.d); if (m.c && L.pc === pc) for (const c of Array.isArray(m.c) ? m.c.slice(0, 64) : [m.c]) await candidate(L, pc, c); }
    catch (e) { note('signal', e); }
  }
  // The API has only the bitrate; the rest is in tuneSdp. Both are set, because not every browser reads both
  async function cap(L) {
    try { const s = L.tr?.sender, p = s?.getParameters?.(), e = p?.encodings?.[0]; if (!e || e.maxBitrate === BITRATE) return; e.maxBitrate = BITRATE; await s.setParameters(p); } catch (e) { note('bitrate', e); }
  }
  // One blob from the other side of a link
  function take(L, m) {
    const s = +m.s, r = +m.r || 0, t = now(); if (!(s > 0)) return;
    if (!L.pc && t < L.hold) { if (m.hi !== 1) return; L.hold = 0; L.tries = 0; }   // pausing after a failure: only a fresh start on the other side ends it early
    if (m.hi) {
      if (s < L.rsid) return;
      if (s > L.rsid) { L.rsid = s; open(L); }                                        // new to us, or started again
      if (r !== L.sid && t - L.hiAt > 200 && L.rsid) { L.hiAt = t; hello(L, t); }     // they do not know us (yet): say so
      return;
    }
    if (r !== L.sid || s < L.rsid) return;                                            // for, or from, an earlier connection
    if (m.bye) { if (s === L.rsid) { shut(L); L.rsid = 0; L.gap = HELLO_MAX; L.helloAt = t + HELLO_MAX; set(L, 'new'); } return; }
    if (s > L.rsid) { L.rsid = s; open(L); }                                          // their hello was lost; this introduces them as well
    const pc = L.pc; if (!pc) return;
    if (m.m != null && +m.n > L.micN) { const h = !!m.m; L.micN = +m.n; L.micAt = t; if (L.pub.hasMic !== h) { L.pub.hasMic = h; changed(); } }
    if (m.d || m.c) L.chain = L.chain.then(() => apply(L, pc, m));                    // one at a time, in the order they came
  }
  function stash(id, m) {
    const t = now(); for (const [k, v] of early) if (t - v[v.length - 1].t > EARLY_TTL) early.delete(k);
    if (!early.has(id) && early.size >= 16) return;
    const q = early.get(id) || []; if (q.length < EARLY_MAX) q.push({ m, t }); early.set(id, q);
  }

  // ---------------------------------------------------------------- microphone
  async function gain() {
    const md = navigator.mediaDevices; if (!md?.getUserMedia) { setMic('error'); return false; }   // no https, or a very old browser
    setMic('asking');
    let stream; call(o.onRecord, true);
    try { stream = await md.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false }); }
    catch (e) { const n = e?.name; dbg.last = `microphone: ${n} ${e?.message || ''}`.slice(0, 200);
      if (!closed && want) setMic(n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError' ? 'denied' : n === 'NotFoundError' || n === 'DevicesNotFoundError' || n === 'OverconstrainedError' ? 'none' : 'error');
      return false; }
    const t = stream.getAudioTracks()[0];
    if (closed || !want || !t || t.readyState !== 'live') { for (const x of stream.getTracks()) x.stop(); if (!closed) setMic(want ? 'error' : 'off'); return false; }   // turned off again while the prompt was open
    track = t; held = !!t.muted; try { t.contentHint = 'speech'; } catch { }
    t.onended = () => lost(t); t.onmute = () => { if (track === t && !held) { held = true; changed(); } }; t.onunmute = () => { if (track === t && held) { held = false; changed(); } };
    for (const L of links.values()) { if (L.tr) L.tr.sender.replaceTrack(t).catch(e => note('send', e)); tell(L); }
    regainN = 0; regainAt = 0; setMic('on'); replay();   // a page that records may play: elements refused before can start now
    return true;
  }
  function setMic(s) { if (s !== 'on' && s !== 'asking' && s !== 'held') call(o.onRecord, false); if (micState !== s) { micState = s; changed(); } pace(); }
  function unsend(stop) {
    const t = track; track = null; held = false; if (!t) return;
    t.onended = t.onmute = t.onunmute = null;
    for (const L of links.values()) { if (L.tr) L.tr.sender.replaceTrack(null).catch(e => note('send', e)); tell(L); }
    if (stop) try { t.stop(); } catch { }
    if (own.speaking) changed(); own.speaking = false; own.level = 0;
  }
  // The track ended without us: unplugged, or taken by a call or another app. Ask again, a few times, while the page is in front
  function lost(t) { if (t !== track) return; unsend(false); if (!want) return setMic('off'); regainN = 0; regainAt = now() + 300; setMic('asking'); }
  function regain() {
    regainAt = 0; asking ||= gain().finally(() => { asking = null; });
    asking.then(ok => { if (ok || !want || closed) return; if (micState === 'denied' || ++regainN >= 3) { want = false; if (micState !== 'denied') setMic('error'); } else { regainAt = now() + 2500 * regainN; setMic('asking'); } });
  }

  // ---------------------------------------------------------------- levels
  // A voice is not steady: the level in the packets drops to nothing between syllables, several times a second. So:
  // on when two looks within ATTACK ms are loud (one click is not speech), off when nothing was heard for HANG ms (a pause between words is not silence).
  // `floor` follows steady noise upward slowly (a fan, a real train), so that a microphone without noise suppression is not "speaking" for ever;
  // any dip, and all silence under DTX, brings it straight back down
  function gate(p, g, lv, t) {
    p.level = lv >= p.level ? lv : Math.max(lv, p.level - .06);   // the meter: up at once, down over a second
    const floor = g.floor = lv < (g.floor || 0) ? lv : Math.min(lv, (g.floor || 0) + .001);
    if (lv >= Math.max(ON, floor + .15)) { if (!p.speaking && t - (g.hot ?? -1e9) <= ATTACK) { p.speaking = true; changed(); } g.hot = g.warm = t; }
    else if (lv >= Math.max(OFF, floor + .1)) g.warm = t;
    if (p.speaking && t - g.warm >= HANG) { p.speaking = false; changed(); }
  }
  // Level from statistics: energy over the time between two polls (an average, so nothing between polls is missed)
  function energy(st, s) {
    const e = s.totalAudioEnergy, d = s.totalSamplesDuration; let lv = null;
    if (e != null && d != null) { if (d > st.d) lv = scale(Math.sqrt(Math.max(0, e - st.e) / (d - st.d))); st.e = e; st.d = d; } else if (s.audioLevel != null) lv = scale(s.audioLevel);
    return lv;
  }
  function hearLevel(L, t) {
    let src = null; try { src = L.tr?.receiver.getSynchronizationSources?.(); } catch { }
    let s = null; if (src) for (const x of src) if (x.audioLevel != null && (!s || x.timestamp > s.timestamp)) s = x;
    if (s) {
      if (s.timestamp !== L.ts) { L.ts = s.timestamp; L.tsAt = t; if (!L.pub.hasMic && t - L.micAt > 1500) { L.pub.hasMic = true; changed(); } }   // packets keep coming: whatever the last blob said, they have a microphone
      return gate(L.pub, L.gate, t - L.tsAt < FRESH ? scale(s.audioLevel) : 0, t);   // stale: DTX, nothing is being said
    }
    if (!L.pub.hasMic) return gate(L.pub, L.gate, 0, t);
    // No level in the packets, or a browser without the call: ask the statistics, less often
    const st = L.stat; gate(L.pub, L.gate, st.lv || 0, t); if (st.busy || t - st.at < 300 || !L.tr) return;
    const dt = t - st.at; st.at = t; st.busy = true;
    L.tr.receiver.getStats().then(rep => { rep.forEach(x => { if (x.type !== 'inbound-rtp') return;
      const lv = energy(st, x), n = x.packetsReceived || 0, rate = (n - st.n) * 1000 / dt; st.n = n;
      st.lv = lv != null ? lv : rate > 15 ? .5 : 0; }); }, () => { }).finally(() => { st.busy = false; });   // last resort: with DTX, many packets means speech
  }
  function ownLevel(t) {
    if (!track || held) return gate(own, ownGate, 0, t);
    const st = ownStat; gate(own, ownGate, st.lv || 0, t); if (st.busy || t - st.at < 200) return; st.at = t;
    let L = null; for (const x of links.values()) if (x.tr && x.pub.state === 'connected') { L = x; break; }
    if (!L) { st.lv = 0; return; }
    st.busy = true;
    L.tr.sender.getStats().then(rep => { let lv = 0; rep.forEach(x => { if (x.type === 'media-source') lv = energy(st, x) ?? 0; }); st.lv = lv; }, () => { }).finally(() => { st.busy = false; });
  }

  // ---------------------------------------------------------------- the clock
  function tick() {
    if (closed) return;
    const t = now(), slept = t - lastTick > 3000; lastTick = t; let loud = 0;
    for (const L of links.values()) {
      if (slept && L.due) L.due = t + GRACE;   // the tab was asleep: every deadline has passed, and none of them means anything
      if (!L.pc) { if (t >= L.helloAt && t >= L.hold) hello(L, t); continue; }
      if (L.due && t >= L.due) { mend(L, L.pc); continue; }
      if (L.nudge && t >= L.nudge) {   // no answer yet: the offer or its answer was lost on the way. Say it again; a repeated offer is harmless
        if (L.pc.signalingState === 'have-local-offer' && L.pc.localDescription) { L.nudge = t + NUDGE * 2; post(L, { d: plain(L.pc.localDescription) }); } else L.nudge = 0; }
      if (L.pub.state !== 'connected') continue;
      if ((L.tries || L.iceTries) && t - L.okAt > STABLE) L.tries = L.iceTries = 0;
      hearLevel(L, t); if (L.pub.speaking && audible(L)) loud = 1;
    }
    ownLevel(t);
    const k = Math.abs(loud - duck) < .02 ? loud : duck + (loud - duck) * (loud > duck ? .5 : .2); if (k !== duck) { duck = k; call(o.onDuck, k); }   // down within 0.4 s, back up over 2 s
    if (regainAt && t >= regainAt && !document.hidden) regain();
    if (devAt && t >= devAt) { devAt = 0; devices(); }
    if (slept) wake();
    pace();
  }
  // Back in front, back online, or the tab woke up: play what was paused, look at every connection, stop waiting
  function wake() {
    if (closed || document.hidden) return;
    replay();
    for (const L of links.values()) { if (L.pc) health(L, L.pc); else { L.hold = 0; L.helloAt = 0; L.gap = HELLO; } }
    if (want && !asking && (!track || track.readyState !== 'live')) { if (track) lost(track); else if (!regainAt) regainAt = now() + 300; }
    pace();
  }
  // Headphones in or out. Output follows the system by itself. A microphone that went away has ended its track (see lost());
  // one that arrived makes 'none' worth another try. Routes may pause playback on a phone, so play again
  function devices() { if (closed) return; if (micState === 'none') setMic('off'); if (want && track && track.readyState !== 'live') lost(track); replay(); }

  listen(document, 'visibilitychange', wake); listen(globalThis, 'pageshow', wake); listen(globalThis, 'online', wake);
  listen(navigator.mediaDevices, 'devicechange', () => { devAt = now() + 400; pace(); });   // it fires in bursts

  // ---------------------------------------------------------------- the API
  const guard = f => (...a) => { if (closed) return; try { return f(...a); } catch (e) { note('api', e); } };
  return {
    get me() { return me; }, get peers() { return peers; }, get speaking() { return own.speaking; }, get level() { return own.level; },
    get micState() { return micState === 'on' && held ? 'held' : micState; }, get blocked() { return blocked; }, get deaf() { return deaf; },
    get duck() { return duck; }, get canVolume() { return canVolume; }, get skipped() { return skipped; },
    setPeers: guard(ids => {
      const wanted = new Set(); for (const x of ids || []) { const id = String(x); if (id && id !== me) wanted.add(id); }
      for (const L of [...links.values()]) if (!wanted.has(L.id)) drop(L);
      const over = []; for (const id of wanted) if (!links.has(id)) { if (links.size < limit) { link(id); changed(); } else over.push(id); }
      if (over.join() !== skipped.join()) { skipped = over; changed(); }
      pace();
    }),
    signal: guard((from, m) => {
      if (!m || typeof m !== 'object' || from == null) return; const id = String(from); if (id === me) return;
      const L = links.get(id); if (L) take(L, m); else stash(id, m);   // setPeers() may be a moment behind the first blob
    }),
    unlock: guard(() => {
      // Inside the tap: start one element per possible person on a silent clip, so that each may play later without another tap
      const used = [...links.values()].filter(L => L.el).length; while (pool.length + used < limit) pool.push(fresh());
      for (const el of pool) { try { el.src = silentClip(); el.play()?.catch?.(() => { }); } catch { } }
      for (const L of links.values()) if (L.el && L.heard) play(L.el);
    }),
    async mic(on) {
      try {
        if (closed) return false;
        want = !!on; regainAt = 0;
        if (!want) { unsend(true); setMic('off'); return false; }
        if (track && track.readyState === 'live') return true;
        const ok = await (asking ||= gain().finally(() => { asking = null; }));
        if (!ok && want && micState !== 'asking') want = false;   // refused or broken: a later tap asks again
        pace(); return ok && !!track;
      } catch (e) { note('mic', e); return false; }
    },
    mute: guard((id, on) => { id = String(id); const p = prefs.get(id) || {}; p.muted = !!on; prefs.set(id, p); const L = links.get(id); if (L && L.pub.muted !== p.muted) { L.pub.muted = p.muted; tone(L); changed(); } }),
    volume: guard((id, v) => { id = String(id); v = clamp(+v || 0); const p = prefs.get(id) || {}; p.volume = v; prefs.set(id, p); const L = links.get(id); if (L && L.pub.volume !== v) { L.pub.volume = v; tone(L); changed(); } }),
    deafen: guard(on => { on = !!on; if (on === deaf) return; deaf = on; for (const L of links.values()) tone(L); changed(); }),
    async stats() {
      const out = {}; if (closed) return out;
      await Promise.all([...links.values()].map(async L => {
        const r = out[L.id] = { state: L.pub.state, rtt: null, loss: null, inKbps: null, outKbps: null, local: null, remote: null, text: '' };
        try {
          if (L.pc) {
            const rep = await L.pc.getStats(), by = new Map(); let tp, pair, inn, outb, rin;
            rep.forEach(s => { by.set(s.id, s); const audio = (s.kind || s.mediaType) === 'audio';
              if (s.type === 'transport' && s.selectedCandidatePairId) tp = s; else if (s.type === 'inbound-rtp' && audio) inn = s; else if (s.type === 'outbound-rtp' && audio) outb = s; else if (s.type === 'remote-inbound-rtp') rin = s;
              else if (s.type === 'candidate-pair' && (s.selected || (s.nominated && s.state === 'succeeded'))) pair ||= s; });
            if (tp) pair = by.get(tp.selectedCandidatePairId) || pair;
            const rtt = pair?.currentRoundTripTime ?? rin?.roundTripTime; if (rtt != null) r.rtt = Math.round(rtt * 1000);
            r.local = by.get(pair?.localCandidateId)?.candidateType ?? null; r.remote = by.get(pair?.remoteCandidateId)?.candidateType ?? null;
            const cur = { t: now(), i: inn?.bytesReceived || 0, o: outb?.bytesSent || 0, lost: inn?.packetsLost || 0, got: inn?.packetsReceived || 0 }, was = L.prev; L.prev = cur;
            if (was && cur.t > was.t) { const dt = (cur.t - was.t) / 1000, n = cur.lost - was.lost + cur.got - was.got;
              r.inKbps = Math.max(0, +((cur.i - was.i) * 8 / dt / 1000).toFixed(1)); r.outKbps = Math.max(0, +((cur.o - was.o) * 8 / dt / 1000).toFixed(1)); r.loss = n > 0 ? clamp((cur.lost - was.lost) / n) : 0; }
          }
        } catch (e) { note('stats', e); }
        r.text = `${L.id} ${r.state}${r.local ? ` ${r.local}/${r.remote}` : ''}${r.rtt != null ? ` ${r.rtt}ms` : ''}${r.loss != null ? ` loss ${(r.loss * 100).toFixed(1)}%` : ''}${r.inKbps != null ? ` in ${r.inKbps}k out ${r.outKbps}k` : ''}`;
      }));
      return out;
    },
    setIceServers: guard(list => {
      ice = list || STUN;
      for (const L of links.values()) { if (L.pc) try { L.pc.setConfiguration(config()); } catch (e) { note('ice servers', e); } else { L.hold = 0; L.helloAt = 0; L.gap = HELLO; } }
    }),
    retry: guard(() => { for (const L of links.values()) if (!L.pc) { L.hold = 0; L.helloAt = 0; L.gap = HELLO; } else if (L.pub.state !== 'connected') health(L, L.pc); replay(); pace(); }),
    close() {
      if (closed) return;
      try {
        for (const L of [...links.values()]) drop(L);
        want = false; regainAt = devAt = 0; unsend(true); micState = 'off'; early.clear(); skipped = []; blocked = false; barred.clear();
        for (const off of subs.splice(0)) off();
        for (const el of pool.splice(0)) { try { el.pause(); el.removeAttribute('src'); el.load(); } catch { } el.remove(); dbg.els--; }
        host?.remove(); host = null; own.speaking = false; own.level = 0;
        if (duck) { duck = 0; call(o.onDuck, 0); } call(o.onRecord, false);
        dirty = false; call(o.onChange);
      } catch (e) { note('close', e); }
      closed = true; pace();
    },
    // For tools/voice-check and a debug line
    debug: { get pcs() { return dbg.pcs; }, get made() { return dbg.made; }, get els() { return dbg.els; }, get offers() { return dbg.offers; }, get glare() { return dbg.glare; }, get errors() { return dbg.errors; }, get last() { return dbg.last; },
      get timer() { return !!timer; }, get closing() { return graves; }, get listeners() { return subs.length; }, get track() { return track; }, get early() { return early.size; },
      pc: id => links.get(String(id))?.pc || null, el: id => links.get(String(id))?.el || null, link: id => { const L = links.get(String(id)); return L && { sid: L.sid, rsid: L.rsid, tries: L.tries, iceTries: L.iceTries, polite: L.polite }; },
      restart: id => { try { links.get(String(id))?.pc?.restartIce(); } catch { } }, wake },
  };
}
