// The eight coaches of the party train, one walkable floor. One coordinate for all: metres in the home coach (index 4, the Adda), +z to the front.
// Coach i is centred at z = (4 - i) * 25. The server uses the same numbers to keep riders on the floor (server/logic.js). No imports: node reads it too.
export const PITCH = 25, HOME = 4, END = 11.9; // between two coaches, the coach with the rug and Chai Point, from the middle of a coach to its end wall
export const COACHES = [['front', 'Front lounge', '#2f7fd0'], ['library', 'Reading room', '#b8743a'], ['seats', 'Window seats', '#1fa39a'], ['games', 'Games room', '#d8452f'], ['adda', 'Adda', '#ffc81f'], ['dining', 'Dining car', '#ee7d1f'], ['stage', 'Stage', '#c23b8f'], ['tail', 'Garden lounge', '#3f9a4a']].map(([id, name, color], i) => ({ i, id, name, color, z: (HOME - i) * PITCH }));
export const N = COACHES.length, zOf = i => (HOME - i) * PITCH, coachOf = z => Math.max(0, Math.min(N - 1, Math.round(HOME - z / PITCH)));
// A seat's number in the whole train: the Adda keeps 0, 1, 2 ..., the others count from 100 * (coach + 1). Pages from before the train was connected know no such seat and let the rider stand
export const seatNo = (i, k) => i === HOME ? k : 100 * (i + 1) + k, seatOf = s => s < 0 ? null : s < 100 ? [HOME, s] : s < 100 * (N + 1) ? [Math.floor(s / 100) - 1, s % 100] : null;
export const SEAT_MAX = 100 * (N + 1) - 1, Z_MAX = zOf(0) + 12.2, Z_MIN = zOf(N - 1) - 12.2;
