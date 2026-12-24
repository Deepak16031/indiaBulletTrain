// The Worker in front of the party train. Static files never come here (Cloudflare serves them itself, free of charge);
// only addresses under /api/ do, and addresses that match no file, which get the same 404 as before.
//   GET /api/health                     is the server there
//   GET /api/flags                      the owner's switches: { party, voice, publicVoice, v, now }
//   GET /api/trains                     the trains that can be boarded and how many people are aboard
//   GET /api/seat?train=<dep>           the public coach a newcomer should take
//   GET /api/ice?train=<dep>&coach=<c>  STUN servers; TURN credentials too for a rider with a seat, when the owner has set the keys
//   WebSocket /api/coach/<dep>/<coach>  a coach (server/coach.js); see server/PROTOCOL.md
import { Coach } from './coach.js';
import { Train } from './train.js';
import * as E from './engine.js';
import * as L from './logic.js';
import { STATS } from './stats.js';
export { Coach, Train };

const json = (o, status = 200, cache = 'no-store') => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache } });
const no = (status, error) => json({ error }, status);
const train = (env, dep) => env.TRAIN.get(env.TRAIN.idFromName(String(dep)));
const addrs = new Map(); // address mark -> bucket, in this isolate's memory only
let listed = null;       // the last answer of /api/trains, for a few seconds

// The train of a request, with the reason when it cannot be boarded
function tripFor(dep, now) {
  const trip = L.tripOf(dep); if (!trip) return { status: 404, error: 'no train leaves then' };
  const w = L.windowOf(trip, now); return w === 'open' ? { trip } : w === 'early' ? { status: 425, error: 'early' } : { status: 410, error: 'gone' };
}
// Light, per address: a burst from one address is slowed down. Counted under a mark, in memory, never written anywhere.
async function crowded(req, env, url, dep) {
  const hooks = L.hooksOn(env, url), ip = (hooks && L.testOpts(url.searchParams).addr) || req.headers.get('cf-connecting-ip') || 'none', mark = await L.addrMark(ip, dep);
  if (addrs.size > 20000) addrs.clear(); let b = addrs.get(mark); if (!b) addrs.set(mark, b = {});
  return { mark, over: !L.take(b, Date.now(), L.ADDR_UPGRADES) };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    if (!p.startsWith('/api/')) return env.ASSETS.fetch(req); // no file has this name: the answer static hosting has always given
    if (req.method !== 'GET') return no(405, 'GET only');
    const hooks = L.hooksOn(env, url), flags = L.flagsOf(env), skew = hooks ? L.testOpts(url.searchParams).skew || 0 : 0, now = (Date.now() + skew) / 1000;

    if (p === '/api/health') return json({ ok: true, v: E.V, now: Date.now() / 1000 });
    if (p === '/api/flags') return json({ party: flags.party, voice: flags.voice, publicVoice: flags.publicVoice, v: E.V, now });

    if (p === '/api/trains') {
      const t = Date.now(); if (listed && t - listed.at < 15000 && !skew) return json(listed.body, 200, 'public, max-age=15');
      const trips = L.nextTrips(now, 3), body = { now, v: E.V, trains: [] };
      for (const trip of trips) {
        const open = flags.party && L.windowOf(trip, now) === 'open'; let aboard = 0, coaches = 0;
        if (open) try { ({ aboard, coaches } = await train(env, trip.dep).aboard()); } catch { /* the count is a nicety */ }
        body.trains.push({ dep: trip.dep, arr: trip.arr, dir: trip.dir, from: trip.from, to: trip.to, open, aboard, coaches });
      }
      if (!skew) listed = { at: t, body };
      return json(body, 200, 'public, max-age=15');
    }

    if (p === '/api/seat') {
      if (!flags.party) return no(503, 'off');
      const dep = Number(url.searchParams.get('train')), f = tripFor(dep, now); if (!f.trip) return no(f.status, f.error);
      if ((await crowded(req, env, url, dep)).over) return no(429, 'slow down');
      const r = await train(env, dep).seat({ cap: hooks ? L.testOpts(url.searchParams).cap : undefined });
      return json(r.full ? { full: true } : { train: dep, coach: r.coach });
    }

    if (p === '/api/ice') {
      const at = L.parseCoach(`/api/coach/${url.searchParams.get('train')}/${url.searchParams.get('coach')}`), out = { ice: [], turn: false, relayOnly: false, ttl: 0 };
      const on = at && (at.kind === 'pvt' ? flags.voice : flags.publicVoice); if (!on) return json(out); // no voice here: nothing to connect with
      out.ice = L.STUN; out.relayOnly = at.kind === 'pub'; // strangers never learn each other's address: relays only
      const key = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      if (!flags.turn || !L.KEY.test(key) || !L.tripOf(at.dep)) return json(out);
      let seat; try { seat = await env.COACH.get(env.COACH.idFromName(`${at.dep}/${at.coach}`)).seated(await L.pidOf(key)); } catch { seat = { ok: false }; }
      if (!seat.ok) return json(out); // TURN costs the owner money per GB: only for somebody who sits in this coach
      try {
        const api = (hooks && env.TURN_API) || L.TURN_API;
        const r = await fetch(`${api}${env.TURN_KEY_ID}/credentials/generate-ice-servers`, { method: 'POST', headers: { authorization: `Bearer ${env.TURN_KEY_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: L.ICE_TTL }) });
        const got = r.ok ? await r.json() : null;
        if (got && Array.isArray(got.iceServers)) { out.ice = got.iceServers; out.turn = true; out.ttl = L.ICE_TTL; }
      } catch { /* no relay this time: the page goes on with STUN, or without voice in a public coach */ }
      return json(out);
    }

    const at = L.parseCoach(p);
    if (at) {
      if (hooks && (url.searchParams.has('debug') || url.searchParams.has('abort'))) return env.COACH.get(env.COACH.idFromName(`${at.dep}/${at.coach}`)).fetch(req);
      if ((req.headers.get('upgrade') || '').toLowerCase() !== 'websocket') return no(426, 'this address speaks WebSocket');
      const origin = req.headers.get('origin'); // a page of another site may not use this server
      if (origin) { let host = null; try { host = new URL(origin).host; } catch { /* not an origin */ } if (host !== url.host) return no(403, 'origin'); }
      if (!flags.party) return no(503, 'off');
      const f = tripFor(at.dep, now); if (!f.trip) return no(f.status, f.error);
      const c = await crowded(req, env, url, at.dep); if (c.over) return no(429, 'slow down');
      const fwd = new Request(req); fwd.headers.set('x-line-addr', c.mark); // whatever the browser wrote there
      return env.COACH.get(env.COACH.idFromName(`${at.dep}/${at.coach}`)).fetch(fwd);
    }

    if (hooks && p === '/api/debug/stats') return json(Object.fromEntries(STATS));
    if (hooks && p === '/api/debug/train') return json(await train(env, Number(url.searchParams.get('train'))).debug());
    return no(404, 'not found');
  },
};
