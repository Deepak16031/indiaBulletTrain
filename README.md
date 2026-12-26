# Line 508

A real-scale 3D world of the Mumbai–Ahmedabad bullet train line, from orbit down to the rail head.
The line is shown finished; the Progress view shows what is built today, with what is still to come as a plain white model.

    npm install
    npm run dev        # http://localhost:5080
    npm run pack       # writes dist/, which any static host can serve

One simulated train runs by the clock in India, and everybody who opens the site is on the same one. Get on it with whoever is there, or bring friends with a link.
The rest is there to look around: the train from outside and from the driver's cab, the places on the map, and how much of the line is built.
The train is a simulation: no trains run on this line yet.

## What is real and what is modelled

| Real | Modelled |
|---|---|
| Route: OpenStreetMap centreline (median 9 m from NHSRCL's published alignment) | Rail height: a smooth profile fitted to the terrain |
| Land: Sentinel-2 imagery (2016) and elevation tiles, down to 10 m per pixel | Ground detail below 10 m, crops, trees |
| Totals for any past date: figures reported by NHSRCL and Parliament | Which 40 m bay was finished on which day |
| River bridges, steel bridges, tunnels: published names, lengths, completion dates | Tunnel positions, inferred from the ridges the line crosses; three steel bridge positions |
| Buildings, roads and railways that exist in OpenStreetMap | Buildings filled in where OpenStreetMap has none |
| Today, 24 December 2026 | Everything after today: illustrative, aimed at the announced targets |

## Updating the progress figures

The world does not poll anything. To bring it up to date:

1. Add the new figures, with source and date, to `research/progress.json` (`headline` and `timeSeries.points`; bridge and tunnel status in their lists).
2. Run `pipeline/.venv/bin/python pipeline/06_schedule.py`. It prints the modelled totals beside the reported ones: they must match.
3. `cp research/progress.json public/data/progress.json`, then reload.

`NOW` in `06_schedule.py` is the date treated as "today".

## Shared links

A link to the home page, or to `/s/<place>/` (such as `/s/surat/`), shows its own picture and title on WhatsApp, X, LinkedIn, Reddit and iMessage; the page then sends people on to `/#<place>`.
A plain `/#surat` link always shows the home picture, because browsers never send the part after `#`.

- **Address of the site:** `homepage` in `package.json`, the only place. After changing it: `node tools/share.mjs`.
- **Titles, lines, words on the pictures, list of places:** `tools/share.mjs`. Run it after a change; `npm run pack` writes the pages.
- **Pictures:** `node tools/share-pictures.mjs [id ...]` with the dev server running. They show the line on the day they were made, so make them again after updating the progress figures.
- **Icons:** `public/icons/icon.svg`, then `node tools/icons.mjs`.

## Rebuilding from scratch

| Step | Command (run from this folder) |
|---|---|
| Python environment | `uv venv pipeline/.venv && uv pip install --python pipeline/.venv/bin/python numpy pillow scipy shapely osmium` |
| Source data | `pipeline/cache/osm_hsr.json` (Overpass) and `west.osm.pbf` (Geofabrik, western zone) |
| Geodata | `pipeline/01_line.py`, `02_osm_pbf.py`, `02b_cross.py`, `03_tiles.py`, `04_profile.py`, `05_life.py`, `06_schedule.py`, `07_night.py` |
| Models | `Blender -b --factory-startup -P assets/src/<name>.py`, then `node tools/squeeze.mjs <name>` |

`ARCHITECTURE.md` has the coordinate system and the contracts between modules.
`tools/shot.mjs` renders any viewpoint on the real GPU. `tools/mcp-probe.mjs` drives the Rust Blender MCP.

## Credits

- Imagery: EOxCloudless (cloudless.eox.at) by EOX IT Services GmbH, contains modified Copernicus Sentinel data 2016, CC BY 4.0
- Map data: © OpenStreetMap contributors, ODbL
- Elevation: Mapzen terrain tiles on AWS (SRTM, GMTED2010, ETOPO1)
- Night lights: NASA Earth Observatory, Black Marble 2016
- Riders of the party coach: Mini Characters by Kenney (kenney.nl), CC0
- Progress figures: NHSRCL, PIB and Parliament replies as reported; each figure links to its source

Not affiliated with NHSRCL or Indian Railways.
# indiaBulletTrain
# indiaBulletTrain

## playlab

`playlab/` is a separate small tool: feel tests for multiplayer game rules before any graphics exist. Bots play thousands of games for balance; AI players with personas play a text version and say how each moment feels; variants broken on purpose check whether those players can be trusted. The party-train game "Ticketless" is being designed with it (`playlab/games/ticketless/`). It is not part of the site and is not deployed. See `playlab/README.md`.
