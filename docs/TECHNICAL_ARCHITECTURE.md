# Technical architecture

| Folder | Job | Rule |
| --- | --- | --- |
| `src/sim` | Rules, physics, balls, rings, replays | No browser code. Same input, same result, on every device |
| `src/render` | Three.js picture | Reads the round, never changes it |
| `src/audio` | Sound made from simple waves | |
| `src/input` | Pull-back aiming | Turns a finger into whole-number aim |
| `src/ui` | Screens and text | |
| `src/app` | Connects the parts, saves, logs | |
| `tools` | Simulated players for balance | |

## Why a round is the same everywhere

- The rules advance in fixed steps, 120 a second. A slow phone draws fewer frames but plays the same round.
- Aim is stored in whole numbers.
- Randomness comes from a seed in the round.
- The rules use only + − × ÷ and square root, which every browser calculates identically.

So a challenge link only needs the seed, the ball and the throws. The receiving phone replays them and ignores the link if the score does not match.

**Changing any rule or ball number breaks old challenge links.** Raise `VERSION` in `src/sim/replay.ts` when that happens. Old links are then ignored, unless `round.ts` can still follow the rules they were made under (`older()`) and `STILL_PLAYS` lists them. If scores are no longer comparable, also raise `KEY` in `src/app/store.ts`. That clears everything saved on the phone, not only best scores.

## Graphics

WebGPU where available, otherwise WebGL 2, from one set of shaders. If too many frames are slow, the game lowers resolution and grain count in steps.

## Adding things

- **A ball:** one row in `src/sim/balls.ts`, then `npm run balance`.
- **A theme:** one entry in `src/render/themes.ts`, holding a sky and colours.
