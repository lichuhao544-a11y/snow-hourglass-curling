# SNOWGLASS CURLING

[![make.fun Competition](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![Live Rank](https://make.fun/badge/best-curling-game-20261228-2125/lichuhao544-a11y/snow-hourglass-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![Live Reward](https://make.fun/badge/best-curling-game-20261228-2125/lichuhao544-a11y/snow-hourglass-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

Join the competition on [make.fun](https://make.fun/r/pv3q0nff).

> **Sink your stone through the hourglass neck before the snow runs out · 8 snow-globe worlds · up to 16 stones per end · 5 rival skips · 12-team cup · 6 shot presets**

## Core Gameplay
- **Hourglass Rink**: Play inside the upper bulb of a miniature snow hourglass. The house rings surround the central hourglass neck at `(0, 0)`. Stones sunk at controlled speed drop through the neck into the lower snow-collection chamber.
- **Three-Parameter Sink Gate**: Every sink checks `sinkRadius`, `sinkMaxSpeed`, and `sinkHoldTime`. Over-weighted take-outs skim across the hole with snow spray instead of auto-sinking; low-speed near-hole stones feel a gentle snow-current pull.
- **Snow-Clock & Equal Throws (`LAST PAIR`)**: Snow drains only during active sliding and stone launch (never while aiming, thinking, animating, or paused). As snow thins, ice friction continuously drops to a safe floor. When snow empties, `LAST PAIR` lets the trailing team equalize throws before scoring.
- **Dual Rule Modes**: Switch live in Settings between **Points** (`3` pts locked per sink, `2` pts inner ring, `1` pt outer ring, full tiebreaker loop with thinning snow on ties) and **Sudden Sink** (first controlled sink wins the end).
- **Physics-Simulated AI & Shot Presets**: 6 aiming presets (`Draw`, `Guard`, `Take-out`, `Freeze`, `Raise`, `Double`) provide honest physics preview lines; 5 AI skips run forward trajectory search through the exact same fixed-timestep engine.
- **8 Worlds & 12-Team Cup**: 8 distinct miniature worlds with unique physics modifiers (glazed slick patches, uneven snow drifts, coastal crosswind, asymmetric rails, high-curl frost, clocktower chime surges, midnight glass ice) plus a 12-team tournament bracket (4 seeded byes + 8 play-in teams).

## The eight-end tour

Start at Pine Lodge and play through every venue. A match win lets you choose another starting venue on your next visit. Snow drains on delivery and while stones are moving. Take your time to aim.

| Venue | What to watch for |
|---|---|
| Pine Lodge | Use the even ice to judge a draw. |
| Ice Fishery | Stones coast farther across the two blue patches. |
| Yule Market | Avoid deep drifts or use them to slow a shot. |
| Beacon Cove | Aim left to compensate for the crosswind. |
| Alpine Rail | The left lane runs faster than the right. |
| Aurora Camp | Stronger curl helps you bend around guards. |
| Clocktower | A gold ring marks three seconds of faster snow loss. |
| Ice Palace | Use less power on the slickest ice of the tour. |

The four views in `shots.json` show the in-bulb cover frame at Pine Lodge (`1-cover.jpg`), the full exterior hourglass during live play (`2-hourglass.jpg`), an angled match view at the Ice Palace (`3-play.jpg`), and the 12-team cup bracket (`4-cup.jpg`). The regulation cap is eight stones per side. Snow exhaustion can shorten an end and tied scores trigger extra deliveries. Use `?shot=intro2` for the cabinet, `?shot=flow` to see the snow pass through the central opening, and `?shot=flip` for the mid-turn hourglass flip. Screenshot mode freezes the action and does not grant cabinet unlocks.

## Architecture (`game/js/`)
- `config.js` — Single source of truth for XZ coordinates, sink/suction/friction parameters, 8 worlds, 5 AI skips, 6 presets, and tournament teams.
- `rng.js` — Deterministic seeded RNG (`Mulberry32`) for reproducible gameplay and screenshot states.
- `physics.js` — Pure headless fixed-timestep (`120Hz`, 2 substeps) 2D proxy physics: curl, sweeping line-straightening, dynamic snow friction, suction, and 3-parameter sink gate.
- `rules.js` — End lifecycle, hammer rotation, `LAST PAIR` throw equalization, tiebreaker loop, dual rule modes, and 12-team bracket controller.
- `ai.js` — Candidate shot search over `physics.js` simulation across 5 distinct skip tiers.
- `assets.js`, `pineLodge.js`, `equipment.js` and `snowGlobe.js` build the lanterns, Pine Lodge rink, curlers, stones, glass and room procedurally. `assetLoader.js` connects these to the game and `venues.js` builds seven themed venues, their animated landmarks and the ice markings for local friction changes.
- `collection.js` and `css/club.css` provide the local trophy cabinet and scoreboard. A standard tour lasts eight ends. Each match win unlocks one additional starting venue in this browser. Tournament matches last two ends.
- `camera.js` — 4-stage skippable intro path (cabin hearth → glass push → glass pass → rink), in-bulb aim, follow, top-down, overview, and flip cameras.
- `input.js` — Keyboard + pointer drag-and-release aiming, spin, presets (`1-6`), and live sweeping (`Space` / mouse hold).
- `audio.js` — Procedural WebAudio synthesizer (hearth crackle, glass pass, ice slide, sweeping, granite collision, glass resonance, sink chime, hourglass flip).
- `ui.js` — Restrained miniature HUD, 3D brass base plaque sync, settings modal, end settlement breakdown, and 12-team bracket view.
- `main.js` — Renderer assembly, state machine, live performance telemetry, and real-state screenshot modes (`?shot=cover|flip|play|cup|settle&seed=1`).

## Run Locally (Zero Build Step, Zero Network)
1. Open `game/index.html` directly in desktop Chrome (`file://`), or run:
   ```bash
   node serve.ts
   ```
   and visit `http://127.0.0.1:8080/`.
2. Run core physics & rules verification:
   ```bash
   node tests/verify-core.mjs
   node tests/guard-lines.cjs
   node tests/venues.cjs
   ```
3. Build make.fun submission output:
   ```bash
   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
   ```
