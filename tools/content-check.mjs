// Checker for what the party train says: node tools/content-check.mjs [--selftest] [--review]
//   --selftest  plants one fault of every kind in a copy of the content and proves that each is found
//   --review    also prints the lines a person should read before a release (Sabarmati, the creek, the Statue of Unity, play money)
// Reads src/party/content.js and public/data/line.json. Exit code 1 on any error. Prints the counts per section at the end.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SRC = path.join(ROOT, 'src/party/content.js');
const TL = await import(pathToFileURL(path.join(ROOT, 'src/party/ticketless-shared.js')).href);
const mod = await import(pathToFileURL(SRC).href), LINE = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/line.json'), 'utf8')), SOURCE = fs.readFileSync(SRC, 'utf8');

// ---------------------------------------------------------------- the rules
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/, ID_MAX = 32;
const DATA = ['STATIONS', 'SEASONS', 'LIMITS', 'ROLES', 'TITLES', 'SAY', 'MENU', 'DRIVER', 'TICKETS', 'PANTRY', 'ANNOUNCE', 'QUESTIONS', 'BOTS', 'STAMPS', 'WELCOME', 'RULES', 'LOG', 'TICKETLESS', 'CHAIN'];
const FUNCS = ['fill', 'find', 'pick', 'cleanTag', 'nameOf', 'seasonOf', 'menuAt', 'approachLines', 'questionOn'];
const META = new Set(['id', 'when', 'answer', 'season', 'from', 'to', 'at', 'bridge', 'tunnel', 'shift', 'price']); // keys that hold no text for people
const CONTROLS = ['horn', 'power', 'coast', 'brake', 'wipers'], STEMS = /\b(horn|power|coast|brak|wiper)/i;
const WHEN = {
  say: ['any', 'tunnel', 'station', 'night'],
  call: ['any', 'tunnel-ahead', 'in-tunnel', 'bridge', 'station-ahead', 'leaving-station', 'night', 'full-speed'],
  announce: ['approach', 'departure', 'tunnel', 'creek', 'bridge', 'night', 'any'],
};
// which length limit (a key of LIMITS) a text falls under, by where it sits; the first match wins. A text that matches nothing is an error.
const KIND = [
  [/^TITLES\[\d+\]\.text$/, 'title'], [/^SAY\[\d+\]\.text$/, 'say'], [/^ROLES\[\d+\]\.(label|aka)$/, 'label'], [/^ROLES\[\d+\]\.does$/, 'short'],
  [/^MENU\.\w+\[\d+\]\.name$/, 'item'], [/^MENU\.\w+\[\d+\]\.line$/, 'card'],
  [/^DRIVER\.controls\[\d+\]\.label$/, 'label'], [/^DRIVER\.calls\[\d+\]\.text$/, 'call'], [/^DRIVER\.(fail|success)\[\d+\]\.text$/, 'log'], [/^DRIVER\.stop\.\w+\[\d+\]\.text$/, 'log'],
  [/^DRIVER\.(record|hornPlease)$/, 'log'], [/^DRIVER\.vigilance$/, 'short'], [/^DRIVER\.pa\[\d+\]\.text$/, 'card'],
  [/^TICKETS\.(actions|faults|reactions)\[\d+\]\.label$/, 'label'], [/^TICKETS\.(valid|faults\[\d+\]|reactions\[\d+\])\.(tell|deal|tt)$/, 'ticket'], [/^TICKETS\.results\.\w+\[\d+\]\.text$/, 'log'],
  [/^PANTRY\.pours\.\w+\[\d+\]\.text$/, 'log'], [/^PANTRY\.orders\[\d+\]\.text$/, 'log'], [/^PANTRY\.calls\[\d+\]\.text$/, 'short'], [/^PANTRY\.labels\.\w+$/, 'short'],
  [/^ANNOUNCE\[\d+\]\.text$/, 'announce'], [/^QUESTIONS\[\d+\]\.text$/, 'question'], [/^BOTS\[\d+\]\.name$/, 'botName'], [/^BOTS\[\d+\]\.lines\[\d+\]\.text$/, 'bot'],
  [/^STAMPS\[\d+\]\.theme$/, 'theme'], [/^STAMPS\[\d+\]\.fact$/, 'fact'],
  [/^WELCOME\.what\[\d+\]$/, 'notice'], [/^WELCOME\.late$/, 'card'], [/^WELCOME\.(lateStanding|solo\.\w+|platform\.\w+|shift\.\w+|errors\.\w+)$/, 'short'],
  [/^RULES\.notices\[\d+\]\.title$/, 'label'], [/^RULES\.notices\[\d+\]\.text$/, 'notice'], [/^RULES\.voice\.\w+$/, 'card'], [/^RULES\.(money|simulated)$/, 'short'], [/^LOG\.\w+$/, 'log'],
  [/^CHAIN\.name$/, 'does'], [/^CHAIN\.buttons\.\w+$/, 'button'], [/^CHAIN\.roles\.\w+\.title$/, 'label'], [/^CHAIN\.roles\.\w+\.line$/, 'log'], [/^CHAIN\.join\.text$/, 'notice'], [/^CHAIN\.(start|help)\.lines\[\d+\]$/, 'card'], [/^CHAIN\.start\.go$/, 'button'], [/^CHAIN\.start\.solo$/, 'card'], [/^CHAIN\.sum\.parts\.\w+$/, 'label'], [/^CHAIN\.announcements\[\d+\]\.text$/, 'card'], [/^CHAIN\.(ask|shout)\.\w+$/, 'short'], [/^CHAIN\.dare\.welcome$/, 'short'], [/^CHAIN\.dare\.\w+$/, 'notice'], [/^CHAIN\.card\.\w+$/, 'item'], [/^CHAIN\.(choose|join|events|sum|help|errors)\.\w+$/, 'card'],
  [/^TICKETLESS\.names\.[\w-]+$/, 'tag'], [/^TICKETLESS\.buttons\.\w+$/, 'button'], [/^TICKETLESS\.(tool|count|labels|coaches)\.\w+$/, 'does'], [/^TICKETLESS\.(name|you|somebody)$/, 'does'], [/^TICKETLESS\.away\.\w+$/, 'short'], [/^TICKETLESS\.roles\.\w+\.(title|now)$/, 'short'], [/^TICKETLESS\.roles\.\w+\.line$/, 'log'], [/^TICKETLESS\.sum\.(parts|fate)\.\w+$/, 'label'], [/^TICKETLESS\.dare\.button$/, 'does'], [/^TICKETLESS\.dare\.(welcome|aboard|alone)$/, 'short'], [/^TICKETLESS\.dare\.\w+$/, 'notice'], [/^TICKETLESS\.poster\.\w+$/, 'item'],
  [/^TICKETLESS\.(where|card)\.\w+$/, 'short'], [/^TICKETLESS\.sum\.(informer|decoy|none|pass)$/, 'log'], [/^TICKETLESS\.(tip|join)\.text$/, 'notice'], [/^TICKETLESS\.(help|start)\.lines\[\d+\]$/, 'card'], [/^TICKETLESS\.start\.go$/, 'button'], [/^TICKETLESS\.(events|errors|excuseCard|tip|help|join|sum)\.\w+$/, 'card'], [/^TICKETLESS\.sum\.(why|by|byYou)\.\w+$/, 'short'], [/^TICKETLESS\.(hints|excuses|caughtLines|calls)\[\d+\]\.text$/, 'card'],
];
// placeholders a text may use, by where it sits (o = the entry that holds the text)
const HOLDERS = [
  [/^DRIVER\.calls/, o => o.when === 'station-ahead' || o.when === 'leaving-station' ? ['station'] : o.when === 'bridge' ? ['bridge'] : []],
  [/^DRIVER\.(stop|record)/, () => ['m', 'station', 'time']], [/^DRIVER\.hornPlease/, () => ['seat']],
  [/^TICKETS\.(faults|valid)/, () => ['station', 'time', 'n']], [/^TICKETS\.reactions/, () => ['name']], [/^TICKETS\.results/, () => ['seat', 'name', 'km0', 'km1', 'station']],
  [/^PANTRY\.orders/, () => ['item', 'seat']], [/^ANNOUNCE/, o => o.when === 'bridge' && !o.bridge ? ['bridge'] : []],
  [/^WELCOME/, () => ['kmh', 'time', 'n', 'role']], [/^LOG/, () => ['name', 'station', 'n', 'item', 'role']],
  [/^CHAIN/, () => ['who', 'whom', 'coach', 'names', 'n', 'of', 'sec', 'right', 'wrong', 'away', 'text']],
  [/^TICKETLESS/, () => ['who', 'whom', 'coach', 'n', 'of', 'sec', 'have', 'team', 'pay', 'samosa', 'checks', 'whistles', 'text']],
];
const VENDOR = /^PANTRY\.calls|^(TICKETLESS|CHAIN)\./; // the only places for an exclamation mark
const CHASE = /^(TICKETLESS|CHAIN)\./, SHOUTS = new Set(['YOUR', 'KHATAAK', 'NO', 'ONE', 'HIC', 'THUNK', 'CAUGHT', 'SEETI', 'YOU']); // Ticketless may shout, and write + and =
const CHARS = /^[A-Za-z0-9 .,:;?!%()\/\-’“”·{}]*$/, CAPS_OK = new Set(['TT', 'BKC', 'GI', 'UNESCO', 'PA']);

// Words that break the tone rules or the play-money rule, whole words only, any case. `uncle` and `kid` are archetypes from the design and stay allowed.
const BANNED = [
  // play money must never read as real money or as a game of chance
  'bet', 'bets', 'betting', 'stake', 'stakes', 'staked', 'casino', 'jackpot', 'gamble', 'gambles', 'gambling', 'gambler', 'wager', 'lottery', 'lotto', 'poker', 'rummy', 'roulette', 'raffle', 'satta', 'teen patti',
  'win money', 'real money', 'cash prize', 'prize money', 'rupee', 'rupees', 'redeem', 'buy chillar', 'payout', 'odds',
  // contested or unsourced facts
  'hapus', 'alphonso',
  // real people, politics, the state
  'gandhi', 'gandhiji', 'mahatma', 'bapu', 'modi', 'nehru', 'patel', 'minister', 'politician', 'political', 'politics', 'election', 'elections', 'vote', 'votes', 'voting', 'government', 'govt', 'sarkar', 'parliament', 'neta', 'salt march', 'dandi',
  // religion
  'god', 'gods', 'goddess', 'temple', 'mandir', 'mosque', 'masjid', 'church', 'gurdwara', 'prayer', 'prayers', 'pray', 'puja', 'pooja', 'namaz', 'religion', 'religious', 'hindu', 'muslim', 'christian', 'sikh', 'jain', 'parsi', 'buddhist', 'holy', 'sacred',
  'diwali', 'eid', 'christmas', 'holi', 'navratri', 'garba', 'uttarayan',
  // caste, community, region, language, nation
  'caste', 'brahmin', 'dalit', 'tribe', 'tribal', 'adivasi', 'gujarati', 'gujju', 'marathi', 'maharashtrian', 'marwari', 'punjabi', 'sardar', 'bengali', 'bihari', 'madrasi', 'tamil', 'south indian', 'north indian', 'mumbaikar', 'amdavadi', 'surti',
  'foreigner', 'foreigners', 'pakistan', 'china', 'nation', 'national', 'patriot', 'patriotic',
  // gender and the body
  'she', 'he', 'her', 'hers', 'his', 'him', 'aunty', 'auntie', 'lady', 'ladies', 'gents', 'girl', 'girls', 'boy', 'boys', 'wife', 'husband', 'bhabhi', 'saas', 'fat', 'thin', 'skinny', 'bald', 'ugly', 'sexy', 'beauty',
  // diet and intoxicants
  'vegetarian', 'veg', 'non-veg', 'nonveg', 'vegan', 'eggetarian', 'meat', 'chicken', 'mutton', 'beef', 'pork', 'egg', 'eggs', 'diet', 'calories', 'fasting', 'alcohol', 'beer', 'whisky', 'daru', 'drunk', 'cigarette', 'smoke', 'smoking', 'gutka', 'paan', 'spit',
  // brands, companies, handles
  'amul', 'irctc', 'nhsrcl', 'indian railways', 'vande bharat', 'shinkansen', 'rajdhani', 'shatabdi', 'tatkal', 'bisleri', 'parle', 'maggi', 'haldiram', 'tetris', 'whatsapp', 'instagram', 'twitter', 'youtube', 'google', 'uber', 'ola', 'paytm', 'zomato', 'swiggy', 'starbucks', 'http', 'www',
  // laughing at, and things that are never funny on a railway
  'stupid', 'idiot', 'idiots', 'dumb', 'pagal', 'loser', 'shut up', 'kill', 'die', 'dead', 'death', 'bomb', 'terror', 'crash', 'derail', 'derailed', 'accident', 'suicide',
];
// Every number written in digits must be on this list, with where it comes from. A new figure needs a source before it goes in.
const FIGURES = {
  508: 'line length, km (briefs)', 12: 'stations; 12 o’clock departures (timetable.js)', 249: 'service speed, km/h (timetable.js)', 21: 'Mumbai tunnel, km (culture.md)', 7: 'km under Thane Creek (culture.md)',
  1853: 'first passenger train (culture.md)', 16: '16 April 1853 (culture.md)', 34: 'Bori Bunder to Thane, km (culture.md)', 1969: 'Tarapur (culture.md)', 360: 'Daman Ganga bridge, m (culture.md, line.json)',
  2025: 'Amalsad chikoo GI (culture.md)', 1366: 'Narmada bridge, m (culture.md, line.json)', 1881: 'Golden Bridge (culture.md)', 1946: 'cooperative movement, Anand (culture.md)', 2017: 'UNESCO World Heritage City (culture.md)',
  40: 'girder length, m (culture.md)', 970: 'girder weight, tonnes (culture.md)', 60: 'seconds at a stop (timetable.js)', 55: 'announcement 13 (culture.md)', 90: 'Statue of Unity, km upriver (culture.md)',
  85: 'pointing-and-calling study, % (culture.md)', 1994: 'the same study (culture.md)', 50: 'seats in the coach (game.md)', 48: 'hours a coach code lasts (game.md)', 2320: 'Vaitarna bridge, m (line.json)',
  720: 'Tapi and Mahi bridges, m (line.json)', 25: 'bridges in line.json', 20: 'Bharuch to Vadodara, 20 min 20 s (timetable.js)', 2: '2 hours 37 minutes (timetable.js)', 37: '2 hours 37 minutes (timetable.js)',
  3: 'departure hour; minutes of lockout (timetable.js, game.md)', 6: 'departure hour (timetable.js)', 9: 'departure hour; Platform 9 title (timetable.js)', 30: 'seconds of warning before a shift ends (game.md)',
  4: 'phone battery, flavour only', 0: 'a phone in an excuse, flavour only', 1: 'a phone in an excuse, flavour only', 42: 'a seat number below 50, flavour only',
};
const MIN = { TITLES: 60, calls: 40, lines: 10, results: 6, pours: 5, QUESTIONS: 60 };
const FAULTS = ['passed', 'wrong-way', 'other-train', 'yesterday', 'seat', 'platform', 'souvenir'], RESULTS = ['wave', 'catch', 'falseCatch', 'bluff'], POURS = ['perfect', 'short', 'over', 'off'];
const ERRORS = ['full', 'otherTab', 'code', 'offline', 'version'];

// ---------------------------------------------------------------- the check
// C: the exports of content.js (data and helpers). Returns { errors, counts, texts }.
function check(C, line, source) {
  const errors = [], err = (where, msg) => errors.push(`${where}: ${msg}`), counts = {}, texts = [];
  for (const k of DATA) if (C[k] === undefined) err(k, 'export is missing'); for (const k of FUNCS) if (typeof C[k] !== 'function') err(k, 'helper is missing');
  if (errors.length) return { errors, counts, texts };
  const stations = [...line.stations].sort((a, b) => a.s - b.s).map(s => s.id), isStation = id => stations.includes(id), bridges = line.bridges.map(b => b.name), tunnels = line.tunnels.map(t => t.name), L = C.LIMITS;
  const longest = a => a.reduce((m, x) => x.length > m.length ? x : m, ''), items = [...C.MENU.staples, ...C.MENU.regional, ...C.MENU.specials];
  const WORST = { name: `${longest(C.TITLES.map(t => t.text))} · WWW`, station: 'Ahmedabad', bridge: longest(bridges), time: '12:30 pm', m: '12.5', seat: '8', km0: '505', km1: '505', n: '63', item: longest(items.map(i => i.name)), role: longest(C.ROLES.map(r => r.label)), kmh: '249', who: 'W'.repeat(16), whom: 'W'.repeat(16), coach: 'Dining car', of: '7', sec: '30', have: '2', team: '10', pay: '2', samosa: '5', checks: '3 checks', whistles: '2 whistles', names: 'Shortcut Uncle, First-timer', right: '5', wrong: '-2', away: '15', text: longest(C.TICKETLESS.excuses.map(e => e.text)) };

  // the module itself: nothing but data
  for (const [re, what] of [[/^\s*import\s|\bimport\s*\(/m, 'an import'], [/\b(window|document|navigator|localStorage|process)\.\w/, 'a browser or Node global'], [/\bnew Date\b|\bDate\.now\b|\bperformance\.now\b/, 'the clock'], [/Math\.random|crypto\./, 'random numbers'], [/\bfetch\s*\(/, 'the network']]) if (re.test(source)) err('content.js', `uses ${what}: it must stay pure data`);
  const thaw = (o, p) => { if (!o || typeof o !== 'object') return; if (!Object.isFrozen(o)) err(p, 'is not frozen'); for (const k of Object.keys(o)) thaw(o[k], Array.isArray(o) ? `${p}[${k}]` : `${p}.${k}`); };
  if (C === mod) for (const k of DATA) thaw(C[k], k);
  if (JSON.stringify(C.STATIONS) !== JSON.stringify(stations)) err('STATIONS', `must be the stations of line.json from Mumbai northwards: ${stations.join(', ')}`);

  // ids, and every text with its place
  const seen = new Map(); // export -> Set of ids
  const walk = (o, p, top, holder) => {
    if (typeof o === 'string') { const key = p.split('.').pop().replace(/\[\d+\]$/, ''); if (!META.has(key)) texts.push({ path: p, text: o, holder }); return; }
    if (Array.isArray(o)) { o.forEach((e, i) => { if (e && typeof e === 'object' && !Array.isArray(e)) { if (typeof e.id !== 'string') err(`${p}[${i}]`, 'has no id'); else { const ids = seen.get(top) || seen.set(top, new Set()).get(top); if (!ID.test(e.id) || e.id.length > ID_MAX) err(`${p}[${i}]`, `malformed id “${e.id}”`); if (ids.has(e.id)) err(`${p}[${i}]`, `duplicate id “${e.id}” in ${top}`); ids.add(e.id); } } walk(e, `${p}[${i}]`, top, holder); }); return; }
    if (o && typeof o === 'object') for (const k of Object.keys(o)) walk(o[k], `${p}.${k}`, top, typeof o[k] === 'string' ? o : holder);
  };
  for (const k of DATA) if (!['STATIONS', 'SEASONS', 'LIMITS'].includes(k)) walk(C[k], k, k, null);

  // every text: length, characters, tone, placeholders, figures
  const banned = BANNED.map(w => [w, new RegExp(`(^|[^a-z])${w.replace(/[-\s]/g, '[-\\s]')}($|[^a-z])`, 'i')]); let ui = 0, uiShort = 0;
  for (const t of texts) {
    const { path: p, text } = t, kind = (KIND.find(([re]) => re.test(p)) || [])[1], allowed = ((HOLDERS.find(([re]) => re.test(p)) || [])[1] || (() => []))(t.holder || {});
    if (!kind) { err(p, 'no length rule for this text: add one to KIND in the checker'); continue; } t.kind = kind;
    if (!text.trim()) err(p, 'empty text'); if (text !== text.trim() || /\s{2,}/.test(text)) err(p, `stray spaces in “${text}”`);
    const used = [...text.matchAll(/\{([^}]*)\}/g)].map(m => m[1]); for (const u of used) if (!allowed.includes(u)) err(p, `placeholder {${u}} is not allowed here (allowed: ${allowed.join(', ') || 'none'})`);
    const full = C.fill(text, WORST); if (/[{}]/.test(full)) err(p, `a brace is left after filling: “${full}”`);
    if (full.length > L[kind]) err(p, `${full.length} characters, the limit for ${kind} is ${L[kind]}: “${full}”`);
    if (!['announce', 'notice', 'fact'].includes(kind)) { ui++; if (full.length <= 60) uiShort++; }
    if (!CHARS.test(CHASE.test(p) ? text.replace(/[+=]/g, '') : text)) err(p, `character not allowed (${[...new Set([...text].filter(c => !CHARS.test(c)))].join(' ')}): use ’ “ ” for quotes, no emoji, in “${text}”`);
    if (text.includes('!') && !VENDOR.test(p)) err(p, `exclamation mark outside a vendor call: “${text}”`);
    if (!/^[A-Z0-9“{]/.test(text) && p !== 'CHAIN.events.you' /* inside a sentence */) err(p, `does not start with a capital: “${text}”`);
    for (const w of text.match(/\b[A-Z]{2,}\b/g) || []) if (!CAPS_OK.has(w) && !(CHASE.test(p) && SHOUTS.has(w))) err(p, `“${w}” in capitals: sentence case, please`);
    for (const [w, re] of banned) if (re.test(text)) err(p, `banned word “${w}” in “${text}”`);
    for (const n of text.replace(/\{[^}]*\}/g, '').match(/\d[\d,.]*\d|\d/g) || []) { const v = n.replace(/,/g, ''); if (!(v in FIGURES)) err(p, `the figure ${n} is not on the list of sourced figures (FIGURES in the checker): “${text}”`); }
    if (/statue of unity/i.test(text) && !/cannot see/i.test(text)) err(p, 'the Statue of Unity is not visible from the line: the text must say so');
    if (/charkha/i.test(text) && !/^Charkha$|design theme is the charkha, the spinning wheel\.$/.test(text)) err(p, `the charkha is stated as a plain fact only: “${text}”`);
  }

  // counts and enumerations
  const need = (where, n, min, max = Infinity) => { if (n < min || n > max) err(where, `${n} entries, expected ${max === Infinity ? `at least ${min}` : min === max ? `exactly ${min}` : `${min} to ${max}`}`); };
  const oneOf = (where, v, list) => { if (!list.includes(v)) err(where, `“${v}” is not one of ${list.join(', ')}`); };
  need('TITLES', C.TITLES.length, MIN.TITLES); need('SAY', C.SAY.length, 16, 26); C.SAY.forEach((s, i) => oneOf(`SAY[${i}].when`, s.when, WHEN.say));
  if (new Set(C.TITLES.map(t => t.text.toLowerCase())).size !== C.TITLES.length) err('TITLES', 'two titles read the same');
  for (const r of ['driver', 'tt', 'pantry']) if (!C.ROLES.some(x => x.id === r && x.shift)) err('ROLES', `the ${r} role is missing`);

  // the menu
  const int = (where, v) => { if (!Number.isInteger(v) || v <= 0) err(where, `price ${v} is not a positive whole number`); };
  for (const [k, list] of Object.entries(C.MENU)) list.forEach((it, i) => { const w = `MENU.${k}[${i}]`; int(w, it.price); if (!it.name || !it.line) err(w, 'needs a name and a menu-card line'); for (const f of ['from', 'to']) if (it[f] !== undefined && !isStation(it[f])) err(w, `${f} “${it[f]}” is not a station`); if (it.at !== undefined) { if (!Array.isArray(it.at) || !it.at.length) err(w, 'at must be a list of station ids'); else for (const a of it.at) if (!isStation(a)) err(w, `at “${a}” is not a station`); } if (it.season !== undefined) oneOf(`${w}.season`, it.season, ['winter', 'summer']); });
  const price = (list, want, what) => list.forEach(it => { if (it.price !== want) err(`MENU ${it.id}`, `${what} cost ${want}, not ${it.price}`); });
  if (C.MENU.staples.map(s => `${s.id}:${s.price}`).join() !== 'cutting-chai:2,samosa:4') err('MENU.staples', 'must be cutting chai at 2 and samosa at 4'); price(C.MENU.regional, 5, 'regional items'); price(C.MENU.specials, 8, 'station specials');
  if (/\d/.test((C.MENU.regional.concat(C.MENU.specials).find(i => i.id === 'vada-pav') || {}).line || '')) err('MENU vada-pav', 'no year for vada pav');
  const at = id => stations.indexOf(id), legs = stations.length - 1, cover = Array(legs).fill(0);
  for (const r of C.MENU.regional) { if (!(at(r.from) >= 0 && at(r.to) > at(r.from))) { err(`MENU ${r.id}`, 'needs from and to, with from nearer Mumbai'); continue; } for (let k = at(r.from); k < at(r.to); k++) cover[k]++; }
  cover.forEach((n, k) => { if (n !== 1) err('MENU.regional', `the leg ${stations[k]} to ${stations[k + 1]} has ${n} regional items, expected 1`); });
  const fallback = C.MENU.specials.filter(s => !s.at); if (fallback.length !== 1 || fallback[0].season) err('MENU.specials', 'exactly one special without `at` and without a season must cover the gaps');
  for (const s of C.MENU.specials) if (s.season && !s.at) err(`MENU ${s.id}`, 'a seasonal special needs a station');
  const months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], sold = new Set(); let menus = 0;
  for (const id of stations) for (const dir of [1, -1]) for (const month of months) {
    const w = `menuAt(${id}, ${dir}, ${month})`, m = C.menuAt(id, dir, month), season = C.seasonOf(month); menus++;
    if (!Array.isArray(m) || m.length !== 4 || m.some(x => !x || !x.id)) { err(w, 'did not return four items'); continue; }
    if (new Set(m.map(x => x.id)).size !== 4) err(w, `items are not distinct: ${m.map(x => x.id).join(', ')}`); m.forEach(x => sold.add(x.id));
    if (m[0].id !== C.MENU.staples[0].id || m[1].id !== C.MENU.staples[1].id) err(w, 'the first two items must be the staples');
    const leg = Math.max(0, Math.min(legs - 1, dir < 0 ? at(id) - 1 : at(id))); const reg = C.MENU.regional.find(r => r.id === m[2].id); if (!reg || !(at(reg.from) <= leg && leg < at(reg.to))) err(w, `the third item must be the regional item of the leg, got ${m[2].id}`);
    const own = C.MENU.specials.filter(s => s.at && s.at.includes(id)), inSeason = own.filter(s => s.season && s.season === season), plain = own.filter(s => !s.season), want = inSeason[0] || plain[0] || fallback[0];
    if (inSeason.length > 1 || plain.length > 1) err(w, `${id} has two specials at the same time`); if (!want || m[3].id !== want.id) err(w, `the fourth item must be ${want && want.id}, got ${m[3].id}`);
    if (m[3].season && m[3].season !== season) err(w, `${m[3].id} is sold out of season`);
  }
  for (const it of items) if (!sold.has(it.id)) err(`MENU ${it.id}`, 'is never on sale');
  const odd = C.menuAt('nowhere', 1, 0); if (!Array.isArray(odd) || new Set(odd.map(x => x && x.id)).size !== 4) err('menuAt', 'must return four items for an unknown station too');

  // the cab
  if (C.DRIVER.controls.map(c => c.id).join() !== CONTROLS.join()) err('DRIVER.controls', `must be ${CONTROLS.join(', ')}`); need('DRIVER.calls', C.DRIVER.calls.length, MIN.calls);
  C.DRIVER.calls.forEach((c, i) => { const w = `DRIVER.calls[${i}] ${c.id}`; if (!C.DRIVER.controls.some(k => k.id === c.answer)) err(w, `answer “${c.answer}” is not a control`); oneOf(`${w}.when`, c.when, WHEN.call); const m = STEMS.exec(c.text); if (m) err(w, `the text names a control (“${m[0]}”): “${c.text}”`); });
  for (const w of WHEN.call) need(`DRIVER.calls when ${w}`, C.DRIVER.calls.filter(c => c.when === w).length, 3); for (const k of CONTROLS) need(`DRIVER.calls answered by ${k}`, C.DRIVER.calls.filter(c => c.answer === k).length, 5);
  need('DRIVER.fail', C.DRIVER.fail.length, MIN.lines); need('DRIVER.success', C.DRIVER.success.length, MIN.lines); for (const k of ['mark', 'short', 'past']) need(`DRIVER.stop.${k}`, (C.DRIVER.stop[k] || []).length, 3);

  // tickets, pantry
  for (const f of FAULTS) if (!C.TICKETS.faults.some(x => x.id === f)) err('TICKETS.faults', `the fault “${f}” is missing`); C.TICKETS.faults.forEach((f, i) => { if (!f.label || !f.tell || !f.deal) err(`TICKETS.faults[${i}]`, 'needs label, tell and deal'); });
  need('TICKETS.reactions', C.TICKETS.reactions.length, 3, 3); C.TICKETS.reactions.forEach((r, i) => { if (!r.label || !r.tt) err(`TICKETS.reactions[${i}]`, 'needs label and tt'); });
  if (C.TICKETS.actions.map(a => a.id).join() !== 'wave,check') err('TICKETS.actions', 'must be wave and check'); for (const r of RESULTS) need(`TICKETS.results.${r}`, (C.TICKETS.results[r] || []).length, MIN.results);
  for (const b of POURS) need(`PANTRY.pours.${b}`, (C.PANTRY.pours[b] || []).length, MIN.pours); need('PANTRY.orders', C.PANTRY.orders.length, 5);

  // announcements, stamps
  C.ANNOUNCE.forEach((a, i) => { const w = `ANNOUNCE[${i}] ${a.id}`; oneOf(`${w}.when`, a.when, WHEN.announce); if (a.at !== undefined && !isStation(a.at)) err(w, `at “${a.at}” is not a station`); if (a.when === 'approach' && !a.at) err(w, 'an approach line needs a station'); if (a.bridge !== undefined && !bridges.includes(a.bridge)) err(w, `bridge “${a.bridge}” is not named in line.json`); if (a.tunnel !== undefined && !tunnels.includes(a.tunnel)) err(w, `tunnel “${a.tunnel}” is not named in line.json`); if ((a.bridge && a.when !== 'bridge') || (a.tunnel && a.when !== 'tunnel')) err(w, 'bridge and tunnel names belong to bridge and tunnel lines'); });
  for (const id of stations) { need(`ANNOUNCE approach ${id}`, C.ANNOUNCE.filter(a => a.when === 'approach' && a.at === id).length, 3, 3); if (C.approachLines(id).length !== 3) err(`approachLines(${id})`, 'must return three lines'); }
  for (const [w, n] of [['departure', 3], ['tunnel', 2], ['creek', 1], ['bridge', 3], ['night', 2], ['any', 5]]) need(`ANNOUNCE when ${w}`, C.ANNOUNCE.filter(a => a.when === w).length, n);
  if (!C.ANNOUNCE.some(a => a.when === 'bridge' && !a.bridge && /\{bridge\}/.test(a.text))) err('ANNOUNCE', 'needs a bridge line that fits any bridge');
  if (C.STAMPS.map(s => s.id).join() !== stations.join()) err('STAMPS', 'must be one per station, in line order'); C.STAMPS.forEach((s, i) => { if (!s.theme || !s.fact) err(`STAMPS[${i}]`, 'needs theme and fact'); });

  // questions, bots, the boarding card
  need('QUESTIONS', C.QUESTIONS.length, MIN.QUESTIONS); const N = C.QUESTIONS.length;
  for (const d0 of [0, 20811, -7]) { const got = new Set(); for (let d = d0; d < d0 + N; d++) { const q = C.questionOn(d); if (!q || !C.QUESTIONS.some(x => x.id === q.id)) { err(`questionOn(${d})`, 'did not return a question'); break; } got.add(q.id); if ((C.questionOn(d + N) || {}).id !== q.id) err(`questionOn(${d})`, `does not repeat after ${N} days`); } if (got.size !== N) err('questionOn', `${N} days from day ${d0} gave ${got.size} different questions, expected ${N}`); }
  need('BOTS', C.BOTS.length, 8, 10); C.BOTS.forEach((b, i) => { need(`BOTS[${i}].lines`, (b.lines || []).length, 3); if (/^[A-Z][a-z]+ [A-Z][a-z]+$/.test(b.name)) err(`BOTS[${i}]`, `“${b.name}” reads like a person’s name: use a role`); });
  need('WELCOME.what', C.WELCOME.what.length, 2, 2); need('RULES.notices', C.RULES.notices.length, 3, 3); for (const e of ERRORS) if (!C.WELCOME.errors[e]) err('WELCOME.errors', `“${e}” is missing`);
  for (const k of ['up', 'left']) if (!C.WELCOME.shift[k]) err('WELCOME.shift', `“${k}” is missing`); if (!/cannot be bought or cashed out/.test(C.RULES.money)) err('RULES.money', 'must say: cannot be bought or cashed out');
  if (!C.RULES.notices.some(n => /simulated/i.test(n.text) && /independent/i.test(n.text))) err('RULES.notices', 'one notice must say the train is simulated and the site independent');

  // Ticketless: an entry for every id of the contract, and a short name for every simulated passenger
  { const K = C.TICKETLESS, same = (k, have, want) => { if ([...have].sort().join() !== [...want].sort().join()) err(`TICKETLESS.${k}`, `must be ${want.join(', ')}`); };
    same('excuses', K.excuses.map(e => e.id), TL.EXCUSES); same('caughtLines', K.caughtLines.map(e => e.id), TL.CAUGHT_LINES); same('calls', K.calls.map(e => e.id), TL.CALLS); same('hints', K.hints.map(e => e.id), Object.values(TL.HINTS).flat()); same('errors', Object.keys(K.errors), TL.ERRORS); same('sum.parts', Object.keys(K.sum.parts), Object.keys(TL.PAY)); same('names', Object.keys(K.names), C.BOTS.map(b => b.id));
    same('sum.why', Object.keys(K.sum.why), ['caught', 'safe', 'none', 'checks', 'time', 'left']); same('sum.fate', Object.keys(K.sum.fate), ['caught', 'safe', 'free', 'left', 'given']); if (new Set(Object.values(K.names)).size !== C.BOTS.length) err('TICKETLESS.names', 'two passengers have the same short name');
    for (const e of K.hints) if (e.text.split(/\s+/).filter(w => /\w/.test(w)).length > (e.id === 'pass' ? 17 : 12)) err(`TICKETLESS.hints ${e.id}`, 'more than 12 words'); }

  // helpers
  if (C.fill('{a} to {b}, {c}', { a: 'Surat', b: 0 }) !== 'Surat to 0, {c}') err('fill', 'must replace known placeholders and leave unknown ones');
  if (C.cleanTag(' d-m!x9 ') !== 'DMX' || C.nameOf(C.TITLES[0].id, 'dm') !== `${C.TITLES[0].text} · DM`) err('nameOf', 'must give “<title> · <TAG>” with a tag of up to three letters or digits');

  Object.assign(counts, {
    TITLES: C.TITLES.length, SAY: `${C.SAY.length} (${WHEN.say.map(w => `${w} ${C.SAY.filter(s => s.when === w).length}`).join(', ')})`,
    MENU: `${items.length} items (staples ${C.MENU.staples.length}, regional ${C.MENU.regional.length}, specials ${C.MENU.specials.length}); menuAt checked for ${menus} station, direction and month combinations`,
    'DRIVER.calls': `${C.DRIVER.calls.length} (${CONTROLS.map(k => `${k} ${C.DRIVER.calls.filter(c => c.answer === k).length}`).join(', ')})`, 'DRIVER.calls by when': WHEN.call.map(w => `${w} ${C.DRIVER.calls.filter(c => c.when === w).length}`).join(', '),
    'DRIVER lines': `fail ${C.DRIVER.fail.length}, success ${C.DRIVER.success.length}, stop ${Object.values(C.DRIVER.stop).reduce((n, a) => n + a.length, 0)}, pa ${C.DRIVER.pa.length}`,
    TICKETS: `faults ${C.TICKETS.faults.length}, reactions ${C.TICKETS.reactions.length}, results ${Object.entries(C.TICKETS.results).map(([k, a]) => `${k} ${a.length}`).join(', ')}`,
    PANTRY: `pours ${POURS.map(b => `${b} ${C.PANTRY.pours[b].length}`).join(', ')}; orders ${C.PANTRY.orders.length}, vendor calls ${C.PANTRY.calls.length}, labels ${Object.keys(C.PANTRY.labels).length}`,
    ANNOUNCE: `${C.ANNOUNCE.length} (${WHEN.announce.map(w => `${w} ${C.ANNOUNCE.filter(a => a.when === w).length}`).join(', ')})`, QUESTIONS: C.QUESTIONS.length,
    BOTS: `${C.BOTS.length} with ${C.BOTS.reduce((n, b) => n + b.lines.length, 0)} lines`, STAMPS: C.STAMPS.length, ROLES: C.ROLES.length, TICKETLESS: `${texts.filter(t => /^TICKETLESS/.test(t.path)).length} texts`,
    'WELCOME, RULES, LOG': `${texts.filter(t => /^(WELCOME|RULES|LOG)/.test(t.path)).length} texts`, 'all texts': `${texts.length}; ${uiShort} of ${ui} interface lines are 60 characters or less when filled in`,
  });
  return { errors, counts, texts };
}

// ---------------------------------------------------------------- self-test: every planted fault must be found
function selftest() {
  const base = () => { const c = { ...mod }; for (const k of DATA) c[k] = structuredClone(mod[k]); return c; }, clean = check(base(), LINE, SOURCE).errors;
  if (clean.length) { console.log(`selftest: the unchanged copy must pass, but: ${clean[0]}`); return false; }
  const plants = [
    ['duplicate id', c => { c.SAY[1].id = c.SAY[0].id; }, /duplicate id/], ['malformed id', c => { c.TITLES[0].id = 'Chai_Inspector'; }, /malformed id/], ['missing id', c => { delete c.QUESTIONS[3].id; }, /has no id/],
    ['text too long', c => { c.SAY[0].text = 'Namaste to every single passenger in this coach today'; }, /the limit for say/], ['announcement too long', c => { c.ANNOUNCE[40].text += ' Please remain seated.'.repeat(4); }, /the limit for announce/],
    ['long once filled in', c => { c.TICKETS.results.wave[0].text = 'TT waved {name} on, and {name} waved back, and then {name} waved once more for luck.'; }, /the limit for log/],
    ['station that does not exist', c => { c.MENU.specials[1].at = ['pune']; }, /is not a station/], ['bad from', c => { c.MENU.regional[0].from = 'dadar'; }, /is not a station/], ['announcement at a wrong station', c => { c.ANNOUNCE[45].at = 'nashik'; }, /is not a station/],
    ['bridge that is not in line.json', c => { c.ANNOUNCE.find(a => a.bridge).bridge = 'Ganga'; }, /not named in line\.json/], ['answer that is not a control', c => { c.DRIVER.calls[0].answer = 'pantograph'; }, /is not a control/],
    ['call that names its control', c => { c.DRIVER.calls[0].text = 'Signal is red, brake now'; }, /names a control/], ['price of zero', c => { c.MENU.staples[0].price = 0; }, /not a positive whole number/], ['price not whole', c => { c.MENU.specials[2].price = 8.5; }, /not a positive whole number/],
    ['banned word', c => { c.QUESTIONS[0].text = 'Window or aisle? Place your bet.'; }, /banned word “bet”/], ['banned fruit name', c => { c.MENU.specials[5].line = 'Hapus, obviously.'; }, /banned word “hapus”/], ['banned phrase', c => { c.LOG.boarded = '{name} boarded with real money'; }, /banned word “real money”/],
    ['exclamation mark', c => { c.SAY[2].text = 'Adjust kar lo!'; }, /exclamation mark outside/], ['emoji', c => { c.SAY[3].text = 'Chai time ☕'; }, /character not allowed/], ['straight apostrophe', c => { c.WELCOME.shift.up = 'You\'re up'; }, /character not allowed/],
    ['unsourced figure', c => { c.STAMPS[6].fact = 'Surat station is 300 m long.'; }, /not on the list of sourced figures/], ['placeholder in the wrong place', c => { c.SAY[4].text = 'Good stop, {name}'; }, /placeholder \{name\} is not allowed/],
    ['capitals', c => { c.BOTS[4].lines[0].text = 'I am on the TRAIN.'; }, /in capitals/], ['Statue of Unity made visible', c => { c.ANNOUNCE[0].text = 'On the right, the Statue of Unity.'; }, /not visible from the line/], ['charkha joke', c => { c.STAMPS[11].fact = 'The charkha spins faster than the train.'; }, /plain fact only/],
    ['menu that repeats an item', c => { c.menuAt = (...a) => { const m = mod.menuAt(...a); return [m[0], m[1], m[2], m[2]]; }; }, /items are not distinct/], ['menu of three', c => { c.menuAt = (...a) => mod.menuAt(...a).slice(0, 3); }, /did not return four items/],
    ['special sold out of season', c => { c.menuAt = (id, d, mo) => mod.menuAt(id, d, 12); }, /fourth item must be/], ['questions that do not cycle', c => { c.questionOn = d => mod.QUESTIONS[Math.abs(d) % 7]; }, /different questions/],
    ['regional gap', c => { c.MENU.regional[1].from = 'vapi'; }, /has 0 regional items/], ['two approach lines', c => { c.ANNOUNCE.splice(0, 1); }, /ANNOUNCE approach bkc/], ['stamp missing', c => { c.STAMPS.pop(); }, /one per station/],
    ['a Ticketless excuse without words', c => { c.TICKETLESS.excuses.pop(); }, /TICKETLESS\.excuses: must be/], ['a hint of too many words', c => { c.TICKETLESS.hints[0].text = 'One two three four five six seven eight nine ten eleven twelve thirteen.'; }, /more than 12 words/], ['a button that is too long', c => { c.TICKETLESS.buttons.stamp = 'Go to the machine by the wall and stamp your card'; }, /the limit for button/],
  ];
  let ok = true; for (const [name, plant, expect] of plants) { const c = base(); plant(c); const found = check(c, LINE, SOURCE).errors.filter(e => expect.test(e)); if (!found.length) { ok = false; console.log(`selftest: NOT FOUND: ${name}`); } }
  for (const [src, expect] of [['import x from "./y.js";\n', /an import/], ['const t = Date.now();\n', /the clock/], ['const r = Math.random();\n', /random numbers/], ['document.title = 1;\n', /a browser or Node global/]]) if (!check(base(), LINE, SOURCE + src).errors.some(e => expect.test(e))) { ok = false; console.log(`selftest: NOT FOUND in the source: ${src.trim()}`); }
  console.log(ok ? `selftest: all ${plants.length + 4} planted faults were found, and the unchanged copy passes` : 'selftest: FAILED'); return ok;
}

// ---------------------------------------------------------------- run
const args = process.argv.slice(2);
if (args.includes('--selftest')) process.exit(selftest() ? 0 : 1);
const { errors, counts, texts } = check(mod, LINE, SOURCE);
if (args.includes('--review')) {
  console.log('Read these by eye before a release:');
  for (const t of texts) if (/sabarmati|charkha|flamingo|creek|statue|chillar|play money|simulated|independent/i.test(t.text)) console.log(`  ${t.path}: ${t.text}`);
  console.log('');
}
for (const e of errors) console.log(`ERROR ${e}`);
console.log(`\ncontent-check: ${path.relative(ROOT, SRC)} against ${LINE.stations.length} stations, ${LINE.bridges.length} bridges and ${LINE.tunnels.length} tunnels in line.json`);
const pad = Math.max(...Object.keys(counts).map(k => k.length)); for (const [k, v] of Object.entries(counts)) console.log(`  ${k.padEnd(pad)}  ${v}`);
console.log(errors.length ? `\n${errors.length} error${errors.length > 1 ? 's' : ''}` : '\nok: no errors'); process.exit(errors.length ? 1 : 0);
