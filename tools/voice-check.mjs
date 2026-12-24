// Checker for the party voice engine (src/party/voice.js): node tools/voice-check.mjs [chrome] [webkit] [firefox] [--only name,name] [--port 5391] [--tmp dir] [--allow-sound]
//   Real browsers, real RTCPeerConnections, the numbers come from getStats(). One PASS / FAIL / SKIP line per check, exit code 1 on any FAIL.
//   Pages of one browser context signal each other over a BroadcastChannel (tools/voice-check.html); files come from tools/serve.mjs on a port of its own.
//   SILENT BY DEFAULT. No browser named: Chrome only, and every Chromium launch goes through launchChrome(), which always passes --mute-audio
//   (that mutes the output device only: packets, levels and the fake microphone are untouched). The page itself plays at volume 0 unless it is given ?loud.
//   Chrome pages are opened with ?loud, and only there, because the device is already muted and Chrome measures inbound-rtp audioLevel AFTER the element's
//   volume: at volume 0 that number is 0 (which is also how the mute and deafen checks prove themselves).
//   WebKit and Firefox cannot be muted reliably from here (the fake microphones beep), so they run only when named AND --allow-sound is given.
//   --only  check groups by name: pair, quiet, mute, leave, six, limit, start, glare, chaos, lost, reload, churn, flood, mic, closed, bitrate, unlock
//   chrome-lite runs the short WebKit/Firefox sequence in muted Chrome, to check the sequence itself.
import { chromium, webkit, firefox } from '../node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i < 0 ? d : argv.splice(i, 2)[1]; }, flag = k => { const i = argv.indexOf(k); if (i >= 0) argv.splice(i, 1); return i >= 0; };
const PORT = +opt('--port', 5391), TMP = opt('--tmp', path.join(os.tmpdir(), 'voice-check')), ONLY = (opt('--only', '') || '').split(',').filter(Boolean), SOUND = flag('--allow-sound');
const WHICH = argv.length ? argv : ['chrome'], ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), URL = `http://127.0.0.1:${PORT}/tools/voice-check.html`;
const AUTOPLAY = '--autoplay-policy=no-user-gesture-required';
// The only two places a browser is started
const launchChrome = (extra = []) => chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...extra] });
const launchOther = kind => { if (!SOUND) throw new Error('may be audible: not started without --allow-sound');
  return kind === 'webkit' ? webkit.launch({ headless: true }) : firefox.launch({ headless: true, firefoxUserPrefs: { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true, 'media.volume_scale': '0.0' } }); };
const sleep = ms => new Promise(r => setTimeout(r, ms)), want = name => !ONLY.length || ONLY.includes(name);
const results = []; let prefix = '', loud = false;   // loud: this page plays at the volume the engine set. True only behind launchChrome()
const line = (status, name, detail) => { results.push({ status, name: prefix + name }); console.log(`${status}  ${prefix}${name}${detail ? '  —  ' + detail : ''}`); };
const check = (name, ok, detail) => line(ok ? 'PASS' : 'FAIL', name, detail), skip = (name, why) => line('SKIP', name, why);
const until = async (fn, ms = 10000, step = 60) => { for (const t0 = Date.now(); ;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(step); } };
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1], max = a => Math.max(...a), min = a => Math.min(...a), f1 = n => (+n).toFixed(1);

// ---------------------------------------------------------------- pages
const noise = [];   // console output and page errors of every page: the engine must produce none
async function seat(ctx, me, room, o = {}) {
  const page = await ctx.newPage(); page.me = me;
  page.on('console', m => noise.push(`${me}: ${m.type()}: ${m.text()}`)); page.on('pageerror', e => noise.push(`${me}: pageerror: ${e.message}`));
  await page.goto(loud ? URL + '?loud' : URL); await page.evaluate(o => T.start(o), { me, room, ...o }); return page;
}
const snap = p => p.evaluate(() => T.snap()), states = p => p.evaluate(() => T.states());
const peers = (p, ids) => p.evaluate(ids => T.voice.setPeers(ids), ids), mic = (p, on = true) => p.evaluate(on => T.voice.mic(on), on);
const go = (p, name, arg) => p.evaluate(([n, a]) => T.go(n, a), [name, arg]);
// Everybody names everybody else, and all of them reach 'connected'
const mesh = pages => Promise.all(pages.map(p => peers(p, pages.filter(q => q !== p).map(q => q.me))));
const allConnected = (pages, ms = 15000) => until(async () => { for (const p of pages) { const s = await states(p), ids = pages.filter(q => q !== p).map(q => q.me); if (!ids.every(id => s[id] === 'connected')) return false; } return true; }, ms);
// What every page received from every other page over `ms`: packet and energy deltas from getStats, and the engine's own indicators
async function flow(pages, ms) {
  const before = await Promise.all(pages.map(snap)), watched = await Promise.all(pages.map(p => p.evaluate(ms => T.watch(ms), ms))), after = await Promise.all(pages.map(snap)), rows = [];
  after.forEach((A, i) => { for (const id in A.peers) { const a = A.peers[id], b = before[i].peers[id] || {}, d = (k, g) => (a[g]?.[k] || 0) - (b[g]?.[k] || 0), w = watched[i].peers[id] || {};
    rows.push({ to: A.me, from: id, state: a.state, secs: (A.at - before[i].at) / 1000, packets: d('packetsReceived', 'in'), bytes: d('bytesReceived', 'in'), energy: d('totalAudioEnergy', 'in'), audioLevel: a.in?.audioLevel || 0, played: d('totalSamplesReceived', 'in'),
      sentPackets: d('packetsSent', 'out'), sentBytes: d('bytesSent', 'out'), level: w.level || 0, speaking: !!w.speaking, flips: w.flips || 0, hasMic: a.hasMic, mlines: a.mlines, el: a.el, outCodec: a.outCodec, maxBitrate: a.maxBitrate }); } });
  return { rows, before, after, watched, row: (to, from) => rows.find(r => r.to === to && r.from === from) };
}
// Packets arrived, the engine saw a level in them and, where the page is not held at volume 0, the receiver's own statistics show sound
const heard = r => !!r && r.packets > 0 && r.level > 0 && (!loud || r.energy > 0 || r.audioLevel > 0);
const silent = r => !!r && r.packets > 0 && r.energy === 0 && r.audioLevel === 0;   // arriving, and played out as nothing
const context = (browser, kind) => browser.newContext(kind === 'webkit' ? { permissions: ['microphone'] } : {});   // Playwright WebKit: this permission turns on its mock microphone

// ---------------------------------------------------------------- the full run (Chrome)
async function full() {
  const browser = await launchChrome([AUTOPLAY]);
  console.log(`# chrome ${browser.version()} (fake microphone, autoplay allowed, output muted)`);
  const ctx = await browser.newContext(); let a, b;
  try {
    if (want('pair') || want('mute') || want('leave')) {
      a = await seat(ctx, 'a', 'pair'); b = await seat(ctx, 'b', 'pair'); const t0 = Date.now(); await mesh([a, b]); const ok = await allConnected([a, b]), ms = Date.now() - t0;
      check('pair: 2 peers connect', !!ok, `${ms} ms`);
    }
    if (want('pair')) {
      // Listening first: nobody has been asked for a microphone
      let f = await flow([a, b], 1500), sa = f.after[0], sb = f.after[1];
      check('pair: connected without any microphone request', sa.gum + sb.gum === 0 && sa.mic === 'off' && sa.peers.b.state === 'connected', `getUserMedia calls ${sa.gum + sb.gum}, micState ${sa.mic}/${sb.mic}, audio lines in the SDP ${sa.peers.b.mlines}/${sb.peers.a.mlines}`);
      check('pair: nothing sent while both mics are off', f.rows.every(r => r.sentPackets === 0 && r.packets === 0), f.rows.map(r => `${r.from}->${r.to} ${r.packets} packets in ${f1(r.secs)} s`).join(', '));
      const offers = sa.debug.offers + sb.debug.offers;
      await Promise.all([mic(a), mic(b)]); f = await flow([a, b], 3000);
      const ab = f.row('b', 'a'), ba = f.row('a', 'b');
      check('pair: a hears b and b hears a', heard(ab) && heard(ba), [ab, ba].map(r => `${r.from}->${r.to}: ${r.packets} packets, ${r.bytes} bytes, audioLevel ${r.audioLevel.toFixed(4)}, energy +${r.energy.toFixed(4)}, engine level ${r.level.toFixed(2)}`).join(' | '));
      sa = f.after[0]; sb = f.after[1];
      check('pair: mic came on without a new offer (replaceTrack)', sa.debug.offers + sb.debug.offers === offers && ab.mlines === 1 && ba.mlines === 1, `offers before ${offers}, after ${sa.debug.offers + sb.debug.offers}; audio lines ${ab.mlines}/${ba.mlines}`);
      check('pair: Opus tuned (mono, DTX, FEC, 24 kbit/s cap)', /usedtx=1/.test(ab.outCodec) && /useinbandfec=1/.test(ab.outCodec) && /stereo=0/.test(ab.outCodec) && /maxaveragebitrate=24000/.test(ab.outCodec) && ab.maxBitrate === 24000, `${ab.outCodec}; setParameters maxBitrate ${ab.maxBitrate}`);
      check('pair: speaking indicators', ab.speaking && ba.speaking && f.watched[0].own.speaking && f.watched[1].own.speaking && f.watched[0].duck > 0, `a sees b speaking ${ba.speaking}, b sees a ${ab.speaking}, own ${f.watched[0].own.speaking}/${f.watched[1].own.speaking}, hasMic ${ab.hasMic}/${ba.hasMic}, duck hook reached ${f.watched[0].duck.toFixed(2)}`);
      const st = await a.evaluate(async () => { await T.voice.stats(); await new Promise(r => setTimeout(r, 1000)); return T.voice.stats(); });
      check('pair: stats() for the debug line', !!st.b && !!st.b.local && st.b.rtt != null && st.b.inKbps != null, st.b?.text);
    }
    if (want('quiet')) {
      // c never touches its microphone; d talks, stops, talks again
      const c = await seat(ctx, 'c', 'quiet'), d = await seat(ctx, 'd', 'quiet'); await mesh([c, d]); await allConnected([c, d]); await mic(d);
      let f = await flow([c, d], 2500), sc = f.after[0], cd = f.row('c', 'd'), dc = f.row('d', 'c');
      check('quiet: a listener without microphone hears, and sends nothing', heard(cd) && dc.packets === 0 && cd.sentPackets === 0 && sc.gum === 0, `c received ${cd.packets} packets (level ${cd.level.toFixed(2)}), c sent ${cd.sentPackets} packets, getUserMedia calls on c: ${sc.gum}`);
      const offers = f.after[0].debug.offers + f.after[1].debug.offers;
      await mic(d, false); await sleep(300); f = await flow([c, d], 2500); let sd = f.after[1];
      check('quiet: mic(false) releases the device and stops sending', sd.tracks.every(t => t === 'ended') && f.row('d', 'c').sentPackets === 0 && f.row('c', 'd').packets === 0 && sd.mic === 'off' && !f.after[0].peers.d.hasMic, `tracks ${sd.tracks.join(',')}, d sent ${f.row('d', 'c').sentPackets} packets in ${f.row('d', 'c').secs.toFixed(1)} s, c received ${f.row('c', 'd').packets}, c sees hasMic ${f.after[0].peers.d.hasMic}`);
      const cost = await d.evaluate(async () => { const pc = T.voice.debug.pc('c'), n = async () => { let n = 0; (await pc.getStats()).forEach(s => { if (s.type === 'outbound-rtp') n = s.packetsSent; }); return n; }, n0 = await n(), t0 = performance.now(); await T.voice.mic(true); const t1 = performance.now(); while (await n() === n0 && performance.now() - t0 < 5000) await new Promise(r => setTimeout(r, 10)); return [t1 - t0, performance.now() - t0]; });
      f = await flow([c, d], 2000); sd = f.after[1];
      check('quiet: mic(true) again works without a new offer', heard(f.row('c', 'd')) && f.after[0].debug.offers + sd.debug.offers === offers, `getUserMedia ${cost[0].toFixed(0)} ms, first packet after ${cost[1].toFixed(0)} ms (fake device; a real one is slower), offers ${offers} -> ${f.after[0].debug.offers + sd.debug.offers}, getUserMedia calls on d: ${sd.gum}`);
      await c.close(); await d.close();
    }
    if (want('mute')) {
      await Promise.all([mic(a), mic(b)]);
      await a.evaluate(() => T.voice.mute('b', true)); await sleep(3000); let f = await flow([a, b], 2000), r = f.row('a', 'b');
      check('mute: muting b is local to a', r.el.muted && f.after[0].peers.b.muted && f.watched[0].duck === 0 && silent(r) && heard(f.row('b', 'a')) && !f.row('b', 'a').el.muted, `a's element for b muted ${r.el.muted}; ${r.packets} packets from b still arrive and play out as audioLevel ${r.audioLevel}, energy +${r.energy}; duck ${f.watched[0].duck}; b still hears a (audioLevel ${f.row('b', 'a').audioLevel.toFixed(4)})`);
      await a.evaluate(() => { T.voice.mute('b', false); T.voice.volume('b', .3); }); f = await flow([a, b], 2000); let s = f.after[0];
      check('mute: unmute and volume', !s.peers.b.el.muted && s.peers.b.el.volume === .3 && s.peers.b.volume === .3 && heard(f.row('a', 'b')), `muted ${s.peers.b.el.muted}, volume ${s.peers.b.el.volume}, a hears b again: audioLevel ${f.row('a', 'b').audioLevel.toFixed(4)}`);
      await a.evaluate(() => T.voice.volume('b', 0)); s = await snap(a); const zero = s.peers.b.el.muted; await a.evaluate(() => T.voice.volume('b', 1));
      await a.evaluate(() => T.voice.deafen(true)); await sleep(3000); f = await flow([a, b], 1500); r = f.row('a', 'b');
      check('mute: volume 0 mutes; deafen mutes everyone, here only', zero && r.el.muted && f.after[0].deaf && f.watched[0].duck === 0 && silent(r) && heard(f.row('b', 'a')), `volume 0 -> muted ${zero}; deaf: element muted ${r.el.muted}, ${r.packets} packets play out as audioLevel ${r.audioLevel}, duck ${f.watched[0].duck}; b still hears a: ${f.row('b', 'a').packets} packets, audioLevel ${f.row('b', 'a').audioLevel.toFixed(4)}`);
      await a.evaluate(() => T.voice.deafen(false)); s = await snap(a); check('mute: undeafen', !s.peers.b.el.muted && !s.deaf, `muted ${s.peers.b.el.muted}`);
    }
    if (want('leave')) {
      await mic(b); const live = await snap(b);
      await peers(a, []); await sleep(400); const sa = await snap(a), sb = await snap(b);
      check('leave: the peer that left is cleaned up', sa.debug.pcs === 0 && !sa.peers.b && sb.debug.pcs === 0 && sb.peers.a.state === 'new', `a: connections ${sa.debug.pcs}, peers ${Object.keys(sa.peers).length}; b was told (bye): connections ${sb.debug.pcs}, state ${sb.peers.a.state}`);
      await b.evaluate(() => T.stop()); await a.evaluate(() => T.stop()); const ca = await snap(a), cb = await snap(b);
      check('leave: close() removes elements and releases the microphone', ca.audios === 0 && cb.audios === 0 && cb.tracks.every(t => t === 'ended') && live.tracks.includes('live'), `audio elements ${ca.audios}/${cb.audios}, b tracks ${cb.tracks.join(',')}`);
    }
    await a?.close(); await b?.close();

    if (want('six')) {
      const ids = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'], ps = []; for (const id of ids) ps.push(await seat(ctx, id, 'six'));
      const t0 = Date.now(); await mesh(ps); const ok = await allConnected(ps, 30000), ms = Date.now() - t0; await Promise.all(ps.map(p => mic(p)));
      const f = await flow(ps, 4000), bad = f.rows.filter(r => !heard(r));
      check('six: 6 peers, all 30 directions carry audio', !!ok && f.rows.length === 30 && !bad.length, `connected in ${ms} ms; packets per direction ${min(f.rows.map(r => r.packets))}..${max(f.rows.map(r => r.packets))}, engine level ${min(f.rows.map(r => r.level)).toFixed(2)}..${max(f.rows.map(r => r.level)).toFixed(2)}, audioLevel or energy above zero in ${f.rows.filter(r => r.audioLevel > 0 || r.energy > 0).length}/30${bad.length ? '; silent: ' + bad.map(r => `${r.from}->${r.to}`).join(' ') : ''}`);
      check('six: 5 connections, 5 elements and one audio line per page', f.after.every(s => s.debug.pcs === 5 && s.audios === 5 && Object.values(s.peers).every(p => p.mlines === 1)), f.after.map(s => `${s.me}:${s.debug.pcs}/${s.audios}`).join(' '));
      const up = f.after.map((s, i) => Object.keys(s.peers).reduce((n, id) => n + (s.peers[id].out.bytesSent - f.before[i].peers[id].out.bytesSent), 0) * 8 / 4000);
      console.log(`INFO  ${prefix}six: upload per page while its fake microphone beeps: ${up.map(f1).join(', ')} kbit/s payload to 5 peers; signalling per page ${f.after.map(s => `${s.sent} blobs/${s.bytes} B`).join(', ')}`);
      for (const p of ps) await p.close();
    }
    if (want('limit')) {
      const p = await seat(ctx, 'm', 'limit'); await peers(p, ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'm']); const s = await snap(p);
      await peers(p, ['n9', 'n8', 'n1']); const s2 = await snap(p);
      check('limit: 9 ids named, 7 linked, 2 reported as skipped', Object.keys(s.peers).length === 7 && s.skipped.join() === 'n8,n9' && Object.keys(s2.peers).sort().join() === 'n1,n8,n9' && !s2.skipped.length, `peers ${Object.keys(s.peers).length}, skipped ${s.skipped.join(',')}; after others leave: ${Object.keys(s2.peers).sort().join(',')}`);
      await p.close();
    }
    if (want('start') || want('glare')) await startAndGlare(ctx, 20);
    if (want('chaos')) await chaos(ctx);
    if (want('lost') || want('reload')) await lostAndReload(ctx);
    if (want('churn') || want('flood')) await churn(ctx);
    if (want('mic') || want('closed')) await micStates(ctx);
  } finally { await browser.close(); }
  if (want('bitrate')) await bitrate();
  if (want('unlock')) await unlock(await launchChrome(), 'chrome');   // no autoplay flag here
}

// Both sides start in the same millisecond, `n` times; then both restart ICE in the same millisecond, `n` times (offers cross: the real glare)
async function startAndGlare(ctx, n, kind = 'chrome') {
  const a = await seat(ctx, 'a', 'start'), b = await seat(ctx, 'b', 'start'), times = [], made = []; let ok = 0;
  const prime = async () => { if (kind === 'webkit') for (const p of [a, b]) { await mic(p); await mic(p, false); } };
  if (want('start')) {
    for (let i = 0; i < n; i++) {
      await go(a, 'begin', { a: { me: 'a', room: 'start', peers: ['b'] }, b: { me: 'b', room: 'start', peers: ['a'] } }); const t0 = Date.now(); await sleep(125); await prime();
      if (await allConnected([a, b], 12000)) { ok++; times.push(Date.now() - t0 - 120); } const s = await Promise.all([snap(a), snap(b)]); made.push(s[0].debug.made + s[1].debug.made);
    }
    check(`start: both sides start at the same moment, ${n} runs`, ok === n, `${ok}/${n} connected${times.length ? `; median ${med(times)} ms, slowest ${max(times)} ms` : ''}; connections made per run (2 is ideal): ${min(made)}..${max(made)}`);
  } else { await prime(); await mesh([a, b]); await allConnected([a, b]); }
  if (want('glare')) {
    await mic(a); if (kind !== 'webkit') await mic(b); await sleep(500); let s0 = await Promise.all([snap(a), snap(b)]), good = 0, worst = 0;
    for (let i = 0; i < n; i++) {
      await go(a, 'restart', { a: 'b', b: 'a' }); const t0 = Date.now(); await sleep(250);
      const fine = await until(async () => { const s = await Promise.all([snap(a), snap(b)]); return s[0].peers.b?.sig === 'stable' && s[1].peers.a?.sig === 'stable' && s[0].peers.b.state === 'connected' && s[1].peers.a.state === 'connected'; }, 10000);
      if (fine) { good++; worst = Math.max(worst, Date.now() - t0); }
    }
    const f = await flow([a, b], 2000), s1 = f.after, crossed = s1[0].debug.glare + s1[1].debug.glare - s0[0].debug.glare - s0[1].debug.glare, offers = s1[0].debug.offers + s1[1].debug.offers - s0[0].debug.offers - s0[1].debug.offers;
    const audio = kind === 'webkit' ? heard(f.row('b', 'a')) : heard(f.row('b', 'a')) && heard(f.row('a', 'b'));
    check(`glare: both sides restart ICE at the same moment, ${n} runs`, good === n && crossed > 0 && audio && s1[0].debug.made === s0[0].debug.made && f.rows.every(r => r.mlines === 1),
      `${good}/${n} settled (slowest ${worst} ms); offers sent ${offers}, of which ${crossed} crossed (the impolite side dropped the other's, the polite side took its own back); same connection kept: ${s1[0].debug.made === s0[0].debug.made}; audio after: ${f.rows.map(r => `${r.from}->${r.to} ${r.packets} packets`).join(', ')}; swallowed inside ${s1[0].debug.errors + s1[1].debug.errors} (${s1[0].debug.last || s1[1].debug.last || '-'})`);
  }
  await a.close(); await b.close();
}

// Slow, duplicated, reordered and nonsense signalling
async function chaos(ctx) {
  const net = { delay: 0, jitter: 350, dup: .5, drop: 0, dropOffers: 0 }, m = await seat(ctx, 'm', 'chaos'), n = await seat(ctx, 'n', 'chaos');
  for (const p of [m, n]) await p.evaluate(net => { Object.assign(T.net, net); T.keeping = true; }, net);
  const junk = () => { const v = T.voice, id = v.me === 'm' ? 'n' : 'm', k = v.debug.link(id) || {}, s = k.rsid || 5, r = k.sid;
    const list = [null, undefined, 0, 'hello', [], {}, { s: 'x' }, { s: -1, hi: 1 }, { hi: 1 }, { s: NaN, bye: 1 }, { s, r, d: 'no' }, { s, r, d: { type: 'offer', sdp: 'v=0 nonsense' } }, { s, r, d: { type: 'answer', sdp: 'x' } }, { s, r, d: { type: 'pranswer' } }, { s, r, d: { type: 'rollback', sdp: '' } },
      { s, r, c: [null, 7, { candidate: 12 }, { candidate: 'candidate:nonsense' }, { candidate: 'candidate:1 1 udp 1 999.1.1.1 9 typ host', sdpMid: 'zz' }] }, { s, r, c: 'x' }, { s, r, m: {} }, { s, r: 'me', d: {} }, { s, r, d: { type: 'offer', sdp: 'm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'.repeat(50) } }];
    let ok = 0, n = 0; for (const x of list) for (const from of [id, 'ghost', null, {}]) { n++; ok += T.inject(from, x) ? 1 : 0; } T.voice.signal(); T.voice.signal('ghost'); return [ok, n]; };
  const t0 = Date.now(); await mesh([m, n]); const j1 = await Promise.all([m.evaluate(junk), n.evaluate(junk)]); await sleep(150); const j2 = await Promise.all([m.evaluate(junk), n.evaluate(junk)]);
  const ok = await allConnected([m, n], 30000), ms = Date.now() - t0; await mic(m); await mic(n); const j3 = await Promise.all([m.evaluate(junk), n.evaluate(junk)]); await sleep(500);
  let f = await flow([m, n], 2500), s = f.after; const js = [...j1, ...j2, ...j3];
  check('chaos: late, duplicated, reordered and nonsense signalling', !!ok && heard(f.row('m', 'n')) && heard(f.row('n', 'm')) && s.every(x => x.threw === 0 && !x.errors.length) && js.every(([a, b]) => a === b),
    `connected in ${ms} ms with 0..350 ms random delay and 50% duplicates; ${js.reduce((n, j) => n + j[1], 0)} nonsense blobs taken without a throw (some under the real peer's id and connection numbers); blobs sent ${s[0].sent + s[1].sent}; audio ${f.rows.map(r => `${r.from}->${r.to} ${r.packets} packets`).join(', ')}; swallowed inside: ${s[0].debug.errors + s[1].debug.errors} (last: ${s[0].debug.last || s[1].debug.last || '-'})${s.some(x => x.errors.length) ? '; PAGE ERRORS: ' + s.flatMap(x => x.errors).slice(0, 4).join(' | ') : ''}`);
  // Everything ever received, once more, all at once: the whole handshake as late duplicates
  const replay = () => { let ok = 0; const all = T.kept.slice(); for (const [from, json] of all) ok += T.inject(from, JSON.parse(json)) ? 1 : 0; return [ok, all.length]; };
  for (const p of [m, n]) await p.evaluate(() => { Object.assign(T.net, { jitter: 0, dup: 0 }); T.keeping = false; });
  const made = s[0].debug.made + s[1].debug.made, r1 = await Promise.all([m.evaluate(replay), n.evaluate(replay)]); await sleep(1500); f = await flow([m, n], 2000); s = f.after;
  check('chaos: the whole handshake replayed onto a live connection', s.every(x => x.threw === 0) && heard(f.row('m', 'n')) && heard(f.row('n', 'm')) && s[0].debug.made + s[1].debug.made === made, `${r1[0][0] + r1[1][0]} old blobs replayed; connections made ${made} -> ${s[0].debug.made + s[1].debug.made}; still ${s[0].peers.n.state}/${s[1].peers.m.state}; audio ${f.rows.map(r => r.packets).join('/')} packets`);
  // After the peer left: its old blobs arrive, and then it comes back while they are still remembered
  await peers(m, []); await sleep(200); const r2 = await m.evaluate(replay), gone = await snap(m);
  check('chaos: blobs from a peer that left', gone.threw === 0 && gone.debug.pcs === 0 && Object.keys(gone.peers).length === 0, `${r2[0]} blobs after leaving: connections ${gone.debug.pcs}, peers ${Object.keys(gone.peers).length}, kept aside for ${gone.debug.early} sender(s), for 10 s at most`);
  const t1 = Date.now(); await peers(m, ['n']); const back = await allConnected([m, n], 30000), ms2 = Date.now() - t1; f = await flow([m, n], 2000);
  check('chaos: the peer comes back while its old blobs are still around', !!back && heard(f.row('m', 'n')) && heard(f.row('n', 'm')) && f.after.every(x => x.threw === 0 && !x.errors.length), `reconnected in ${ms2} ms; audio ${f.rows.map(r => r.packets).join('/')} packets`);
  await m.close(); await n.close();
}

async function lostAndReload(ctx) {
  const p = await seat(ctx, 'p', 'lost'), q = await seat(ctx, 'q', 'lost');   // q has the larger id: it makes the first offer
  if (want('lost')) { await q.evaluate(() => { T.net.dropOffers = 1; }); const t0 = Date.now(); await mesh([p, q]); const ok = await allConnected([p, q], 45000), s = await snap(q);
    check('lost: the first offer never arrives', !!ok && s.dropped === 1, `recovered by itself in ${((Date.now() - t0) / 1000).toFixed(1)} s (an unanswered offer is repeated after 4 s); connections made by q: ${s.debug.made}`); }
  else { await mesh([p, q]); await allConnected([p, q]); }
  if (want('reload')) { await mic(p); const before = await snap(p); await q.reload(); await q.evaluate(() => T.start({ me: 'q', room: 'lost' })); const t0 = Date.now(); await peers(q, ['p']);   // p is not told anything
    const ok = await allConnected([p, q], 20000), ms = Date.now() - t0, f = await flow([p, q], 2000), after = f.after[0];
    check('reload: a peer reloads and comes back under the same id', !!ok && heard(f.row('q', 'p')) && after.debug.pcs === 1 && after.debug.made === before.debug.made + 1, `p noticed the new incarnation and reconnected in ${ms} ms; p: connections ${after.debug.pcs}, made ${before.debug.made} -> ${after.debug.made}; q hears p: ${f.row('q', 'p')?.packets} packets`); }
  await p.close(); await q.close();
}

// 200 join/leave cycles, then count what is left: our own counter, and the browser's own list of live RTCPeerConnection objects after a forced garbage collection
async function churn(ctx) {
  const u = await seat(ctx, 'u', 'churn'), v = await seat(ctx, 'v', 'churn');
  const cdp = await Promise.all([u, v].map(p => ctx.newCDPSession(p)));
  const alive = async (c, cls) => { await c.send('HeapProfiler.collectGarbage'); const { result } = await c.send('Runtime.evaluate', { expression: `${cls}.prototype` }), { objects } = await c.send('Runtime.queryObjects', { prototypeObjectId: result.objectId });
    const n = await c.send('Runtime.callFunctionOn', { objectId: objects.objectId, functionDeclaration: 'function () { return this.length; }', returnByValue: true }); await c.send('Runtime.releaseObject', { objectId: objects.objectId }); return n.result.value; };
  const heap = async c => { await c.send('HeapProfiler.collectGarbage'); return (await c.send('Runtime.getHeapUsage')).usedSize; };
  if (want('churn')) {
    await mic(u);   // one side sends, so the shared microphone track goes through every connection
    for (let i = 0; i < 10; i++) { await mesh([u, v]); await allConnected([u, v], 8000); await Promise.all([peers(u, []), peers(v, [])]); }   // warm up, so the heap is compared like with like
    const h0 = await Promise.all(cdp.map(heap)), s0 = await Promise.all([snap(u), snap(v)]); let reached = 0, tried = 0, peak = 0, late = 0; const t0 = Date.now();
    for (let i = 0; i < 200; i++) {
      await mesh([u, v]);
      if (i % 4 === 0) { tried++; if (await allConnected([u, v], 8000)) reached++; } else await sleep(Math.random() * 120);   // some leave before, some during, some after the handshake
      if (i % 10 === 5) late = Math.max(late, ...(await Promise.all([snap(u), snap(v)])).map(x => x.debug.closing));
      i % 7 === 3 ? await Promise.all([peers(u, []), sleep(40).then(() => peers(v, []))]) : await Promise.all([peers(u, []), peers(v, [])]);
    }
    const secs = (Date.now() - t0) / 1000; await until(async () => (await Promise.all([snap(u), snap(v)])).every(x => x.debug.closing === 0), 8000); await sleep(500); const s = await Promise.all([snap(u), snap(v)]), pcs = await Promise.all(cdp.map(c => alive(c, 'RTCPeerConnection'))), els = await Promise.all(cdp.map(c => alive(c, 'HTMLAudioElement'))), streams = await Promise.all(cdp.map(c => alive(c, 'MediaStream'))), h1 = await Promise.all(cdp.map(heap));
    check('churn: 200 join/leave cycles leave nothing behind', s.every(x => x.debug.pcs === 0 && x.threw === 0 && !x.errors.length) && pcs.every(n => n === 0) && els.every(n => n <= 7) && reached === tried && s.every(x => x.debug.closing === 0),
      `${secs.toFixed(0)} s; connections made ${s[0].debug.made - s0[0].debug.made}+${s[1].debug.made - s0[1].debug.made}, open by our counter ${s[0].debug.pcs}+${s[1].debug.pcs}, RTCPeerConnection objects alive in the browser after GC ${pcs.join('+')}, audio elements alive ${els.join('+')} (the pool; at most 7), MediaStreams ${streams.join('+')}; ` +
      `closes held back until candidate gathering ended (Chrome keeps the object for ever otherwise): at most ${late} waiting at a time, ${s[0].debug.closing}+${s[1].debug.closing} at the end; ` +
      `fully connected in ${reached}/${tried} of the cycles that waited; JS heap ${h0.map(h => (h / 1e6).toFixed(2)).join('/')} MB -> ${h1.map(h => (h / 1e6).toFixed(2)).join('/')} MB; u's microphone track still ${s[0].tracks.join(',')}`);
    await mesh([u, v]); const again = await allConnected([u, v], 10000), f = await flow([u, v], 1500);
    check('churn: still works afterwards', !!again && heard(f.row('v', 'u')), `v hears u: ${f.row('v', 'u')?.packets} packets`);
    await Promise.all([peers(u, []), peers(v, [])]);
  }
  if (want('flood')) {
    const r = await u.evaluate(async () => { await T.voice.mic(false); const ids = Array.from({ length: 12 }, (_, i) => 'x' + i), v = T.voice, c0 = T.changes, t0 = performance.now(); let most = 0, n = 0;
      for (let round = 0; round < 30; round++) { for (let i = 0; i < 100; i++) { v.setPeers(ids.filter(() => Math.random() < .5)); most = Math.max(most, v.peers.size); n++; } await new Promise(r => setTimeout(r, 5)); }
      const same = ids.slice(0, 5); v.setPeers(same); await new Promise(r => setTimeout(r, 50)); const c1 = T.changes; for (let i = 0; i < 1000; i++) v.setPeers(same); await new Promise(r => setTimeout(r, 50)); const idle = T.changes - c1; v.setPeers([]); await new Promise(r => setTimeout(r, 300));
      return { n: n + 1001, ms: performance.now() - t0, most, changes: T.changes - c0, idle, pcs: v.debug.pcs, peers: v.peers.size, threw: T.threw, timer: v.debug.timer }; });
    check('flood: setPeers called 4000 times', r.pcs === 0 && r.peers === 0 && r.most <= 7 && r.threw === 0 && r.changes < 100 && r.idle === 0 && !r.timer, `${r.n} calls in ${r.ms.toFixed(0)} ms, never more than ${r.most} links, onChange ${r.changes} times for 3000 random sets (one per turn) and ${r.idle} times for 1000 repeats of the same set; afterwards connections ${r.pcs}, timer running ${r.timer}`);
  }
  await u.close(); await v.close();
}

// Microphone failures are states, not exceptions
async function micStates(ctx) {
  const x = await seat(ctx, 'x', 'mic'), y = await seat(ctx, 'y', 'mic'); await mesh([x, y]); await allConnected([x, y]);
  if (want('mic')) {
    const map = await x.evaluate(async () => { const out = {}; for (const n of ['NotAllowedError', 'NotFoundError', 'NotReadableError', 'AbortError']) { T.breakMic(n); let r; try { r = await T.voice.mic(true); } catch (e) { r = 'THREW ' + e.message; } out[n] = `${r}/${T.voice.micState}`; } T.breakMic(null); return out; });
    check('mic: refusals become states', map.NotAllowedError === 'false/denied' && map.NotFoundError === 'false/none' && map.NotReadableError === 'false/error' && map.AbortError === 'false/error', Object.entries(map).map(([k, v]) => `${k} -> ${v}`).join(', '));
    const race = await x.evaluate(async () => { T.slowMic(300); const g = T.gum, p1 = T.voice.mic(true), p2 = T.voice.mic(true), during = T.voice.micState; T.voice.mic(false); const r = [await p1, await p2]; await new Promise(r => setTimeout(r, 100)); T.breakMic(null); return { r, during, state: T.voice.micState, calls: T.gum - g, tracks: T.tracks.map(t => t.readyState) }; });
    check('mic: asked twice, then turned off while the prompt is open', race.during === 'asking' && race.state === 'off' && race.calls === 1 && race.r.every(v => v === false) && race.tracks.every(t => t === 'ended'), `during: ${race.during}; getUserMedia calls: ${race.calls}; results ${race.r.join('/')}; state ${race.state}; tracks ${race.tracks.join(',')}`);
    await mic(x); await sleep(300); const o0 = (await snap(x)).debug.offers + (await snap(y)).debug.offers;
    const lostIt = await x.evaluate(async () => { const g = T.gum; T.endTrack(); const right = T.voice.micState, t0 = performance.now(); while (T.voice.micState !== 'on' && performance.now() - t0 < 6000) await new Promise(r => setTimeout(r, 50)); return { right, state: T.voice.micState, ms: performance.now() - t0, calls: T.gum - g }; });
    const f = await flow([x, y], 2000);
    check('mic: the device is taken away (unplugged, a call) and comes back', lostIt.right === 'asking' && lostIt.state === 'on' && heard(f.row('y', 'x')) && f.after[0].debug.offers + f.after[1].debug.offers === o0, `state right after: ${lostIt.right}; back to ${lostIt.state} in ${lostIt.ms.toFixed(0)} ms with ${lostIt.calls} new getUserMedia call(s), no new offer; y hears x again: ${f.row('y', 'x')?.packets} packets`);
    const never = await x.evaluate(async () => { T.breakMic('NotReadableError'); T.endTrack(); const t0 = performance.now(); while (T.voice.micState !== 'error' && performance.now() - t0 < 20000) await new Promise(r => setTimeout(r, 100)); const r = { state: T.voice.micState, ms: performance.now() - t0 }; T.breakMic(null); r.again = await T.voice.mic(true); return r; });
    check('mic: taken away and not coming back', never.state === 'error' && never.again === true, `three tries, then '${never.state}' after ${(never.ms / 1000).toFixed(1)} s; a later mic(true) works: ${never.again}`);
    const held = await x.evaluate(async () => { const t = T.voice.debug.track; t.onmute?.(); const a = T.voice.micState; t.onunmute?.(); return [a, T.voice.micState]; });
    check('mic: muted by the system shows as held', held.join() === 'held,on', held.join(' -> '));
    const dev = await x.evaluate(async () => { T.breakMic('NotFoundError'); await T.voice.mic(false); await T.voice.mic(true); const a = T.voice.micState; T.breakMic(null); navigator.mediaDevices.dispatchEvent(new Event('devicechange')); await new Promise(r => setTimeout(r, 900)); return [a, T.voice.micState]; });
    check('mic: a device is plugged in after "none"', dev.join() === 'none,off', `${dev.join(' -> ')} (the button can be offered again)`);
  }
  if (want('closed')) {
    const r = await x.evaluate(async () => { const v = T.voice, errs = []; v.setPeers(['y']); await v.mic(true); v.close(); v.close();
      for (const [n, f] of Object.entries({ setPeers: () => v.setPeers(['y', 'q']), signal: () => v.signal('y', { s: 1, hi: 1 }), unlock: () => v.unlock(), mic: () => v.mic(true), micOff: () => v.mic(false), mute: () => v.mute('y', true), volume: () => v.volume('y', .5), deafen: () => v.deafen(true), stats: () => v.stats(), setIceServers: () => v.setIceServers([]), retry: () => v.retry(), wake: () => v.debug.wake() })) { try { await f(); } catch (e) { errs.push(`${n}: ${e.message}`); } }
      document.dispatchEvent(new Event('visibilitychange')); dispatchEvent(new Event('online')); await new Promise(r => setTimeout(r, 300));
      return { errs, pcs: v.debug.pcs, els: v.debug.els, timer: v.debug.timer, listeners: v.debug.listeners, mic: v.micState, peers: v.peers.size, audios: document.querySelectorAll('audio').length, hosts: document.querySelectorAll('[data-voice]').length, tracks: T.tracks.map(t => t.readyState) }; });
    check('closed: close() leaves nothing, and every call after it is harmless', !r.errs.length && r.pcs === 0 && r.els === 0 && !r.timer && r.listeners === 0 && r.audios === 0 && r.hosts === 0 && r.mic === 'off' && r.tracks.every(t => t === 'ended'),
      `threw: ${r.errs.join('; ') || 'nothing'}; connections ${r.pcs}, elements ${r.els} (in the page ${r.audios}), timer ${r.timer}, listeners ${r.listeners}, micState ${r.mic}, tracks ${[...new Set(r.tracks)].join(',')}`);
  }
  await x.close(); await y.close();
}

// A WAV for Chrome's fake microphone: 8 s of something speech-like, 8 s of digital silence, looped
function talkWav(file) {
  const rate = 48000, secs = 16, n = rate * secs, buf = Buffer.alloc(44 + n * 2); let ph = 0, seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x40000000) - 1;
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < rate * 8; i++) { const t = i / rate, f0 = 130 + 40 * Math.sin(t * 2.1) + 15 * Math.sin(t * 7.3); ph += 2 * Math.PI * f0 / rate;
    const syl = Math.max(0, Math.sin(t * 2 * Math.PI * 3.3)) ** .6 * (.6 + .4 * Math.sin(t * 1.3)), form = 1 + .8 * Math.sin(t * 5);   // syllables, about three a second
    let v = 0; for (let h = 1; h <= 24; h++) { const f = f0 * h, w = Math.exp(-(((f - 600 * form) / 400) ** 2)) + .6 * Math.exp(-(((f - 1700) / 500) ** 2)) + .25 * Math.exp(-(((f - 2900) / 700) ** 2)) + .05; v += w * Math.sin(ph * h); }
    v = v * .16 * syl + rnd() * .03 * syl; buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 30000), 44 + i * 2); }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, buf);
}
async function bitrate() {
  const wav = path.join(TMP, 'talk.wav'); talkWav(wav);
  const browser = await launchChrome([AUTOPLAY, `--use-file-for-fake-audio-capture=${wav}`]);
  try {
    const ctx = await browser.newContext(), s = await seat(ctx, 's', 'rate'), l = await seat(ctx, 'l', 'rate'); await mesh([s, l]); await allConnected([s, l]); await mic(s); await sleep(1000);
    const [rows, seen] = await Promise.all([s.evaluate(() => T.series('l', 34000, 500)), l.evaluate(() => T.watch(34000))]), talk = [], hush = []; let flips = 0;
    for (let i = 1; i < rows.length; i++) { const a = rows[i - 1], b = rows[i], dt = (b.t - a.t) / 1000, rms = b.d > a.d ? Math.sqrt(Math.max(0, b.e - a.e) / (b.d - a.d)) : 0; if (b.speaking !== a.speaking) flips++;
      rows[i].r = { rms, pps: (b.packets - a.packets) / dt, pay: (b.bytes - a.bytes) * 8 / dt / 1000, rtp: (b.bytes - a.bytes + b.header - a.header) * 8 / dt / 1000, wire: (b.bytes - a.bytes + b.header - a.header + (b.packets - a.packets) * 38) * 8 / dt / 1000 }; }   // + IPv4, UDP and the SRTP tag
    // An interval counts as talk or silence only if its neighbours agree: the edges are mixed
    for (let i = 2; i < rows.length - 1; i++) { const k = [rows[i - 1].r.rms, rows[i].r.rms, rows[i + 1].r.rms]; if (k.every(v => v > .01)) talk.push(rows[i].r); else if (k.every(v => v < .0005)) hush.push(rows[i].r); }
    const avg = (a, k) => a.reduce((n, r) => n + r[k], 0) / (a.length || 1), snapS = await snap(s);
    check('bitrate: speech stays under the cap, in 40 ms packets', talk.length > 10 && avg(talk, 'pay') > 6 && avg(talk, 'pay') <= 26 && avg(talk, 'pps') < 30,
      `while talking (${talk.length} half-second samples): ${f1(avg(talk, 'pay'))} kbit/s Opus payload (highest sample ${f1(max(talk.map(r => r.pay)))}), ${f1(avg(talk, 'rtp'))} with RTP headers, about ${f1(avg(talk, 'wire'))} on the wire with IP/UDP/SRTP, ${f1(avg(talk, 'pps'))} packets/s; codec: ${snapS.peers.l.outCodec}`);
    check('bitrate: silence costs almost nothing (DTX)', hush.length > 10 && avg(hush, 'pay') < 2 && avg(hush, 'pps') < 8,
      `during silence (${hush.length} samples): ${avg(hush, 'pay').toFixed(2)} kbit/s payload, ${avg(hush, 'rtp').toFixed(2)} with RTP headers, about ${avg(hush, 'wire').toFixed(2)} on the wire, ${f1(avg(hush, 'pps'))} packets/s`);
    const p = seen.peers.s;
    check('bitrate: "speaking" follows speech and does not flicker', p.speaking && p.flips >= 3 && p.flips <= 6 && flips >= 3 && flips <= 6, `34 s of 8 s speech / 8 s silence at three syllables a second: the listener's indicator changed ${p.flips} times, the speaker's own ${flips} times (4 or 5 is right; one that flickers would change dozens of times)`);
  } finally { await browser.close(); }
}

// Without the autoplay flag: a listener who has not touched the page hears nothing until unlock() runs inside a real click.
// Playwright's evaluate() counts as a user gesture, which would unlock the page by itself. So the listener starts from its address alone and,
// until the click, is read over the DevTools protocol with userGesture: false (Chrome only; elsewhere the plain way, and the check says so).
async function unlock(browser, kind) {
  try {
    const ctx = await context(browser, kind), s = await seat(ctx, 's', 'unlock'), l = await ctx.newPage(); l.me = 'l';
    l.on('console', m => noise.push(`l: ${m.type()}: ${m.text()}`)); l.on('pageerror', e => noise.push(`l: pageerror: ${e.message}`));
    const cdp = kind === 'chrome' ? await ctx.newCDPSession(l) : null;
    const look = async () => cdp ? (await cdp.send('Runtime.evaluate', { expression: 'T.snap()', awaitPromise: true, returnByValue: true, userGesture: false })).result.value : snap(l);
    await l.goto(`${URL}?me=l&peers=s&room=unlock${loud ? '&loud' : ''}`); await peers(s, ['l']); await mic(s);
    await until(async () => (await look()).peers.s?.state === 'connected', 15000); await sleep(1000);
    const b0 = await look(); await sleep(2000); const b1 = await look(), p0 = b0.peers.s, p1 = b1.peers.s, packets = (p1.in?.packetsReceived || 0) - (p0.in?.packetsReceived || 0);
    if (!b1.blocked) skip('unlock: before any tap the browser refuses to play', `this build let a page that was never touched play (touched ${b1.touched}, blocked ${b1.blocked}, element paused ${p1.el?.paused}): nothing to prove here`);
    else {
      check('unlock: before any tap the browser refuses to play, and the engine says so', b1.blocked && b1.touched === false && p1.el.paused && packets > 0 && p1.el.t === p0.el.t, `page touched ${b1.touched}; voice.blocked ${b1.blocked}; element paused ${p1.el.paused}, its clock stayed at ${p1.el.t} s while ${packets} packets arrived in 2 s; who is speaking is shown all the same: ${p1.speaking}`);
      await l.click('#unlock'); await sleep(300); const f = await flow([l], 2000), r = f.rows[0], after = f.after[0];
      check('unlock: one real click on a button that calls unlock() starts playback', !after.blocked && !r.el.paused && r.el.t > p1.el.t + 1.5 && heard(r), `voice.blocked ${after.blocked}, element paused ${r.el.paused}, element clock ${p1.el.t} -> ${r.el.t.toFixed(1)} s, audioLevel ${r.audioLevel.toFixed(4)}, level ${r.level.toFixed(2)}; elements ready for later arrivals: ${after.audios}`);
    }
    // Somebody new arrives long after the click: must play without another one
    const n = await seat(ctx, 'n', 'unlock'); if (kind === 'webkit') { await mic(s, false); await mic(n); await mic(n, false); }
    await peers(s, ['l', 'n']); await peers(n, ['s', 'l']); await l.evaluate(() => T.voice.setPeers(['s', 'n'])); await allConnected([s, l, n]); await mic(n); await sleep(300); const f = await flow([l], 2000), rn = f.row('l', 'n');
    check('unlock: a person who joins later plays without another tap', !f.after[0].blocked && !!rn && !rn.el.paused && heard(rn), `blocked ${f.after[0].blocked}, element paused ${rn?.el.paused}, packets ${rn?.packets}, level ${rn?.level.toFixed(2)}`);
  } finally { await browser.close(); }
}

// ---------------------------------------------------------------- the short run (WebKit, Firefox): the same page, what these builds allow
async function lite(kind) {
  const real = kind === 'chrome-lite' ? 'chrome' : kind, start = () => real === 'chrome' ? launchChrome() : launchOther(real); let browser;
  try { browser = await start(); } catch (e) { return skip('launch', `not started: ${e.message.split('\n')[0]}`); }
  kind = real; console.log(`# ${prefix.trim()} ${browser.version()} (${kind === 'webkit' ? 'Playwright build, mock microphone; only ONE page may capture at a time, so one speaker at a time' : 'fake microphone'})`);
  try {
    const ctx = await context(browser, kind), a = await seat(ctx, 'a', 'lite'), b = await seat(ctx, 'b', 'lite');
    const probe = await a.evaluate(async () => { const r = await Promise.race([T.voice.mic(true), new Promise(r => setTimeout(() => r('timeout'), 8000))]), label = T.voice.debug.track?.label; await T.voice.mic(false); return { r, state: T.voice.micState, label, last: T.voice.debug.last }; });
    const hasMic = probe.r === true; if (!hasMic) skip('microphone', `no microphone in this build (${probe.r}; ${probe.last}): listening and signalling only`); else console.log(`INFO  ${prefix}microphone: "${probe.label}"`);
    // WebKit gives real addresses only to a page that has captured once (otherwise mDNS names, which this build cannot resolve): b captures and releases too
    if (kind === 'webkit' && hasMic) { await mic(b); await mic(b, false); }
    const t0 = Date.now(); await mesh([a, b]); const ok = await allConnected([a, b], 20000), ms = Date.now() - t0; let s = await Promise.all([snap(a), snap(b)]);
    check('pair: 2 peers connect, one audio line, nobody capturing', !!ok && s[0].mic === 'off' && s[1].mic === 'off' && s[0].peers.b.mlines === 1, `${ok ? ms + ' ms' : `not connected: ${s[0].peers.b.conn}/${s[0].peers.b.ice}, ${s[0].debug.last}`}; microphone tracks ${[...new Set([...s[0].tracks, ...s[1].tracks])].join(',') || 'none'}`);
    if (!ok) return;
    const offers = s[0].debug.offers + s[1].debug.offers;
    if (hasMic) {
      await mic(a); let f = await flow([a, b], 3000), r = f.row('b', 'a'), o = f.row('a', 'b');
      check('pair: b hears a; b sends nothing', heard(r) && r.sentPackets === 0 && o.packets === 0, `${r.packets} packets, ${r.bytes} bytes, audioLevel ${r.audioLevel.toFixed(4)}, engine level ${r.level.toFixed(2)}, speaking ${r.speaking}, a's own indicator ${f.watched[0].own.speaking}; b sent ${r.sentPackets}`);
      check('pair: Opus tuned', /usedtx=1/.test(o.outCodec || '') || kind === 'firefox', `${o.outCodec || '(no fmtp line reported)'}; maxBitrate ${o.maxBitrate}; ${f1(o.sentPackets / o.secs)} packets/s, ${f1(o.sentBytes * 8 / o.secs / 1000)} kbit/s while the fake device plays`);
      await mic(a, false); await mic(b); f = await flow([a, b], 3000); r = f.row('a', 'b'); s = f.after;
      check('pair: roles swapped without a new offer: a released its microphone and hears b', heard(r) && r.sentPackets === 0 && s[0].tracks.every(t => t === 'ended') && s[0].debug.offers + s[1].debug.offers === offers, `${r.packets} packets, level ${r.level.toFixed(2)}; a sent ${r.sentPackets}; a's tracks ${[...new Set(s[0].tracks)].join(',')}; offers ${offers} -> ${s[0].debug.offers + s[1].debug.offers}`);
      await mic(a); await sleep(800); f = await flow([a, b], 2500); s = f.after;
      if (kind === 'webkit') check('pair: both microphones on: the page that lost the device says held', [s[0].mic, s[1].mic].sort().join() === 'held,on', `micState a ${s[0].mic}, b ${s[1].mic} (WebKit lets one page capture at a time; in the field the same happens with another tab or a phone call)`);
      else check('pair: both microphones on, both directions', heard(f.row('a', 'b')) && heard(f.row('b', 'a')), f.rows.map(r => `${r.from}->${r.to} ${r.packets} packets, level ${r.level.toFixed(2)}`).join(', '));
      await a.evaluate(() => T.voice.mute('b', true)); await sleep(100); s = await snap(a); const muted = s.peers.b.el.muted; await a.evaluate(() => { T.voice.mute('b', false); T.voice.deafen(true); }); s = await snap(a);
      check('mute and deafen', muted && s.peers.b.el.muted && s.deaf, `mute -> element muted ${muted}; deafen -> ${s.peers.b.el.muted}; per-person volume available: ${s.canVolume}`); await a.evaluate(() => T.voice.deafen(false));
    }
    await peers(a, []); await sleep(500); s = await Promise.all([snap(a), snap(b)]);
    check('leave: cleaned up on both sides', s[0].debug.pcs === 0 && s[1].debug.pcs === 0 && s[1].peers.a.state === 'new', `connections ${s[0].debug.pcs}/${s[1].debug.pcs}, b sees a as ${s[1].peers.a.state}`);
    await a.evaluate(() => T.stop()); await b.evaluate(() => T.stop()); s = await Promise.all([snap(a), snap(b)]);
    check('close: elements gone, microphones released', s.every(x => x.audios === 0 && x.tracks.every(t => t === 'ended') && x.threw === 0 && !x.errors.length), `audio elements ${s[0].audios}/${s[1].audios}; tracks ${[...new Set([...s[0].tracks, ...s[1].tracks])].join(',') || 'none'}; page errors ${s[0].errors.length + s[1].errors.length}`);
    await a.close(); await b.close();
    if (want('start') || want('glare')) await startAndGlare(ctx, 8, kind);
    if (hasMic && want('unlock')) await unlock(await start(), kind);
  } finally { await browser.close().catch(() => { }); }
}

// ---------------------------------------------------------------- run
let server = null;
const up = () => fetch(URL).then(r => r.ok, () => false);
if (await up()) console.log(`# using the server already on port ${PORT}`);
else { server = spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs'), String(PORT)], { stdio: 'ignore' }); if (!await until(up, 5000)) { console.log(`FAIL  no server on port ${PORT}`); server.kill(); process.exit(1); } }
try {
  for (const kind of WHICH) {
    prefix = `${kind}  `; loud = kind === 'chrome' || kind === 'chrome-lite'; const n0 = noise.length;
    try { if (kind === 'chrome') await full(); else if (['webkit', 'firefox', 'chrome-lite'].includes(kind)) await lite(kind); else { skip('browser', 'unknown: use chrome, webkit or firefox'); continue; } }
    catch (e) { check('run', false, `the checker itself stopped: ${e.message.split('\n')[0]}`); }
    if (results.some(r => r.name.startsWith(prefix) && r.status !== 'SKIP')) check('no console output and no page errors from any page', noise.length === n0, noise.length === n0 ? '0 lines' : noise.slice(n0, n0 + 5).join(' | '));
  }
} finally { if (server) process.kill(server.pid); }
const count = s => results.filter(r => r.status === s).length;
console.log(`\n${count('PASS')} passed, ${count('FAIL')} failed, ${count('SKIP')} skipped`);
process.exit(count('FAIL') ? 1 : 0);
