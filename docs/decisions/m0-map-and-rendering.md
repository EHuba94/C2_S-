# M0 decisions: map source, aircraft drawing, zone drawing

## Map source

| View | Source | Internet needed |
|---|---|---|
| Clean | OpenFreeMap vector tiles, showing only land, water and land borders | Only until the area is saved in the scenario editor |
| Standard | OpenStreetMap's own image tiles | Always |

Terms were read on 2026-12-28 from the projects' public repositories ([OpenStreetMap](https://github.com/openstreetmap/owg-website/blob/master/policies/tiles.md), [OpenFreeMap](https://github.com/hyperknot/openfreemap/blob/main/website/content/policies/tos.md)).

- **OpenStreetMap** forbids offline use, downloading tiles nobody is viewing, and automated programs that pan or zoom the map. The credit must be visible and not hidden behind other interface parts. There is no availability guarantee.
- **OpenFreeMap** has no guarantee either. It allows an app to save an area for offline use if each download has at most 3,000 tiles and 50 MB, uses at most 4 parallel requests, and is started by the user.

Consequences:

1. Automated tests use a map with no tiles and fail if they contact any outside host.
2. The map credit stays visible in the bottom-right corner. Later screens must not cover it, including the Down Bar and aircraft forms.
3. A 10 x 10 degree area needs about 1,560 tiles up to zoom level 10, and a 5 x 5 degree area about 430. Both are within the tile limit, but the 50 MB limit is reached first. Measured on 2026-12-28: the demo area, about 17 x 10 degrees with its margin, could be saved up to zoom level 8 (212 tiles). Closer zoom levels show the same coastlines and borders with less detail.
4. If a study must show an identical map to every participant, use the Clean view with a saved area. The Standard view can change at any time.

## Aircraft drawing: SVG

Two methods were built behind the same `TrackRenderer` interface: one SVG icon and text label per aircraft, or everything painted on a single canvas.

First measurement, in the cloud session, with no map tiles, a 1400 x 850 window and 6 seconds per test:

| Method | Aircraft | Frames per second | Late frames | Work per frame |
|---|---|---|---|---|
| SVG | 100 | 60.0 | 0% | 0.60 ms |
| SVG | 200 | 60.0 | 0% | 1.11 ms |
| Canvas | 100 | 60.0 | 0% | 0.89 ms |
| Canvas | 200 | 60.0 | 0% | 1.34 ms |

"Work per frame" covers only our own code, not the time the browser needs to paint. These numbers come from a virtual screen, so they do not replace the lab test.

**Decision: SVG.** It matches the PRD's request for SVG icons, makes clicks and highlighting simpler, and passed the agreed test: "Smooth at 60 fps" (at least 58 frames per second and under 1% late frames) with 200 aircraft on both maps. The canvas version was removed; it remains in git history at commit `964cbc9`.

### Lab results

Clean map, Windows with Edge 159, window 1528 x 698 at 125% scale, 10 seconds per test:

| Method | Aircraft | Frames per second | Late frames | Longest frame | Work per frame | Smooth |
|---|---|---|---|---|---|---|
| SVG | 100 | 60.0 | 0% | 17.5 ms | 0.60 ms | Yes |
| SVG | 200 | 60.0 | 0% | 17.2 ms | 1.53 ms | Yes |
| Canvas | 100 | 60.0 | 0% | 18.6 ms | 1.48 ms | Yes |
| Canvas | 200 | 60.0 | 0% | 17.1 ms | 2.27 ms | Yes |

Standard map, same settings:

| Method | Aircraft | Frames per second | Late frames | Longest frame | Work per frame | Smooth |
|---|---|---|---|---|---|---|
| SVG | 100 | 60.0 | 0% | 19.4 ms | 1.09 ms | Yes |
| SVG | 200 | 59.5 | 0.8% | 33.6 ms | 1.77 ms | Yes |
| Canvas | 100 | 60.0 | 0% | 18.2 ms | 1.61 ms | Yes |
| Canvas | 200 | 60.0 | 0% | 17.0 ms | 2.36 ms | Yes |

### Limits of this result

- SVG with 200 aircraft on the Standard map passed narrowly: 0.8% late frames against a limit of 1%, about 5 frames in 10 seconds. Canvas had none. At 100 aircraft, the number V1 is designed for, SVG had no late frames.
- The window was small (1528 x 698), and it is not confirmed that this was the participant's monitor. A larger one takes more work to draw, so repeat the test there.
- The map did not move during the test. Panning and zooming with many aircraft have not been measured.

## Zone drawing: Terra Draw confirmed

Automated tests draw, move and resize or reshape a rectangle, a circle and a freehand polygon, and also recolor and delete a zone.

A freehand polygon gets a corner handle roughly every 25 pixels along its edge, so changing its shape afterwards means moving many small points. Drawing by clicking corners would give fewer handles. Terra Draw supports it, and it could be added in M3 next to freehand.

## Other findings

- Light blue aircraft were hard to read on the Standard map, so each map style now has its own default aircraft color. The intervention colors in M5 must be checked on both maps.
