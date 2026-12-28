# Project status

Updated 27 December 2026.

**The first prototype is built and runs in desktop Chrome and in the Safari engine. Nobody has played it on a phone yet.**

## In the prototype

- 75-second rounds with 6 balls, 6 ring types, strings, knots, swish streaks and a saved best per ball
- Challenge links that carry a full round, with no server
- Stardust and Ember Dust skies, all sound made in code, vibration on Android
- Pause when the game loses focus, touch cancelling, safe areas, reduced motion
- `?tune` for feel settings and frame times, `?all` for all 60 balls, `?webgl` for the older graphics path

## Checked

| Check | Result |
| --- | --- |
| 78 rule tests | Pass |
| The same round in Node, Chrome and the Safari engine | Same score for the balls tried |
| Touch, pause, results, saving and challenge links in Chrome with emulated touch | Pass |
| Frame rate on a laptop | About 55 fps in headless Chrome, on WebGPU and WebGL 2 |
| Next ball ready after a miss | About 120 ms, target 250 ms |
| Ball balance, simulated | Averages 0.97 to 1.14 of Reed. Magnets and ghosts help weak aim most, up to 1.45 |

## Not checked

- Any physical phone: feel, frame rate, heat, sound, vibration, notches
- Safari on an iPhone. The Safari engine on Windows is not the same thing
- Whether it is fun
- The 5 Movers, which the simulated player cannot use
- Trademark availability of the name

## Next

1. Play it on the Pixel, using [MOBILE_TESTING.md](MOBILE_TESTING.md).
2. Tune the feel from what that shows.
3. Give it to 5 to 10 people and watch whether they press Again.
