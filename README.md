# Aurora Sheet

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/patom0307/aurora-sheet-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/patom0307/aurora-sheet-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A top-down curling game under the northern lights, built for the
[make.fun](https://make.fun) "Make the best curling game" bounty.

You skip **Ember** (orange handles) against the **Frost** AI over four
ends, eight stones each, hammer throwing last. Stones curl as they
slow, sweeping cuts the drag and bends the line, takeouts and guards
both matter, and only the team lying closest scores the end.

## Play

Serve the `game/` folder with any static server, or from this repo:

```sh
node serve.ts   # then open http://localhost:8080
```

- Aim with the mouse or `←` `→`; set weight with `↑` `↓` or the slider
- `Q` / `E` choose the turn, `1` `2` `3` pick draw / guard / takeout
- `Enter` throws; hold `Space` to sweep, lean on `A` / `D` to bend it
- `T` turbo, `M` sound, `R` restart

No build step, no network requests, no libraries: plain canvas and
WebAudio in `game/src/`, split by job — `config`, `physics`, `ai`,
`render`, `input`, `audio`, `main`.

## Entry

`main.ts` (Node 22) hands the game in: it copies `game/` and
`screenshots/` to `/output` and writes `dossier.json` with the vendored
make.fun library in `vendor/makefun-game.ts`. Screenshots are real
renders of the game (`?shot=cover`, `?shot=aim`, `?shot=score` hold
those scenes still), listed in `shots.json`.

MIT licensed — see `LICENSE`.
