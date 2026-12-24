// Writes src/party/route.js: the few facts about the line that the party train's game needs, small enough for the room server to carry.
// node tools/route.mjs   (run again when public/data/line.json changes)
import fs from 'node:fs';
const L = JSON.parse(fs.readFileSync('public/data/line.json')), r = n => Math.round(n);
const out = { length: r(L.step * L.dx.length), stations: L.stations.map(s => ({ id: s.id, s: r(s.s) })), tunnels: L.tunnels.map(t => ({ name: t.name, s0: r(t.s0), s1: r(t.s1) })), bridges: L.bridges.map(b => ({ name: b.name, s: r(b.s), len: r(b.len) })) };
fs.writeFileSync('src/party/route.js', `// Written by tools/route.mjs from public/data/line.json. Do not edit by hand.\n// Metres along the line from Mumbai. Shared by the page and the room server, so it must stay free of imports.\nexport const ROUTE = ${JSON.stringify(out)};\n`);
console.log('route.js', fs.statSync('src/party/route.js').size, 'bytes', out.stations.length, 'stations', out.tunnels.length, 'tunnels', out.bridges.length, 'bridges', out.length, 'm');
