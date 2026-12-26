// What people open first, and so what the opening screen loads after the map: today's train, then the party coach (src/core/rehearse.js does it).
// To add or rename a file, change it here. Sizes for the percentage come from tools/first.mjs; a file it does not know yet counts as 400 kB. No imports in this file: the tool reads it too.
export const TRAIN = ['public/models/train.glb', 'public/models/track.glb', 'public/models/props.glb', 'src/core/gltf.js', 'src/world/train.js', 'src/world/life.js', 'src/world/life_worker.js', 'src/world/life_extra.js'];
export const PARTY = ['public/models/lounge.glb', 'public/models/people.glb', 'src/party/index.js', 'src/party/lounge.js', 'src/party/engine.js', 'src/party/party.css', 'src/party/calls.css'];
// The steps of the opening. A link to a train, a coach or a place needs only that; everybody else gets the map, then the train, then the coach.
// Work is what a step takes on the processor, written as if it were kB, so that the percentage moves evenly on an ordinary line; tiles: how many map tiles it needs, about 0.12 MB each; a phone loads only those it sees.
const small = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches, near = small ? 80 : 165;
export const STEPS = { map: { work: 500, tiles: 16 }, train: { work: 3000, tiles: near, files: TRAIN }, party: { work: 700, tiles: 0, files: PARTY }, place: { work: 2500, tiles: near, files: TRAIN.filter(f => !/train/.test(f)) } };
const net = typeof navigator === 'undefined' ? null : navigator.connection;
export const thin = !!net?.saveData || /2g|3g/.test(net?.effectiveType || ''); // the browser says the line is slow or must be spared (Safari and Firefox say nothing: then the speed is measured)
export function stepsFor({ hash, search }) {
  const id = decodeURIComponent(hash.slice(1));
  if (/^(today|ride|cab|window|nose|track|drone)$/.test(id)) return ['train']; if (/^party(=|$)/.test(id)) return ['train', 'party'];
  if (id === 'fly') return ['map', 'train']; if (id && !/^(line|progress|places|sky|about|graphics|timeline|first)$/.test(id)) return ['place']; return thin ? ['map'] : /[?&](live|calm)\b/.test(search) ? ['map', 'train'] /* these pages have no party */ : ['map', 'train', 'party'];
}
