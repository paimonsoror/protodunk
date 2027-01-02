# Project status

Updated 1 January 2027.

**The owner has played 19 runs on the test phone and keeps coming back: "lots of fun so far", then "another fun round" and "another fun one".** One person is not proof, but it is the reaction the prototype was built to look for.

## Real runs so far

Runs 2 to 19 were on the Pixel 11 Pro Fold in Chrome, which offered WebGL 2 but not WebGPU. The log for run 1 did not name its device. Runs 7 to 9 used the same rings, and so did runs 10 to 13, and runs 15 to 19.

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
| 10 | 5 balls | Piggy | 12 of 16 | 8 | 3,387 | 112 fps |
| 11 | 5 balls | Goat | 8 of 13 | 4 | 2,960 | 119 fps |
| 12 | 5 balls | Firecracker | 9 of 14 | 8 | 13,893 | 115 fps |
| 13 | 5 balls | Puffer | 3 of 8 | 1 | 186 | 114 fps |
| 14 | 5 balls | Puffer | 9 of 14 | 1 | 5,750 | 117 fps |
| 15 | 5 balls | Magpie | 6 of 11 | 3 | 1,192 | 116 fps |
| 16 | 5 balls | Bounce pass | 6 of 11 | 3 | 1,365 | 119 fps |
| 17 | 5 balls | Plumb | 15 of 20 | 3 | 6,440 | 115 fps |
| 18 | 5 balls | Piggy | 10 of 14 | 4 | 7,239 | 115 fps |
| 19 | 5 balls | Loudmouth | 19 of 24 | 6 | 5,912 | 116 fps |

**What they show**

- In runs 2 to 4, 11 of 15 misses fell short, and only 1 of 8 long throws went in. In run 5 it was 3 of 4.
- Lodestone made 89% of its shots, against 44% with Reed and 78% with Plumb. The simulation agrees that it was about twice as strong as Reed in 5 balls, so its lead was partly the ball. 5 balls now has its own pay rates to even that out. Practice also played a part, and one run cannot say how much.
- The spinning ring: 1 of 5 made with Reed and Plumb, then 5 of 5 with Lodestone, which the ring pulls in. In 4 of those 5 the ring was more than 80% open on arrival, so the timing can be learned.
- Frame rate stayed above 60, but runs 4 and 6 had enough slow frames to notice. The quality control ignored them. It is now stricter, and in runs 7 to 9 the slowest 5% of frames took 8.4 ms, down from 25 ms.
- Firecracker scored over three times the previous best, on rings seen twice before. Every make was a swish, as its rules demand. It led again in run 12, on new rings. A simulated player who throws like the owner says typical runs are in line with Reed, so its pay stays.
- Piggy: with the hammer up, five swishes in a row paid nothing. The hint was unclear, and has been rewritten. The last throw went cleanly through a spinning ring but did not count. Fixed.
- Puffer: most throws were let go near full size, where few swish. The hint pushed that way, and has been rewritten. The timing itself looks comfortable.
- Loudmouth: 7 calls, 1 right. Calls came early, when they pay most and are hardest to judge.
- Runs 15 to 19: 23 of 24 misses were wrong in strength, by 4 to 23%. In 19 of those the direction was within 4 degrees. 9 of 10 were too hard in runs 15 and 16, then 13 of 14 were too soft. 12 of 22 went in during the first two runs, then 44 of 58.
- Long throws are no longer a weak spot: 22 of 31 went in.
- Magpie: 8 of 11 throws were at the marked ring, and 4 of those went in. No throw was aimed at the ghost by mistake. No swaps after the fourth throw. One run cannot say more.
- High arcs: 1 throw in 80, though one was open on nearly all of them. In simulation, chasing them at ×1.5 costs 7 to 22%, so the bonus is too small to tempt anyone. At ×2 it is about even in 75 seconds, so ×2 is what it now pays.
- Five balls on the same rings, 75 seconds each, on the owner's PC with a mouse (Intel Iris Plus, 60 Hz, WebGPU): Reed 4,879 (14 of 15), Eight ball 3,929 (11 of 14, 8 of them down the hole), Fishbowl 2,706 (10 of 17), Lodestone 2,670 (18 of 20), Live wire 1,469 (13 of 15, two bolts). "What a fun couple of rounds." There was not one high arc in 81 throws. In Live wire that left nearly every string on the mast. 55 to 59 fps, with the picture lowered to the last or next to last step, while simulations were using the same processor
- Loudmouth: called once in 24 throws. The same throws with every one called at once would have scored 9,314.
- Buzzer beater: the first throw was lost while the phone was still turning. Fixed.

## In the prototype

- Two modes: 75 seconds, and 5 balls
- Rematch: the same rings with another ball
- 39 balls, 7 ring types, strings, knots, swish streaks, and a saved best per ball and mode
- Special shots: bank, high arc, fast
- Weather for Dandelion, rock fields for Probe, water for Fishbowl, three bands of light for Aurora, a black hole for Eight ball, a storm for Live wire, stars for Starfish, a moon for Eclipse, ice for Snowglass, fireworks for Sparkler, a meadow for Puppy, a shoal of fish for Shark, burning hoops for Lion, earlier shots that fly again for High five, a seesaw for Seesaw, five rivals for Racer, gongs for Gong, electrons for Atom, a planet for Sputnik and a river for Beaver
- Challenge links that carry a full round, with no server
- Stardust and Ember Dust skies, all sound made in code, vibration on Android
- Pause when the game loses focus, touch cancelling, safe areas, reduced motion
- `?tune` for feel settings and frame times, `?all` for all 92 balls, `?webgl` for the older graphics path

## Checked

| Check | Result |
| --- | --- |
| 256 tests of the rules and the picture quality control | Pass |
| Fishbowl's and Aurora's previews against what then happened, simulated | Right on all but 1 of 12,714 Fishbowl shots and all 1,106 Aurora shots. In the one miss the ball brushed a raised edge too softly to count as a rim hit, but enough to reach one more string |
| Eight ball's roll and Pebble's skips against what the guide showed, simulated and by touch | Right on every clean shot: 4,664 rolls in simulation, and every roll and skip in a touch test |
| Live wire's bolt against what the guide showed, simulated and by touch | Right on all 4,954 makes on still rings, rim shots included, and 274 of 275 on spinning ones. Right on every throw of a touch test |
| Sparkler's fireworks against what the guide showed, simulated and by touch | The right ones went off on all but 4 of about 26,000 clean shots (3 on spinning rings, 1 on a raised edge), and the new one always hung where shown. Right on every clean shot of a touch test |
| Old challenge links, 14 tried | All keep their scores |
| Puppy's leaps against what the guide showed, simulated and by touch | The playtester agent's 1,235 clean shots all came down where shown. So did every clean shot of a touch test at two screen sizes. A shot off the rim can come down anywhere |
| Shark's bites against what the guide showed, simulated and by touch | Right on all 1,588 clean baskets of the playtester agent, and on every clean shot of a touch test at two screen sizes. Off the rim 372 of 373 |
| Lion's low fires against the real odds of each hoop, simulated | On 900 skies the picture was right for all but 39 of 2,700 hoops. By touch, on two screen sizes, fires and numbers followed the rules on every board |
| Lion's hoops against what the guide showed, simulated and by touch | The playtester agent found no wrong promise in 5,521 throws, and a touch test at two screen sizes found none |
| High five's claps against what the guide showed, simulated and by touch | Right on every clean basket of the playtester agent, of the unit tests and of a touch test at two screen sizes |
| Seesaw's landings against what the guide showed, simulated and by touch | Right on all 4,635 baskets, rim shots included, and every one is seen to come down in the place that counts. Right on every throw of a touch test at two screen sizes |
| Racer's place against what the guide showed, simulated and by touch | Right on every clean basket of the unit tests, of 2,607 simulated ones near the limit, and of a touch test at two screen sizes. All 1,200 skies tried can be won |
| Gong's bounce against what the guide showed, simulated and by touch | Right on all 506 simulated bounces off rocking gongs that did not touch the rim first, on 2,985 off still ones, and on every one of a touch test at two screen sizes. Of 117,000 random pulls at rocking gongs the guide was wrong on 17, after a graze of the rim. The straight way stays open at both ends of the swing on all 803 gongs tried |
| Atom's outlines against what happened, simulated and by touch | Right on all 5,520 simulated throws that did not touch the ring first, and on every such shot of a touch test at two screen sizes. A ball that misses the ring can still be hit on its way out. In 5,567 throws the built ball scored exactly as the one the playtester agent measured |
| Gong's sound | The owner calls it "perfect", heard on the phone. Measured: it never clips, and bigger gongs ring lower |
| Balls already live, new rules against the live ones | 2,852 rounds and 133,905 throws came out identical, but for the time Beaver's and Puppy's ball takes to fall. All 1,640 links made with the live rules check out |
| Probe's rock fields | One clean gap in every sky tried. All 1,662 secret arcs thrown at still rings went in. A second route is very rare, and only by clipping the rim |
| Upright phone that cannot lock the screen, in Chrome and the Safari engine: throws, scrolling, turning mid-round, layout | Pass |
| The same round in Node, Chrome and the Safari engine | Same score for the balls tried |
| Touch, pause, results, saving and challenge links in Chrome with emulated touch | Pass |
| Frame rate on a laptop | About 55 fps in headless Chrome, on WebGPU and WebGL 2 |
| Next ball ready after a miss | About 120 ms, target 250 ms |
| Ball balance in 5 balls, simulated | Every ball averages 0.83 to 1.12 times Reed, but for Shark (0.66) and Lion (0.46), which this simulated player cannot play well. Careful players get about 1.01 and 1.13 with the owner's hand. Seesaw averages 1.00 but is kind to beginners, 1.31 with the weakest aim. It was 0.47 to 2.07 before 5 balls had its own pay |
| Ball balance in 75 seconds, simulated | Averages 0.87 to 1.14 times Reed for most balls. Triple shot reaches 1.23 since its 500 extra, though real rounds with it score far below Reed. The simulated player undersells Starfish, Eclipse, Snowglass and Beaver, and knows only roughly how to build a group with Sparkler. It gets 0.81 with Puppy, because it hardly plans where to leave it. A careful player gets 0.97. With Shark it gets 0.49 to 0.62 and with Lion 0.57 to 0.71, because it neither herds fish well nor aims at a hoop. The playtester agents' careful players get 0.97 and 1.08 with the owner's hand. High five gets 0.87 to 1.01 and Seesaw 0.74 to 0.97, where careful players get 1.00 and 0.96 |

## Not checked

- Other phones, and heat or battery use over a long session
- The turned picture and the Home Screen app on a real iPhone. Both were only tried in the Safari engine on Windows, which is not the same thing
- Whether it is fun
- The 5 older Movers, which the simulated player cannot use
- Whether Magpie's ghost ring is clear on a small screen
- Whether Laser's reflections can be judged by eye, and whether Comet is too quick to follow. Simulation can answer neither
- Triple shot, Dandelion and Probe on a real phone. Real players may misread the wind by more than the 25% assumed, and may misjudge a gap in the rocks by more than the third of a ball assumed
- Shark on a real phone: played once, 8,565 points in 5 balls. Groups of three or more fish brought in 90% of the points, and one throw 48%. Open: whether the fish can be told apart on a small screen, whether players see that a small shot can herd them, and whether a biggest bite that makes 36 to 45% of a round feels great or decides too much. Five fish in the lowest place with no arc to them was the dullest moment for the playtester agent
- High five on a real phone: played once, 10,219 points in 5 balls, 22 of 27 in, up to four claps. Open: whether five flying balls and their hands are too much to read, and whether the claps sound right on a phone speaker. The playtester agent only tried flat arcs, and no daring hand, with the final numbers
- Racer on a real phone: played once, 21,300 points in 5 balls, 25 of 30 in. Six throws went for 1st and two of them won. Second place came eight times. Open: whether five lines are easy to read, whether slow motion helps or gets in the way after the tenth time, and whether a careful player feels left behind. With a steady hand on safe throws it pays only 0.73 of Reed in 5 balls
- Atom with more rounds. The owner calls it "awesome" and "a great challenge". Two 5 balls rounds on the Pixel, the first stopped early, sank 7 of 15. The full one scored 631 at 117 fps, and its replay shows that all five misses were hits by an electron. Three of those came 0.05 to 0.15 seconds after the gap had closed, and two were at five electrons in a fast sky where that aim had hardly a gap. Waiting was no chore: most throws left about 1.2 seconds after the ring came up, with three electrons, where simulated people waited 5.3. With three they sank 7 of 9, with five none of 4. Open: whether slow skies, where ×16 and ×32 are within reach, get noticed, and how it plays in 75 seconds
- Gong with more rounds of rocking (decision 110). "Much more challenging!", says the owner, the "good kind", and the sounds are "perfect". So its difficulty stays as it is. Their first 5 balls round made 2,523 points, 13 of 18 in, at 117 frames a second. With still gongs it was 57,615, with 25 of 30 in. 14 of 15 gongs were aimed at and 9 went in, against 22 of 26 before. At today's pay the older round would be worth about 24,400. Gold makes the difference: 8 of 8 went in then, at ×4.5 on average, and 2 of 4 now, both at ×1. Of the 5 misses, 3 had the wrong strength or direction for any moment of the swing, 1 went in at almost no moment, and 1 was a tenth of a second off. One of the 3 was the guide's fault and is fixed (decision 111). Open: whether players now sometimes turn a gong down
- Seesaw on a real phone: played once, 6,803 points in 5 balls, 19 of 24 in, but 14 of them paid only ×2 (decision 106). Open: whether the dimmed payouts and the new hint change that, whether the numbers can be read on the smallest phones, whether players load one side on purpose, and whether it feels different enough from Beaver and Puppy
- Lion on a real phone: played once, 4,038 points in 5 balls. All 12 throws cleared a hoop, 4 of them the small one, and all 5 misses came at the ring. Open: whether low fires are seen in time, whether those on a turning ring distract, whether the roar is too much after the tenth time, and why at least 1 frame in 20 took twice as long as with Shark (112 frames a second on average)
- Puppy on a real phone. The first 5 balls round on the Pixel made 7,239 points with 22 of 27 in, at 114 frames a second and full quality. Leaps of four and five spots brought two thirds of it, the biggest 19%. The puppy reached the whole lawn after three baskets and no ball ever came down out of reach, so the weakness was over early. Only 6 of 27 throws aimed for the longest leap that was on, which is why the payouts now stand under the grass. Still open: whether people leave the puppy at one end on purpose now that they can see the numbers, whether it stays fun once it reaches the whole lawn, whether slow motion is too much after the tenth time, and whether the barks and whimpers sound right. Nobody has heard them on a phone speaker yet
- Sparkler on a real phone. The first 5 balls round on the Pixel made 5,615 points with 19 of 24 in, at 118 frames a second and full quality. The owner builds groups: they left a single firework alone on 7 of 9 throws where another shot was as possible, and aimed for a group on 7 of 10 throws where one could go. Fireworks brought 82% of the score, the biggest shot 21%. Still open: whether the cords can be seen among the strings, and whether one shot decides too much of a round. The playtester agent's biggest throw made 44% of the score in 75 seconds and 52% in 5 balls
- Sputnik with more players. The owner calls it fun. Two 5 balls rounds on the Pixel made 237 and 41,406 points. ×8 was tried 19 times and scored 13 times. A score like that is not special to Sputnik: with a hand that steady, simulated Reed averages about 65,000
- Beaver on a real phone since a log survives its first hit: whether a crack is noticed and acted on, and whether dams still feel special. The first 5 balls round on the Pixel, under the older rule, made 2,703 points and broke a log on 5 of 12 baskets. The playtester agent expects cracks to feel more like a second chance than something to plan around: they change the best throw 12 to 16% of the time
- Why the Pixel lowered its picture three steps during a long streak with Sputnik. It went back up by itself later in the same round
- Snowglass on a real phone: whether saying what is in reach helps people see the big smashes. The first 5 balls round on the Pixel made 4,407 points, over half of them from two smashes, and nine better ones went unseen
- Eclipse with more players. The first 5 balls round on the Pixel made 7,052 points, with two ×8 leaps that were both set up a throw earlier, so planning the last leap seems clear. Whether the first throws still feel slow is open
- Starfish on a real phone: whether there is enough to decide, since the playtester agent found the best shot obvious on about half of its throws, and whether missing a star but scoring feels fair
- Live wire with more players, and whether the sky stays readable with five glowing strings. The owner says it "plays really nicely", and likes the lightning and the chance to score extra. In the first logged round three easy bolts were passed up, which is why the game now says when one is within reach. Its scores swing a lot: in simulation the biggest bolt is about half of a round's points, and one round in five in 5 balls has no bolt at all
- Whether planning is fun with Eight ball, and whether Pebble's skips feel aimed. Both have been played on the Pixel (7,584 and 7,223 points in 5 balls), and the owner called the new balls "amazing"
- Whether Fishbowl's new wording gets people to pour. One 5 balls round on the Pixel (3,108 points) spilled three times and never poured, though on those three throws every way in would spill
- Aurora's dark band. In one 5 balls round on the Pixel (7,857 points), 5 of 21 baskets went through a dark band and paid nothing. Every time a lit band was in easy reach, four times the top one at ×6
- Slam with more players. One round on the Pixel had six timed taps, 72 ms late on average and up to 183 ms. Two saved the shot, and none spoiled a good one. With that timing Slam scores 0.93 of Reed in 75 seconds and 0.86 in 5 balls, simulated
- Triple shot's rising bar in 5 balls. One 75 second round on the Pixel sank 3 of 3 with whole arcs showing and 11 of 37 after. A 5 balls round sank 15 of 39 for 304 points, with one full volley in 13. At that level a run lasts about a minute, and scores far less than Reed, even with 500 extra for a full volley
- Why the Pixel ran slower during Triple shot. On a laptop slowed to phone speed it costs about the same per frame as Slam
- Whether Piggy's new hint is clear, and whether Puffer's size choices are fun once players vary them
- Trademark availability of the name

## Next

1. Play Atom in 75 seconds. Then play Live wire again and see whether "Bolt in reach" helps, then Probe, Triple shot in 5 balls, and more of Slam, whose log records how early or late each tap was. Then Laser.
2. Decide whether the spinning ring needs a timing cue.
3. Play Seesaw again with its payouts dimmed when out of reach. Then Lion again with its low fires, Puppy with its payouts showing, and Beaver again with logs that survive the first hit. Then the next balls. Hoot, an owl ball, waits for perches around the ring (decision 97). Magellan, which flies around the sky, waits for a version that is a real risk (decision 102). Banjo, close to Seesaw, waits until Seesaw has been played with that change (decision 103), and Ping-pong is not built (104). Loco, Mancala and Gumball were tested and are not built (107). Gong, where the richer shot is the harder one, is live as an experiment, and now rocks so that it takes timing (109 and 110). Mouse, which eats through cheese, narrowly failed and is close to Puffer and Piggy. Four more are designed and waiting: Gilder, Halt, Gannet and the bomb. Halt and Gannet need real tap timing first, which Slam's log will show.
4. Agree the unlock ladder in the design document, then build it.
5. Give it to 5 to 10 people and watch whether they press Again.
