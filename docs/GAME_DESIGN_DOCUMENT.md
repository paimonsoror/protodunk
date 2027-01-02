# Skyharp game design

27 December 2026. Describes the prototype as built. All numbers are starting values to tune.

## The round

1. Pull back from anywhere and let go. Dots show the first part of the arc.
2. A make leaves its arc in the sky as a glowing string. The newest 5 stay.
3. Later shots pluck every string they cross, and each one adds points.
4. Where two strings cross, a bright **knot** may light up. Pass through it for half as much again.
5. The ring moves after every throw.

Misses never remove strings. They end the streak.

## Modes

| Mode | Ends | A miss costs |
| --- | --- | --- |
| 75 seconds | When time is up. A ball in the air still counts | Time |
| 5 balls | On the fifth miss. There is no clock | One of your five balls |

In 5 balls the rings get tougher: more are changed, only hard ones appear from the 21st throw, and spinning rings speed up. Best scores are kept separately. Each ball also has its own pay rate here, because without a clock a ball that rarely misses plays for longer. Before that, Lodestone earned about twice as much as Reed. The rates only raise balls, so none is ever paid less than in 75 seconds.

**Same rings, another ball.** After a run, a player can pick another ball and meet exactly the same rings in the same order, racing the run they just finished. It answers the question the owner asked after three runs: "I wonder if I'm better with a different ball."

## Scoring

**Points = quality × (make points + string points for each string crossed) × ring bonus × streak × special shots**

Reed, the starting ball, pays 10 a make and 10 a string. Other balls differ: see [BALLS.md](BALLS.md).

| Shot | Quality | What happened |
| --- | --- | --- |
| Rim | 1 | The ball touched the rim and still dropped |
| Swish | 2 | Never touched the rim |
| Perfect swish | 3 | Never touched the rim, through the centre |

**Swish streak.** Each swish in a row adds ×0.5 to the next shot, up to ×4. A rim shot or a miss ends the streak. This gives every shot a real choice: chase one more string, or protect the streak.

Example: a perfect swish across two strings, on a normal ring, after two swishes: 3 × 30 × 1 × 2 = 180.

## Special shots

These multiply each other, and only pay if the ball goes in.

| Shot | Pays | How |
| --- | --- | --- |
| Knot | ×1.5 | Pass through the bright point where two strings cross |
| Bank | ×2 | Bounce in off a glowing panel. It stays a swish if the ball never touches the rim |
| High arc | ×2 | Climb to the top tenth of the court |
| Fast | ×1.25 | Throw it hard and flat. Lobs never count |

**High arcs pay more than fast shots because they are harder.** In simulation, a player who lobs everything makes 49% and one who fires everything flat makes 61%. Neither beats a player who reads each ring.

**Panels** appear on about one throw in five, from the fifth throw on, beside plain and wide rings. Each is placed by working backwards from a rebound that drops in, and never where it would block every direct shot. A banked shot leaves a bent string, which later shots can cross in new places.

## Changing rings

About half of all throws use a changed ring.

| Ring | Effect | Bonus |
| --- | --- | --- |
| Wide ring | 38% wider | None |
| Soft funnel | Guides rim touches in, and they do not end a streak | None |
| Tight ring | 24% narrower | ×1.5 |
| Raised edge | A wall that turns away flat shots | ×1.25 |
| Hard edge | Any touch kicks the ball out. No gentle roll | ×1.25 |
| Spinning ring | Turns end over end. Time the throw so it is open when the ball arrives. Any pass through it counts, from either side | ×1.5 |

**Harder rings pay more,** so bad luck is also an opportunity.

**Random but fair.** Rings come from the round's seed. They surprise you, and everyone playing the same challenge gets the same ones in the same order.

### How they behave

500 simulated throws at each ring, with the same aiming error:

| Ring | Swish | Drops off the rim | Miss |
| --- | --- | --- | --- |
| Normal | 75% | 16% | 9% |
| Wide | 96% | 3% | 1% |
| Soft funnel | 77% | 21% | 2% |
| Tight | 52% | 26% | 23% |
| Raised edge | 69% | 22% | 9% |
| Hard edge | 80% | 3% | 17% |

The aiming error is invented. This compares rings with each other and does not predict real players.

## Balls

There are 90 balls so far. The goal was about 60 unlockable balls, each with its own physics, a strength and a weakness. The full list is in [BALLS.md](BALLS.md).

**Rules**

1. A ball is a role, never a rank. A later unlock is different, not better.
2. Every weakness is something you can feel while playing, not only a smaller number.
3. Every ball in a challenge meets the same rings in the same order.
4. No ball is sold. Appearance can be.
5. Any ball can be tried in practice before it is unlocked. (Proposed)

**Balls with a trick.** The strongest ideas change a decision, not only a number. These twenty-nine are in the prototype. Comet has no trick: it is the usual arc at three times the speed, for quick play.

| Ball | The rule | The decision |
| --- | --- | --- |
| Firecracker | A swish pays far more. Anything else blows it up, and at the rim it burns nearby strings | How much to risk once there are strings to lose. Strings in danger glow red |
| Buzzer beater | A four second shot clock. The later the release, the more it pays, up to ×4 | Hold or shoot |
| Bounce pass | One floor bounce pays ×1.3, two pay ×4 | Straight, safe bounce or gamble |
| Loudmouth | A tap in flight calls a swish. Sooner pays more, up to ×3. A wrong call pays nothing and snaps every string | Whether to call, and when |
| Goat | The streak grows only while each arc peaks higher than the last | How to ration height |
| Piggy | Swishes are saved, not scored, and fatten the pig. Tap for the hammer, then hit the rim to be paid in full. By accident, a quarter is left. A wide miss loses it all | Save once more, or smash now |
| Puffer | Swells and shrinks while you aim. The bigger it is when you let go, the more a swish pays and the less room it has. Off the rim it pays no size bonus | How big to go for this ring |
| Laser | Flies dead straight and bounces off the edges of the court, up to four times. Each bounce after the first pays more, up to ×5 in 75 seconds and ×16 in 5 balls | How many bounces to risk |
| Magpie | Two rings hang in the sky, one solid and one a ghost. A tap before the throw switches them, and the ball flies straight through the ghost. The harder ring is marked, and pays ×1.5 in 75 seconds or ×2 in 5 balls | The safe ring or the brave one |
| Triple shot | Three pulls load three balls, each heavier than the last. The third pull sends them all off in a quick ripple. Matching arcs collide. All three in pays 500 extra. One miss keeps the streak, two break it. In 5 balls, one of them going in keeps the ball for the first 8 volleys, then it takes two for the next 8, then all three | Which three arcs, and in which order, so that none of them meet |
| Dandelion | Wind pushes it sideways, from a breeze to a gale, and the guide does not show it. Stronger wind pays more, up to ×1.75. The weather changes one step at a time | Fire low under the wind, or trust your read and lob it |
| Probe | Rocks fill every sky and leave one gap to the ring. Only the start of the arc is shown after the first throw. Every shot pays far more | Find the gap, then trust your hand to hit it |
| Fishbowl | Each string crossed on the way in adds a drop of water. Fill the bowl exactly to the brim and the shot pays ×6; one drop too many spills it, and the shot pays nothing. A tap pours it out. The bowl shows what the aimed shot would add | Take a small shot now, line up the exact one, or pour and start again |
| Aurora | The sky splits into three glowing bands. A shot pays by how brightly the band it peaks in glows, up to ×6, then that band goes dark and pays nothing while the others keep brightening. The band an aimed shot would reach is always shown | Which band to spend, and when to let one brighten for later |
| Slam | One tap in the air bounces it down off a leaning wall. At the top it drops straight, earlier it comes back, later it dives on. A slam keeps the streak but pays half a swish. It also works after a bounce off the rim | Trust the arc, or slam it. And when |
| Eight ball | Every make knocks the ring the way the ball was going, and it stays where it stops. Roll it down the black hole for ×8 and a new ring. Roll it past the hole and you also start over, unpaid. The guide shows the way it would roll | Score now, or place the ring for the next shot |
| Pebble | Skips off your strings if it comes down flat enough, with the same hop every time. Each skip doubles the shot, up to ×8. Gold rings mark the skips while you aim | A plain shot through a gap, or one, two or three skips |
| Live wire | Link a cloud to a mast with your strings. The shot that completes the link pays ×3 for each string the lightning runs through, up to ×243, and burns them. Strings glow blue on the cloud and gold on the mast, and a thread of light shows the bolt an aimed shot would set off. The game says when a bolt is within reach, but not which arc | Take the short bolt now, or hang strings for a longer one |
| Starfish | A star burns where strings cross. Fly through it and score, and the shot doubles for every string in it, up to ×16. Your string joins the star, so it grows until its oldest string fades | Which arc through the star, and is a full star in a hard ring worth the risk |
| Eclipse | Every string a shot crosses moves the moon a step towards the sun. Land it exactly there and the shot pays up to ×12, more for a longer last leap. Too far and a new moon starts. The first moon of a round starts nearer | How many strings to cross now, so that the last leap is a long one |
| Snowglass | Strings a shot crosses freeze. Cross a frozen one and it shatters, and the shot pays ×3 for each. Smashed strings are gone | Smash now, or freeze more and smash them all at once |
| Puppy | A puppy on the grass leaps for every ball that goes in. A longer leap pays more, up to ×50 for the whole lawn. It reaches one spot further after every catch, stays where it lands, and is calm again after a ball it cannot reach. The guide shows the leap, and the stone below the grass what every spot pays | Take the long leap now, or leave the puppy at one end for a longer one next |
| Shark | Five fish swim half way to the ring, in five places one above the other. Every fish the shark flies through doubles the shot, up to ×32 for all five. Fish right beside it flee one place up or down, so a small shot now can herd them together for a big one. Those it hits scatter. The guide shows which fish it hits and where the others flee, and each place shows what it pays before you aim | Fish now, or herd them for later? |
| Lion | Three burning hoops hang half way, in any order. A leap through the wide one pays ×2, the middle one ×4 and the small one ×8. An edge knocks the ball off its line and pays nothing extra. The guide leads up to the hoops and no further. A hoop with hardly a way on into the ring burns low | Which hoop do I dare from here? |
| High five | The last five shots that went in fly again with every throw, each along its own string. Meet one in the air and the two slap hands. One clap pays ×2, five pay ×6. A miss sends the oldest one home. Two are already flying at the start. Hands in the sky show where each can be met, and turn gold when the aim meets them | Which of my old shots can this arc meet, and where should it fly itself next time? |
| Seesaw | Every basket comes down on a giant seesaw and throws balls off its other side, the nearest first. Each one doubles the shot, up to ×32. A hit further out throws more. Half of them fall back, and the ball stays where it landed. A miss changes nothing. Every place shows what it pays before you aim, and the balls that would fly glow | Slam now, or load one side for a bigger slam? |
| Racer | Five rivals leave the hand with the ball and fly their own arcs into the same ring. Lower is faster. Beat all five for ×15, fewer for less, down to ×2 for the last place. Their lines light up when the aim beats them, and the guide names the place | Fly low and win, or play safe for a place? |
| Gong (experiment) | A bronze, silver or golden gong rocks beside the ring, each metal to its own beat. A basket off it pays ×4, ×8 or ×20. Small gongs are hard and big ones are easy, and most gold is small. Gold also rocks the fastest and the furthest. A gong that rings without a basket still pays a little. The guide shows where the gong will be when the ball arrives, and which way the ball comes off it | Do I wait for the moment, throw now, or go straight in? |
| Atom | Electrons circle the ring. It starts with one, and another joins every 0.9 seconds, up to six. Each one the ball slips past doubles the shot, from ×1 to ×32. Touch one and it flings the ball away. After the sixth has had its turn, all but one fly off. How fast they whirl differs from sky to sky. Outlines show where they will be when the ball arrives, and the number in the middle what it will pay then | Go now, or wait for one more? |
| Sparkler | Every basket hangs a firework at the top of its arc. Fly through one and score, and all those near it go off too, for ×2 up to ×32. A miss sets nothing off. The guide shows which ones the shot would set off, and where its own would hang | Light the group now, or hang one more beside it first |
| Sputnik | A small planet hangs between the hand and the ring and pulls the ball. Three rings around it show how close a pass counts, and the closest pays the most. Hit the planet and the bonus is gone | How close to dare, on every throw |
| Beaver | Every basket falls into a river below and becomes a log. A log that joins others pays for the whole row, and a row from bank to bank bursts and clears the river. Hit a log and it cracks, hit it again and it breaks, and neither basket gets a row bonus. A cracked log still counts in its row. While aiming, an outline shows where the log would lie, orange over one it would crack and red over one it would break | Score the easy way, or choose the arc that drops the log where the row needs it |

**Unlocking (proposed).** Feats, not grinding. The first ball in a family unlocks through a feat that hints at the family, such as "score off a raised edge" for Heavies. The other four unlock by doing well with that family.

**Fair competition (proposed).** Friend challenges lock both players to one ball. The daily round lends everyone the same ball. Open leaderboards are kept per ball.

**Release in waves.** 24 at launch, growing to 60.

| Stage | Balls | Purpose |
| --- | --- | --- |
| Prototype | 6: Reed, Basketball, Plumb, Drift, Lodestone, Skip | Do people form favourites? |
| Launch | 24: at least one ball from each family, most with two that contrast | Every idea present, each with a choice |
| Updates | One family set at a time, up to about 65 | Reasons to return |

## Ideas to test later

- A moving ring.
- Ring changes you choose, by shooting through a floating token.
- A warning one throw ahead, so players can plan for the next ring.

## Open questions

- Does the knot give each throw a goal, or does it feel like an order?
- Greed still has almost no cost in the simulation: chasing the most strings scores about the same as reading the sky. Do real players feel a choice?
- Is the spinning ring fair? The simulated player times it perfectly, so only people can answer this. The owner found one unfair miss, now fixed.
- Are there now too many bonuses to notice in one round?
- Is half of all throws too many changed rings?
- Does losing a long streak to a rim shot feel fair or cruel?
- Are the raised and hard edges easy to tell apart at a glance?
- Do players notice the difference between two balls in the same family without being told?
- Are Movers worth more than their slightly lower points once people learn to tap?

## Unlock ladder (proposed, not built)

On hold: every ball stays open while new ones are still being added (decision 108).

Every ball but Reed starts locked. A score in 75 seconds with one ball unlocks the next. The order runs from balls you can throw at once to balls that need a plan.

| | Ball | Unlocks at |
| --- | --- | --- |
| 1 | Reed | Yours from the start |
| 2 | Basketball | 1,500 with Reed |
| 3 | Comet | 1,600 with Basketball |
| 4 | Skip | 1,700 with Comet |
| 5 | Plumb | 2,000 with Skip |
| 6 | Drift | 2,000 with Plumb |
| 7 | Goat | 2,200 with Drift |
| 8 | Dandelion | 2,400 with Goat |
| 9 | Lodestone | 2,800 with Dandelion |
| 10 | Magpie | 2,800 with Lodestone |
| 11 | Bounce pass | 3,200 with Magpie |
| 12 | Buzzer beater | 3,400 with Bounce pass |
| 13 | Puffer | 3,600 with Buzzer beater |
| 14 | Probe | 4,000 with Puffer |
| 15 | Loudmouth | 4,000 with Probe |
| 16 | Triple shot | 4,500 with Loudmouth |
| 17 | Laser | 4,500 with Triple shot |
| 18 | Piggy | 4,500 with Laser |
| 19 | Firecracker | 5,000 with Piggy |

The targets come from 120 simulated rounds per ball. A simulated newcomer reaches each of the first five about once in two to four tries. A simulated player with the owner's hand reaches each of the last five about once in one to three tries. Real players will differ, so check these against real scores first.

Rules that keep it fair:

- No dead ends. An equally hard score in 5 balls counts too, and a target gets easier after several tries.
- A challenge link always works, even with a locked ball.
- Balls someone has already played stay unlocked.
- Nothing is sold. Unlocks are saved only in that browser, so the player should be told so.
