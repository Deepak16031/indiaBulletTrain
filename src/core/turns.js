// Work that arrives while the world is on screen (a map tile, a part of a model) waits its turn here, so that one frame never gets all of it.
//   await turn();   // then do a piece of work that takes a few milliseconds
const queue = [], BUDGET = 5; let on = false, running = false; // milliseconds of such work per frame
const channel = new MessageChannel(), after = []; channel.port1.onmessage = () => after.shift()?.(); const macrotask = () => new Promise(r => { after.push(r); channel.port2.postMessage(0); });
const frame = () => new Promise(r => { const t = setTimeout(done, 120); function done() { clearTimeout(t); r(); } requestAnimationFrame(() => setTimeout(done, 0)); }); // a hidden page has no frames: go on after a while
async function pump() { running = true; let used = 0; while (queue.length) { if (used >= BUDGET) { await frame(); used = 0; } const t = performance.now(); queue.shift()(); await macrotask(); used += performance.now() - t; } await frame(); running = false; if (queue.length) pump(); }
export const turn = () => on ? new Promise(r => { queue.push(r); if (!running) pump(); }) : Promise.resolve();
export const takeTurns = v => { on = v; }; // off until the first view stands, and in the screenshot harness
