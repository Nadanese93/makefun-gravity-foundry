[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Nadanese93/makefun-gravity-foundry/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Nadanese93/makefun-gravity-foundry/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

# Gravity Foundry

A 2D physics sandbox game that runs entirely offline in the browser. You are the forge-master: build bridges, towers, cranes and catapults from wooden beams, steel beams, cables, wheels and iron balls, then test them against gravity, load and wind — and launch the capsule into the gold ring.

The physics engine is handwritten (Verlet particles + distance constraints, no libraries): beams hold until their strain limit, then snap; cables only pull; wheels roll; wind and low-gravity zones bend every trajectory. Beams glow red as they near breaking, so you can see a failure coming and brace it in time.

## Challenges

- **Span the Gap** — bridge a 240 px chasm, then hold a dropped iron load for 5 seconds.
- **Reach the Sky** — build a tower up to the flag line, then survive a 5-second wind gust.
- **Ring Shot** — build a ramp and launch the capsule into the gold ring; hold it there for 2 seconds.
- **Free Play** — open forge, no goal. Build anything, break it, make it better.

## Controls

- Click a part in the left toolbar (or press `1`–`0`), then click or drag on the canvas to place it. Dragging snaps to a 10 px grid for precise placement.
- **Space** — run / pause the simulation. **R** — reset the level. **Esc** — cancel a drag.
- **Test Load / Start Gust / Launch** — the challenge action for the current level.
- Parts cost credits from the level budget; the eraser refunds half.

## Run it

```sh
# Serve the game folder (any static server works)
python3 -m http.server -d game 8080
# then open http://localhost:8080/
```

No build step, no network, no dependencies: `game/` is vanilla HTML, CSS and JavaScript modules, with all sounds synthesized in WebAudio.

## Screenshots

The four screenshots in `screenshots/` are renders of the game itself, taken with `?shot=1..4` — each URL sets up a fixed scene and steps the simulation a fixed number of times, so the shots are reproducible.

## Build the entry

```sh
MAKEFUN_OUTPUT_DIR=/output node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json` via the bundled `vendor/makefun-game.ts`.
