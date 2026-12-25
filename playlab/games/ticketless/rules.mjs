// Ticketless: one TT hunts the riders without a ticket ("W.T.") through a train.
// Hiccups give them away, stamps save them, friends can pass them a ticket.
//
//   content.mjs  words          state.mjs    questions about the state
//   round.mjs    the rules      screens.mjs  what each player sees
//   bots.mjs     policies       measure.mjs  tags, metrics, intents
//   variants.mjs all parameters cryptic.mjs  screens that explain nothing
import { humansOf } from './state.mjs';

export { setup, step } from './round.mjs';
export { view } from './screens.mjs';
export { bots } from './bots.mjs';
export { tags, metrics, intents } from './measure.mjs';
export { secrets } from './state.mjs';
export { hear, spectate } from './screens.mjs';

export const name = 'ticketless';
export { tick, variants } from './variants.mjs';
export const players = { min: 1, max: 8 };

export const over = (state) => state.phase === 'over';

export function result(state) {
  const points = Object.fromEntries(humansOf(state).map((p) => [p.name, p.total]));
  const best = Math.max(...Object.values(points));
  return { points, winners: Object.keys(points).filter((n) => points[n] === best) };
}
