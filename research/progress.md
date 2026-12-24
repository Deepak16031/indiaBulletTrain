# MAHSR progress data: conflicts and gaps

Compiled 24 Dec 2026. Data and sources are in `progress.json`.

## Rules used

- `null` means not found. Nothing is estimated.
- `derived: true` marks arithmetic on sourced figures.
- NHSRCL press releases have no stable links since the site redesign. `source` is the list page; `sourceDetail` gives the date and title.
- The 23 Dec 2026 figures come from press reports of the Lok Sabha reply. The original document was not found.

## Before you show the numbers

- **Do not show 378/508 as "viaduct % complete".** The 508 km includes tunnels and earthworks.
- **Girders and viaduct are the same quantity.** Do not add them.
- **Track bed is quoted in two units.** Track km is twice route km. The JSON keeps them in separate fields.
- **Station chainages are derived**, not official: station labels in NHSRCL's 2021 alignment file, projected onto its centreline (about ±0.1 km).
- **Deck width is a 2015 planning value** (11.5 m formation width), not as-built.
- **Do not show an E5 as this line's train.** The first trains are the Indian-built B28.

## Conflicts

| Topic | Values | Preferred |
|---|---|---|
| Viaduct | 376 km (NHSRCL, end Nov), 378 km (Parliament, 23 Dec) | 378, with its date |
| River bridges | 18 (end Nov), 19 (23 Dec) | 19 of 25; the 19th is not named |
| Surat–Vapi track | 86% (Jul), 80% (Dec) | Both: July is track bed, December is track |
| Viaduct and piers, Jan 2026 | 352/451 (Swarajya lead), 332/415 (NHSRCL) | 332/415 |
| Late Dec 2025 | 332/409 (Parliament), 331/410 (Ministry) | Either; use one for a smooth line |
| First section to open | Surat–Bilimora, Surat–Vapi | Not settled; trials are Surat–Bilimora |
| First service | Aug 2027, mid-2027, Aug–Sep 2027, last quarter of 2027 | Aug–Sep 2027 (17 Dec 2026); Parliament was given no date |
| Reaching Thane | 2028 (Feb 2026), 2029 (Nov 2026) | 2029 |
| Cost | Rs 1.08 lakh crore sanctioned, about 1.98 estimated | Show both; the estimate is not approved |
| Vadodara station | Structure complete (Parliament), steel in progress (NHSRCL, Aug 2026) | Steel in progress |
| Jagani bridge | 360 m, 510 m | 510 m, low confidence |
| Ulhas bridge | 120 m, 460 m | 460 m; 120 m may be a separate branch |
| Steel bridges in Maharashtra | 11, 12 | Total stays 28 |
| Tunnel depth | 25–57 m, 25–65 m | 25–57 m (later) |
| TBM cutterhead | 13.1 m, 13.6 m | 13.6 m (later) |
| OHE mast total | 20,000+, nearly 22,000 | 22,000 includes depots |

## Gaps

- Metres bored by either TBM. Only the launches are confirmed (5 and 18 Jul 2026).
- Which bridge is the 19th, and the Tapi bridge's status after July 2026.
- As-built deck width.
- Foundation km after 13 Mar 2026.
- Physical and financial progress after July 2026.
- Total planned PSC bridges, viaduct km and noise-barrier km.
- Chainages of river bridges and mountain tunnels.
- Details of 11 of the 28 steel bridges.
- Exact completion dates for the Par, Auranga, Venganiya, Dhadhar, Mohar and Meshwa bridges.
- An NHSRCL source for the Thane station theme.
