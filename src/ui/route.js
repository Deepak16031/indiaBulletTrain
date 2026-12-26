// Where the visitor is. The address says it, and every step is an entry in the browser's history: Back on a phone, Escape and every cross
// go through back(), so they all mean the same, one step back.
//   start(go)      go(id) shows a place, a panel, the train or the card; it is called for links, Back and Forward
//   set(id, how)   the visitor went somewhere by a tap: 'push' (a step) or 'replace' (the same step, shown differently)
//   step(undo)     a step inside what is open (a page of the boarding card): Back takes it first and calls undo()
//   deep()         such a step is open
//   unstep()       that step was taken back by a button
//   out()          leaves although such a step is open: both steps at once
//   jump(id)       to another place in the same step, for a part that cannot call the interface
// The map has no name in the address; "#line" is the same place.
let go = null, n = 0 /* steps behind this one that belong to the page */, at = 'line', undo = null, quiet = false, next = null /* a step asked for while a step back is still under way: written then on top of the wrong entry, a later step back would leave the site */;
const read = () => { try { return decodeURIComponent(location.hash.slice(1)) || 'line'; } catch { return 'line'; } }, url = id => id === 'line' ? location.pathname + location.search : `#${id}`;
const write = (how, to, inner = !!undo) => { try { history[`${how}State`](inner ? { n, inner } : { n }, '', to); return true; } catch { return false; } }; // some frames refuse a history: then every cross leads to the map
export const on = () => !!go, id = () => read(), deep = () => !!(undo || next);
// the party writes its code into the address by itself (src/party/index.js) and knows nothing of the count: it is put back here
export function stamp() { if (go && history.state?.n !== n) { at = read(); write('replace', location.href); } }
// The step lay on top of the same place. If the address has changed since (from the shared coach to a party of one's own), the entry below still has the old one
const same = (h = at) => () => { at = h; write('replace', url(h)); };
export function start(f) { go = f; at = read(); n = history.state?.n || 0; stamp(); addEventListener('popstate', moved); addEventListener('hashchange', moved); if (history.state?.inner && n > 0) { quiet = same(); history.back(); } /* loaded again on a step inside the card or the coach: what it would undo is gone */ }
function moved() { // popstate and hashchange both come for one move: the second finds nothing new
  const was = at, m = n, k = history.state?.n; if (k === undefined) { n++; write('replace', location.href); /* a link that was tapped or typed */ } else n = k; at = read();
  if (quiet) { const q = quiet; quiet = false; if (typeof q === 'function') q(); const f = next; next = null; if (f) step(f); return; } const f = undo; undo = null; if (f && n === m - 1) { if (at !== was) same(was)(); return f(); } if (at !== was) go(at); else if (f) f(); else if (n < m && n > 0) history.back(); // two entries for one place: the second is no step
}
export function set(to, how = 'push') { to ||= 'line'; if (!go || to === read()) return; if (undo) { undo = null; how = 'replace'; } if (how === 'push') { n++; if (!write('push', url(to))) n--; } else write('replace', url(to)); at = to; }
export function step(f) { if (!go) return; if (quiet) { next = f; return; } if (!undo) { n++; if (!write('push', location.href, true)) { n--; return; } } undo = f; }
export function unstep() { next = null; if (!undo) return; stamp(); undo = null; quiet = same(); history.back(); }
export function out() { next = null; if (!undo) return back(); undo = null; if (n > 1) return history.go(-2); quiet = () => { set('line', 'replace'); go('line'); }; history.back(); }
export function jump(to) { set(to, 'replace'); go(to); }
export function back() { if (undo || n > 0) return history.back(); set('line', 'replace'); go('line'); }
