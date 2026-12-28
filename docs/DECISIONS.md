# Decisions

Newest first. "Proposed" means built that way for now and open to change.

| # | Date | Decision | Status | Main reason | What would reverse it |
| --- | --- | --- | --- | --- | --- |
| 41 | 2026-12-28 | Piggy and Bubblegum stay out for now | Proposed | Piggy pays best if you never choose to smash it, so its choice is false. In 5 balls, Bubblegum pays small bubbles better than big ones, the opposite of its promise | A fix makes the choice real |
| 40 | 2026-12-27 | Buzzer beater, Bounce pass, Loudmouth and Goat join the prototype. Beach ball, Banker, Plummet and Kite move to later waves, which keeps 24 at launch | Proposed | Each changes what a player does, not only the numbers. Two inventor agents proposed six balls, and a playtester agent played them throw by throw | Phone play disagrees |
| 39 | 2026-12-27 | One floor bounce pays ×1.3 and two pay ×4, not double each time | Proposed | With doubling, always bouncing once beat a straight shot by about 40% in simulation, so there was no choice | |
| 38 | 2026-12-27 | Firecracker: a swish pays far more, and anything else blows it up. A blast at the rim burns every string within 1.25 units. A blast on the floor burns none | Accepted | Owner's idea. The limited reach was added so a near miss is the costly one, which no other ball does. Joins the prototype, and Twin moves to a later wave to keep 24 at launch | Players find it too punishing |
| 37 | 2026-12-27 | No easier start for new players | Accepted | Planned after the first round. The owner likes the difficulty, and went from 44% to 78% made within a few runs | Other new players give up early |
| 36 | 2026-12-27 | Each ball has a separate pay rate in 5 balls. Rates only raise balls, never cut one | Proposed | With the timed values, balls earned from 0.47 to 2.07 times Reed there, so one ball was always the answer. Raising the rest keeps old best scores beatable | |
| 35 | 2026-12-27 | After a run, the same rings can be played again with another ball, racing the last run | Proposed | The owner's reaction to the difficulty was to wonder about other balls. Every ball already met the same rings | Players would rather have fresh rings |
| 34 | 2026-12-27 | A second mode, 5 balls: no clock, and the fifth miss ends it. Rings get tougher | Accepted (mode). Proposed (five, and the ramp) | Owner's request. The ramp stops good players going on for ever: simulated runs last from under a minute to about 3 | Runs feel too short or too long |
| 33 | 2026-12-27 | A spinning ring joins the changed rings, paying ×1.5 | Accepted (ring). Proposed (bonus and speed) | Owner's request | It feels like luck |
| 32 | 2026-12-27 | Glowing panels beside the ring. A bank shot pays ×2 and leaves a bent string | Accepted (panels). Proposed (details) | Owner's request. The bent string ties it to the rest of the game | Panels clutter small screens |
| 31 | 2026-12-27 | High arcs pay ×1.5 and fast shots ×1.25. Fast means driven sideways | Accepted (bonuses). Proposed (sizes) | Owner's request. Counting total speed would have rewarded lobs twice | Everyone lobs |
| 30 | 2026-12-27 | Simulated players now aim worse and take 2 seconds a throw | Proposed | The first real round made 62% of its shots. The old "novice" was far better than that | More real rounds disagree |
| 29 | 2026-12-27 | Code is public at github.com/paimonsoror/protodunk. Research and early studies stay out of it | Accepted (repository). Proposed (leaving research out) | The owner created a public repository. The research discusses other companies' games | Owner makes the repository private |
| 28 | 2026-12-27 | Challenge links carry every throw, and the receiving phone replays them to check the score | Proposed | No server needed, and a changed link is ignored. A full round makes a link of about 300 characters | A leaderboard needs a server anyway |
| 27 | 2026-12-27 | Prototype has a score, a best, and links. No unlocks, accounts or shop | Proposed | It exists to answer one question: do people want another shot? | |
| 26 | 2026-12-27 | One knot lights up where two strings cross. Threading it doubles the shot | Proposed | With 7 strings and no knot, aiming for strings beat not caring by ×1.22 for a middle player. With 5 strings and a knot, ×1.65 | Players ignore it, or feel forced into one shot |
| 25 | 2026-12-27 | 5 strings stay in the sky, down from 7 | Proposed | The simulated player crossed about 5 of 7 on every throw, so crossing was not special | The sky feels empty |
| 24 | 2026-12-27 | The name stays Skyharp | Accepted | Owner's choice. Trademark not checked | A conflict is found |
| 23 | 2026-12-27 | A theme is only a sky and a set of colours. Strings, ring, balls and effects are shared. Launch with Stardust and Ember Dust; Polar Night next | Accepted | Owner wants several themes if support is cheap. Stardust, Ember Dust and Polar Night share everything else | A new effect needs separate work in each theme |
| 22 | 2026-12-27 | Space Poster and High Morning are parked | Accepted | Both need their own strings, and Space Poster its own ball drawing and output. Each new effect would be built again for them | Players ask for a bright theme |
| 21 | 2026-12-27 | Release balls in waves: 24 at launch, growing to 60. 6 in the prototype | Accepted | Each ball needs real playtesting. A simulated player cannot tell us which are fun | Early testers ask for more variety |
| 20 | 2026-12-27 | Each ball is a row of data, in 12 families of five | Accepted | Makes 60 affordable to build and learnable to play | Balls in a family feel the same |
| 19 | 2026-12-27 | About 60 unlockable balls with their own physics, strengths and weaknesses, Basketball among them | Accepted | Owner's request | |
| 18 | 2026-12-27 | No net. The goal is a floating ring, not a basketball hoop. A swish sends out a ripple of light | Accepted | Owner's request | |
| 17 | 2026-12-27 | Ring changes look random but come from the round's seed, so rivals face the same ones. Harder rings pay more | Proposed | Keeps surprise without unfair contests | |
| 16 | 2026-12-27 | Rings change at random: wide, soft funnel, tight, raised edge, hard edge | Accepted | Owner's request | Players cannot tell them apart quickly |
| 15 | 2026-12-27 | Swishes score more than rim shots (accepted). Consecutive swishes build a streak of up to ×4 (proposed) | See text | Owner's request. In the model, the streak makes careful play beat greedy play by 5 to 8% | Streaks feel punishing |
| 14 | 2026-12-27 | Stardust is the main look | Accepted | Best reaction to the ball | The background is too busy on the real phone |
| 13 | 2026-12-27 | Three.js on WebGPU with automatic WebGL 2 fallback, replacing PixiJS (decision 6) | Proposed | You asked for the newest graphics. The look now needs lit 3D objects, glow and thousands of grains. 192 KB brotli against 169 KB, so the 1 MB budget holds | It cannot hold 60 fps on the test phone after tuning |
| 12 | 2026-12-27 | Rings tilt, and each string counts once per shot | Proposed | In the model, reading the board then beat always lobbing at every skill level in landscape | Tilt confuses new players |
| 11 | 2026-12-27 | Main test phone: Pixel 11 Pro Fold, folded. Outer screen 1080 × 2342, 19.5:9 | Accepted | Owner's phone, normal phone shape | |
| 10 | 2026-12-27 | Landscape, replacing decision 3 | Accepted | Owner's preference | |
| 9 | 2026-12-27 | Ghosts and challenges travel inside the link, with no backend in the prototype | Proposed | A full round is about 200 bytes | Links prove too long for messaging apps |
| 8 | 2026-12-27 | Budget of 1 MB to first shot and 3 MB in total, replacing 5 MB | Proposed | 5 MB cannot meet the 3 second target at 10 Mbps | None expected |
| 7 | 2026-12-27 | Custom fixed-step physics at 120 steps per second | Proposed | One ball and one ring; replays must match on every device | A concept needing many colliding bodies |
| 6 | 2026-12-27 | PixiJS v8 on WebGL2 | Replaced by 13 | Custom shaders and 2D text without unused systems | Choosing Halocline could favour Three.js |
| 5 | 2026-12-27 | A miss does not remove a string | Proposed | In the model, novices otherwise rarely saw the signature moment | Playtests show misses feel weightless |
| 4 | 2026-12-27 | Relative pull-back aim from anywhere on screen; test against forward aim | Proposed | No thumb over the ball or ring, and no handedness setting | More wrong-way releases than forward aim |
| 3 | 2026-12-27 | Portrait | Replaced by 10 | One-handed; in the model, landscape had a dominant strategy | Most testers find it cramped |
| 2 | 2026-12-27 | Skyharp as the concept | Accepted | Highest weighted score, 8.75 against 7.65 and 7.05 | Prototype step 1 or 2 fails |
| 1 | 2026-12-27 | Ball-based trajectory shooting; paper glider set aside | Accepted | Stated in the project brief | |
