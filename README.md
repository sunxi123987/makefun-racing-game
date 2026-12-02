# EMBER CIRCUIT

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/sunxi123987/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/sunxi123987/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**EMBER CIRCUIT** — three laps, five rivals, brake early or eat grass. An original top-down arcade racing game built for the [make.fun best racing game bounty](https://make.fun/c/best-racing-game-20261202-2000).

You start last on the grid. Brake early for the left-hander and the corner pays you back on the straight; throw the handbrake and the car steps out sideways, laying rubber and banking style points. Five AI drivers run their own lines and their own pace, rubber-banded so the pack stays close for the whole race. Pick your car: the balanced EMBER GT, the straight-line monster DUSK RAY, or the glue-gripped TERRA CUB.

## Play

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
node serve.ts
# then open http://localhost:8080
```

No network requests, no build step — every file the game loads lives under `game/`.

| Control | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| SPACE | Handbrake — drift through corners |
| 1 / 2 / 3 | Pick a car on the title screen |
| Enter | Start the race |
| P | Pause |
| M | Mute |
| R | Race again after the finish |

The HUD shows the lap counter, a big speed readout in km/h, your position, race time, best lap and style points; a minimap in the corner tracks the whole field. First across the line after 3 laps wins — the results screen shows the full standings.

## Layout

- `game/` — the playable game (static files): `index.html` plus `src/` modules (`config`, `rng`, `track`, `car`, `ai`, `audio`, `input`, `render`, `game`, `main`).
- `screenshots/` — 4 real renders of the game in a browser (title, mid-race, hairpin drift, finish).
- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored `vendor/makefun-game.ts`.
- `serve.ts` — a tiny static server for local play-testing.

Verify the hand-in locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Two runs write byte-identical output.

## License

MIT — see [LICENSE](LICENSE).
