// A group on one voice call: whatever a human passenger saw, all of them know,
// believe and use, and they search and point together. An upper bound for talk.
import { makeRng } from '../../lib/rng.mjs';
import { paramsOf } from '../../lib/rules.mjs';
import { bots, group } from './bots.mjs';

/** What somebody honest would tell about the moment of the stop: no more than is on their screen. */
const report = ({ me, myPlace, mates, sawDeliver, guarded, watchedInVain, known, saw }) => ({ from: me, coach: myPlace, mates, sawDeliver, guarded: guarded || watchedInVain, known, saw });

/** Plays games in which the passengers share everything. Returns {stops, away, right, fingers}. */
export function playShared({ rules, variant, players, games }) {
  const out = { stops: 0, away: 0, fingers: 0, right: 0 };
  for (let seed = 1; seed <= games; seed++) {
    const seats = Array.from({ length: players }, (_, i) => ({ id: `p${i + 1}`, name: `Guest${i + 1}` }));
    const memory = Object.fromEntries(seats.map((s) => [s.id, {}]));
    const rngs = Object.fromEntries(seats.map((s) => [s.id, makeRng(`${seed}:bot:${s.id}`)]));
    let state = rules.setup({ players: seats, seed, params: paramsOf(rules, variant) });
    for (let n = 0; !rules.over(state); n++) {
      const views = seats.map(({ id }) => [id, rules.view(state, id)]);
      const team = views.filter(([id, v]) => id !== state.puller && v.facts.places);
      const reports = team.map(([, v]) => report(v.facts));
      const moves = Object.fromEntries(views.map(([id, view]) => {
        const rank = team.findIndex(([other]) => other === id);
        if (rank === -1) return [id, bots['clue+careful'](view, memory[id], rngs[id])];
        return [id, group({ ...view, facts: { ...view.facts, shared: reports, rank } }, rngs[id])];
      }));
      const { phase } = state;
      state = rules.step(state, moves, makeRng(`${seed}:step:${n}`)).state;
      if (phase !== 'vote') continue;
      const votes = state.summary.votes.filter((v) => v.from !== state.puller);
      out.stops += 1;
      out.away += state.summary.end === 'away';
      out.fingers += votes.length;
      out.right += votes.filter((v) => v.to === state.puller).length;
    }
  }
  return out;
}
