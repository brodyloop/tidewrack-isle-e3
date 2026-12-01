# Tidewrack Isle

[![make.fun bounty](https://img.shields.io/badge/make.fun-best%20survival%20game-blue)](https://make.fun/bounty/best-survival-game-20261130-2200)

A tidal-flats survival game, built for the [make.fun best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200).

You are a castaway on the tidal flats. Low tide exposes shellfish, driftwood
and crabs; high tide floods the camp. Every night the tide floods **higher
than any day tide** — a storm surge — and the drowned lights converge on the
camp. Fog and the tide-clock warn you before the surge arrives.

The hard choice, every night: burn driftwood to keep the signal fire lit, or
save it to raise the camp on stilts. Wood is both your light and your shelter.

## How to play

Open `game/index.html` in a desktop browser (or `node serve.ts`, then
http://localhost:8080). Keyboard and mouse, no network needed.

- **WASD / arrows** — move
- **E** — gather what lies within reach (shellfish, driftwood, stone)
- **Q** — eat (crab meat sates more than shellfish)
- **Space** — smack a crab beside you
- **1–4, then click** — build: stilt platform (6🪵), signal fire (3🪵),
  crab trap (2🪵 + 1🐚), raft (8🪵)
- **F** — feed the signal fire with driftwood while standing beside it
- **R** — board or leave the raft

Survive 3 days. Hunger drains; deep water and crab bites drain health; the
drowned lights drink health when the fire is out. A lit signal fire holds
them at the edge of its glow. Stilt platforms stay dry through the surge.

## Layout

- `game/src/config.js` — every tuning number in one place
- `game/src/random.js` — seeded random numbers and terrain noise
- `game/src/world.js` — terrain height, the tide clock, water, resource spawns
- `game/src/player.js` — movement, gathering, eating, vitals
- `game/src/crafting.js` — stilt platforms, signal fire, traps, raft
- `game/src/creatures.js` — tide-crabs and drowned lights
- `game/src/weather.js` — rain squalls, fog, moonlight, day and night
- `game/src/render.js` — canvas drawing, weather, light, and the tidal HUD
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — small synthesized sounds, no assets
- `game/src/shots.js` — deterministic staging for the four screenshots
- `game/src/main.js` — boot and game loop

## Screenshots

1. `1-surge.jpg` — night, storm-surge peak: the camp on stilts, the signal
   fire burning, drowned lights closing in
2. `2-day.jpg` — day 1, low tide: gathering on the exposed flats
3. `3-dusk.jpg` — dusk, tide rising: raising the camp before the surge
4. `4-night.jpg` — night after the surge: fire lit, lights held at its edge,
   the raft waiting for dawn
