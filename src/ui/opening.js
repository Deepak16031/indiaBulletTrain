// Runs before main.js: tells the loading picture (loader.js) how far the page really is, and opens it onto the world when that is ready.
import { loading, onProgress } from '../core/net.js';
import { notice } from '../core/context.js';
const page = document.documentElement, P = window.LOADER;
if (P) {
  const say = { first: 'Laying out the land', terrain: 'Laying out the land', sky: 'Lighting the sky', line: 'Placing 12,723 bays of 40 m', stations: 'Building stations', train: 'Bringing in the train', sites: 'Setting up work sites', life: 'Adding fields and towns', post: 'Focusing', ui: 'Opening the doors' };
  page.classList.add('loading'); P.progress(loading.value, say.first); onProgress((k, f) => P.progress(f, say[k] || say.first));
  P.open = route => { P.progress(1); return P.finish(route).then(() => page.classList.remove('loading')); }; // the interface calls this with the line's place on the screen
  let seen = -1, since = performance.now(), told = false;
  const wait = setInterval(() => {
    const L = window.LINE, now = performance.now(); if (L?.ready) { clearInterval(wait); if (told) notice(null); if (!L.mods.ui) P.open().then(() => page.classList.remove('opening')); return; }
    if (loading.value !== seen) { seen = loading.value; since = now; if (told) { told = false; notice(null); } } // it moves again
    if (!told && now - since > (L?.errors?.length ? 2500 : 25000) && !document.getElementById('notice')) { told = true; notice('Part of the page did not arrive. Check your connection.', 'Load the page again'); }
  }, 100);
}
