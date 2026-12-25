// Small tools of one step: tell somebody, log for everybody, pay with a reason.
import { all } from './state.mjs';

export const tell = (person, text) => person.news.push(text);
export const tellAll = (state, text) => all(state).forEach((p) => tell(p, text));

export function log(turn, kind, who, text, more = {}) {
  turn.events.push({ kind, who, text, to: [], round: turn.state.round, ...more });
  turn.state.recent.push(text);
}

/** Chillar with its reason, so that the summary can explain every point. */
export function award(person, kind, points, why = null) {
  if (!points) return;
  person.awards[kind] ??= { times: 0, points: 0 };
  person.awards[kind].times += 1;
  person.awards[kind].points += points;
  person.chillar += points;
  if (why) person.why.push({ points, text: why });
}
