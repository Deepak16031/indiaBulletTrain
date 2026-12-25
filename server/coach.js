// A coach: one Durable Object per train and coach ("<departure>/<c7 or p + hash>"). It is only the HOST of the game engine
// (server/engine.js): it turns sockets into engine events, delivers what the engine answers, wakes it when it asks, and keeps its state.
// It knows no rule of the game. See server/PROTOCOL.md for what a browser has to say to it.
//
// The object sleeps whenever nothing happens for about ten seconds (WebSocket Hibernation) and forgets its memory each time.
// So the state lives in two copies:
//  - HOT: with the sockets themselves (their "attachments", 16 KB each). Written after every event that changed something,
//    costs no storage row, and is still there when the object wakes. Gone only if the sockets are lost (a crash, a forced update).
//  - COLD: one row in the object's SQLite storage. Written at most every SAVE seconds while things change, when the last socket
//    leaves, and before a long sleep (no wake-up for two minutes). After a crash a coach goes on from here, so at most the last SAVE seconds are lost.
// One alarm at a time: the moment the engine asks for (`due`), or the end of the coach. An alarm costs a storage row and a
// request, so it is set only when that moment has changed, and a tick that is already due is done at once instead.
import { DurableObject } from 'cloudflare:workers';
import * as E from './engine.js';
import * as L from './logic.js';
import { bump } from './stats.js';
import { track, placeAt, again } from '../src/party/coaches.js';
import { LO, HI } from '../src/party/ticketless-shared.js';

const HOST_ONLY = new Set(['hello', 'join', 'gone', 'tick']); // what only the host may tell the engine: never taken from a browser
const KEEPALIVE = '{"t":"ka"}';                               // answered by Cloudflare itself: no wake-up, not billed
const CHUNK = 15000, AREA = { lo: LO, hi: HI }, enc = new TextEncoder(), dec = new TextDecoder();
const COLD = 'CREATE TABLE IF NOT EXISTS cold (id INTEGER PRIMARY KEY CHECK (id = 1), rev INTEGER NOT NULL, at INTEGER NOT NULL, h TEXT NOT NULL, pids TEXT NOT NULL, state TEXT NOT NULL)';

export class Coach extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql; this.born = Date.now(); this.woke = false;
    this.socks = new Map(); // socket -> session { ws, t0, pid, addr, at, opts, hot, b: buckets, ... }
    this.byPid = new Map(); // pid -> session: the sockets that have a seat
    this.gone = new Map();  // pid -> `tr` of a socket that closed during a round of Ticketless: a new socket is no way to be somewhere else
    this.reset();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(KEEPALIVE, KEEPALIVE));
    ctx.blockConcurrencyWhile(async () => { this.alarmAt = await ctx.storage.getAlarm(); });
  }
  reset() { this.h = null; this.state = null; this.json = ''; this.hj = ''; this.rev = 0; this.coldRev = -1; this.coldAt = 0; this.coldHj = ''; this.hotRev = -1; this.hotOk = true; this.tabled = false; this.from = null; this.alarmAt = null; this.streak = 0; this.rang = 0; }
  name() { return this.h ? `coach ${this.h.dep}/${this.h.kind === 'pub' ? this.h.coach : 'p'}` : 'coach'; }
  now() { return (Date.now() + (this.h?.opts?.skew || 0)) / 1000; } // seconds, as the engine wants them; skew is 0 outside the tests
  train() { bump(this.name(), 'trainCalls'); return this.env.TRAIN.get(this.env.TRAIN.idFromName(String(this.h.dep))); }
  session(ws, a) { const s = { ws, t0: a.t0 || Date.now(), pid: a.pid || null, seat: a.seat || null, pl: a.pl || null, tr: a.tr || null, addr: a.addr || null, at: a.at || null, opts: a.opts || {}, hot: a.hot || null, b: {}, strikes: 0, struck: 0, busy: false, dead: false, iceAt: 0 }; this.socks.set(ws, s); return s; }
  keep(s) { try { s.ws.serializeAttachment({ t0: s.t0, pid: s.pid, seat: s.seat, pl: s.pl, tr: s.tr, addr: s.addr, at: s.at, opts: s.opts, hot: s.hot }); return true; } catch { return false; } }

  // --- waking up ----------------------------------------------------------------------------------------------------
  // Runs once per life of this object in memory, before the first event is handled: finds the sockets and the state again.
  async wake(ws) {
    if (this.woke) return; this.woke = true;
    const list = this.ctx.getWebSockets(); if (ws && !list.includes(ws)) list.push(ws);
    for (const w of list) { let a = null; try { a = w.deserializeAttachment(); } catch { /* none */ } const s = this.session(w, a || {}); if (s.pid) this.byPid.set(s.pid, s); }
    let cold = null; try { const r = this.sql.exec('SELECT rev, at, h, pids, state FROM cold WHERE id = 1').toArray()[0]; if (r) { cold = r; this.tabled = true; } } catch { /* no table: nothing was ever kept */ }
    let hot = null; const revs = new Map(); // the newest hot copy of which every part is here
    for (const s of this.socks.values()) if (s.hot) { let g = revs.get(s.hot.rev); if (!g) revs.set(s.hot.rev, g = []); g[s.hot.i] = s.hot; }
    for (const [rev, g] of revs) if ((!hot || rev > hot.rev) && g.length === g[0]?.n && !g.includes(undefined)) {
      try { const all = new Uint8Array(g.reduce((n, c) => n + c.b.length, 0)); let o = 0; for (const c of g) { all.set(c.b, o); o += c.b.length; } const text = dec.decode(all), cut = text.indexOf('\n'); hot = { rev, hj: text.slice(0, cut), json: text.slice(cut + 1) }; } catch { /* a broken copy is no copy */ }
    }
    if (!hot && !cold) { bump('coach', 'wakes'); return; } // a coach nobody has boarded yet
    const useHot = hot && (!cold || hot.rev >= cold.rev);
    try {
      this.hj = useHot ? hot.hj : cold.h; this.json = useHot ? hot.json : cold.state; this.h = JSON.parse(this.hj); this.state = JSON.parse(this.json);
    } catch { console.error('coach: a kept state could not be read'); this.reset(); return; }
    this.rev = useHot ? hot.rev : cold.rev; this.hotRev = useHot ? hot.rev : -1; this.from = useHot ? 'hot' : 'cold';
    if (cold) { this.coldRev = cold.rev; this.coldAt = cold.at; this.coldHj = cold.h; }
    bump(this.name(), 'wakes'); bump(this.name(), useHot ? 'fromHot' : 'fromCold');
    if (!useHot) { // back from storage after the sockets were lost, or the hot copy did not fit: make the engine and the sockets agree again
      let pids = []; try { pids = JSON.parse(cold.pids); } catch { /* none */ }
      for (const pid of pids) if (!this.byPid.has(pid)) this.deliver(this.run({ t: 'gone', pid }));         // the engine thinks they are here: they are not
      for (const s of [...this.byPid.values()]) if (!pids.includes(s.pid)) this.close(s, 4010, 'restart'); // they joined after the last save: they join again
    }
    if (this.h.v !== E.V) { // kept by an older engine (a deploy in the middle of a trip): the new one must not read it. The coach starts again.
      for (const s of [...this.socks.values()]) { s.pid = null; s.hot = null; this.keep(s); this.refuse(s, 'version', 4002, { v: E.V }); }
      this.byPid.clear(); this.reset(); await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); return;
    }
    const flags = L.flagsOf(this.env), f = JSON.stringify(this.told(flags));
    if (!flags.party) { for (const s of [...this.socks.values()]) this.refuse(s, 'off', 4005); return; }       // the owner's switch: everybody out
    if (this.h.flags !== f) { this.h.flags = f; this.all(f); }                                                // a switch has moved since they were told
  }
  told(flags) { return { t: 'flags', party: flags.party, voice: flags.voice, publicVoice: flags.publicVoice, v: E.V }; }
  voiceNow() { const f = L.flagsOf(this.env); return this.h.kind === 'pvt' ? f.voice : f.publicVoice; }

  // --- sockets come and go ------------------------------------------------------------------------------------------
  async fetch(req) {
    const url = new URL(req.url), at = L.parseCoach(url.pathname), hooks = L.hooksOn(this.env, url);
    if (!at || !L.tripOf(at.dep)) return new Response('no such coach', { status: 404 });
    await this.wake();
    if ((req.headers.get('upgrade') || '').toLowerCase() !== 'websocket') {
      if (hooks && url.searchParams.has('debug')) return Response.json(this.debug());
      if (hooks && url.searchParams.has('abort')) this.ctx.abort('test: restart');
      return new Response('this address speaks WebSocket', { status: 426 });
    }
    const opts = hooks ? L.testOpts(url.searchParams) : {}, t = Date.now();
    for (const s of [...this.socks.values()]) if (!s.pid && !s.busy && t - s.t0 > (s.opts.hello ?? L.HELLO) * 1000) this.refuse(s, 'hello', 4000); // sockets that never said hello make room
    if (this.socks.size >= at.cap + L.SOCKETS_SPARE) { // sockets that say nothing must not keep people out: the oldest silent one leaves
      let old = null; for (const s of this.socks.values()) if (!s.pid && !s.busy && (!old || s.t0 < old.t0)) old = s;
      if (old) this.refuse(old, 'hello', 4000);
    }
    const pair = new WebSocketPair(), client = pair[0], server = pair[1];
    if (this.socks.size >= at.cap + L.SOCKETS_SPARE) { // said through the socket: a browser cannot read the status of a refused WebSocket
      server.accept(); server.send('{"t":"full"}'); server.close(4003, 'full');
      return new Response(null, { status: 101, webSocket: client });
    }
    this.ctx.acceptWebSocket(server);
    this.keep(this.session(server, { t0: t, addr: req.headers.get('x-line-addr'), at: { dep: at.dep, coach: at.coach }, opts }));
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketClose(ws, code, reason) {
    await this.wake(ws); const s = this.socks.get(ws); if (s) this.drop(s);
    try { ws.close(code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code) ? code : 1000, reason || ''); } catch { /* closed already */ }
    await this.after();
  }
  async webSocketError(ws) { await this.wake(ws); const s = this.socks.get(ws); if (s) this.drop(s); await this.after(); }
  // The socket is no longer part of the coach. If it had a seat, the engine hears `gone`.
  drop(s) {
    if (!this.socks.delete(s.ws)) return; s.dead = true; if (s.hot) this.hotRev = -1;
    if (s.pid && this.byPid.get(s.pid) === s) { this.byPid.delete(s.pid); if (!this.playing()) this.gone.clear(); else if (s.tr) this.gone.set(s.pid, s.tr); if (this.state) this.deliver(this.run({ t: 'gone', pid: s.pid })); }
  }
  close(s, code, reason) { this.drop(s); try { s.ws.close(code, reason); } catch { /* closed already */ } }
  refuse(s, code, close, more) { this.send(s, { t: 'err', code, ...more }); this.close(s, close, code); }
  send(s, m) { try { s.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch { /* the socket has gone: its close event tidies up */ } }
  all(j) { for (const s of this.byPid.values()) this.send(s, j); }
  // A message no honest client sends. Five close the socket; one is forgiven per minute.
  strike(s, code) {
    const t = Date.now(); s.strikes = Math.max(0, s.strikes - Math.floor((t - s.struck) / 60000)) + 1; s.struck = t;
    if (s.strikes >= L.STRIKES) this.refuse(s, 'garbage', 1008); else this.send(s, { t: 'err', code });
  }

  // --- the engine ---------------------------------------------------------------------------------------------------
  run(ev) { let out; try { const now = this.now(); out = E.apply(this.state, ev, now, this.where(now)); } catch (e) { console.error('coach: the engine threw', e?.name); } return Array.isArray(out) ? out : []; }
  // Where everybody probably is, for a round of Ticketless and only while there is one: { pid: { x, z } }. Handed to the engine with each event, never kept in its state.
  where(now) { if (!this.state?.tl) return undefined; const pl = {}; for (const [pid, s] of this.byPid) { const at = placeAt(s.tr, now); if (at) pl[pid] = at; } return pl; }
  playing() { return this.state?.tl?.ph === 'play'; }
  deliver(out, skip) {
    for (const o of out) {
      if (!o || !o.m || o === skip) continue; const j = JSON.stringify(o.m);
      if (o.m.t === 'end' && this.h && !this.h.ended) this.h.ended = this.now();   // the trip is over: the coach is deleted END_LINGER seconds later at the latest,
      if (o.m.t === 'phase' && o.m.phase?.p === 'closed' && this.h) this.h.closed = true; // or as soon as the engine says that the room has closed
      if (o.to === '*') this.all(j);
      else for (const pid of Array.isArray(o.to) ? o.to : [o.to]) { const s = this.byPid.get(pid); if (s) this.send(s, j); }
    }
  }
  async webSocketMessage(ws, raw) {
    await this.wake(ws); const s = this.socks.get(ws); if (!s || s.dead) return;
    try {
      const t = Date.now(); bump(this.name(), 'messages');
      if (typeof raw !== 'string') return this.strike(s, 'bad');
      const size = raw.length > L.KILL_MAX ? Infinity : L.bytes(raw);
      if (size > L.KILL_MAX) return this.refuse(s, 'big', 1009);
      if (!L.take(s.b.all ||= {}, t, L.BUCKET)) { if (!L.take(s.b.over ||= {}, t, L.DROPS)) this.refuse(s, 'flood', 1008); return; } // over the rate: dropped; a socket that keeps at it is closed
      if (size > L.MSG_MAX) return this.strike(s, 'big');
      let m; try { m = JSON.parse(raw); } catch { return this.strike(s, 'bad'); }
      if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.t !== 'string') return this.strike(s, 'bad');
      const floor = m.t === 'mv' || m.t === 'em'; // riders on the floor: the host's own, see relay()
      if (!s.pid) return m.t === 'hello' ? await this.hello(s, m) : floor ? undefined : this.strike(s, 'hello'); // a step taken a moment too early is no offence
      if (HOST_ONLY.has(m.t)) return this.strike(s, 'bad');
      if (!this.h) return this.refuse(s, 'ended', 4004);
      if (floor) return this.relay(s, m, t); // and nothing else: no engine, no write, no alarm
      if ((m.t === 'rtc' || m.t === 'voice') && !this.voiceNow()) return this.send(s, { t: 'err', code: 'voice' }); // the owner's switch counts at once, whatever the engine was told when the coach began
      m.pid = s.pid; // whatever the browser wrote there
      this.deliver(this.run(m)); await this.after();
    } catch (e) { console.error('coach: a message failed', e?.name); }
  }
  // Where a rider is (`mv`) and what they do (`em`), passed to everybody else in the coach under their seat number.
  // The last place (`pl`) stays with the socket (its attachment), so it is there after a sleep and gone when the socket is; so does the estimate of the way there (`tr`).
  relay(s, m, t) {
    if (!s.seat) return;
    let out;
    if (m.t === 'mv') {
      const pl = L.moveOf(m); if (!pl || !L.take(s.b.mv ||= {}, t, L.MOVES)) return;
      s.pl = pl; s.tr = track(s.tr, pl, this.now(), this.playing() ? AREA : null); this.keep(s); out = { t: 'mv', seat: s.seat, ...pl };
    } else {
      const k = L.gestureOf(m); if (!k || !L.take(s.b.em ||= {}, t, L.EMOTES)) return;
      out = { t: 'em', seat: s.seat, k };
    }
    const j = JSON.stringify(out); for (const o of this.byPid.values()) if (o !== s) this.send(o, j);
  }
  // For somebody who has just come aboard: where the others are, as far as they have moved
  places(s) { const list = []; for (const o of this.byPid.values()) if (o !== s && o.pl) list.push({ seat: o.seat, ...o.pl }); this.send(s, { t: 'at', list }); }
  async hello(s, m) {
    if (s.busy) return this.strike(s, 'bad');
    const flags = L.flagsOf(this.env);
    if (!flags.party) return this.refuse(s, 'off', 4005);
    if (m.v !== E.V) return this.refuse(s, 'version', 4002, { v: E.V });
    if (typeof m.key !== 'string' || !L.KEY.test(m.key)) return this.refuse(s, 'key', 4006);
    s.busy = true;
    const at = L.parseCoach(`/api/coach/${s.at.dep}/${s.at.coach}`), pid = await L.pidOf(m.key), mark = await L.markOf(at); // the pid is worked out here, never taken from the browser
    const found = () => { // the first rider makes the coach
      const voice = at.kind === 'pvt' ? flags.voice : flags.publicVoice;
      this.h = { v: E.V, dep: at.dep, coach: at.coach, kind: at.kind, cap: at.cap, mark, voice, opts: s.opts, ended: null, closed: false, seen: [], said: null, flags: JSON.stringify(this.told(flags)) };
      this.state = E.create({ seed: crypto.getRandomValues(new Uint32Array(1))[0], dep: at.dep, kind: at.kind, cap: at.cap, voice });
    };
    if (!this.h) found();
    if (!this.byPid.has(pid)) { // somebody new to this coach's sockets: the dispatcher is asked (the train's cap, a burst from one address)
      const c = this.count(), back = this.h.seen.includes(pid); let r = { ok: true }; // back: rode in this coach earlier in the trip, the train's cap is not for them
      try { r = await this.train().board({ dep: at.dep, id: mark, humans: c.humans, seats: c.seats, back, addr: s.addr, cap: this.h.opts.cap, boards: this.h.opts.boards }); }
      catch (e) { console.error('coach: no answer from the dispatcher', e?.name); } // then the coach's own seats are the only limit
      if (s.dead) return; if (!this.h) found();
      if (!r.ok) { s.busy = false; return this.refuse(s, 'busy', 4009, { why: r.why }); }
      this.h.said = { humans: c.humans + 1, seats: Math.max(c.seats, c.humans + 1) };
    }
    s.busy = false; if (s.dead) return;
    // From here to the end nothing waits, so the coach changes in one step.
    const old = this.byPid.get(pid); s.pid = pid; s.addr = L.shortMark(s.addr); this.byPid.set(pid, s);
    this.send(s, this.told(flags));
    let moved = false, why = null, seat = null;
    for (const o of this.run({ t: 'join', pid, name: m.name, v: m.v })) {
      if (o && o.to === pid && o.m?.t === 'moved') { moved = true; if (old) this.send(old, o.m); continue; } // `moved` is for the socket that was here first
      if (o && o.to === pid && (o.m?.t === 'full' || o.m?.t === 'err')) why = o.m.t === 'full' ? 'full' : o.m.code;
      this.deliver([o]);
    }
    try { seat = E.view(this.state, pid, this.now())?.you?.seat || null; } catch { /* the engine's own business */ } // did the engine seat them
    if (old) { s.pl = old.pl; s.tr = again(old.tr, this.now()); if (!moved) this.send(old, { t: 'moved' }); old.pid = null; this.keep(old); this.close(old, 4001, 'moved'); }
    else if (this.playing()) s.tr = again(this.gone.get(pid) || null, this.now());
    this.gone.delete(pid); if (seat) { s.seat = seat; this.keep(s); this.places(s); if (!this.h.seen.includes(pid)) { this.h.seen.push(pid); if (this.h.seen.length > 64) this.h.seen.shift(); } } // the seat is remembered with the socket
    else { this.byPid.delete(pid); s.pid = null; if (why === 'full') this.close(s, 4003, 'full'); else if (why === 'closed' || why === 'ended') this.close(s, 4004, 'ended'); else this.close(s, 4008, 'refused'); }
    await this.after();
  }
  // For GET /api/ice: does this rider hold a seat here right now (and has not just asked)
  async seated(pid) {
    await this.wake(); const s = this.byPid.get(pid), t = Date.now(); if (!s || !this.h) return { ok: false, why: 'seat' };
    if (t - s.iceAt < L.ICE_EVERY * 1000) return { ok: false, why: 'soon' };
    s.iceAt = t; return { ok: true, kind: this.h.kind };
  }

  // --- after every event: tell the dispatcher, keep the state, set the alarm ----------------------------------------------
  marks() { const l = []; for (const s of this.byPid.values()) if (s.addr) l.push(s.addr); return l.sort(); } // whose seats these are, as four letters that only this train can compare
  count() { let c; try { c = E.count(this.state); } catch { /* the engine's own business */ } const humans = c?.humans | 0; return { humans, seats: humans }; } // seats in use = people connected: the engine gives the seat of somebody who left to a simulated passenger
  due() { let d; try { d = E.due(this.state); } catch { /* the engine's own business */ } return typeof d === 'number' && d === d ? d : Infinity; }
  async after(alarm) {
    if (!this.h) return;
    if (this.h.closed) return this.finish();
    if (!this.socks.size && !this.h.seen.length) return this.reset(); // nobody ever got a seat (refused at the door): nothing to keep
    for (let i = 0; i < 4 && this.byPid.size && this.due() <= this.now(); i++) this.deliver(this.run({ t: 'tick' })); // due already: no alarm needed for it
    const json = JSON.stringify(this.state); if (json !== this.json) { this.json = json; this.rev++; }
    const c = this.count(), said = this.h.said; // the head count goes to the dispatcher when it has changed
    if (!said || said.humans !== c.humans || said.seats !== c.seats) {
      this.h.said = c; const train = this.train(), msg = { dep: this.h.dep, id: this.h.mark, humans: c.humans, seats: c.seats, marks: this.marks() };
      this.ctx.waitUntil((async () => { try { await train.report(msg); } catch (e) { console.error('coach: no answer from the dispatcher', e?.name); } })());
    }
    const hj = JSON.stringify(this.h), t = Date.now(), save = (this.h.opts.save ?? L.SAVE) * 1000;
    if (this.hotRev !== this.rev || hj !== this.hj) this.hot(hj);
    const dirty = this.rev !== this.coldRev || hj !== this.coldHj, far = !(this.due() - this.now() < L.FAR);
    if (dirty && (!this.socks.size || t - this.coldAt >= save || (alarm && far) || (!this.hotOk && t - this.coldAt >= Math.min(save, 5000)))) this.cold(hj, t);
    this.plan();
  }
  // The hot copy: the state in pieces of 15 KB, one piece per socket. Free, and still there after a sleep.
  hot(hj) {
    const all = enc.encode(hj + '\n' + this.json), n = Math.ceil(all.length / CHUNK), socks = [...this.socks.values()]; let ok = n <= socks.length;
    socks.forEach((s, i) => {
      const had = s.hot; s.hot = ok && i < n ? { rev: this.rev, i, n, b: all.slice(i * CHUNK, (i + 1) * CHUNK) } : null;
      if ((s.hot || had) && !this.keep(s)) { ok = false; s.hot = null; this.keep(s); }
    });
    this.hotOk = ok; this.hotRev = this.rev; this.hj = hj; bump(this.name(), 'hotWrites');
  }
  // The cold copy: one row
  cold(hj, t) {
    if (!this.tabled) { this.sql.exec(COLD); this.tabled = true; }
    const c = this.sql.exec('INSERT INTO cold (id, rev, at, h, pids, state) VALUES (1, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET rev = excluded.rev, at = excluded.at, h = excluded.h, pids = excluded.pids, state = excluded.state',
      this.rev, t, hj, JSON.stringify([...this.byPid.keys()]), this.json);
    c.toArray(); bump(this.name(), 'coldWrites'); bump(this.name(), 'rows', c.rowsWritten);
    this.coldRev = this.rev; this.coldAt = t; this.coldHj = hj;
  }
  // When this coach is deleted, in its own clock: a while after the engine's `end`, and in any case once the Worker lets nobody in any more.
  end() { const trip = L.tripOf(this.h.dep), last = Math.min(this.h.dep + L.HARD_STOP, trip ? trip.arr + L.CLOSE_AFTER + 60 : Infinity); return this.h.ended ? Math.min(last, this.h.ended + (this.h.opts.linger ?? L.END_LINGER)) : last; }
  plan() {
    let want = this.end(); if (this.byPid.size) want = Math.min(want, this.due());
    const t = Date.now(), exact = Math.ceil(want * 1000 - (this.h.opts.skew || 0)), real = Math.max(exact, t + (this.streak > 20 ? 5000 : 200)); // an engine that asks for a tick again and again without end is slowed down
    if (this.alarmAt !== null && this.alarmAt > t && this.alarmAt >= exact - 50 && this.alarmAt <= real + 50) return; // the alarm that is set will do
    this.ctx.storage.setAlarm(real); this.alarmAt = real; bump(this.name(), 'alarmsSet'); bump(this.name(), 'rows');
  }
  async alarm() {
    const t = Date.now(); this.streak = t - this.rang < 1000 ? this.streak + 1 : 0; this.rang = t; this.alarmAt = null;
    await this.wake(); bump(this.name(), 'alarms'); if (!this.h) return;
    if (this.now() >= this.end()) return this.finish();
    if (this.byPid.size && this.due() <= this.now() + .05) this.deliver(this.run({ t: 'tick' }));
    await this.after(true);
  }
  // The trip is over: everybody is sent off, the dispatcher hears that the coach is empty, nothing is kept.
  async finish() {
    for (const s of [...this.socks.values()]) { this.socks.delete(s.ws); s.dead = true; s.pid = null; s.hot = null; this.keep(s); this.send(s, { t: 'err', code: 'ended' }); try { s.ws.close(4004, 'ended'); } catch { /* closed already */ } }
    this.byPid.clear(); bump(this.name(), 'finished');
    if (this.h.said?.humans || this.h.said?.seats) { const train = this.train(), msg = { dep: this.h.dep, id: this.h.mark, humans: 0, seats: 0 }; this.ctx.waitUntil((async () => { try { await train.report(msg); } catch { /* the train is deleted soon anyway */ } })()); }
    this.reset(); await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll();
  }
  // Only under the test hooks
  debug() {
    let rows = null; try { rows = this.sql.exec('SELECT count(*) AS n FROM cold').one().n; } catch { /* no table */ }
    return { born: this.born, from: this.from, rev: this.rev, coldRev: this.coldRev, coldAt: this.coldAt, hotOk: this.hotOk, sockets: this.socks.size, seated: this.byPid.size, alarm: this.alarmAt, stateBytes: this.json.length, kept: rows, ended: this.h?.ended ?? null, count: this.state ? this.count() : null, due: this.state ? this.due() : null, bytes: this.sql.databaseSize };
  }
}
