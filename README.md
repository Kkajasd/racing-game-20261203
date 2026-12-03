# Ember Circuit

[![make.fun bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![make.fun rank](https://make.fun/badge/best-racing-game-20261202-2000/Kkajasd/racing-game-20261203/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![make.fun reward](https://make.fun/badge/best-racing-game-20261202-2000/Kkajasd/racing-game-20261203/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

A make.fun entry for **Make the best racing game** ($100, 50 paid places).

Ember Circuit is a top-down circuit racer: 5 laps against three rivals on a
closed loop with a countdown start, a lap counter, a speed readout, a race
timer and a best lap. Drive with the arrow keys or WASD (Up/W accelerate,
Down/S brake, Left/Right steer, P pauses, Space starts). The track, the cars
and the race are all drawn by the game's own code — no libraries, no network
requests — and the four screenshots are staged by the game's deterministic
`?shot=` scenes (start, chase, play, end) with a fixed seed.

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to `/output` and writes `/output/dossier.json`, the summary the judge reads,
with the vendored make.fun library.

Play it locally with `node serve.ts`, then open http://localhost:8080.
