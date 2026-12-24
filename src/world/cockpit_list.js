// The easter eggs by name. Small and loaded with the train, so that the interface can count them before the cab itself has arrived.
const KEY = 'line508.eggs', LIST = [
  ['tablet', 'The comment section'],
  ['nimbu', 'Nimbu-mirchi'],
  ['chai', 'Cutting chai'],
  ['horn', 'Horn OK Please'],
  ['buffer', 'Buffering, not cancelled'],
  ['pass', 'Boarding pass'],
  ['guard', 'Guard sahab approves'],
  ['cattle', 'No cattle for 508 km'],
  ['ball', 'Howzat?'],
  ['samosa', 'Emergency samosa'],
  ['binoc', 'For those watching from afar'],
  ['deck', 'The famous PowerPoint'],
].map(([id, title]) => ({ id, title }));
export const saveEggs = found => { try { localStorage.setItem(KEY, JSON.stringify([...found])); } catch { } };
export function eggList(ctx) { if (ctx.eggs) return ctx.eggs; const found = new Set(); try { for (const k of JSON.parse(localStorage.getItem(KEY) || '[]')) if (LIST.some(e => e.id === k)) found.add(k); } catch { } return ctx.eggs = { total: LIST.length, found, list: LIST }; }
