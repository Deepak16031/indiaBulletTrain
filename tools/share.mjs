// What a shared link shows: titles, lines and pictures for WhatsApp, X, LinkedIn, Reddit and iMessage.
// The address of the site is "homepage" in package.json, and nowhere else. After changing it, or a text here: node tools/share.mjs (writes the tags into index.html).
// tools/pack.mjs writes the tags again for dist/, and one light page per place: dist/s/surat/index.html carries its own tags and sends people on to /#surat.
// Those pages exist because the part of a link after # never reaches a server: every /#place link shows the home picture.
// Pictures are made by tools/share-pictures.mjs. Figures here come from public/data/progress.json. Keep out any that change while the line is being built.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SITE = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).homepage.replace(/\/*$/, '/');
export const NAME = 'Line 508', SIZE = [1200, 630];
export const picture = id => `public/share/${id}.jpg`;

// title and text: the tags (no site name in the title, about 80 letters of text: that is what the apps show). big and small: the words on the picture.
// view: a place from src/ui/places.js, or a ride camera; o changes the pose of the place. s = metres from Mumbai, hour = time of day.
const near = { d: 390, pitch: .17, yaw: .62 }, open = { d: 480, pitch: .24, yaw: .62 }, up = { l: 260, b: 215 };
const station = (id, title, km, text, hour, o) => ({ id, title: `${title} bullet train station in 3D`, text, board: id, small: `Km ${km} of 508`, view: { place: id, hour, o, inset: up } });
export const HOME = { id: 'home', title: 'India’s bullet train line, all 508 km in 3D', text: 'Fly from Mumbai to Ahmedabad, see what is built and ride the train. A 3D model.', big: 'India’s bullet train line in 3D', small: 'Mumbai to Ahmedabad, all 508 km', alt: 'A 3D model of an orange and white train on a long concrete viaduct over a river', view: { mode: 'chase', s: 228600, hour: 17.55, o: { d: 62, yaw: -2.72, pitch: .1 }, inset: { l: 60, b: 250 } } };
export const PAGES = [
  station('mumbai', 'Mumbai', 0, 'The underground station at Bandra Kurla Complex, in a real-scale 3D model of the line.', 18.2, { d: 800, pitch: .5, yaw: .5 }),
  station('thane', 'Thane', 28, 'A roof shaped like waves of the Ulhas river. In this 3D model, unbuilt parts glow.', 18.2, open),
  station('virar', 'Virar', 65, 'A station on a hill, themed on mountain winds. In this 3D model, unbuilt parts glow.', 18.2, open),
  station('boisar', 'Boisar', 105, 'Themed on the nets of Konkani fishermen. In this 3D model, unbuilt parts glow.', 18.2, open),
  station('vapi', 'Vapi', 168, 'Its design theme is speed. Fly around it in a real-scale 3D model of the line.', 17.4, near),
  station('bilimora', 'Bilimora', 219, 'Its design theme is mango orchards. Fly around it in a real-scale 3D model.', 17.4, near),
  station('surat', 'Surat', 265, 'Its design theme is the facets of a diamond. Fly around it in a real-scale 3D model.', 17.4, near),
  station('bharuch', 'Bharuch', 323, 'Its design theme is cotton weaving. Fly around it in a real-scale 3D model.', 17.4, near),
  station('vadodara', 'Vadodara', 398, 'Its design theme is the banyan tree. Fly around it in a real-scale 3D model.', 17.4, near),
  station('anand', 'Anand', 448, 'Its design theme is drops of milk. Fly around it in a real-scale 3D model.', 17.4, near),
  station('ahmedabad', 'Ahmedabad', 500, 'Kites and the Sidi Saiyyed jaali shaped its design. See it in a real-scale 3D model.', 17.4, near),
  station('sabarmati', 'Sabarmati', 506, 'Its design theme is the charkha. Fly around it in a real-scale 3D model.', 17.4, near),
  { id: 'gantry', title: 'How a 970-tonne bridge girder is set in place', text: 'Each girder is 40 m long and cast in one piece. See the gantry at work in a 3D model.', big: '970 tonnes, set in one piece', small: 'The launching gantry', view: { place: 'gantry', hour: 17.7, inset: { b: 230 } } },
  { id: 'thane-creek', title: 'The undersea rail tunnel under Thane Creek, cut open', text: '7 km of the bullet train line run under the creek. Look inside in a 3D model.', big: '7 km under Thane Creek', small: 'The rail tunnel, cut open', view: { place: 'thane-creek', hour: 17, inset: { l: 120, b: 230 } } },
  { id: 'mountain-tunnel', title: 'Inside a mountain tunnel of the bullet train line', text: 'The line crosses the hills of Palghar in tunnels. Visit a working face in a 3D model.', big: 'Digging through the hills', small: 'Mountain tunnel, Palghar', view: { place: 'mountain-tunnel', hour: 18.2, inset: { l: 260, b: 260 } } },
  { id: 'casting-yard', title: 'The yard where 40 m bridge girders are cast', text: 'Each one weighs 970 tonnes. Walk the yard in a 3D model of the bullet train line.', big: 'Where girders are made', small: 'Casting yard', view: { place: 'casting-yard', hour: 17.4, o: { d: 150, pitch: .2 }, inset: { l: 200, b: 250 } } },
  { id: 'track-laying', title: 'Laying track for India’s bullet train', text: 'Concrete slabs instead of ballast. Watch the work in a 3D model of the line.', big: 'Laying track without ballast', small: 'Between Surat and Vapi', view: { place: 'track-laying', hour: 17.4, inset: { l: 420, b: 160 } } },
  { id: 'narmada-site', title: 'Building the bullet train bridge over the Narmada', text: 'Cranes, barges and a bridge 1,366 m long, in a 3D model of the line.', big: 'Bridging the Narmada', small: 'A river crossing of 1,366 m', view: { place: 'narmada-site', hour: 17.7, inset: { b: 200 } } },
  { id: 'narmada', title: 'The bullet train bridge over the Narmada in 3D', text: '1,366 m long, near Bharuch. See it at real scale in a 3D model of the line.', big: 'The Narmada bridge', small: '1,366 m, near Bharuch', view: { place: 'narmada', hour: 17.8, o: { d: 700, pitch: .16, yaw: .7 }, inset: { b: 260 } } },
  { id: 'vaitarna', title: 'The longest river bridge on the bullet train line', text: '2,320 m over the Vaitarna. In this 3D model, unbuilt parts glow.', big: '2,320 m over the Vaitarna', small: 'The longest river bridge on the line', view: { place: 'vaitarna', hour: 18.1, o: { d: 1300, pitch: .2, yaw: .8 }, inset: { l: 100, b: 260 } } },
  { id: 'sabarmati-bridge', title: 'The bullet train bridge over the Sabarmati in 3D', text: '36 m high and 480 m long, in Ahmedabad. See it in a real-scale 3D model.', big: 'The Sabarmati bridge', small: '36 m high, in Ahmedabad', view: { place: 'sabarmati-bridge', hour: 17.6, o: { d: 330, pitch: .12, yaw: 1 }, inset: { b: 230 } } },
  { id: 'steel-3', title: 'A steel bridge over the Delhi-Mumbai Expressway', text: 'Two spans, 4,397 tonnes of steel, near Vadodara. See it in a 3D model.', big: '4,397 tonnes of steel', small: 'Over the Delhi-Mumbai Expressway', view: { place: 'steel-3', hour: 17.4, o: { d: 230, pitch: .16, yaw: .8 }, inset: { b: 230 } } },
  { id: 'ride', title: 'Ride India’s bullet train line in 3D', text: 'Follow the train along the viaduct. A simulation on a real-scale 3D model.', big: 'Ride the bullet train', small: 'A 3D simulation', view: { mode: 'chase', s: 228760, hour: 17.3, o: { d: 85, yaw: -2.6, pitch: .16 }, inset: { l: 60, b: 220 } } },
  { id: 'cab', title: 'Take the driver’s seat of a bullet train', text: 'Drive the Mumbai to Ahmedabad line in 3D, and find the surprises in the cab. A simulation.', big: 'Take the driver’s seat', small: 'A 3D simulation', view: { mode: 'cab', s: 239000, v: 69, hour: 17.3, look: { pitch: .03 }, inset: { b: 230 } } },
  { id: 'window', title: 'A window seat on the bullet train, in 3D', text: 'Sit back and watch Gujarat go by. A simulation on a real-scale model of the line.', big: 'A window seat', small: 'A 3D simulation', view: { mode: 'window', s: 228700, hour: 17.6, look: { z: 1.08 }, inset: { b: 110 } } },
  { id: 'drone', title: 'Follow the bullet train from the air, in 3D', text: 'A drone view of the Mumbai to Ahmedabad line. A simulation on a real-scale model.', big: 'Follow it from the air', small: 'A 3D simulation', view: { mode: 'drone', s: 228800, hour: 17.5, o: { d: 150, yaw: -2.5, pitch: .25 }, inset: { b: 220 } } },
  { id: 'puzzle', title: 'Where on the bullet train line are you? A daily puzzle', text: 'Five spots on 508 km of line, the same for everybody today. Guess the kilometre. A 3D model.', big: 'Where on the line is this?', small: 'A new puzzle every day', view: { place: 'daman-ganga', hour: 16.6, o: { d: 760, pitch: .3, yaw: -.8 }, inset: { b: 230 } } },
  { id: 'today', title: 'Join today’s train, with everybody else', text: 'One simulated train runs by the clock in India. Join it from the outside or in the cab.', big: 'Join today’s train', small: 'A 3D simulation, day and night', view: { mode: 'chase', s: 251300, v: 60, hour: 18.35, o: { d: 74, yaw: -2.62, pitch: .13 }, inset: { l: 60, b: 220 } } },
  { id: 'first', title: 'Countdown to India’s first bullet trains', text: 'The target date, and everything the minister has said about it, with sources.', big: 'When will the first trains run?', small: 'A countdown to the target date', view: { mode: 'nose', s: 246000, v: 0, hour: 17.5, inset: { b: 200 } } },
  { id: 'film', title: 'The whole bullet train line in one short film', text: 'From space to the tunnel under Thane Creek, in a 3D model. The ending is illustrative.', big: 'The whole line in one film', small: 'Mumbai to Ahmedabad, 508 km', view: { pose: { x: -15000, y: 0, z: 0, d: 620000, yaw: .35, pitch: .5, fov: 42 }, hour: 18.6, inset: { l: 500, b: 60 } } },
];

// The small pictures on the cards of the first screen (public/home/<id>.webp, src/ui/cards.js): node tools/share-pictures.mjs --cards
// The same views as above, without words and with the subject in the middle.
const of = (id, more) => ({ id: more?.as || id, view: { ...[HOME, ...PAGES].find(p => p.id === id).view, inset: {}, ...more } });
export const CARDS = [of('film', { pose: { x: -15000, y: 0, z: 30000, d: 1250000, yaw: .2, pitch: .95, fov: 42 }, hour: 10.5 }), of('ride', { as: 'today' }), of('cab', { look: { pitch: .06 } }), of('drone', { as: 'first' }), of('puzzle'), of('gantry'), of('surat'), of('thane-creek')];

const esc = t => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
export const address = p => p.id === 'home' ? SITE : `${SITE}s/${p.id}/`;
export const tags = p => { const img = SITE + picture(p.id), alt = p.alt || `${p.title}. A picture from the 3D model`, og = [['type', 'website'], ['site_name', NAME], ['title', p.title], ['description', p.text], ['url', address(p)], ['image', img], ['image:type', 'image/jpeg'], ['image:width', SIZE[0]], ['image:height', SIZE[1]], ['image:alt', alt], ['locale', 'en_IN']];
  return [`<link rel="canonical" href="${address(p)}">`, ...og.map(([k, v]) => `<meta property="og:${k}" content="${esc(String(v))}">`), ...[['card', 'summary_large_image'], ['title', p.title], ['description', p.text], ['image', img], ['image:alt', alt]].map(([k, v]) => `<meta name="twitter:${k}" content="${esc(v)}">`)].join('\n'); };
// index.html with its tags between the two marks
const MARKS = /<!-- share: [^\n]*-->\n[\s\S]*?<!-- \/share -->/;
export const fill = page => { if (!MARKS.test(page)) throw Error('index.html has lost its <!-- share --> marks'); return page.replace(MARKS, () => `<!-- share: written by tools/share.mjs -->\n${tags(HOME)}\n<!-- /share -->`); };
// A crawler reads the tags and stops. A person goes on at once; without JavaScript there is the link. No <meta refresh>: some crawlers follow it and would then show the home picture.
export const pageOf = p => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(p.title)} | ${NAME}</title>
<meta name="description" content="${esc(p.text)}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#06131d">
${tags(p)}
<link rel="icon" href="../../public/icons/icon.svg" type="image/svg+xml">
<link rel="icon" href="../../public/icons/icon-96.png" type="image/png" sizes="96x96">
<link rel="apple-touch-icon" href="../../public/icons/apple-touch-icon.png">
<script>location.replace(location.pathname.replace(/s\\/${p.id}(\\/.*)?$/, '') + '#${p.id}')</script>
<style>html{background:#0f2636;color:#fff;font:500 18px/1.5 "Helvetica Neue",Arial,sans-serif}body{margin:0;padding:32px 24px;max-width:36em}a{color:#ffc91f}</style>
</head>
<body>
<h1>${esc(p.title)}</h1>
<p>${esc(p.text)}</p>
<p><a href="../../#${p.id}">Open it in ${NAME}</a></p>
<p>Not affiliated with NHSRCL or Indian Railways.</p>
</body>
</html>
`;
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const f = path.join(root, 'index.html'), was = fs.readFileSync(f, 'utf8'), now = fill(was); if (now !== was) fs.writeFileSync(f, now); console.log(`${SITE}: ${PAGES.length} share pages, index.html ${now === was ? 'unchanged' : 'changed'}`); for (const p of [HOME, ...PAGES]) if (!fs.existsSync(path.join(root, picture(p.id)))) console.log(`no picture yet: ${picture(p.id)}`); }
