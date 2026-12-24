// The dispatcher: one Durable Object per departure (its name is the departure in seconds). It knows which coaches of the train
// are in use and how full they are, and answers three questions: which public coach should a newcomer take, may one more
// person board, and how many are aboard. It keeps counts only: no names, no keys, no party codes, no addresses.
// (A private coach is listed under a mark made from its name, from which the party cannot be joined; an address is counted
// under a mark that the Worker makes for this train alone; four letters of it are kept with the counts, and all is deleted after the trip.)
import { DurableObject } from 'cloudflare:workers';
import * as L from './logic.js';
import { bump } from './stats.js';

export class Train extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql; this.coaches = new Map(); this.addrs = new Map(); this.picks = []; this.armed = false;
    try { for (const r of this.sql.exec('SELECT id, humans, seats, marks FROM coaches')) this.coaches.set(r.id, { humans: r.humans, seats: r.seats, marks: r.marks }); this.armed = true; } catch { /* nothing kept yet */ }
    bump('train', 'wakes');
  }
  // The first thing worth keeping makes the table and sets the one alarm that deletes it all after the trip.
  #keep(dep, id, c) {
    if (!this.armed) {
      this.sql.exec('CREATE TABLE IF NOT EXISTS coaches (id TEXT PRIMARY KEY, humans INTEGER NOT NULL, seats INTEGER NOT NULL, marks TEXT NOT NULL) WITHOUT ROWID');
      this.ctx.storage.setAlarm((dep + L.HARD_STOP) * 1000); this.armed = true; bump('train', 'rows');
    }
    const was = this.coaches.get(id); if (was && was.humans === c.humans && was.seats === c.seats && was.marks === c.marks) return;
    this.coaches.set(id, c); bump('train', 'rows');
    this.sql.exec('INSERT INTO coaches (id, humans, seats, marks) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET humans = excluded.humans, seats = excluded.seats, marks = excluded.marks', id, c.humans, c.seats, c.marks);
  }
  #aboard() { let n = 0; for (const c of this.coaches.values()) n += c.humans; return n; }
  #from(mark) { let n = 0; for (const c of this.coaches.values()) for (const m of c.marks.split(' ')) if (m === mark) n++; return n; }
  // A coach asks before it seats somebody new. humans, seats: its count before this person.
  // back: this rider has a seat in that coach from earlier in the trip.
  board({ dep, id, humans, seats, back, addr, cap, boards }) {
    bump('train', 'calls');
    if (!back && this.#aboard() >= (cap ?? L.TRAIN_CAP)) return { ok: false, why: 'train' };
    const mark = L.shortMark(addr); if (mark && !back && this.#from(mark) >= L.ADDR_ABOARD) return { ok: false, why: 'addr' }; // one address cannot sit in every coach
    if (addr) { // light: a burst from one address is slowed, a shared address (a phone network, an office) is not shut out
      const t = Date.now(), a = this.addrs.get(addr) || { n: 0, t }; if (t - a.t > L.ADDR_BOARDS[1] * 1000) { a.n = 0; a.t = t; }
      if (a.n >= (boards ?? L.ADDR_BOARDS[0])) return { ok: false, why: 'addr' };
      a.n++; this.addrs.set(addr, a); if (this.addrs.size > 5000) this.addrs.clear();
    }
    const i = this.picks.findIndex(p => 'c' + p.n === id); if (i >= 0) this.picks.splice(i, 1); // the seat that was pointed to is now taken for real
    const was = this.coaches.get(id)?.marks || ''; this.#keep(dep, id, { humans: humans + 1, seats: Math.max(seats, humans + 1), marks: mark ? [...was.split(' ').filter(Boolean), mark].sort().join(' ') : was });
    return { ok: true };
  }
  // A coach says how full it is, whenever that has changed.
  report({ dep, id, humans, seats, marks = [] }) { bump('train', 'calls'); this.#keep(dep, id, { humans, seats, marks: marks.join(' ') }); }
  // The public coach for a newcomer. A seat just pointed to counts as taken for a few seconds, so that a group arriving together is spread right.
  seat({ cap } = {}) {
    bump('train', 'calls'); const t = Date.now(); this.picks = this.picks.filter(p => p.until > t);
    if (this.#aboard() + this.picks.length >= (cap ?? L.TRAIN_CAP)) return { full: true };
    const list = []; for (const [id, c] of this.coaches) if (id[0] === 'c') { const n = +id.slice(1), held = this.picks.filter(p => p.n === n).length; list.push({ n, humans: c.humans + held, seats: c.seats + held }); }
    for (const p of this.picks) if (!this.coaches.has('c' + p.n) && !list.some(c => c.n === p.n)) { const held = this.picks.filter(x => x.n === p.n).length; list.push({ n: p.n, humans: held, seats: held }); }
    const n = L.pickCoach(list); if (!n) return { full: true };
    this.picks.push({ n, until: t + L.PICK_HOLD * 1000 }); return { coach: 'c' + n };
  }
  aboard() { bump('train', 'calls'); let coaches = 0; for (const c of this.coaches.values()) if (c.humans) coaches++; return { aboard: this.#aboard(), coaches }; }
  debug() { return { coaches: Object.fromEntries(this.coaches), picks: this.picks.length, addrs: this.addrs.size, armed: this.armed }; }
  async alarm() { this.coaches.clear(); this.armed = false; await this.ctx.storage.deleteAll(); }
}
