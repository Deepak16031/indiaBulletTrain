// Ticketless: what a player sees and presses. The rules and the messages are in ticketless-shared.js.
//   const tl = makeTicketless({ session, coach: () => coach, host, stage, nameOf })
//   tl.banner, tl.pad, tl.tags, tl.play, tl.panel: party.js puts them in place     tl.busy: a round is on and you are in it     tl.tap(seat): true when the tap was for the game     tl.update(dt)
export function makeTicketless({ session, coach, host, stage, nameOf }) {
  return { banner: null, pad: null, tags: null, play: null, panel: null, busy: false, tap() { return false; }, update() { } };
}
