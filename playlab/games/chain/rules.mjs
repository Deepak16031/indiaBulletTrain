// Chain pulling: one traveller secretly stops the train for a samosa, the
// others find out who it was by who was where, and by whose hands are oily.
//
//   content.mjs  words          state.mjs    questions about the state
//   round.mjs    the rules      screens.mjs  what each player sees
//   ride3.mjs, screens3.mjs, bots3.mjs: the same for v3
//   ride4.mjs, screens4.mjs: the same for v4, with the bots of v3
//   ride5.mjs, screens5.mjs, bots5.mjs: v5, without hands
//   screens6.mjs: v6, the final rules: the ride of v4, the end and the bots of v5
//   bots.mjs     policies       measure.mjs  tags, metrics, intents
//   variants.mjs numbers and switches
import { humansOf } from './state.mjs';

export { tick, variants } from './variants.mjs';
export { setup, step } from './round.mjs';
export { view, spectate } from './screens.mjs';
export { bots } from './bots.mjs';
export { tags, metrics, intents } from './measure.mjs';

export const name = 'chain';
export const players = { min: 1, max: 8 };

export const over = (state) => state.phase === 'over';

export function result(state) {
  const points = Object.fromEntries(humansOf(state).map((p) => [p.name, p.total]));
  const best = Math.max(...Object.values(points));
  return { points, winners: Object.keys(points).filter((n) => points[n] === best) };
}
