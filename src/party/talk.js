// Voice in a coach: the glue between the session (who is here, who has voice on, the signalling relay) and the
// WebRTC engine (voice.js). Nothing here runs before the rider taps "Turn voice on": no peer connection, no
// microphone prompt, no request for relay addresses.
//
//   const talk = makeTalk({ session, onDuck, onRecord })
//   talk.can          this coach may have voice at all (the server's switches, the kind of coach, not muted by the coach)
//   talk.listening    true after join(): hearing the others
//   talk.state        the microphone: 'off' | 'asking' | 'on' | 'held' (the phone took it for a call) | 'denied' | 'none' | 'error'
//   talk.blocked      the browser refuses to play sound until a tap: show "Tap to hear the coach" and call talk.unlock() from that tap
//   await talk.join() / talk.leave()      call join() from inside the tap
//   await talk.toggle()                   microphone on or off (joins first if needed); call from inside the tap
//   talk.mute(seat, on)                   stop hearing one person; also the rider's vote for the coach to mute them
//   talk.peers        Map seat -> { state, speaking, level, muted, hasMic }     talk.speaking, talk.level (mine)
//   talk.failed       how many people could not be reached      talk.retry()
//   talk.on(fn) -> off()                  something the interface shows has changed
import { makeVoice } from './voice.js';
import { rider } from './id.js';
const STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }];
export function makeTalk({ session: S, onDuck, onRecord } = {}) {
  const L = new Set(), offs = [], st = S.state; let voice = null, me = 0, iceTimer = 0, gen = 0;
  const emit = () => { for (const f of [...L]) try { f(); } catch (e) { console.error('talk', e); } };
  const can = () => !!(st.voice && st.flags.voice && st.mode === 'coach' && (st.kind === 'pvt' || st.flags.publicVoice) && st.you && !st.you.muted);
  const peers = () => { if (!voice) return; voice.setPeers(st.seats.filter(p => !p.sim && p.voice && !p.muted && p.seat !== me).map(p => String(p.seat))); };
  async function relays() { try { const r = await fetch(`${S.api}/ice?train=${S.dep}&coach=${S.room}`, { headers: { Authorization: `Bearer ${rider.key}` }, cache: 'no-store' }); return r.ok ? await r.json() : null; } catch { return null; } }
  async function ice() { // relay addresses, when the owner has set them up; the public STUN servers otherwise
    const mine = gen; clearTimeout(iceTimer); try { const j = await relays(); if (!j || mine !== gen || !voice) return; if (j.ice?.length) voice.setIceServers(j.ice); if (j.turn && j.ttl > 120) iceTimer = setTimeout(ice, j.ttl * 800); } catch { }
  }
  const hush = () => { for (const s of st.you?.mutes || []) voice?.mute(String(s), true); }; // people muted before voice was turned on, or before the page was loaded again
  function stop(tell) { gen++; clearTimeout(iceTimer); if (voice) { try { voice.close(); } catch { } voice = null; onDuck?.(0); if (tell) S.send({ t: 'voice', on: false }); emit(); } }
  const T = {
    get can() { return can(); }, get listening() { return !!voice; }, get state() { return voice ? voice.micState : 'off'; }, get blocked() { return !!voice?.blocked; },
    get speaking() { return !!voice?.speaking; }, get level() { return voice?.level || 0; },
    get peers() { const m = new Map(); if (voice) for (const [id, p] of voice.peers) m.set(+id, p); return m; },
    get failed() { let n = 0; if (voice) for (const p of voice.peers.values()) if (p.state === 'failed') n++; return n; },
    async join() { if (voice || !can()) return !!voice; const mine = ++gen, relay = st.kind !== 'pvt'; let servers = STUN; /* strangers never learn each other's address: relays only, or no voice at all */
      if (relay) { const j = await relays(); if (mine !== gen || !can()) return !!voice; if (!j?.turn || !j.ice?.length) return false; servers = j.ice; }
      me = st.you.seat; voice = makeVoice({ me: String(me), iceServers: servers, relayOnly: relay, send: (to, data) => { S.send({ t: 'rtc', to: +to, data }); }, onChange: emit, onDuck: k => onDuck?.(k), onRecord: k => onRecord?.(k) }); hush(); voice.unlock(); S.send({ t: 'voice', on: true }); peers(); ice(); emit(); return true; },
    leave() { stop(true); },
    unlock() { voice?.unlock(); emit(); },
    async toggle() { if (!voice && !(await T.join())) return false; voice.unlock(); const r = await voice.mic(voice.micState !== 'on' && voice.micState !== 'asking' && voice.micState !== 'held'); emit(); return r; },
    mute(seat, on) { voice?.mute(String(seat), !!on); S.send({ t: 'mute', seat, on: !!on }); const y = st.you; if (y) { y.mutes = (y.mutes || []).filter(s => s !== seat); if (on) y.mutes.push(seat); } emit(); },
    retry() { voice?.retry(); }, on(f) { L.add(f); return () => L.delete(f); },
    dispose() { stop(false); for (const o of offs) o(); L.clear(); },
  };
  offs.push(S.on('rtc', m => { voice?.signal(String(m.from), m.data); }));
  offs.push(S.on('change', () => { if (!voice) return; if (!can() || !/^(aboard|reconnecting)$/.test(st.status) /* moved to another tab, a newer version, the end of the trip: the microphone goes off with the seat */ || st.you.seat !== me) return stop(st.status === 'aboard'); peers(); }));
  offs.push(S.on('welcome', () => { if (voice && can() && st.you.seat === me) { S.send({ t: 'voice', on: true }); /* the room forgot the flag while we were away */ hush(); voice.retry(); peers(); } }));
  return T;
}
