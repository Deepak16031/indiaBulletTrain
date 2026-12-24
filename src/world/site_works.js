// Everything above ground, in one list for sites.js
import { makeGround } from './site_ground.js';
import { launcher } from './site_launcher.js';
import { narmada } from './site_river.js';
import { yard } from './site_yard.js';
import { portal } from './site_portal.js';
import { track } from './site_track.js';
import { stationWorks, pierGang } from './site_ambient.js';
export function create(ctx, kit) {
  const g = makeGround(ctx, kit);
  return [launcher(ctx, kit, g, { id: 'launcher', name: 'Launching a 970-tonne girder', from: 100000, to: 156000 }), narmada(ctx, kit, g), yard(ctx, kit, g), portal(ctx, kit, g), track(ctx, kit, g),
    launcher(ctx, kit, g, { tag: 'launcher-2', from: 270000, to: 420000 }), ...['bkc', 'thane', 'virar', 'boisar'].map(id => stationWorks(ctx, kit, g, id)), ...Array.from({ length: 10 }, (_, k) => pierGang(ctx, kit, g, k))];
}
