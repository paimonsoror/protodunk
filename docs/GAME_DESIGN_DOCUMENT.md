# Skyharp game design

27 December 2026. Describes the prototype as built. All numbers are starting values to tune.

## The round

1. Pull back from anywhere and let go. Dots show the first part of the arc.
2. A make leaves its arc in the sky as a glowing string. The newest 5 stay.
3. Later shots pluck every string they cross, and each one adds points.
4. Where two strings cross, a bright **knot** may light up. Pass through it to double the shot.
5. The ring moves after every throw. A round lasts 75 seconds, and a ball in the air at the end still counts.

Misses cost time and the streak, never strings.

## Scoring

**Points = quality × (make points + string points for each string crossed) × ring bonus × streak × 2 for the knot**

Reed, the starting ball, pays 10 a make and 10 a string. Other balls differ: see [BALLS.md](BALLS.md).

| Shot | Quality | What happened |
| --- | --- | --- |
| Rim | 1 | The ball touched the rim and still dropped |
| Swish | 2 | Never touched the rim |
| Perfect swish | 3 | Never touched the rim, through the centre |

**Swish streak.** Each swish in a row adds ×0.5 to the next shot, up to ×4. A rim shot or a miss ends the streak. This gives every shot a real choice: chase one more string, or protect the streak.

Example: a perfect swish across two strings, on a normal ring, after two swishes: 3 × 30 × 1 × 2 = 180.

## Changing rings

About half of all throws use a changed ring.

| Ring | Effect | Bonus |
| --- | --- | --- |
| Wide ring | 38% wider | None |
| Soft funnel | Guides rim touches in, and they do not end a streak | None |
| Tight ring | 24% narrower | ×1.5 |
| Raised edge | A wall that turns away flat shots | ×1.25 |
| Hard edge | Any touch kicks the ball out. No gentle roll | ×1.25 |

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

The goal is about 60 unlockable balls, each with its own physics, a strength and a weakness. The full list is in [BALLS.md](BALLS.md).

**Rules**

1. A ball is a role, never a rank. A later unlock is different, not better.
2. Every weakness is something you can feel while playing, not only a smaller number.
3. Every ball in a challenge meets the same rings in the same order.
4. No ball is sold. Appearance can be.
5. Any ball can be tried in practice before it is unlocked. (Proposed)

**Unlocking (proposed).** Feats, not grinding. The first ball in a family unlocks through a feat that hints at the family, such as "score off a raised edge" for Heavies. The other four unlock by doing well with that family.

**Fair competition (proposed).** Friend challenges lock both players to one ball. The daily round lends everyone the same ball. Open leaderboards are kept per ball.

**Release in waves.** 24 at launch, growing to 60.

| Stage | Balls | Purpose |
| --- | --- | --- |
| Prototype | 6: Reed, Basketball, Plumb, Drift, Lodestone, Skip | Do people form favourites? |
| Launch | 24: two contrasting balls from each family, such as pull and push, or floor and walls | Every idea present, each with a choice |
| Updates | One family set at a time, up to 60 | Reasons to return |

## Ideas to test later

- A backboard ring that rewards bank shots.
- A moving ring.
- Ring changes you choose, by shooting through a floating token.
- A warning one throw ahead, so players can plan for the next ring.

## Open questions

- Does the knot give each throw a goal, or does it feel like an order?
- Greed still has almost no cost in the simulation: chasing the most strings scores about the same as reading the sky. Do real players feel a choice?
- Is half of all throws too many changed rings?
- Does losing a long streak to a rim shot feel fair or cruel?
- Are the raised and hard edges easy to tell apart at a glance?
- Do players notice the difference between two balls in the same family without being told?
- Are Movers worth more than their slightly lower points once people learn to tap?
