// Everything that is being built above ground, in one list for sites.js. Loaded only when the line is first drawn as it stands (ctx.build.progress).
import { makeGround } from './site_ground.js';
import { launcher } from './site_launcher.js';
import { narmada } from './site_river.js';
import { yard } from './site_yard.js';
import { portal } from './site_portal.js';
import { track } from './site_track.js';
import { stationWorks, pierGang } from './site_ambient.js';
export function create(ctx, kit, P) { // P: the places of site_places.js, which get their contents here
  const g = makeGround(ctx, kit);
  return [launcher(ctx, kit, g, P.launcher), narmada(ctx, kit, g, P.narmada), yard(ctx, kit, g, P.yard), portal(ctx, kit, g, P.portal), track(ctx, kit, g, P.track),
    launcher(ctx, kit, g, P.launcher2), ...['bkc', 'thane', 'virar', 'boisar'].map(id => stationWorks(ctx, kit, g, id)), ...Array.from({ length: 10 }, (_, k) => pierGang(ctx, kit, g, k))];
}
