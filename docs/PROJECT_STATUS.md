# Project status

Updated 28 December 2026.

**The owner has played nine runs on the test phone and keeps coming back: "lots of fun so far", then "another fun round" and "another fun one".** One person is not proof, but it is the reaction the prototype was built to look for.

## Real runs so far

Runs 2 to 9 were on the Pixel 11 Pro Fold in Chrome, which offered WebGL 2 but not WebGPU. The log for run 1 did not name its device. Runs 7 to 9 used the same rings.

| Run | Mode | Ball | Made | Best streak | Score | Frame rate |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 75 seconds | Reed | 13 of 21 | 4 | 938 | 111 fps |
| 2 | 5 balls | Reed | 3 of 8 | 1 | 150 | 101 fps |
| 3 | 5 balls | Reed | 2 of 7 | 1 | 43 | 95 fps |
| 4 | 5 balls | Reed | 7 of 12 | 1 | 585 | 79 fps |
| 5 | 5 balls | Plumb | 18 of 23 | 7 | 5,186 | 98 fps |
| 6 | 5 balls | Lodestone | 41 of 46 | 10 | 9,311 | 92 fps |
| 7 | 5 balls | Buzzer beater | 7 of 12 | 3 | 1,123 | 117 fps |
| 8 | 5 balls | Loudmouth | 7 of 12 | 1 | 547 | 118 fps |
| 9 | 5 balls | Firecracker | 17 of 22 | 9 | 30,957 | 117 fps |

**What they show**

- In runs 2 to 4, 11 of 15 misses fell short, and only 1 of 8 long throws went in. In run 5 it was 3 of 4.
- Lodestone made 89% of its shots, against 44% with Reed and 78% with Plumb. The simulation agrees that it was about twice as strong as Reed in 5 balls, so its lead was partly the ball. 5 balls now has its own pay rates to even that out. Practice also played a part, and one run cannot say how much.
- The spinning ring: 1 of 5 made with Reed and Plumb, then 5 of 5 with Lodestone, which the ring pulls in. In 4 of those 5 the ring was more than 80% open on arrival, so the timing can be learned.
- Frame rate stayed above 60, but runs 4 and 6 had enough slow frames to notice. The quality control ignored them. It is now stricter, and in runs 7 to 9 the slowest 5% of frames took 8.4 ms, down from 25 ms.
- Firecracker scored over three times the previous best, on rings seen twice before. Every make was a swish, as its rules demand. One run cannot say whether it pays too much.
- Loudmouth: 7 calls, 1 right. Calls came early, when they pay most and are hardest to judge.
- Buzzer beater: the first throw was lost while the phone was still turning. Fixed.

## In the prototype

- Two modes: 75 seconds, and 5 balls
- Rematch: the same rings with another ball
- 13 balls, 7 ring types, strings, knots, swish streaks, and a saved best per ball and mode
- Special shots: bank, high arc, fast
- Challenge links that carry a full round, with no server
- Stardust and Ember Dust skies, all sound made in code, vibration on Android
- Pause when the game loses focus, touch cancelling, safe areas, reduced motion
- `?tune` for feel settings and frame times, `?all` for all 67 balls, `?webgl` for the older graphics path

## Checked

| Check | Result |
| --- | --- |
| 113 rule tests | Pass |
| The same round in Node, Chrome and the Safari engine | Same score for the balls tried |
| Touch, pause, results, saving and challenge links in Chrome with emulated touch | Pass |
| Frame rate on a laptop | About 55 fps in headless Chrome, on WebGPU and WebGL 2 |
| Next ball ready after a miss | About 120 ms, target 250 ms |
| Ball balance in 5 balls, simulated | Every ball averages 0.86 to 1.09 times Reed over 320 fresh runs. It was 0.47 to 2.07 |

## Not checked

- Other phones, and heat or battery use over a long session
- Safari on an iPhone. The Safari engine on Windows is not the same thing
- Whether it is fun
- The 5 older Movers, which the simulated player cannot use
- Whether Piggy and Puffer are fun in the hand. Simulation can only check that their choices matter
- Trademark availability of the name

## Next

1. Play Piggy and Puffer on the Pixel, and compare them with the rematch.
2. Decide whether the spinning ring needs a timing cue.
3. Give it to 5 to 10 people and watch whether they press Again.
