# Emberwheel Kart Cup 🏎️🏆

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/cholick0/emberwheel-kart-cup/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/cholick0/emberwheel-kart-cup/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A complete kart racer built for the [make.fun](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
"best kart racer game" bounty. Eight karts line up on the grid at **Sunset
Sprocket Circuit** — a hand-drawn spline track with a hairpin, an S-bend,
palm trees, ponds, tents and a cheering grandstand — and race **3 laps**
past glowing item boxes to a chequered finish line under a START·FINISH
gantry. Cross it first and take the cup.

Everything is original: the circuit, the racers (Pippa, Bram, Noor, Tango,
Vesper, Kiko and Marlo), the art (all canvas paths, no image assets) and
the sounds (all WebAudio synth, no audio files). The game is plain static
files with no network requests: open `game/index.html` in desktop Chrome
and play.

## How to play

| Input | Action |
| --- | --- |
| **W / ↑** | Accelerate |
| **S / ↓** | Brake, then reverse |
| **A D / ← →** | Steer |
| **SHIFT** (hold while steering) | Drift — release for a mini-turbo |
| **SPACE / E / mouse click** | Use your item |
| **P / Esc** | Pause |
| **M** | Mute |
| **R** | Restart race |

- You start **4th on the grid**; the countdown lights go red, red, red, GO.
- The HUD shows your **position**, the **lap counter** (LAP 1/3 … FINAL
  LAP), live standings, race clock, speedometer, item slot and a minimap
  with every kart on it.
- Drive through a glowing **? item box** to roll an item. Leaders mostly
  draw defence; the back of the field draws the big swings:
  - 🌶 **Turbo Chili** — fiery speed burst
  - ⭐ **Comet Star** — fast and unstoppable; barge rivals into a spin
  - 🫧 **Bubble Shield** — blocks one hit
  - 🧼 **Soap Slick** — dropped behind you, very slippery
  - 🥥 **Coconut** — rolls ahead and spins a rival
  - 🚀 **Pocket Rocket** — homes in on the kart ahead
- Grass and sand are slow, kerbs are fine, and the AI rivals drift the
  hairpin, spend their items with intent, and rubber-band just enough to
  keep the race honest.
- Finish to see the full classification, your race time and best lap,
  then race again or head back to the menu.

## Layout

- `game/` — the playable game (`index.html` + ES modules in `game/src/`:
  `config`, `track`, `karts`, `items`, `render`, `hud`, `input`, `audio`,
  `main`). No dependencies, no network.
- `screenshots/` — 4 real renders of the game's own code (grid, item-box
  race, final lap, finish).
- `main.ts` — Node 22 entry program: copies `game/` + `screenshots/` to
  the output directory and writes `dossier.json` via `buildDossier` from
  `vendor/makefun-game.ts` (copied from the make.fun kit unchanged).
- `shots.json` — the screenshot scenes (`?shot=grid|race|final|finish`).

Run the hand-in locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Serve the game with any static server, e.g. `python3 -m http.server -d game`.

## License

MIT — see [LICENSE](LICENSE).
