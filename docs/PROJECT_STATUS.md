# Project status

Updated 27 December 2026.

**The prototype has been played for real once, and the owner calls it "lots of fun so far". Special shots, spinning rings and a second mode were added after that round.**

## The first real round

Reed, 75 seconds, on WebGL 2 at 111 fps. The log did not record the device. It does now.

| | Real round | Simulated newcomer |
| --- | --- | --- |
| Shots made | 13 of 21 (62%) | 56 to 62% |
| First make | Sixth throw, after 20 seconds | |
| Score | 938 | About 1,300 to 2,000 |

The first five throws all missed, although those rings were no harder than usual. **Finding the right pull takes a new player about 20 seconds.** That is the first thing to improve.

## In the prototype

- Two modes: 75 seconds, and 5 balls
- 6 balls, 7 ring types, strings, knots, swish streaks, and a saved best per ball and mode
- Special shots: bank, high arc, fast
- Challenge links that carry a full round, with no server
- Stardust and Ember Dust skies, all sound made in code, vibration on Android
- Pause when the game loses focus, touch cancelling, safe areas, reduced motion
- `?tune` for feel settings and frame times, `?all` for all 60 balls, `?webgl` for the older graphics path

## Checked

| Check | Result |
| --- | --- |
| 87 rule tests | Pass |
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

1. Help new players find the pull sooner.
2. Play more rounds on the Pixel, using [MOBILE_TESTING.md](MOBILE_TESTING.md), and tune the new bonuses.
3. Give it to 5 to 10 people and watch whether they press Again.
