// A group on one voice call: whatever a human passenger saw, all of them know,
// believe and use, and they search and point together. An upper bound for talk.
import { makeRng } from '../../lib/rng.mjs';
import { paramsOf } from '../../lib/rules.mjs';
import { bots, group } from './bots.mjs';
import { group3, persona3 } from './bots3.mjs';
import { group5, persona5 } from './bots5.mjs';

/** What somebody honest would tell about the moment of the stop: no more than is on their screen. */
const report = ({ me, myPlace, mates, sawDeliver, guarded, watchedInVain, known, saw }) => ({ from: me, coach: myPlace, mates, sawDeliver, guarded: guarded || watchedInVain, known, saw });

/** v3: everybody tells a story, the puller too: the truth where a friend could object, else "it was not my coach". */
const story = ({ me, ours, mates, ate, sure, gave, role, eaters }) => ({ from: me, eaters, sure, gave, ours: ours && (role !== 'puller' || mates.length > 0), mates, ate });

/** Plays games in which the passengers share everything. Returns {stops, away, right, fingers, byRound}. */
export function playShared({ rules, variant, players, games, accuser = 'group', puller = 'clue+careful' }) {
  const out = { stops: 0, away: 0, fingers: 0, right: 0, byRound: {} };
  for (let seed = 1; seed <= games; seed++) {
    const seats = Array.from({ length: players }, (_, i) => ({ id: `p${i + 1}`, name: `Guest${i + 1}` }));
    const memory = Object.fromEntries(seats.map((s) => [s.id, {}]));
    const rngs = Object.fromEntries(seats.map((s) => [s.id, makeRng(`${seed}:bot:${s.id}`)]));
    let state = rules.setup({ players: seats, seed, params: paramsOf(rules, variant) });
    for (let n = 0; !rules.over(state); n++) {
      const views = seats.map(({ id }) => [id, rules.view(state, id)]);
      const three = ['share', 'plates', 'one plate', 'free plates'].includes(state.params.ride);
      const team = views.filter(([id, v]) => id !== state.puller && (three ? v.facts.says : v.facts.places));
      const reports = three ? views.filter(([, v]) => v.facts.says).map(([, v]) => story(v.facts)) : team.map(([, v]) => report(v.facts));
      const moves = Object.fromEntries(views.map(([id, view]) => {
        const rank = team.findIndex(([other]) => other === id);
        if (rank === -1) return [id, bots[puller](view, memory[id], rngs[id])];
        const facts = { ...view.facts, shared: reports, rank };
        if (three) return [id, (facts.v5 ? { persona: persona5, group: group5 } : { persona: persona3, group: group3 })[accuser](facts, rngs[id])];
        return [id, group({ ...view, facts }, rngs[id])];
      }));
      const { phase, round } = state;
      state = rules.step(state, moves, makeRng(`${seed}:step:${n}`)).state;
      if (!['ask', 'vote'].includes(phase) || state.phase !== 'result') continue;
      const votes = state.summary.votes.filter((v) => v.from !== state.puller);
      const away = state.summary.end === 'away';
      out.stops += 1;
      out.away += away;
      const here = (out.byRound[round] ??= { stops: 0, away: 0 });
      here.stops += 1;
      here.away += away;
      out.fingers += votes.length;
      out.right += votes.filter((v) => v.to === state.puller).length;
    }
  }
  return out;
}
