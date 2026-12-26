// Everything the party train says. Pure data and a few pure helpers: no imports, no DOM, no clock, no random numbers,
// so the page and the room server (a Cloudflare Worker) can both import it. Checked by `node tools/content-check.mjs`.
//
// Ids travel over the network and text does not: every entry has a short stable `id` (a-z, 0-9 and `-`), unique within its export.
// Named entries carry a hand-written id. Pools of interchangeable lines (made with `pool()`) get `<prefix>-<position>`:
// add new lines at the end, replace a retired line in place, never reorder or delete.
//
// The train is simulated, no trains run on the line yet, and the site is independent of the railway company.
// Chillar is play money. Figures in the text come from the two design briefs or public/data/line.json; the checker
// refuses a number that is not on its list of sourced figures.
//
// ---------------------------------------------------------------------------------------------------- shapes
// STATIONS   ['bkc', ... 'sabarmati']                 the 12 station ids from Mumbai northwards (the checker compares with line.json)
// STATION_NAMES { bkc: 'Mumbai', ... }                the name to show for a station id (the English names of src/ui/names.js); stationName(id) reads it
// SEASONS    { winter: [11, 12, 1, 2], summer: [4, 5, 6] }   months, a rule of the game's menu and nothing more
// LIMITS     { title, say, ... }                      the longest text allowed per kind, in characters; the checker enforces them
// ROLES      [{ id: 'driver' | 'tt' | 'pantry' | 'announcer' | 'guard', label, aka, does, shift }]   shift: true for the three jobs with shifts
// TITLES     [{ id, text }]                           names for public coaches; shown as `nameOf(titleId, tag)` = "Chai Inspector · DM"
// SAY        [{ id, text, when }]                     when: 'any' | 'tunnel' | 'station' | 'night'
// MENU       { staples, regional, specials }          items { id, name, price, line, at?, from?, to?, season? }
//              staples   always on sale
//              regional  on sale on every leg between `from` and `to` (station ids, `from` nearer Mumbai), in both directions
//              specials  on sale on the leg after a stop at one of `at`; `season` limits it to those months;
//                        the one special without `at` covers every stop whose own special is missing or out of season
// DRIVER     { controls: [{ id, label }], calls: [{ id, text, answer, when }], fail, success, stop: { mark, short, past }, record, vigilance, hornPlease, pa }
//              when: 'any' | 'tunnel-ahead' | 'in-tunnel' | 'bridge' | 'station-ahead' | 'leaving-station' | 'night' | 'full-speed'
//              placeholders in calls: {station} (station-ahead, leaving-station), {bridge} (bridge); in stop and record: {m} {station} {time}; in hornPlease: {seat}
//              fail and success are lines for the coach log after a call; stop is the log line after the station stop, by where the train came to rest
// TICKETS    { actions: [{ id: 'wave' | 'check', label }], valid: { deal }, faults: [{ id, label, tell, deal }], reactions: [{ id, label, tt }],
//              results: { wave, catch, falseCatch, bluff, missed } }
//              tell = what the TT reads on a checked ticket, deal = what the passenger is told when dealt it; placeholders {station} {time} {n}
//              reactions: label = what the passenger taps, tt = what the TT sees, with {name}
//              results: pools with {seat} {name} {km0} {km1} {station}
// PANTRY     { pours: { perfect, short, over, off }, orders, calls, labels }   orders use {item} and {seat}; `calls` are vendor calls, the only place an exclamation mark is allowed
// ANNOUNCE   [{ id, text, when, at?, bridge?, tunnel? }]   when: 'approach' | 'departure' | 'tunnel' | 'creek' | 'bridge' | 'night' | 'any'
//              approach: three per station (`at`). bridge / tunnel: the name in line.json; without one the line fits any ({bridge} is filled in)
// QUESTIONS  [{ id, text }]                           the coach question of the day
// BOTS       [{ id, name, lines }]                    simulated passengers: name is a role label, lines is a pool. Always shown as simulated
// STAMPS     [{ id, theme, fact }]                    one per station, id = station id
// WELCOME    { what, late, lateStanding, solo, platform, shift, errors }   placeholders {kmh} {time} {n} {role}; late takes the train's speed at that moment
// RULES      { notices: [{ id, title, text }], money, simulated, voice }
// LOG        { ... }                                  one-line coach log templates with {name} {station} {n} {item} {role}
//              relieved: a holder lost the job for missing calls · guardSim: nobody waved the flag · stopBonus: {n} chillar to the coach for a good stop
//              withdrawn: said to one player whose open call was taken back (the shift ended, the train arrived)
// TICKETLESS { name, roles, buttons, hints, events, excuses, sum, errors ... }   the words of the hiccup game: see the block itself
// CHAIN      { name, choose, start, roles, buttons, ask, events, sum, announcements, errors ... }   the words of Chain pulling, the second game
//
// Helpers: fill(text, values), find(list, id), pick(list, n), nameOf(titleId, tag), cleanTag(tag), seasonOf(month),
//          menuAt(lastStationId, dir, month), approachLines(stationId), questionOn(dayNumber), stationName(id)

const pool = (prefix, texts) => texts.map((text, i) => ({ id: `${prefix}-${i + 1}`, text }));
const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const k of Object.keys(o)) freeze(o[k]); } return o; };

export const STATIONS = freeze(['bkc', 'thane', 'virar', 'boisar', 'vapi', 'bilimora', 'surat', 'bharuch', 'vadodara', 'anand', 'ahmedabad', 'sabarmati']);
// The name to show for a station id: the English names of src/ui/names.js (this module imports nothing, so they are repeated here).
export const STATION_NAMES = freeze({ bkc: 'Mumbai', thane: 'Thane', virar: 'Virar', boisar: 'Boisar', vapi: 'Vapi', bilimora: 'Bilimora', surat: 'Surat', bharuch: 'Bharuch', vadodara: 'Vadodara', anand: 'Anand', ahmedabad: 'Ahmedabad', sabarmati: 'Sabarmati' });
export const SEASONS = freeze({ winter: [11, 12, 1, 2], summer: [4, 5, 6] });
export const LIMITS = freeze({ title: 26, say: 40, label: 28, item: 40, card: 90, call: 60, log: 120, ticket: 90, announce: 159, question: 80, bot: 70, botName: 46, theme: 40, fact: 140, short: 60, notice: 160, tag: 16, button: 40, does: 24 });

export const ROLES = freeze([
  { id: 'driver', label: 'Driver', aka: 'Loco pilot', does: 'Answer the cab’s calls. The computer keeps the train safe.', shift: true },
  { id: 'tt', label: 'TT', aka: 'Travelling ticket examiner', does: 'Wave on the good tickets. Check the doubtful ones.', shift: true },
  { id: 'pantry', label: 'Pantry', aka: 'Pantry car', does: 'Pour to the line and serve the coach.', shift: true },
  { id: 'announcer', label: 'Announcer', aka: 'One announcement', does: 'Pick the line the whole coach hears.', shift: false },
  { id: 'guard', label: 'Guard', aka: 'Green flag', does: 'First to wave the green flag sends the train off.', shift: false },
]);

// ---------------------------------------------------------------------------------------------------- names for public coaches
// Noun phrases only, nothing that takes an object: each must stay harmless next to any three letters.
export const TITLES = freeze([
  ['chai-inspector', 'Chai Inspector'], ['deputy-chai', 'Deputy Chai Inspector'], ['chai-scholar', 'Cutting Chai Scholar'], ['platform-chai', 'Platform Chai Regular'],
  ['window-champion', 'Window Seat Champion'], ['aisle-realist', 'Aisle Seat Realist'], ['upper-berth', 'Upper Berth Philosopher'], ['side-lower', 'Side Lower Dreamer'],
  ['platform-9', 'Platform 9 Regular'], ['bench-thinker', 'Platform Bench Thinker'], ['samosa-auditor', 'Samosa Auditor'], ['samosa-officer', 'Emergency Samosa Officer'],
  ['samosa-corner', 'Samosa Corner Specialist'], ['tunnel-whisperer', 'Tunnel Whisperer'], ['echo-tester', 'Tunnel Echo Tester'], ['bridge-counter', 'Bridge Counter'],
  ['pier-counter', 'Pier Counter'], ['km-counter', 'Kilometre Counter'], ['chart-prepared', 'Chart Prepared'], ['chart-reader', 'Reservation Chart Reader'],
  ['horn-enthusiast', 'Horn Enthusiast'], ['whistle-critic', 'Whistle Critic'], ['tiffin-diplomat', 'Tiffin Diplomat'], ['luggage-master', 'Luggage Stacking Master'],
  ['rack-architect', 'Overhead Rack Architect'], ['timetable-believer', 'Timetable Believer'], ['punctuality', 'Punctuality Optimist'], ['last-minute', 'Last Minute Boarder'],
  ['waiting-list', 'Waiting List Veteran'], ['unreserved', 'Unreserved Optimist'], ['stamp-collector', 'Station Stamp Collector'], ['souvenir-holder', 'Souvenir Pass Holder'],
  ['pantry-loyalist', 'Pantry Car Loyalist'], ['snack-timing', 'Snack Timing Expert'], ['signal-spotter', 'Signal Spotter'], ['green-flag', 'Green Flag Waver'],
  ['guards-apprentice', 'Guard’s Apprentice'], ['pilot-training', 'Loco Pilot in Training'], ['tts-favourite', 'The TT’s Favourite'], ['announcement-mimic', 'Announcement Mimic'],
  ['next-station', 'Next Station Predictor'], ['seat-42', 'Seat 42 Claimant'], ['coach-memoriser', 'Coach Number Memoriser'], ['coach-historian', 'Coach Historian'],
  ['thepla-ambassador', 'Thepla Ambassador'], ['khari-accountant', 'Khari Sing Accountant'], ['chikoo-reporter', 'Chikoo Correspondent'], ['two-minute-napper', 'Two Minute Napper'],
  ['professional-napper', 'Professional Napper'], ['armrest', 'Armrest Negotiator'], ['footrest', 'Footrest Engineer'], ['curtain-adjuster', 'Curtain Adjuster'],
  ['charger-hunter', 'Charger Hunter'], ['viaduct-poet', 'Viaduct Poet'], ['flamingo-lookout', 'Flamingo Lookout'], ['facet-admirer', 'Diamond Facet Admirer'],
  ['banyan-shade', 'Banyan Shade Seeker'], ['kite-string', 'Kite String Holder'], ['milk-drop', 'Milk Drop Spotter'], ['mango-orchard', 'Mango Orchard Dreamer'],
  ['speedometer', 'Speedometer Watcher'], ['club-249', '249 Club Member'], ['newspaper-folder', 'Newspaper Folder'], ['crossword', 'Crossword Borrower'],
  ['antakshari', 'Antakshari Opener'], ['hand-cricket', 'Hand Cricket Captain'], ['queue-former', 'Polite Queue Former'], ['bottle-cap', 'Bottle Cap Guardian'],
  ['slipper-finder', 'Lost Slipper Finder'], ['map-zoomer', 'Map Zoomer'], ['first-coach', 'First Coach Pioneer'], ['adjust-expert', 'Adjustment Expert'],
].map(([id, text]) => ({ id, text })));

// ---------------------------------------------------------------------------------------------------- one-tap lines
export const SAY = freeze([
  ['namaste', 'Namaste, coach', 'any'], ['chai', 'Chai, anyone?', 'any'], ['adjust', 'Adjust kar lo', 'any'], ['window', 'Who took the window seat?', 'any'],
  ['good-stop', 'Good stop, driver', 'any'], ['well-poured', 'Well poured', 'any'], ['tt-coming', 'TT is coming. Look innocent.', 'any'], ['samosa', 'One more samosa will not hurt', 'any'],
  ['there-yet', 'Are we there yet?', 'any'], ['next-shift', 'I will take the next shift', 'any'], ['hold-seat', 'Back in two minutes. Hold my seat.', 'any'], ['audible', 'Mic check. Am I audible?', 'any'],
  ['thanks-crew', 'Thank you, crew', 'any'], ['wake-surat', 'Wake me at Surat', 'any'], ['share', 'Tiffin is open. Help yourselves.', 'any'],
  ['dare', 'I dare you: Ticketless', 'any'], ['dare-chain', 'I dare you: Chain pulling', 'any'], ['stamp', 'Stamp time', 'station'], ['my-stop', 'This is my stop. Almost.', 'station'], ['sixty', 'Sixty seconds. Nobody wander off.', 'station'], ['platform', 'Anything from the platform?', 'station'],
  ['echo', 'Say hello to the echo', 'tunnel'], ['hum', 'Tunnel. Everybody hum.', 'tunnel'], ['night-already', 'Is it night already?', 'tunnel'],
  ['good-night', 'Good night, coach', 'night'], ['snoring', 'Who is snoring?', 'night'],
].map(([id, text, when]) => ({ id, text, when })));

// ---------------------------------------------------------------------------------------------------- the trolley
// A vegetarian trolley with no brands. Lines are the menu card. Prices: staples 2 and 4, regional 5, specials 8.
export const MENU = freeze({
  staples: [
    { id: 'cutting-chai', name: 'Cutting chai', price: 2, line: 'Half a glass, full opinion. It stays level at full speed.' },
    { id: 'samosa', name: 'Samosa', price: 4, line: 'Three corners, no loose ends. Also issued in emergencies.' },
  ],
  regional: [
    { id: 'vada-pav', name: 'Vada pav', price: 5, from: 'bkc', to: 'boisar', line: 'Born outside a railway station. It was always going to catch a train.' },
    { id: 'thepla', name: 'Thepla with chhundo', price: 5, from: 'boisar', to: 'vadodara', line: 'Honorary passenger. It has made more journeys than this train.' },
    { id: 'masala-doodh', name: 'Masala doodh', price: 5, from: 'vadodara', to: 'sabarmati', line: 'From the Milk Capital. Even the station roof is milk drops.' },
  ],
  specials: [
    { id: 'tomato-soup', name: 'Tomato soup with breadsticks', price: 8, line: 'The breadstick is original equipment. Do not attempt to bend.' },
    { id: 'misal-pav', name: 'Misal pav', price: 8, at: ['thane'], line: 'Simulated spice. Real tears not included.' },
    { id: 'sukeli', name: 'Sukeli (dried banana)', price: 8, at: ['virar'], line: 'A banana that planned ahead.' },
    { id: 'chikoo-shake', name: 'Chikoo shake', price: 8, at: ['boisar', 'bilimora'], line: 'Two GI tags on one route. The chikoo is only stating facts.' },
    { id: 'umbadiyu', name: 'Umbadiyu with green chutney and chaas', price: 8, at: ['vapi'], season: 'winter', line: 'Winter only. In summer this slot is on leave.' },
    { id: 'aam-ras', name: 'Aam ras', price: 8, at: ['bilimora'], season: 'summer', line: 'The station roof is mango orchards. We only followed the architecture.' },
    { id: 'locho', name: 'Locho', price: 8, at: ['surat'], line: 'Said to have started as khaman that went wrong. Surat’s best mistake.' },
    { id: 'undhiyu', name: 'Undhiyu with puri', price: 8, at: ['surat'], season: 'winter', line: 'The name means upside down. The train stays the right way up.' },
    { id: 'khari-sing', name: 'Khari sing', price: 8, at: ['bharuch'], line: 'One packet lasts from Bharuch to Vadodara: about 20 minutes by this timetable.' },
    { id: 'sev-usal', name: 'Sev usal', price: 8, at: ['vadodara'], line: 'Peas below, sev above, banyan shade extra.' },
    { id: 'gota', name: 'Gota with chai', price: 8, at: ['anand'], line: 'From Dakor, next door. It took a short detour to reach this trolley.' },
    { id: 'fafda-jalebi', name: 'Fafda-jalebi', price: 8, at: ['ahmedabad'], line: 'Salty and sweet on one plate. The route’s oldest partnership.' },
  ],
});

// ---------------------------------------------------------------------------------------------------- the cab
// A call never names its control, but a sensible person gets it in two seconds:
// horn = somebody should hear us, power = clear road and time to make up, coast = on time with nothing to do, brake = slower or stop, wipers = something on the glass.
export const DRIVER = freeze({
  controls: [{ id: 'horn', label: 'Horn' }, { id: 'power', label: 'Power' }, { id: 'coast', label: 'Coast' }, { id: 'brake', label: 'Brake' }, { id: 'wipers', label: 'Wipers' }],
  calls: [
    ['a-caution', 'Signal shows caution', 'brake', 'any'],
    ['a-red', 'Signal ahead is red', 'brake', 'any'],
    ['a-limit', 'The limit ahead is lower than our speed', 'brake', 'any'],
    ['a-board', 'Temporary speed restriction board ahead', 'brake', 'any'],
    ['a-tight', 'Section is clear, timetable is tight', 'power', 'any'],
    ['a-late', 'A minute late, green signals all the way', 'power', 'any'],
    ['a-below', 'Clear road, and we are below line speed', 'power', 'any'],
    ['a-climb', 'Speed is dropping on the climb, road is clear', 'power', 'any'],
    ['a-early', 'Two minutes early. No need to hurry.', 'coast', 'any'],
    ['a-pour', 'Pantry is pouring. Ease off, keep it smooth.', 'coast', 'any'],
    ['a-roll', 'On time, at line speed. Let it roll.', 'coast', 'any'],
    ['a-down', 'Gentle downhill and already at line speed', 'coast', 'any'],
    ['a-bugs', 'Bugs. So many bugs.', 'wipers', 'any'],
    ['a-rain', 'Light rain on the windscreen', 'wipers', 'any'],
    ['a-monsoon', 'The monsoon has arrived. All of it.', 'wipers', 'any'],
    ['a-bird', 'A bird has left a review on the glass', 'wipers', 'any'],
    ['a-dust', 'Dust on the glass, sun straight ahead', 'wipers', 'any'],
    ['a-workers', 'Track workers ahead, standing clear', 'horn', 'any'],
    ['a-kids', 'Children waving from a rooftop', 'horn', 'any'],
    ['a-request', 'A passenger has paid for the classic sound', 'horn', 'any'],
    ['a-cricket', 'Cricket match beside the line. Say hello.', 'horn', 'any'],
    ['t-portal', 'Tunnel portal ahead', 'horn', 'tunnel-ahead'],
    ['t-mountain', 'Mountain tunnel coming up. Announce us.', 'horn', 'tunnel-ahead'],
    ['t-echo', 'Portal in sight. The echo is waiting.', 'horn', 'tunnel-ahead'],
    ['t-staff', 'Staff at the tunnel mouth, looking the other way', 'horn', 'tunnel-ahead'],
    ['i-roll', 'Dark, level and on time. Let it roll.', 'coast', 'in-tunnel'],
    ['i-drip', 'Tunnel drip on the windscreen', 'wipers', 'in-tunnel'],
    ['i-mist', 'Mist on the glass at the tunnel mouth', 'wipers', 'in-tunnel'],
    ['i-behind', 'Clear tube ahead and we are behind the clock', 'power', 'in-tunnel'],
    ['i-exit', 'Daylight ahead, and people at the portal', 'horn', 'in-tunnel'],
    ['i-caution', 'Caution light far down the tube', 'brake', 'in-tunnel'],
    ['b-behind', '{bridge} bridge, clear ahead, a minute behind', 'power', 'bridge'],
    ['b-boat', 'Boat crew waving from the river', 'horn', 'bridge'],
    ['b-birds', 'Birds resting on the bridge rail ahead', 'horn', 'bridge'],
    ['b-spray', 'River spray on the windscreen', 'wipers', 'bridge'],
    ['b-roll', 'Over the water and on time. Let it roll.', 'coast', 'bridge'],
    ['b-far', 'Caution signal at the far end of the bridge', 'brake', 'bridge'],
    ['s-two', '{station} in two minutes and we are still fast', 'brake', 'station-ahead'],
    ['s-board', 'Stop board ahead. Passengers prefer the platform.', 'brake', 'station-ahead'],
    ['s-platform', 'Platform in sight. Time to become slower.', 'brake', 'station-ahead'],
    ['s-mark', 'The stop mark is close and getting closer', 'brake', 'station-ahead'],
    ['s-on-mark', '{station} ahead. Stop on the mark, not near it.', 'brake', 'station-ahead'],
    ['l-green', 'Doors closed. Guard shows green.', 'power', 'leaving-station'],
    ['l-dwell', 'Time is up at the platform. Signal is green.', 'power', 'leaving-station'],
    ['l-starter', 'Starter signal is green, platform is clear', 'power', 'leaving-station'],
    ['l-out', 'Clear of {station}. Line speed is a long way up.', 'power', 'leaving-station'],
    ['l-wave', 'Rolling out. A child on the platform waves.', 'horn', 'leaving-station'],
    ['l-staff', 'Pulling out. Staff working at the platform end.', 'horn', 'leaving-station'],
    ['n-dew', 'Dew on the glass. The headlight is a smear.', 'wipers', 'night'],
    ['n-moths', 'Moths have found the headlight', 'wipers', 'night'],
    ['n-roll', 'Night, level track, on time. Let it roll.', 'coast', 'night'],
    ['n-gang', 'Night gang on the track ahead, lamps swinging', 'horn', 'night'],
    ['n-yellow', 'A yellow signal glows in the dark', 'brake', 'night'],
    ['n-clear', 'Green lights to the horizon, a minute behind', 'power', 'night'],
    ['f-top', '249 on the dial and on time. Nothing to add.', 'coast', 'full-speed'],
    ['f-board', 'At line speed. Lower limit board ahead.', 'brake', 'full-speed'],
    ['f-drizzle', 'Top speed, and it has started to drizzle', 'wipers', 'full-speed'],
    ['f-insects', 'At this speed every insect is an event', 'wipers', 'full-speed'],
    ['f-crew', 'Flat out. Maintenance crew beside the line.', 'horn', 'full-speed'],
    ['f-under', 'A shade under line speed, clear road, behind time', 'power', 'full-speed'],
  ].map(([id, text, answer, when]) => ({ id, text, answer, when })),
  fail: pool('fail', [
    'The computer quietly fixed it.',
    'Autopilot took over. The driver is presumably having chai.',
    'Not quite. The train pretended not to notice.',
    'Not that time. The timetable did not flinch.',
    'That one got away. The computer caught it.',
    'The computer was a little quicker there.',
    'Autopilot says hello from the cab.',
    'The cab was asked a question. The computer answered it.',
    'No harm done. No passengers were inconvenienced.',
    'The driver hesitated. Software does not.',
    'The driver was admiring the view. Fair enough.',
    'Guard sahab has made a small note.',
  ]),
  success: pool('ok', [
    'Right call. Guard sahab approves.',
    'Clean call from the cab.',
    'Spot on. The timetable nods.',
    'Called and answered. Textbook.',
    'Correct, and with time to spare.',
    'The driver pointed, called and got it right.',
    'Good hands in the cab.',
    'Right lever, right moment.',
    'The cab is awake, and it shows.',
    'Smooth. Not a cup rattled.',
    'Correct. The computer had nothing to fix.',
    'Sharp. The coach did not feel a thing.',
  ]),
  stop: {
    mark: pool('mark', [
      'On the mark at {station}: {m} m out. The doors met their lines.',
      '{station}, {m} m from the mark. Guard sahab approves.',
      'Stopped {m} m from the mark at {station}. Not a cup rattled.',
      '{m} m off at {station}. Nobody could tell without a tape.',
    ]),
    short: pool('short', [
      'Stopped {m} m short of the mark at {station}.',
      '{station}: {m} m short. The front door enjoyed a quiet minute.',
      '{m} m short at {station}. Cautious is also a style.',
      'Pulled up {m} m early at {station}. The computer closed the gap.',
    ]),
    past: pool('past', [
      'Stopped {m} m past the mark at {station}.',
      '{station}: {m} m long. The rear coach got the better view.',
      '{m} m past the mark at {station}. Enthusiasm noted.',
      'Overshot {station} by {m} m. The computer quietly fixed it.',
    ]),
  },
  record: 'Best stop at {station} today: {m} m, {time}',
  vigilance: 'Vigilance lamp. Tap any control to show you are awake.',
  hornPlease: 'Seat {seat} paid for a horn. The cab has been told.',
  pa: pool('pa', [
    'This is your driver. We are on time. I am as surprised as you.',
    'Driver here. Everything is under control, mostly the computer’s.',
    'From the cab: the view is excellent. Carry on.',
    'This is the cab. Whoever ordered chai for the driver, thank you.',
    'Driver speaking. The horn takes requests, one at a time.',
    'From the cab: next stop coming up. I intend to hit the mark.',
  ]),
});

// ---------------------------------------------------------------------------------------------------- the TT's round
export const TICKETS = freeze({
  actions: [{ id: 'wave', label: 'Wave on' }, { id: 'check', label: 'Check' }],
  valid: { deal: 'Your ticket is valid. Act natural anyway.' },
  faults: [
    { id: 'passed', label: 'Destination already passed', tell: 'Ticket ends at {station}. We left {station} behind.', deal: 'Your stop was {station}. You missed it. Do not get caught.' },
    { id: 'wrong-way', label: 'Wrong direction', tell: 'Ticket to {station}. This train is going the other way.', deal: 'Your ticket is for the other direction. Do not get caught.' },
    { id: 'other-train', label: 'Another departure’s ticket', tell: 'Ticket is for the {time} departure. This is not it.', deal: 'Your ticket is for the {time} train. Do not get caught.' },
    { id: 'yesterday', label: 'Yesterday’s date', tell: 'Dated yesterday. A fine train. It has left.', deal: 'Your ticket is for yesterday. Do not get caught.' },
    { id: 'tomorrow', label: 'Tomorrow’s date', tell: 'Dated tomorrow. Punctual, in the wrong direction.', deal: 'Your ticket is for tomorrow. Do not get caught.' },
    { id: 'no-train', label: 'No such departure', tell: 'A {time} train. Trains leave at 12, 3, 6 and 9 only.', deal: 'Your ticket is for a {time} train. There is none. Do not get caught.' },
    { id: 'seat', label: 'Seat number beyond 50', tell: 'Seat {n}. This coach has 50 seats.', deal: 'Your ticket says seat {n}. The coach has 50. Do not get caught.' },
    { id: 'berth', label: 'A berth ticket', tell: 'Upper berth, it says. This train has only seats.', deal: 'Your ticket is for an upper berth. There are none. Do not get caught.' },
    { id: 'not-yet', label: 'Boarding point still ahead', tell: 'Boarding at {station}. We have not reached {station} yet.', deal: 'Your ticket starts at {station}, which is still ahead. Do not get caught.' },
    { id: 'same', label: 'Going nowhere', tell: 'From {station} to {station}. A short trip.', deal: 'Your ticket is from {station} to {station}. Do not get caught.' },
    { id: 'off-line', label: 'Not one of the 12 stations', tell: 'The destination is not one of this line’s 12 stations.', deal: 'Your destination is not on this line. Do not get caught.' },
    { id: 'platform', label: 'Platform ticket', tell: 'A platform ticket. It allows waving, not travelling.', deal: 'You hold a platform ticket. Do not get caught.' },
    { id: 'souvenir', label: 'Souvenir pass', tell: 'This is a souvenir boarding pass, not a ticket.', deal: 'You hold a souvenir boarding pass. Do not get caught.' },
  ],
  reactions: [
    { id: 'calm', label: 'Show it calmly', tt: '{name} holds the ticket out, calm as a timetable.' },
    { id: 'pockets', label: 'Search every pocket, slowly', tt: '{name} is searching every pocket. Slowly.' },
    { id: 'asleep', label: 'Pretend to be asleep', tt: '{name} appears to be asleep. Very asleep.' },
  ],
  results: {
    wave: pool('wave', [
      'TT waved seat {seat} on. Ticket in order.',
      'Seat {seat}: valid ticket, valid nod.',
      '{name} travels on. The TT found nothing, as there was nothing.',
      'Checked with the eyes only. Seat {seat} is clean.',
      'TT trusted seat {seat}. The trust was deserved.',
      'Seat {seat} waved on before {station}. All in order.',
      'A polite nod for {name}. The ticket was fine.',
    ]),
    catch: pool('catch', [
      'TT caught seat {seat}. Fine paid in chillar, pride in instalments.',
      '{name} was checked and found creative. Fine paid.',
      'Good catch. Seat {seat}’s ticket did not survive a second look.',
      'Seat {seat} caught near km {km0}. The TT has seen it all before.',
      '{name} pays the fine. The TT writes the receipt slowly, for effect.',
      'Caught before {station}. Seat {seat} now travels honestly.',
      'The TT asked twice. {name} ran out of pockets.',
    ]),
    falseCatch: pool('false', [
      'TT fined an honest passenger. A letter will be written.',
      'Seat {seat} had a perfectly good ticket. The TT owes an apology.',
      'False alarm at seat {seat}. The ticket was valid all along.',
      '{name} was checked for no reason and took it well. Compensation paid.',
      'The TT suspected seat {seat}. Seat {seat} was innocent and is now smug.',
      'Valid ticket, thorough TT. {name} gets compensation and the moral high ground.',
      'TT checked an honest ticket near km {km0}. The complaint book is open.',
    ]),
    bluff: pool('bluff', [
      'Seat {seat} rode ticketless from km {km0} to km {km1}. Nobody noticed.',
      '{name} was waved on with a ticket that should not have worked.',
      'Km {km0} to km {km1} on a bad ticket. Seat {seat} sends regards to the TT.',
      'The TT waved seat {seat} on. The TT should not have.',
      'Seat {seat} got through as far as {station}. The acting was excellent.',
      '{name} kept a straight face from km {km0} to km {km1}. It paid.',
      'A bad ticket passed inspection at seat {seat}. The TT may wish to sit down.',
    ]),
    missed: pool('missed', [
      'The TT walked past seat {seat} without looking. Lucky seat.',
      'No decision on seat {seat}. The TT was busy with chai.',
      'Seat {seat} was neither waved nor checked. The round moves on.',
      'The TT blinked. {name} was not examined.',
    ]),
  },
});

// ---------------------------------------------------------------------------------------------------- the pantry
export const PANTRY = freeze({
  pours: {
    perfect: pool('perfect', [
      'Perfect pour. Not a drop spilled.',
      'Poured to the line. The cup is saluting.',
      'Exactly right. The pantry makes it look easy.',
      'Full marks. The customer nodded, which is the highest honour.',
      'On the line. This is how reputations are made.',
      'A textbook cup. The trolley rolls on, proud.',
    ]),
    short: pool('low', [
      'A little short. Officially, it is a cutting.',
      'Slightly under. The customer checked the cup, then the pantry.',
      'A modest pour. The customer will finish it quickly.',
      'Short by a sip. Nobody complains about a sip. Almost nobody.',
      'Under the line. Call it a tasting portion.',
      'A cautious pour. The saucer stays dry, at least.',
    ]),
    over: pool('over', [
      'Extra strong. Customer now awake till the last station.',
      'Overfull. The saucer has been promoted to cup.',
      'Generous. The customer is holding it with both hands.',
      'A little over. The pantry calls it hospitality.',
      'Past the line. Carried to the seat very, very slowly.',
      'Full to the brim. Sipped on the spot for safety.',
    ]),
    off: pool('off', [
      'Burnt. Replaced with an emergency samosa.',
      'That was not a pour. That was an incident. Emergency samosa issued.',
      'Far off the line. The trolley has asked for a moment.',
      'The cup and the pour did not meet. Emergency samosa issued.',
      'Nowhere near. The customer admired the confidence.',
      'Missed by a distance. The pantry blames the bridge.',
    ]),
  },
  orders: pool('order', [
    'One {item}, please.',
    '{item} for seat {seat}. No hurry. Some hurry.',
    'Is the {item} fresh? One anyway.',
    '{item}, please. It is for a friend. Honestly.',
    '{item}, and a smile if it is in stock.',
    'Seat {seat} would like {item} before the next station.',
    'Same as yesterday: {item}.',
    '{item}, please. I have been patient since the last bridge.',
  ]),
  calls: pool('call', [
    'Chai, chai, garam chai!',
    'Cutting chai! Half a glass, fully hot!',
    'Samosa, samosa! Hot samosa!',
    'Trolley coming through! Mind your elbows!',
    'Platform chai! Last cups before departure!',
    'Last call before the next station!',
  ]),
  labels: {
    order: 'Order',
    pour: 'Hold to pour',
    bay: 'Chai for the bay',
    bayNote: 'One cup for everybody in the coach',
    platformChai: 'Platform chai',
    soldOut: 'Sold out till the next station',
    tasted: 'Added to your thali',
    simulatedTrolley: 'The trolley is simulated for now',
  },
});

// ---------------------------------------------------------------------------------------------------- the announcer
const ann = (id, when, text, more) => ({ id, when, text, ...more });
export const ANNOUNCE = freeze([
  // approaching a station: three to choose from, at least one of them a plain fact
  ann('ap-bkc-1', 'approach', 'Next station, Mumbai. Bandra Kurla Complex is the only underground station on this line. We arrive from below.', { at: 'bkc' }),
  ann('ap-bkc-2', 'approach', 'Mumbai in two minutes. Passengers who slept through the tunnel may now pretend they saw it.', { at: 'bkc' }),
  ann('ap-bkc-3', 'approach', 'Mumbai, last stop. Kindly check under the seat for bags, tiffins and unfinished arguments.', { at: 'bkc' }),
  ann('ap-thane-1', 'approach', 'Next station, Thane. India’s first passenger train also came here, in 1853. It took a little longer.', { at: 'thane' }),
  ann('ap-thane-2', 'approach', 'Thane in two minutes. Thane Creek is a flamingo sanctuary and a Ramsar site. Please wave quietly.', { at: 'thane' }),
  ann('ap-thane-3', 'approach', 'Thane. Sixty seconds on the platform. Choose your goodbyes accordingly.', { at: 'thane' }),
  ann('ap-virar-1', 'approach', 'Next station, Virar. The station’s design theme is winds from the mountain. Hold on to your boarding pass.', { at: 'virar' }),
  ann('ap-virar-2', 'approach', 'Virar in two minutes. Everyone has a seat. Regular commuters may need a moment.', { at: 'virar' }),
  ann('ap-virar-3', 'approach', 'Virar. We stop for 60 seconds, which is enough for one long goodbye or two short ones.', { at: 'virar' }),
  ann('ap-boisar-1', 'approach', 'Next station, Boisar. Tarapur, India’s first commercial nuclear power station, has been its neighbour since 1969.', { at: 'boisar' }),
  ann('ap-boisar-2', 'approach', 'Boisar in two minutes. This is chikoo country: the Dahanu Gholvad chikoo carries a GI tag. The pantry is aware.', { at: 'boisar' }),
  ann('ap-boisar-3', 'approach', 'Boisar. Kindly wake the passenger who said “wake me at Boisar”.', { at: 'boisar' }),
  ann('ap-vapi-1', 'approach', 'Next station, Vapi. The station’s design theme is speed. We will, respectfully, slow down for it.', { at: 'vapi' }),
  ann('ap-vapi-2', 'approach', 'Vapi in two minutes. The Daman Ganga bridge near the station is 360 m long.', { at: 'vapi' }),
  ann('ap-vapi-3', 'approach', 'Vapi. If this is your stop, this is your announcement. If not, as you were.', { at: 'vapi' }),
  ann('ap-bilimora-1', 'approach', 'Bilimora. The station is designed around mango orchards. Out of season, passengers are requested to use imagination.', { at: 'bilimora' }),
  ann('ap-bilimora-2', 'approach', 'Next station, Bilimora. The Amalsad chikoo got its GI tag in 2025. It is still getting used to the attention.', { at: 'bilimora' }),
  ann('ap-bilimora-3', 'approach', 'Bilimora in two minutes. Please return all borrowed window seats before arrival.', { at: 'bilimora' }),
  ann('ap-surat-1', 'approach', 'Surat in two minutes. About nine in ten of the world’s diamonds are cut and polished here. Kindly do not ask the pantry for samples.', { at: 'surat' }),
  ann('ap-surat-2', 'approach', 'Next station, Surat. The station’s design theme is a diamond facet. Looking is free.', { at: 'surat' }),
  ann('ap-surat-3', 'approach', 'Surat. Passengers who promised to eat only a little here, your moment has come.', { at: 'surat' }),
  ann('ap-bharuch-1', 'approach', 'Next station, Bharuch, also called Peanut City. The pantry has been informed and is shelling as fast as it can.', { at: 'bharuch' }),
  ann('ap-bharuch-2', 'approach', 'Bharuch in two minutes. The Golden Bridge here dates from 1881. This line’s Narmada bridge is 1,366 m long.', { at: 'bharuch' }),
  ann('ap-bharuch-3', 'approach', 'Bharuch. The station’s design theme is cotton weaving. Please do not pull any loose threads.', { at: 'bharuch' }),
  ann('ap-vadodara-1', 'approach', 'Vadodara, named for its banyan trees. The station is designed like one. Shade is included.', { at: 'vadodara' }),
  ann('ap-vadodara-2', 'approach', 'Next station, Vadodara. Passengers meeting someone under the banyan, please say which root.', { at: 'vadodara' }),
  ann('ap-vadodara-3', 'approach', 'Vadodara in two minutes. We stop for 60 seconds. The banyan took longer.', { at: 'vadodara' }),
  ann('ap-anand-1', 'approach', 'Anand, the Milk Capital of India. The pantry confirms the chai situation is under control.', { at: 'anand' }),
  ann('ap-anand-2', 'approach', 'Next station, Anand. The cooperative movement here began in 1946. The station roof is designed as milk droplets.', { at: 'anand' }),
  ann('ap-anand-3', 'approach', 'Anand in two minutes. Those getting down, kindly finish your chai. Those staying, kindly order one.', { at: 'anand' }),
  ann('ap-ahmedabad-1', 'approach', 'Next station, Ahmedabad, India’s first UNESCO World Heritage City, listed in 2017. Please alight with suitable dignity.', { at: 'ahmedabad' }),
  ann('ap-ahmedabad-2', 'approach', 'Ahmedabad in two minutes. The station’s design draws on kites and the Sidi Saiyyed lattice. Look up.', { at: 'ahmedabad' }),
  ann('ap-ahmedabad-3', 'approach', 'Ahmedabad. Kindly check that you have your bag, your phone and whoever you boarded with.', { at: 'ahmedabad' }),
  ann('ap-sabarmati-1', 'approach', 'Sabarmati, the far end of a 508 km line. Thank you for riding a train that is not running yet. We will tell you when it is.', { at: 'sabarmati' }),
  ann('ap-sabarmati-2', 'approach', 'Next station, Sabarmati. The station’s design theme is the charkha, the spinning wheel.', { at: 'sabarmati' }),
  ann('ap-sabarmati-3', 'approach', 'Sabarmati in two minutes. This is the last stop. Please take your belongings and your stamp.', { at: 'sabarmati' }),

  // leaving a station
  ann('dep-doors', 'departure', 'Doors closing. Please keep hands, bags and opinions inside the coach.'),
  ann('dep-flag', 'departure', 'The guard has shown the green flag. The flag has been looking forward to this.'),
  ann('dep-pointed', 'departure', 'The driver has pointed at the signal and said it aloud. In a 1994 Japanese study this habit cut mistakes by almost 85%. It also looks very good.'),
  ann('dep-seats', 'departure', 'We are moving. Passengers still standing in the aisle have now chosen the aisle.'),
  ann('dep-next', 'departure', 'Departed on time. Whoever was still buying snacks on the platform, we salute your optimism.'),
  ann('dep-bkc', 'departure', 'Mumbai BKC is the only underground station on this line. Mind the step, and the 21 km tunnel after it.', { at: 'bkc' }),

  // tunnels
  ann('tun-long', 'tunnel', 'We are entering a 21 km tunnel. Window-seat passengers, thank you for your sacrifice.', { tunnel: 'Undersea tunnel' }),
  ann('tun-short', 'tunnel', 'Mountain tunnel ahead. If you blink, you will have to take our word for it.'),
  ann('tun-view', 'tunnel', 'Tunnel. Conversations may continue. The view will resume shortly.'),
  ann('tun-echo', 'tunnel', 'We are in a tunnel. Passengers are requested to test the echo one at a time.'),
  ann('creek-flamingo', 'creek', 'For the next 7 km we are under Thane Creek. In winter there are flamingos above us. They cannot see us either.'),
  ann('creek-fish', 'creek', 'We are now under Thane Creek. 7 km of this tunnel run below it. The fish have right of way.'),
  ann('creek-dry', 'creek', 'Thane Creek is directly above us. The chai remains the only liquid in this coach.'),

  // bridges named in line.json; lines without `bridge` fit any of them
  ann('br-narmada-1', 'bridge', 'We are crossing the Narmada. The Statue of Unity stands about 90 km up this river. You cannot see it from here. We mention it out of honesty.', { bridge: 'Narmada' }),
  ann('br-narmada-2', 'bridge', 'The Narmada. This bridge is 1,366 m long. Window seats, this is your moment.', { bridge: 'Narmada' }),
  ann('br-daman-ganga', 'bridge', 'We are crossing the Daman Ganga on a bridge 360 m long. Vapi is the station next to it.', { bridge: 'Daman Ganga' }),
  ann('br-vaitarna', 'bridge', 'We are crossing the Vaitarna. The bridge is 2,320 m long, so there is time to look twice.', { bridge: 'Vaitarna' }),
  ann('br-tapi', 'bridge', 'We are crossing the Tapi. The bridge under us is 720 m long. Surat is the nearest station.', { bridge: 'Tapi' }),
  ann('br-mahi', 'bridge', 'We are crossing the Mahi on a bridge 720 m long. That is about ten seconds at full speed. Look now.', { bridge: 'Mahi' }),
  ann('br-sabarmati', 'bridge', 'We are crossing the Sabarmati river. The last station on the line shares its name.', { bridge: 'Sabarmati' }),
  ann('br-any-1', 'bridge', 'We are crossing the {bridge}. Window seats, please look out on behalf of the aisle.'),
  ann('br-any-2', 'bridge', 'River below: the {bridge}. The kid counting bridges may add one.'),
  ann('br-girder', 'bridge', 'Each girder under us is 40 m long and weighs 970 tonnes. Please do not jump. It makes no difference, but it is polite.'),

  // night
  ann('night-mirror', 'night', 'It is night outside. The window has become a mirror. Wave at yourself. Everyone does.'),
  ann('night-lights', 'night', 'Town lights on the horizon. Somebody over there is also still awake.'),
  ann('night-snore', 'night', 'Night service. Snoring is permitted at conversational volume.'),
  ann('night-chai', 'night', 'It is late. The pantry reminds you that chai does not check the clock.'),

  // any time
  ann('any-simulated', 'any', 'Yatrigan kripya dhyan dein. This train is simulated. The excitement is real.'),
  ann('any-chain', 'any', 'There is no chain to pull on this train. Passengers are requested to pull only each other’s legs.'),
  ann('any-berths', 'any', 'Upper berth passengers, please note: there are no berths. Everybody has to stay awake and enjoy.'),
  ann('any-tt', 'any', 'The TT is on the round. Kindly keep your boarding pass and your best smile ready.'),
  ann('any-chai', 'any', 'Chai is being served. At this speed it reaches you before it cools. Not a drop spilled.'),
  ann('any-adjust', 'any', 'Thoda adjust kar lo. A new passenger has boarded. The window seat may be taken in turns, like at home.'),
  ann('any-sixty', 'any', 'This train stops for exactly 60 seconds. Vendor negotiations must be concluded in 55.'),
  ann('any-tiffin', 'any', 'Somebody in this coach has opened a tiffin. Sharing is not compulsory. It is, however, tradition.'),
  ann('any-twelve', 'any', 'This line has 12 stations and this train stops at every one. Nobody is left out.'),
  ann('any-clock', 'any', 'This train runs by the clock in India. If you are late, it has already left. It bears no grudge.'),
]);

// ---------------------------------------------------------------------------------------------------- the coach question of the day
export const QUESTIONS = freeze([
  ['window-aisle', 'Window or aisle, and defend it.'],
  ['chai-sugar', 'Chai: with sugar, without, or “whatever is coming”?'],
  ['first-train', 'Your earliest train memory, in one sentence.'],
  ['tiffin', 'What goes into your ideal train tiffin?'],
  ['platform-snack', 'Best thing you ever ate on a platform?'],
  ['sleep', 'Can you sleep on a train? Prove it or deny it.'],
  ['superpower', 'One railway superpower: always a seat, or never late?'],
  ['longest', 'Longest journey you have made, and would you repeat it?'],
  ['window-song', 'Which song belongs to a train window?'],
  ['two-hours', 'You have 2 hours 37 minutes. Book, music or staring?'],
  ['neighbour', 'Describe your ideal seat neighbour in three words.'],
  ['left-behind', 'Strangest thing you have left behind on a journey?'],
  ['packing', 'Do you pack the night before or the hour before?'],
  ['early', 'Reach the station an hour early, or sprint? Confess.'],
  ['horn-voice', 'Describe this train’s horn using only your voice.'],
  ['name-train', 'Give this train a name. One try each.'],
  ['extra-stop', 'If this train made one extra stop, where and why?'],
  ['bridge-tunnel', 'Bridges or tunnels?'],
  ['home-station', 'Describe your home station in one word.'],
  ['announce-voice', 'Do your best station announcement voice.'],
  ['too-many', 'How many cups of chai is too many? Trick question.'],
  ['samosa-corner', 'Samosa: corner first or middle first?'],
  ['count', 'What do you count from a train window?'],
  ['monsoon-winter', 'Monsoon journey or winter journey?'],
  ['berth', 'Upper berth or lower berth, on trains that have them?'],
  ['antakshari', 'Antakshari: which letter do you dread?'],
  ['strangers', 'Talking to strangers on trains: yes, no, or only with snacks?'],
  ['morning-night', 'Morning train or night train?'],
  ['bring-back', 'What would you bring back from the last station?'],
  ['drive-or-pour', 'Would you rather drive the train or run the pantry?'],
  ['strict-soft', 'As TT, are you strict or soft? Be honest.'],
  ['next-station', 'Without looking: which station comes next?'],
  ['saved-hours', 'What would you do with the hours a fast train saves?'],
  ['smell', 'Which smell means “railway station” to you?'],
  ['sound', 'Best sound on a train journey?'],
  ['pretend-read', 'What do you pretend to read on a train?'],
  ['four-percent', 'Phone at 4% and no charger. Who gets the last message?'],
  ['travel-skill', 'A skill you learnt only because of travel?'],
  ['train-friend', 'Ever made a friend on a train? Thirty-second version.'],
  ['share-food', 'Sharing food with the coach: what do you bring?'],
  ['late-train', 'What do you do when a train is late? Options, please.'],
  ['longest-wait', 'Longest you have waited on a platform, and for what?'],
  ['child-dream', 'As a child, which job on a train did you want?'],
  ['best-view', 'Best view you have had from a moving window?'],
  ['one-rule', 'One rule you would add to every coach.'],
  ['bag-pillow', 'Bag as a pillow: genius or last resort?'],
  ['goodbye', 'Do you wave from the platform or make a quick exit?'],
  ['nap-estimate', 'Estimate: how long before somebody here naps?'],
  ['hand-cricket', 'Hand cricket: which number do you always open with?'],
  ['kite', 'Have you ever flown a kite well? Any witnesses?'],
  ['fruit', 'Name a fruit worth getting off the train for.'],
  ['first-stop', 'Which of the 12 stations would you get off at first?'],
  ['coach-song', 'One song the whole coach should know.'],
  ['quiet-talking', 'Quiet coach or talking coach?'],
  ['after-arrival', 'First thing you do after a long journey?'],
  ['pass-time', 'Crossword, podcast, or looking out of the window?'],
  ['never-fast', 'Something that should never be fast?'],
  ['much-faster', 'Something that should be much faster than it is?'],
  ['useless-fact', 'Teach the coach one useless fact.'],
  ['weather', 'What is the weather at your own window right now?'],
  ['lucky-seat', 'Lucky seat number, and why that one?'],
  ['fun-trip', 'Last trip you took just for fun?'],
  ['looks-easy', 'Which job on a train looks easy but is not?'],
  ['chai-time', 'At what time of day is chai best? Wrong answers welcome.'],
  ['walk-train', 'Do you walk the length of the train or stay put?'],
  ['bags', 'One bag or five? Explain yourself.'],
  ['headphones', 'Headphones in or ears open?'],
  ['guess-speed', 'Without looking, guess our speed right now.'],
].map(([id, text]) => ({ id, text })));

// ---------------------------------------------------------------------------------------------------- simulated passengers
// Habits, never communities. Always labelled as simulated, never shown with an online dot.
export const BOTS = freeze([
  ['faster-route', 'The uncle who knows a faster route', [
    'By road it is quicker. I have never tried, but it is.',
    'They should have asked me before choosing this route.',
    'In my day this journey took much longer. It was better.',
    'There is a shortcut after the next river. Nobody listens.',
    'I told the driver my route. The driver said it is a railway.',
    'On time again. Suspicious.',
  ]],
  ['bridge-kid', 'The kid counting bridges', [
    'That was a bridge. I have lost count. Starting again.',
    'Is this one a bridge or a viaduct? Does a viaduct count?',
    'There are 25 bridges on the list. I am checking every one.',
    'Nobody talk. I am counting.',
    'Tunnels do not count. I asked.',
    'That river was a big one. It counts as one. I checked the rules.',
  ]],
  ['snorer', 'The snorer', [
    'Zzz.',
    'Not sleeping. Resting the eyes.',
    'Zzz. Hm? Is it Surat? Zzz.',
    'Wake me at the last station. Not before.',
    'I was listening. Carry on.',
  ]],
  ['tiffin', 'The passenger with the four-tier tiffin', [
    'Take one. Take two. Nobody counts on a train.',
    'Tier three is still warm. Who is brave?',
    'Nobody leaves this coach hungry. That is my timetable.',
    'I packed for six. We are six. This is not a coincidence.',
    'Pass it down. It comes back empty or it does not come back.',
    'The pickle is on the top tier. Handle with respect.',
  ]],
  ['loud-call', 'The one on a very loud phone call', [
    'Hello? Hello. I am on the train. On the train.',
    'Can you hear me? I can hear me.',
    'We are in a tunnel. I said a tunnel. Tunnel.',
    'I will call you back. No, you call me. No, I will.',
    'Yes, the fast one. Yes, it is fast. I am telling you.',
    'Network is gone. Now everybody can relax.',
  ]],
  ['window-negotiator', 'The window seat negotiator', [
    'Only till the next station. Then you can have it back.',
    'I get dizzy in the aisle. It is a known condition of aisles.',
    'You had the window through the tunnel. That does not count.',
    'Let us be fair: you take the armrest, I take the view.',
    'Adjust kar lo. There is room for one more opinion.',
    'I am not asking for the seat. I am asking for the window.',
  ]],
  ['exam', 'The student with an exam tomorrow', [
    'I am revising. This is what revising looks like.',
    'One more chapter by the next station. Same plan as last time.',
    'Quiz me. No, not that topic.',
    'If the train is on time, I am not. That is the problem.',
    'I study best with chai. Evidence is still being collected.',
  ]],
  ['first-timer', 'The first-time rider', [
    'Is it always this smooth?',
    'Are we moving? We are moving. I could not tell.',
    'Where does the chai trolley start from? Asking for planning.',
    'I took a picture of the seat. And of the window. And of the door.',
    'Twelve stations. I intend to stay awake for all of them.',
    'Was that a station? That was quick.',
  ]],
  ['timetable-expert', 'The timetable expert', [
    'This train leaves Mumbai at 12 and 6. I know it by heart.',
    'Sixty seconds at every stop. I have timed it.',
    'From Sabarmati it leaves at 3 and 9. Ask me anything.',
    'We are on time to the second. I checked twice.',
    'The whole trip takes 2 hours 37 minutes. I rounded down.',
    'Next stop in a few minutes. I could be more exact. Shall I?',
  ]],
  ['charger-hunter', 'The charger hunter', [
    'Is anybody using that socket? Asking for a phone at 4%.',
    'I only need it for ten minutes. Twenty at most.',
    'Low battery mode. I am also in low battery mode.',
    'Who has a cable? Any cable. I will make it fit.',
    'It is charging. Nobody move.',
  ]],
].map(([id, name, lines]) => ({ id, name, lines: pool(id, lines) })));

// ---------------------------------------------------------------------------------------------------- station stamps
// theme: the station's design theme where the briefs give one, otherwise a motif from a verified fact (bkc, thane, boisar).
export const STAMPS = freeze([
  { id: 'bkc', theme: 'Underground', fact: 'Mumbai’s station at Bandra Kurla Complex is the only underground station on the line.' },
  { id: 'thane', theme: 'The first train', fact: 'India’s first passenger train ran from Bori Bunder to Thane on 16 April 1853, a trip of 34 km.' },
  { id: 'virar', theme: 'Winds from the mountain', fact: 'The station’s design theme is winds from the mountain.' },
  { id: 'boisar', theme: 'Chikoo', fact: 'The Dahanu Gholvad chikoo carries a GI tag. Tarapur, India’s first commercial nuclear power station (1969), is nearby.' },
  { id: 'vapi', theme: 'Speed', fact: 'The station’s design theme is speed. The Daman Ganga bridge near it is 360 m long.' },
  { id: 'bilimora', theme: 'Mango orchards', fact: 'The station is designed around mango orchards. The Amalsad chikoo got its GI tag in 2025.' },
  { id: 'surat', theme: 'Diamond facet', fact: 'About nine in ten of the world’s diamonds are cut and polished in Surat.' },
  { id: 'bharuch', theme: 'Cotton weaving', fact: 'Called Peanut City. The Golden Bridge dates from 1881, and the line’s Narmada bridge is 1,366 m long.' },
  { id: 'vadodara', theme: 'Banyan tree', fact: 'Vadodara is named for its banyan trees, and the station is designed like one.' },
  { id: 'anand', theme: 'Milk droplets', fact: 'Anand is the Milk Capital of India. The cooperative movement here began in 1946.' },
  { id: 'ahmedabad', theme: 'Kites and the Sidi Saiyyed lattice', fact: 'Ahmedabad is India’s first UNESCO World Heritage City, listed in 2017.' },
  { id: 'sabarmati', theme: 'Charkha', fact: 'The station’s design theme is the charkha, the spinning wheel.' },
]);

// ---------------------------------------------------------------------------------------------------- the boarding card and the small print
export const WELCOME = freeze({
  what: [
    'A simulated train runs this line by the clock in India. Board it with other people.',
    'Share a coach, talk, and take a short shift as driver, TT or pantry.',
  ],
  late: 'Boarding a train at {kmh} km/h is only possible in a simulation. Welcome aboard.',
  lateStanding: 'The train is at the platform. Step in.',
  solo: {
    alone: 'Just you and the crew for now',
    invite: 'Five seats free. Send the link.',
    inviteN: '{n} seats free. Send the link.',
    crew: 'The crew is simulated. Take any job you like.',
    record: 'Today’s records are in the coach log. Beat one.',
  },
  platform: {
    waiting: 'At the platform. Departs in {time}.',
    chai: 'Platform chai is open',
    hands: 'Raise a hand for the first shift',
    chart: 'Chart prepared. The first crew has been drawn.',
    publicCoach: 'Join a public coach',
    privateCoach: 'Start a private coach',
    code: 'Enter a coach code',
    codeNote: 'Same train. Share the code only with people you know.',
    name: 'Pick a title and up to 3 letters',
    aboard: '{n} aboard this train',
  },
  shift: {
    up: 'You’re up',
    offer: 'Your turn as {role}. Take it?',
    left: '30 seconds left',
    renewed: 'Nobody is waiting. Your shift carries on.',
    over: 'Shift over. Thank you, {role}.',
    next: '{role}: you’re next, about {time}',
    queued: 'You are on the chart for {role}',
    passed: 'You missed your turn. Back of the queue.',
    relieved: 'Three calls missed. Relieved for a minute.',
    cover: 'Simulated staff are covering {role}',
    lapsed: 'You missed the offer. Your hand is down.',
  },
  errors: {
    full: 'That coach is full. You have a seat in the next one.',
    fullPrivate: 'This private coach is full.',
    otherTab: 'You are riding in another tab. This one has stepped off.',
    code: 'No coach with that code. Check it, or start a new one.',
    offline: 'Cannot reach the coach. You can still ride today’s train.',
    reconnecting: 'Reconnecting to the coach',
    version: 'The train has been updated. Reload for the new version.',
  },
});

export const RULES = freeze({
  notices: [
    { id: 'simulated', title: 'A simulated train', text: 'This train is simulated. No trains run on this line yet, and this site is independent of the railway company.' },
    { id: 'play-money', title: 'Play money', text: 'Chillar is play money. It cannot be bought or cashed out, and every wallet starts again at each departure.' },
    { id: 'be-kind', title: 'Be kind', text: 'Real people are in this coach. Tap a name to mute anyone for yourself. Tap Leave to get off at any time.' },
  ],
  money: 'Play money: cannot be bought or cashed out',
  simulated: 'Simulated',
  voice: {
    off: 'Your mic is off until you turn it on',
    ask: 'Talk to the coach? Your browser will ask for the mic.',
    connecting: 'Connecting voice',
    failed: 'No voice on this network. One-tap lines still work.',
    mute: 'Mute for me',
    unmute: 'Unmute',
    coachMuted: 'The coach has muted your mic for this trip.',
    muteNote: 'If two riders mute the same person, the coach mutes them for the trip.',
  },
});

// ---------------------------------------------------------------------------------------------------- coach log
export const LOG = freeze({
  boarded: '{name} boarded',
  left: '{name} got down',
  stamp: 'Stamped: {station}. {n} of 12 in your book.',
  stationPay: 'Aboard at {station}: {n} chillar for everyone.',
  treat: '{name} bought {item} for the bay.',
  announcer: '{name} made the announcement.',
  guard: '{name} waved the green flag. Departure approved.',
  horn: '{name} asked for the horn. Granted.',
  roleTaken: '{name} is now {role}',
  roleSim: 'Simulated staff took over as {role}',
  arrived: 'Arrived at {station}. Wallets close here. Stamps are yours to keep.',
  relieved: '{name} missed three calls and is relieved as {role}.',
  guardSim: 'Nobody waved the flag. The simulated guard did.',
  stopBonus: 'A fine stop at {station}: {n} chillar for the rest of the coach.',
  withdrawn: 'That call was withdrawn. Nothing counted.',
});

// ---------------------------------------------------------------------------------------------------- Ticketless, the hiccup game
// The words of src/party/ticketless.js; the ids are those of ticketless-shared.js. Most lines were tested as they stand in playlab/games/ticketless: change them with care.
// {who} is a rider, {coach} one of `coaches`, {n} and {sec} whole numbers. Exclamation marks and a few words in capitals are allowed here: it is a chase.
export const TICKETLESS = freeze({
  name: 'Ticketless',
  tool: { play: 'Play', long: 'Play a game' },
  coaches: { games: 'Games room', adda: 'Adda', dining: 'Dining car' }, // coaches 3, 4 and 5 of coaches.js
  names: { 'faster-route': 'Shortcut Uncle', 'bridge-kid': 'Bridge Kid', snorer: 'Snorer', tiffin: 'Tiffin', 'loud-call': 'Loud Call', 'window-negotiator': 'Window Seat', exam: 'Exam Student', 'first-timer': 'First-timer', 'timetable-expert': 'Timetable', 'charger-hunter': 'Charger Hunter' }, // the simulated passengers, short enough for a button
  you: 'You', somebody: 'Somebody',
  join: { title: 'Ticketless starts. Join?', text: '{who} wears the TT cap. Some riders have no ticket, and they hiccup.', yes: 'Join', no: 'Not now', wait: 'You are in. It starts in {sec}.', with: 'You are in, with {n} more. It starts in {sec}.', late: 'Join the next round' },
  roles: {
    tt: { title: 'You are the TT', line: 'Two hiccups = no ticket: check them.', now: '{checks}, {whistles} left' },
    wt: { title: 'You have NO ticket', line: 'Stamp in {n} coaches, or keep away from the TT till the end.', now: 'Stamps {have} of {n}, or keep away from the TT till the end' },
    pakka: { title: 'You have a ticket', line: 'Your side: the riders without one. +{team} if one gets away. Block doors, fake a hiccup.', now: 'Your side: the riders without one. +{team} if one gets away' },
    safe: { title: 'Bach gaye!', line: 'You got away: +{team} for all riders. Now block doors for the others.', now: 'You are safe. Block doors for the others' },
    caught: { title: 'You are caught', line: 'You serve chai now. Help a friend: block a door against the TT.', now: 'You serve chai. Block doors for a friend' },
    watch: { title: 'Ticketless, round {n}', line: 'You are watching this round. The next one is open to you.', now: 'You are watching this round' },
  },
  where: { here: 'TT {who} is in this coach!', next: 'TT {who}: next door, {coach}', far: 'TT {who}: in the {coach}' }, // a rider's banner
  card: { job: 'Serves chai now', wait: 'And the excuse is ...', paid: 'Your samosa: +{n}' }, // everybody sees a catch
  start: { lines: ['Riders with no ticket hiccup: HIC!', 'The TT hears it, comes and checks them.', 'No ticket? Stamp in {n} coaches, or keep away from the TT till the end.'], go: 'Start the round' }, // before the first game on a device
  away: { out: 'Ticketless is running: go Inside.', loading: 'Ticketless is running: you are on your way in.' },
  count: { check: '{n} wrong check', checks: '{n} wrong checks', whistle: '{n} whistle', whistles: '{n} whistles' },
  buttons: {
    check: 'Check {who}', checksLeft: '{checks} left', near: 'Walk to {who}', nearIn: 'In the {coach}', coming: 'Walking to {who}', early: 'First check in {sec} s', listen: 'Listen: walk the coaches', listenTo: 'To the {coach}', listenHic: 'A hiccup: {coach}', listenStamp: 'A stamp: {coach}', listenWay: 'Listening', listenHere: 'Listen here', listenHereWhy: 'Somebody hiccuped in this coach', shown: 'Has shown you a ticket', checking: 'Checking {who}', checkingWhy: 'You stay close by yourself', none: 'No checks left',
    fake: 'Fake a hiccup', fakeWhy: 'Once. The TT must be near', stamp: 'Go and stamp', stampSmall: 'Stamp', stampIn: 'In the {coach}, +{pay}', stampNext: 'Done here. Next: {coach}', stampWalk: 'Walking there', stampRisk: 'Risk it and stamp', stampRiskIn: 'The TT is there: {coach}', stampThere: 'The TT is in the {coach} now', stampTurn: 'Go to the {coach}', stampStop: 'Stop here', stampShut: '{coach}: shut for {sec} s', stamped: 'All {n} coaches stamped', stand: 'Stand still', standing: 'Stamping your card',
    block: 'Block the door', blockTo: 'To the {coach}', blockSoon: 'Next block in {sec} s',
    whistle: 'Whistle', whistleWhy: 'Shuts the doors of this coach', bolt: 'Bolt', tip: 'Snitch', tipWhy: 'Tell the TT who has no ticket', tipSell: 'Or sell one out: +{samosa}', give: 'Give my ticket', giveTo: 'To {who}', run: 'Bolt now', runWhy: 'Run: no check can catch you for {sec} s', off: 'Run away', offWhy: 'Get away from the TT',
  },
  hints: [
    { id: 'wrong', text: 'That check is gone. Watch a little longer before the next one.' },
    { id: 'whistle', text: 'Whistle = nobody walks out. Watch who hiccups, then check.' },
    { id: 'nextdoor', text: 'A hiccup next door: real or fake? Go and look.' },
    { id: 'flash', text: 'Riders stamp for a ticket or for chillar. Go and look.' },
    { id: 'bolt', text: 'The TT is here. Bolt, and no check can catch you.' },
    { id: 'fake', text: 'The TT can hear you now: a good moment to fake.' },
    { id: 'stamp', text: 'The TT sees in which coach you stamp. Then move on.' },
    { id: 'pass', text: 'You can give your ticket to a friend who has none. Then you are the one hiccuping.' },
    { id: 'block', text: 'The TT is near: block a door, and a friend can run.' },
  ],
  labels: { hic: 'HIC!', thunk: 'THUNK!', bolt: 'Bolt!', caught: 'CAUGHT!', times: 'Hic x{n}', whistle: 'SEETI!', bare: 'Has no ticket', blocked: 'Blocked {sec} s', shut: 'Shut {sec} s', staff: 'Staff only' },
  events: {
    ask: 'Ticket dikhaiye!', ring: 'The TT checks {who}', ringYou: 'Ticket dikhaiye! Run away, or bolt.', ringTicket: 'You have a ticket. Stay, let the TT waste a check.', ran: '{who} got away from the TT', ranTT: '{who} got away. No check is spent.', ranYou: 'You got away from the TT', whyBolt: '{who} bolted. That works once a round.', whyRan: '{who} walked out of reach. No check is spent.', whyShut: 'The door was shut between you and {who}. No check is spent.', farTT: '{who} is still too far. Stay close and press again.', bolted: '{who} bolts!', boltYou: 'You run! No check can catch you for {sec} s.',
    hicYou: 'HIC! The TT heard you. Your hiccups heard: {n}.', hicBeside: 'HIC! The TT is next door and heard it, but not who.', hicFar: 'HIC! The TT is not near: nobody heard.', hicWho: 'HIC! {who}, in the {coach}.', hicNext: 'HIC! Somebody in the {coach}.', goThere: 'Tap to go there.',
    valid: 'Valid ticket. Happy journey.', validTT: '{who} has a ticket. That check is spent.', validPass: '{who} has a ticket now: a friend passed it over.', validStamps: '{who} has a ticket now: earned with {n} stamps.', validEither: '{who} has a ticket now: from a friend, or from {n} stamps.', validYou: 'The TT found your ticket. One check less!', caught: '{who} is caught: no ticket', caughtYou: 'Pakde gaye! You are caught. Pick your excuse.', excuse: '{who}: “{text}”',
    whistle: 'SEETI! The doors of the {coach} are shut.', block: '{who} blocks a door against the TT', blockYou: 'You hold the door to the {coach} for {sec} s', blockFar: 'From here you hold the {coach} door: {sec} s', blockHeld: 'The TT was held up at your door', blockSome: 'Somebody was held up at your door', blockNone: 'Nobody came to your door this time', stampYou: 'THUNK! +{pay} chillar. Stamps {have} of {n} coaches.', safe: 'Bach gaye! {n} stamps: you are safe.', flash: 'Somebody has just stamped in the {coach}',
    tip: 'Somebody snitched on {who}, now in the {coach}.', tipFar: 'Somebody snitched on {who}.', tipped: 'The TT heard you: {who}', tipPaid: '{who} was caught: +{samosa}', tipSafe: '{who} got a ticket: no samosa', tipHad: '{who} has a ticket: no samosa', tipLeft: '{who} has left: no samosa', notIn: '{who} is not playing this round', tt: '{who} wears the TT cap now', left: '{who} has left the round', out: 'You are out of this round',
    pass: 'A ticket changed hands in the {coach}.', gave: 'You gave your ticket to {who}. Now YOU hiccup.', got: 'A friend gave you a ticket. You are out of danger.',
    staff: 'Staff only during Ticketless', shut: 'The TT whistled: this door is shut for {sec} s', blocked: '{who} holds this door shut',
  },
  excuseCard: { title: 'Pakde gaye! Pick your excuse.', note: 'The whole train hears it.' },
  tip: { title: 'Snitch on a rider', text: 'Once a round. If the TT then catches them, you get +{samosa} for a samosa, but you lose the +{team} that all riders get when one gets away.', none: 'Nobody is left to snitch on.', no: 'Keep quiet' },
  help: { title: 'Ticketless', lines: ['Riders with no ticket hiccup. Riders see a blue drop on them, the TT does not.', 'A ticket holder can fake one hiccup, or give the ticket away.', 'Stamps in {n} different coaches make you safe. Each pays +{pay}.', 'When the TT checks you: run away or bolt before the ring closes.', 'With a ticket, or caught: block a door against the TT.', 'One ticketless rider gets away: +{team} for every rider.'], leave: 'Leave the round', back: 'Back to the round', close: 'Close' },
  excuses: [
    { id: 'chai', text: 'Ticket chai mein gir gaya. It fell in the chai!' }, { id: 'pant', text: 'My ticket is in the other pant.' }, { id: 'mummy', text: 'Mummy has the ticket. Mummy is at home.' }, { id: 'drop', text: 'I am only here to drop my friend.' },
    { id: 'phone', text: 'Phone is at 1%. Ticket is at 0%.' }, { id: 'platform', text: 'This is not the platform?' }, { id: 'asleep', text: 'I was asleep when I boarded.' }, { id: 'waitlist', text: 'The ticket is waitlisted. So am I, emotionally.' },
    { id: 'goat', text: 'A goat ate it. A very fast goat.' }, { id: 'yesterday', text: 'Sir, you checked me yesterday!' }, { id: 'cousin', text: 'I am the window seat’s cousin.' }, { id: 'bas', text: 'Bas next station, sir. Just one stop!' },
  ],
  caughtLines: [{ id: 'story', text: 'Very nice story. Now the ticket.' }, { id: 'face', text: 'Your face says ticket. Your pocket says no.' }],
  calls: [{ id: 'notme', text: 'Not me!' }, { id: 'thatone', text: 'That one!' }, { id: 'help', text: 'Help!' }, { id: 'ttaagaya', text: 'TT aa gaya!' }], // not used yet
  sum: {
    title: 'Round {n} of {of} is over', last: 'The match is over',
    why: { caught: 'All riders without a ticket are caught.', safe: 'All riders without a ticket are safe now.', none: 'Nobody is left to catch: caught or safe.', checks: 'The TT has made the last wrong check.', time: 'Time is up.', left: 'Too few riders are left.' }, whyPass: '{who} gave a ticket away with {n} stamps: safe at once.', whyGave: 'You gave your ticket away with {n} stamps: safe at once.', by: { caught: 'The last one was {who}.', stamps: 'The last stamp was from {who}.', left: '{who} has left.' }, byYou: { caught: 'You were the last one.', stamps: 'The last stamp was yours.' }, buys: 'Chillar buys chai and samosa: tap Order.',
    yours: 'Your round', got: '{n} chillar', bare: 'Who had no ticket', fate: { caught: 'Caught', safe: 'Earned a ticket with stamps', free: 'Never caught', left: 'Left the round', given: 'Got a ticket from a friend' },
    passes: 'Tickets given', pass: '{who} gave a ticket to {whom}.',
    tips: 'Tips', informer: '{who} gave {whom} away with a secret tip. Informer!', decoy: '{who} pointed the TT at {whom}, who had a ticket. Decoy!', none: '{who} pointed the TT at {whom}, who was not caught.',
    excuses: 'Excuses', pay: 'Chillar, play money', total: 'The match so far', next: 'Next TT: {who}', nextSim: 'Next TT: a simulated passenger',
    again: 'Again', more: 'Play another match', leave: 'Leave', checkYours: 'Your last check: {who}.', checkLast: 'The last check: {who}.', how_caught: 'Caught.', how_valid: 'Valid ticket.', how_off: 'Got away.', held: 'Doors that held up the TT: {n}', best: 'Most chillar this match: {who}, {n}', soon: 'One moment: how it went',
    in: 'You are in. Next round in {sec} s.', wait: 'Next round in {sec} s', alone: 'Press Again: the next round starts at once', waitLast: 'This closes in {sec} s',
    stamps: 'Stamps: {n}, +{pay} each', parts: { stamp: 'Stamps', team: 'A ticketless rider got away', samosa: 'Samosa for a tip', catch: 'Catches', all: 'All ticketless riders caught', wrong: 'Wrong checks' }, nothing: 'Nothing this time',
  },
  // what a player sends to a friend after a round: the link comes after the colon. Results only, and never a name
  dare: {
    button: 'Dare a friend', tt: 'I am the TT on Line 508 and I caught {n} of {of}. You are next:', ttNone: 'I was the TT on Line 508 and caught nobody. Come and hide, I want another try:',
    caught: 'Caught on Line 508. My excuse: “{text}” Do better:', caughtPlain: 'Caught on Line 508, and no excuse. Do better:', safe: 'No ticket, {n} stamps, and the TT on Line 508 never got me. Catch me:', free: 'No ticket on Line 508, and the TT never got me. Catch me:',
    away: '{n} of {of} without a ticket got away from the TT on Line 508. Come and catch us:', none: 'The TT on Line 508 caught {n} of {of} without a ticket. Come and do better:', watch: 'Hide and seek on a train: no ticket, and you hiccup. Ride with me on Line 508:',
    welcome: '{who} dared you: Ticketless. Tap Play.', aboard: 'Your friend is aboard. Tap Play.', alone: 'Nobody else is here yet. Tap Play to start.',
  },
  // the picture that goes with it (sharecard.js)
  poster: {
    score: '{n} of {of}', got: 'Bach gaye!', none: 'All got away', tt: 'I am the TT. You are next.', ttNone: 'I was the TT. Your turn.', excuse: 'My excuse to the TT. Do better.', plain: 'No ticket. No excuse.', plainSub: 'Do better.', safe: 'No ticket. {n} stamps.', free: 'No ticket. No problem.', never: 'The TT never got me. Catch me.', away: 'Got away without a ticket.', lost: 'The TT got them all. Do better.',
    by: 'Travelling as', line: 'Line 508', made: 'Independent fan model, simulated train',
  },
  errors: { playing: 'Not during a round of Ticketless.', few: 'Ticketless needs at least two riders.', late: 'The train arrives soon. Play on the next trip.', far: 'Too far away. Walk closer.', early: 'Not yet. Give it a moment.', spent: 'You have used that up for this round.', phase: 'That does not work right now.', shared: 'Ticketless is for friends. Leave, tap Bring friends, send them the link.', shut: 'This door is shut. Wait until it opens.' },
});

// ---------------------------------------------------------------------------------------------------- Chain pulling, the second game
// The words of src/party/chain.js; the ids are those of chain-shared.js. {who} and {whom} are riders, {coach} one of TICKETLESS.coaches, {names} a list of riders, {n} and {sec} whole numbers.
export const CHAIN = freeze({
  name: 'Chain pulling',
  choose: { title: 'What shall we play?', chain: 'Somebody stops the train for a samosa. Who was it?', ticketless: 'Riders with no ticket hiccup, and the TT hunts them.' },
  start: { lines: ['One of you secretly pulls the red chain. The train stops.', 'Everybody remembers who was with them. Then the questions begin.', 'Point at the puller: +{right}. At somebody else: {wrong}. A puller who gets away: +{away}.'], go: 'Start the round', solo: 'Alone, you play with five simulated passengers. In round 2 the chain is yours.' },
  join: { title: 'Chain pulling starts. Join?', text: '{who} asks. One rider will secretly stop the train, the others find out who.', yes: 'Join', no: 'Not now', wait: 'You are in. It starts in {sec}.', with: 'You are in, with {n} more. It starts in {sec}.', late: 'Join the next round' },
  roles: {
    rider: { title: 'Somebody will pull the chain', line: 'Walk about. Remember who is with you, and who stands at a red handle.' },
    puller: { title: 'Secret: you pull the chain!', line: 'Go to a red handle and hold it. Best with others around: then it can be any of you.' },
    pullerAt: { title: 'Secret: you pull the chain!', line: 'You are at the handle. Hold the red button.' },
    watch: { title: 'Chain pulling, round {n}', line: 'You are watching this round. The next one is open to you.' },
    hush: { title: 'Somebody pulled the chain!', line: 'Look around: who is with you?' }, hushYou: { title: 'You stopped the train!', line: 'Now look as surprised as everybody else.' }, hushStill: { title: 'Somebody pulled the chain!', line: 'Now the train cannot leave. Who is with you?' }, hushYouStill: { title: 'You pulled the chain!', line: 'Now the train cannot leave. Look surprised.' },
    here: { title: 'It was pulled in YOUR coach', line: 'With you: {names}. One of them did it.' }, hereOne: { title: 'It was pulled in YOUR coach', line: 'Only {names} was with you!' }, hereNone: { title: 'It was pulled in YOUR coach', line: 'And you saw nobody there. Strange.' },
    away: { title: 'It was not in your coach', line: 'With you: {names}. So not them.' }, awayNone: { title: 'It was not in your coach', line: 'You were alone in the {coach}. Listen to the others.' },
    guilty: { title: 'It was you. Look innocent!', line: 'Blame somebody. More fingers at another rider, or as many, and you get away.' },
    waiting: { title: 'You have pointed', line: 'Waiting for the others.' },
  },
  buttons: {
    walk: 'Walk to the {coach}', walkWhy: 'See who is there', walking: 'On the way', walkingTo: 'To the {coach}', chain: 'Go to the red handle', chainIn: '{coach}: {n} others there', chainOne: '{coach}: one other there', chainNone: '{coach}: nobody else there', other: 'Other coach', soon: 'Wait here: {sec} s', soonWhy: 'Look bored. Nobody suspects you yet', pull: 'Hold: pull the chain', pullWhy: '{n} others around you', pullOne: 'One other around you', pullAlone: 'Nobody else is here: risky', pulling: 'Pulling', pass: 'Not me, please', passWhy: 'Somebody else is drawn',
    hush: 'Everybody is quiet', who: 'Who was it?', whoWhy: 'Look at the clues, then point', blame: 'Blame somebody', blameWhy: 'You may lie, everybody might', pointed: 'You pointed at {who}', nobody: 'You pointed at nobody', wait: 'The others are still thinking',
  },
  ask: { title: 'Who pulled the chain?', titleYou: 'Whom do they suspect?', can: 'It can be', cannot: 'It was not them', all: 'The others', withYou: 'Was with you', notWith: 'Was not with you', innocent: '{who}: innocent', guilty: '{who}: it was them!', accused: 'Says it was you: {names}', cleared: 'Says you are innocent: {names}', pick: 'Tap a name', point: 'Point at {who}', pointWhy: 'Once, and it stays secret till the end', none: 'Point at nobody', vouch: 'Say: innocent', blame: 'Say: it was them', said: 'Everybody hears it. {n} left', tip: 'The others talk soon. Wait a little, or point now.' },
  events: { you: 'you', stop: 'Somebody pulled the chain!', vouch: 'Not {whom}! We were together.', blame: 'It was {whom}!', pointed: '{who} has pointed', left: '{who} has left the round', stay: 'The round is in these three coaches', passed: 'Fine. Somebody else is the puller now.', drawn: 'Secret: the chain is yours now!', go: 'The train goes on', quiet: 'Nobody has said anything yet' },
  shout: { big: 'KHATAAK!', small: 'Somebody pulled the chain!', you: 'You pulled the chain!' },
  sum: {
    title: 'Round {n} of {of} is over', last: 'The match is over', caught: 'Caught!', away: 'Got away!', ontime: 'On time!', left: 'Round over', was: 'It was {who}, in the {coach}.', wasYou: 'It was you, in the {coach}.', kept: '{who} had the chain and did not pull it.', keptYou: 'The chain was yours, and you did not pull it.', gone: '{who} had the chain and has left the train.', tie: 'Not more fingers at the puller than at anybody else.', hat: '{who} wears the samosa hat now.', hatYou: 'You wear the samosa hat now.',
    fingers: 'Who pointed at whom', finger: '{who} at {whom}', nobody: 'Nobody', parts: { right: 'The right finger', wrong: 'The wrong finger', away: 'You got away' }, nothing: 'Nothing this time', got: '{n} chillar', total: 'The match so far', again: 'Next round', more: 'Play another match', leave: 'Leave', next: 'Anybody can be the puller next, also twice.', nextYou: 'Next round: the chain is yours.', nextSim: 'Next round: one of the others again.', in: 'You are in. It starts in {sec} s.', wait: 'Next round in {sec} s', waitLast: 'This closes in {sec} s',
  },
  help: { lines: ['One rider secretly pulls a red chain during the ride.', 'Pulled in your coach: it was somebody who was with you. Not in your coach: it was not.', 'Riders may say who is innocent and who did it. Some lie.', 'Caught: more fingers at the puller than at anybody else.'], leave: 'Leave the round', back: 'Back to the round', close: 'Close' },
  // for a friend, as in TICKETLESS.dare: results only, and never a name; `card` is what stands on the picture (sharecard.js)
  dare: {
    away: 'I pulled the chain on Line 508 and nobody caught me. Your turn:', caught: 'Caught pulling the chain on Line 508. My excuse: “{text}” Do better:', kept: 'I had the chain on Line 508 and did not dare to pull it. Do you?',
    right: 'Somebody pulled the chain on Line 508, and I knew who. Would you?', fooled: 'Somebody pulled the chain on Line 508 and fooled me. Your turn:', watch: 'Somebody secretly stops the train. Who was it? Ride with me on Line 508:',
    welcome: '{who} dared you: Chain pulling. Tap Play.',
  },
  card: { away: 'I pulled the chain.', awaySub: 'Nobody caught me. Your turn.', awayStamp: 'Got away!', caughtSub: 'My excuse to the whole train. Do better.', caughtStamp: 'Caught!', kept: 'I had the chain.', keptSub: 'And did not dare to pull it. Do you?', keptStamp: 'On time!', right: 'I knew who it was.', rightStamp: 'Spotted!', rightSub: 'The chain puller did not fool me.', fooled: 'Who pulled the chain?', fooledStamp: 'Fooled!', fooledSub: 'They fooled me. Your turn.' },
  announcements: [ // what a caught puller tells the whole train
    { id: 'samosa', text: 'Yatrigan kripya dhyan dein: I stopped a bullet train for one samosa.' }, { id: 'regret', text: 'The delay is regretted. The samosa is not.' }, { id: 'switch', text: 'Attention please: I thought it was the light switch.' }, { id: 'stomach', text: 'This train was stopped by my stomach. Thank you.' },
    { id: 'towel', text: 'I only wanted to hang my towel there.' }, { id: 'next', text: 'The next stop is also my fault. Sorry in advance.' }, { id: 'mummy', text: 'Mummy, if you hear this: I did eat something.' },
  ],
  errors: { playing: 'Not during a round.', few: 'Chain pulling needs four riders.', late: 'The train arrives soon. Play on the next trip.', far: 'Too far from the handle. Walk closer.', early: 'Not yet. Give it a moment.', spent: 'You have used that up for this round.', phase: 'That does not work right now.', shared: 'This game is for friends. Leave, tap Bring friends, send them the link.' },
});

// ---------------------------------------------------------------------------------------------------- helpers
// fill('Stopped at {station}', { station: 'Surat' }). A placeholder without a value stays as it is.
export const fill = (text, values) => String(text).replace(/\{([a-z0-9]+)\}/gi, (m, k) => values && values[k] !== undefined && values[k] !== null ? String(values[k]) : m);
export const find = (list, id) => list.find(e => e.id === id) || null;
// The n-th entry of a list, round and round: any whole number works, also a negative one.
export const pick = (list, n) => list[((Math.floor(n) % list.length) + list.length) % list.length];
// A tag is up to three letters: anything else is dropped (the room keeps its own short list of tags it refuses).
export const cleanTag = tag => String(tag ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
// The name to show for a station id; null for an id that is not a station.
export const stationName = id => STATION_NAMES[id] ?? null;
// A public-coach name: "Chai Inspector · DM". An unknown title falls back to the first one.
export const nameOf = (titleId, tag) => { const t = (find(TITLES, titleId) || TITLES[0]).text, g = cleanTag(tag); return g ? `${t} · ${g}` : t; };
export const seasonOf = month => SEASONS.winter.includes(month) ? 'winter' : SEASONS.summer.includes(month) ? 'summer' : null;

// The four items on sale on the leg that follows a stop at `lastStationId`: [staple, staple, regional, special].
// dir: 1 towards Sabarmati, -1 towards Mumbai (as in the timetable). month: 1 to 12 in India.
// At the end of the line the last leg's regional item stays on sale. Always returns four different items, also for an id it does not know.
export function menuAt(lastStationId, dir, month) {
  const i = Math.max(0, STATIONS.indexOf(lastStationId)), leg = Math.max(0, Math.min(STATIONS.length - 2, dir < 0 ? i - 1 : i)); // leg k joins station k and k + 1
  const regional = MENU.regional.find(r => STATIONS.indexOf(r.from) <= leg && leg < STATIONS.indexOf(r.to)) || MENU.regional[0];
  const season = seasonOf(month), here = MENU.specials.filter(x => x.at && x.at.includes(STATIONS[i]));
  const special = here.find(x => x.season && x.season === season) || here.find(x => !x.season) || MENU.specials.find(x => !x.at);
  return [...MENU.staples, regional, special];
}

// The three lines the announcer chooses from when the train approaches a station.
export const approachLines = stationId => ANNOUNCE.filter(a => a.when === 'approach' && a.at === stationId);

// The coach question for a day. dayNumber: days since 1970 in India, Math.floor((sec + 19800) / 86400). Every coach gets the same one.
export const questionOn = dayNumber => pick(QUESTIONS, dayNumber);
