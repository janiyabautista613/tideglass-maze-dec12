# Tideglass — The Sunken Maze

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/competitions/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/janiyabautista613/tideglass-maze-dec12/rank.svg)](https://make.fun/competitions/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/janiyabautista613/tideglass-maze-dec12/reward.svg)](https://make.fun/competitions/best-maze-game-20261212-1200)

A drowned labyrinth, one brass key, and a tide that will not wait. You are a tide-diver in a
flooded sandstone maze: swim the corridors, chart the map as you go, gather tide-pearls,
open the sluice gate, and reach the glowing exit beacon before the rising water fills every
hall. Entry for the [make.fun best maze game bounty](https://make.fun/competitions/best-maze-game-20261212-1200).

![Mid-run in the Kelp Vaults: flooded corridors, sluice gate ahead, map 83% charted](screenshots/1-cover.jpg)

## How to play

- **Swim** with `WASD` or the arrow keys — movement is smooth and continuous, with wall sliding.
- **Chart a course** with the mouse: click any corridor and the diver auto-swims the shortest
  route there along a dotted line. Any swim key takes back manual control.
- **Find the brass key**, then bump the **sluice gate** to grind it open — it blocks the true
  route to the beacon, and the key always hides in a dead end on your side of it.
- **Reach the EXIT beacon** (cyan crystal, light pillar, compass arrow + distance when
  off-screen, star on the map) before the tide gauge fills.
- `P`/`Esc` pause · `R` restart depth · `M` mute · `Enter` start / next depth.

## The tide is the clock

Every chamber has a seabed elevation. As the tide climbs, low corridors flood first: swimming
there is slower and your air tank drains, so yesterday's shortcut becomes today's trap and
the route home changes while you swim. **Tide-pearls** hide in dead ends — the wrong turns —
and each one buys back **+3 seconds** of low water, so exploring is a real gamble against the
clock. **Sentry eels** patrol the deeper mazes and hunt when you come close; a bite costs a
heart and knocks you back. Bubble breadcrumbs fade behind you, so a corridor you have already
tried *feels* tried.

## Features

- **5 depths** (Shallows → Drowned Heart): seeded procedural mazes that grow from 15×11 to
  31×19 chambers, with more pearls, more sentry eels and a faster tide each time.
- **A map that fills as you swim** — explored corridors, flooded halls, pearls, key, gate,
  sentries and the pulsing exit star, with a "% charted" readout.
- **Timed and counted runs**: big TIME / STEPS / PEARLS / DEPTH counters, hearts, tide and
  air gauges, objective line, and a win screen with stars and a full score breakdown.
- **Feel**: instant-acceleration swimming, kick animation, particle bursts, floating labels,
  screen-space beacon compass, and procedural WebAudio (pearl chimes, gate clank, fanfare,
  ambient bubbles) — no audio or image files, everything is drawn and synthesized in code.
- **Original everything**: name, art, sounds and mechanics, plain JavaScript + canvas, no
  libraries, no build step, no network requests. `game/index.html` plays offline in Chrome.

## Screenshots

| Depth 4 — Eel Warrens, gate ahead | Escaped — score screen |
| --- | --- |
| ![Deep run approaching the sluice gate](screenshots/2-deep.jpg) | ![Win screen with stars and score](screenshots/3-win.jpg) |

![Title screen with depth select](screenshots/4-title.jpg)

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Hand-in check (copies `game/` + `screenshots/` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Source layout

- `game/src/maze-generator.js` — seeded labyrinth, key/gate/pearl placement, elevations
- `game/src/pathfinding.js` — breadth-first course charting for clicks, eels and autopilot
- `game/src/tide-simulation.js` — rising water, flooding, air tank
- `game/src/player-controller.js` — diver swimming, collision, breadcrumbs, sentry eels
- `game/src/game-state.js` — depths, rules, pickups, scoring, win/lose
- `game/src/maze-renderer.js` — sandstone walls, flood water, beacon, creatures
- `game/src/minimap-renderer.js` — the chart that fills as you swim
- `game/src/hud.js` — counters, gauges, title/win/lose/pause screens
- `game/src/audio-synth.js` — procedural WebAudio sounds
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=cover|deep|win|title`)
- `game/src/main.js` — boot, input, loop

MIT licensed — see [LICENSE](LICENSE).
