// The party train in the site: this file joins the parts (session, voice, the coach in 3D, the interface) to the world.
// The opening screen loads it after the map and the train (core/soon.js, core/rehearse.js); on a slow line it comes when a rider opens "Ride together".
//   const party = await openParty(ctx, api, { table, code })     // one per page; a second call opens the same one
//   party.update(dt)   party.aboard   party.close()
import { makeSession } from './session.js';
import { makeTalk } from './talk.js';
import { makeParty } from './party.js';
import { makeCalls } from './calls.js';
import { makeStatue } from './statue.js';
import { nameOf, BOTS, find } from './content.js';
import { showCode } from './id.js';
import { makeTrainPlan } from './trainplan.js';
import { makeTicketless } from './ticketless.js';
import { makeChainPulling, bothGames } from './chain.js';
import { NAMES } from '../ui/names.js';
import { graphicsPanel } from '../ui/panels.js';
let one = null;
// the way to copy that needs no permission
const copyOld = t => { const e = document.createElement('textarea'), was = document.activeElement; e.value = t; e.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px'; e.setAttribute('readonly', ''); document.body.append(e); e.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { } e.remove(); was?.focus?.({ preventScroll: true }); return ok; };
// one coach per page: the opening screen makes it ahead (core/rehearse.js), and whoever boards gets the same one
export const coachFor = ctx => ctx.partyCoach ||= import('./lounge.js').then(m => m.createCoach(ctx)).catch(e => { ctx.partyCoach = null; throw e; });
export const hue = seat => (seat * 47 + 200) % 360;
export function openParty(ctx, api, opts = {}) { if (!one) one = build(ctx, api, opts); const p = one; return p.then(q => { q.open(opts.code); return q; }, e => { if (one === p) one = null; throw e; }); }
async function build(ctx, api, { table }) {
  const D = ctx.director, ui = document.getElementById('ui'), session = makeSession({ table }), st = session.state;
  const talk = makeTalk({ session, onDuck: k => api.duck?.(k), onRecord: k => api.record?.(k) });
  // ---- the coach in 3D: asked for when somebody boards, and everything waits politely until it is there
  let coach = null, asked = null, lost = false /* the coach could not be loaded */, seat = 0, want = 'seat', people = [], mine = null; const places = new Map(); // where the others were last told to be, for a coach that is still loading
  const loadCoach = () => asked ||= coachFor(ctx).then(c => { coach = window.COACH = c; lost = false; c.session = session; /* for the checks in tools/ */ c.on(m => { mine = m; session.send({ t: 'mv', ...m }); }); c.onPerson = s => { if (!games.tap(s)) party.person(s); }; plan.wire(c); if (seat) { c.enter(seat); c.setPeople(people); for (const [s, m] of places) c.place(s, m, true); } return c; }).catch(e => { console.error('coach', e); asked = null; lost = true; return null; });
    const stage = { setPeople(list) { people = list; coach?.setPeople(list); }, speak(s, level) { coach?.speak(s, level); }, drawn: () => !!coach?.root.visible && D.mode === 'window' && D.blend > .95, tag(s, out) { if (coach && D.mode === 'window') return coach.tag(s, out); out.visible = false; return out; }, act(kind, s) { coach?.act(kind, s); }, stick(x, y) { coach?.stick(x, y); }, turn() { coach?.turn(); }, move(k) { if (!seat) return; coach?.act(k, seat); session.send({ t: 'em', k }); } };
  // ---- what the interface may ask of the site
  async function ride() { if (!ctx.train) await ctx.need?.('train'); const T = ctx.train; if (T && !T.live) T.join(); return T; }
  // how many people are on this train now, for the boarding card: asked once a minute at most while the card is open, nothing is sent
  let crowd = null, crowdAt = 0;
  async function count() { if (Date.now() - crowdAt < 60000) return; crowdAt = Date.now(); try { const r = await fetch('/api/trains', { cache: 'no-store' }); if (!r.ok) return; const j = await r.json(), now = Date.now() / 1000, t = j.trains?.find(q => q.open && now < q.arr); crowd = t ? t.aboard : null; } catch { crowd = null; } }
  const address = to => { try { history.replaceState(null, '', to ? `#${to}` : location.pathname + location.search); } catch { } };
  let looks = null; const host = {
    graphics: () => looks ||= graphicsPanel(ctx),
    aboard: () => crowd,
    async view(v) { want = v; if (!seat) return; /* nobody aboard: the rider's own train is left alone */ const T = await ride(); if (!T || !seat) return; if (v === 'cab') return api.mode('cab'); if (v === 'outside') return api.mode('chase'); if (v === 'drone') return api.mode('drone'); await Promise.race([loadCoach(), new Promise(r => setTimeout(r, 5000))]); /* the flight ends in a coach that is there */ if (seat && want === v) api.mode('window'); },
    // still on the way in: the interface of the coach waits for the end of the flight
    arriving: () => !!seat && !(want === 'cab' ? D.mode === 'cab' && D.blend >= 1 : D.mode === 'window' && D.blend >= 1 && (lost || !!coach?.root.visible)),
    // a very slow device: the coach is there and the way has taken long enough, so the view is put inside at once
    cut() { if (D.mode === (want === 'cab' ? 'cab' : 'window') && (want === 'cab' || lost || coach?.root.visible)) D.blend = 1; },
    toast: t => api.toast?.(t), sound: (k, vol) => api.sound?.(k, vol), dance: on => api.dance?.(on), souvenir: () => api.souvenir(), narrow: () => innerWidth < 760,
    // there is always an answer to see: the phone's own share sheet, or a sheet of ours with the link, which stays. Some browsers have navigator.share and then neither show anything nor answer:
    // so ours comes up behind it after a moment, and goes again when the phone's sheet was real and is done with
    async share({ file, ...o }) {
      let shown = false; const ours = auto => { if (!shown) { shown = true; party.link({ ...o, file, auto }); } }; if (!navigator.share) return ours(true); let q = o; try { if (file && navigator.canShare?.({ files: [file] })) q = { ...o, files: [file] }; } catch { }
      const late = setTimeout(ours, 700, false), end = () => { clearTimeout(late); if (shown) party.unlink(o.url); }; try { await navigator.share(q); end(); } catch (e) { if (e?.name === 'AbortError') return end(); clearTimeout(late); ours(true); }
    },
    async copy(t) { if (copyOld(t)) return true; try { return await Promise.race([navigator.clipboard.writeText(t).then(() => true), new Promise(r => setTimeout(r, 1500, false))]); } catch { return false; } },
    train() { const T = ctx.train, n = T?.next?.(); return { kmh: T ? Math.min(249, Math.round(T.v * 3.6)) : 0, next: n ? { id: n.id, name: NAMES[n.id]?.en || n.id, eta: T.live ? T.eta : null, d: n.d } : null, dwell: T?.dwell || 0 }; },
  };
  host.playing = () => !!game?.busy && !st.you?.role || !!games?.playing; host.ticketless = () => !!games?.busy; host.halt = on => ctx.train?.halt?.(on); const calls = makeCalls({ session, host, stage }), whoIs = s => { const p = st.seats.find(q => q.seat === s); return !p ? '' : p.sim ? find(BOTS, p.bot)?.name || 'a passenger' : p.name?.text || nameOf(p.name?.title, p.name?.tag); }, game = makeStatue({ session, host, coach: () => coach, nameOf: whoIs }), plan = makeTrainPlan({ session, host, coach: () => coach, nameOf: whoIs }), tl = makeTicketless({ session, host, stage, coach: () => coach, nameOf: whoIs, choose: from => cp.choose(from) }), cp = makeChainPulling({ session, host, stage, coach: () => coach, nameOf: whoIs, tl }), games = bothGames(tl, cp), party = makeParty({ session, host, stage, talk, mount: ui, calls, game, train: plan, tl: games }); host.plan = plan;
  party.on?.('open', () => { if (!seat) count(); });
  party.on?.('close', () => { if (!seat && location.hash.startsWith('#party')) address(''); });
  // ---- boarding and leaving
  const party_ = () => st.code ? `party=${showCode(st.code)}` : st.mode === 'solo' && st.why === 'asked' ? 'party=in' : 'party';
  function board() { const y = st.you; if (!y) return; if (ui.classList.contains('partying') && location.hash !== `#${party_()}`) address(party_()); if (seat === y.seat) return; seat = y.seat; ui.classList.add('partying'); api.partying?.(true); address(party_()); /* a reload comes back to the same party */ ride().then(() => { if (!seat) return; loadCoach(); coach?.enter(seat); host.view(y.role === 'driver' ? 'cab' : 'seat'); }); }
  function alight() { if (!seat) return; seat = 0; people = []; places.clear(); mine = null; ctx.skew = 0; coach?.leave(); plan.reset(); ui.classList.remove('partying'); api.partying?.(false); }
  session.on('change', () => {
    if (st.mode === 'coach') ctx.skew = session.skew;
    if (st.you && (st.status === 'aboard' || st.status === 'reconnecting' || st.status === 'ended')) board(); else if (st.status === 'idle' || st.status === 'moved' || st.status === 'version' || st.status === 'off') { alight(); if (st.status !== 'idle') address(party_()); /* Reload and Ride here lead back to the same party */ }
    if (seat) stage.setPeople(st.seats.map(p => ({ seat: p.seat, name: p.sim ? `bot ${p.bot || p.seat}` : p.name?.text || p.name?.tag || p.name?.title || String(p.seat), role: p.role || null, sim: !!p.sim })));
  });
  // ---- walking about: what the others do, and once more where you are when the line comes back
  const put = (m, at) => { if (m.seat === seat) return; places.set(m.seat, m); coach?.place(m.seat, m, at); }; session.on('mv', m => put(m)); session.on('at', m => { for (const q of m.list || []) put(q, true); }); session.on('em', m => coach?.act(m.k, m.seat)); session.on('welcome', () => { places.clear(); if (mine) session.send({ t: 'mv', ...mine }); });
  session.on('fx', m => { if (m.kind === 'horn') { api.sound?.('horn'); if (ctx.train) ctx.train.flash = 1; } else if (m.kind === 'chime' || m.kind === 'chart') api.sound?.('chime'); else if (m.kind === 'flag') stage.act('wave', m.seat); });
  session.on('stamp', () => { api.sound?.('stamp'); if (seat) stage.act('stamp', seat); });
  let acc = 0, sign = 1;
  return { session, talk, get aboard() { return !!seat; }, open: code => party.open(code), back: () => party.back(), note: t => party.note(t), close() { party.close(); },
    update(dt) { party.update?.(dt); plan.update(); calls.update?.(dt); if (coach) coach.covered = !!(calls.busy || game.busy || games.card); games.update(dt); coach?.update?.(dt); game.update(dt); if (!seat) return; acc += dt; sign += dt; if (sign > 1 && coach) { sign = 0; const T = ctx.train, n = T?.next?.(), e = n && T.live ? T.eta : null; coach.sign({ line: T?.dwell > 0 && n ? NAMES[n.id]?.en || 'Line 508' : n ? `Next: ${NAMES[n.id]?.en || n.id}` : 'Line 508', small: `${Math.min(249, Math.round((T?.v || 0) * 3.6)) /* catching up after somebody has pulled the chain is nobody's business */} km/h`, at: T ? T.s / ctx.line.length : 0, e }); } if (acc > .1 && talk.listening) { acc = 0; for (const [s, p] of talk.peers) stage.speak(s, p.speaking ? Math.max(.25, p.level) : 0); stage.speak(seat, talk.speaking ? Math.max(.25, talk.level) : 0); } } };
}
