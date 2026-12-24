// Runs beside main.js: shows real loading progress on a line drawn from Mumbai to Ahmedabad until the interface takes over.
const page = document.documentElement;
if (page.classList.contains('opening')) {
  const L = window.LINE, bar = document.querySelector('#opening .load i'), note = document.querySelector('#opening .load-note'), say = { terrain: 'Laying out the land', sky: 'Lighting the sky', line: 'Placing 12,723 bays of 40 m', stations: 'Building stations', train: 'Bringing in the train', sites: 'Setting up work sites', life: 'Adding fields and towns', post: 'Focusing' };
  const set = f => { bar.style.transform = `scaleX(${f})`; }; set(.04);
  if (L) { const order = (L.query.get('m') || 'terrain,sky,line,stations,train,sites,life,post,ui').split(','); note.textContent = say[order[0]] || 'Loading';
    L.bus.on('progress', ([k, f]) => { set(Math.max(.04, f)); const n = order[order.indexOf(k) + 1]; if (say[n]) note.textContent = say[n]; }); L.bus.on('ready', () => { set(1); note.textContent = ''; if (!L.mods.ui) page.classList.remove('opening'); }); }
  setTimeout(() => { if (L && !L.ready) note.textContent = 'Still loading. Finer detail arrives as you travel.'; }, 15000);
}
