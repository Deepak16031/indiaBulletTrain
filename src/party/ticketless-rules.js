// Ticketless: the rules. engine.js makes them with its own tools (random numbers, pay, send ...), so that this file imports nothing from it. The contract is in ticketless-shared.js.
//   const T = makeRules(tools)
//   T.timers(s, f)   T.fire(c, ref, t)   T.event(c, p, ev)   T.view(s, p) -> the `tl` of a welcome   T.gone(c, p)   T.back(c, p)   T.stop(c)   T.playing(s, pid) -> bool
export function makeRules(tools) {
  return { timers() { }, fire() { }, event() { }, view() { return null; }, gone() { }, back() { }, stop() { }, playing() { return false; } };
}
