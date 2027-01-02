# Art direction

27 December 2026. **Stardust is chosen as the main look.**

Six looks were tried on the same court. The study is kept outside this repository.

## The looks

| Look | Idea | Strength | Weakness |
| --- | --- | --- | --- |
| **Stardust** (chosen) | Strings made of glowing grains in a nebula | The best reaction to the ball | The busiest background |
| Ember Dust | Afterglow's sky, Stardust's strings | Quiet to aim against, alive when touched | Warm strings on a warm sky need careful contrast |
| Afterglow | The minute after sunset, from orbit | Cinematic, very readable | Strings are plain lines of light |
| High Morning | Bright cloudscape | Stands apart from dark space games | Glow, our best reward effect, is weak in daylight |
| Polar Night | Aurora over a frozen lake | The most beautiful still image | Moving aurora competes with the strings |
| Space Poster | Printed matchbox label | Unmistakable at thumbnail size | Loses light and depth, so impacts feel flatter |

## Themes

**A theme is a sky and a set of colours. Nothing else.** Strings, ring, balls and effects are shared, so each is built once and works everywhere. No theme changes a score.

| Theme | Plan | Why |
| --- | --- | --- |
| Stardust | Launch | The main look |
| Ember Dust | Launch | Shares everything with Stardust except sky and colours. Having two from the start keeps the system honest |
| Polar Night | First update | Rebuilt from the shared parts and it holds up. It lost its mirrored strings, which needed separate work |
| Afterglow | Dropped | Ember Dust is the same sky with better strings |
| High Morning | Parked | Daylight hides our glow, so it needs its own strings and ball outline |
| Space Poster | Parked | Needs its own strings, ball drawing and output |

A theme adds about 1 KB or less to the download. The real cost is checking: every theme needs its contrast checked with every ring and every ball, on a phone.

## Rules for every look

1. **The guide, the ring and the ball are always the clearest things on screen.** The sky never moves quickly while the player aims.
2. **The ring is a ring, not a basketball hoop.** No net and no backboard. A swish sends a ripple of light out from it. Basketball fans are served by the swish, the streak and the Basketball itself.
3. **Changed rings differ in shape, colour and label.** Gold helps you, red is harder. Colour is never the only clue. The bright blue-white of knots and panels always means double points.
4. **Brightness is a reward.** Save the brightest light for crossings and made shots.
5. **Older strings fade,** and all strings dim while the player aims.
6. **The ring's tilt must be readable instantly,** because it decides which arcs work.
7. **It works muted.** Each string visibly shakes when crossed.
8. **Interface text sits at the edges** and steps back while aiming.

## Technology

- Three.js on WebGPU, falling back to WebGL 2 on phones without it. One set of shaders serves both.
- One shader draws every ball but Fishbowl from two colours, a pattern and a glow. Fishbowl is a glass bowl with its own. A ball's size on screen is its real size in play.
- Piggy and Puffer also have faces, built from simple shapes. Ears, fins and spines stick out a little past the real size, and never touch anything.
- Comet and Laser leave trails in their own colour. Laser also lights the edges it bounces off, and its strings are zigzags instead of curves.
- Magpie's second ring is dashed and see-through, because the ball flies straight through it. The harder ring of the two carries its bonus as a label.
- "In reach" on a label means a fair arc gets there from here: a bolt, a star or a smash. It never shows which arc.
- Triple shot's balls carry one, two and three stripes, in cream, copper and violet. Balls already set sit drawn back like a sling. When two are in, the last one burns gold.
- Wind is drawn as thin, tapering wisps, never as dots, because dots mean the aiming guide. Their length and speed show its strength, and Dandelion sheds seeds that fly with it.
- Space rocks are dark, cratered stone with a cold edge of light, so the ball is always the brightest round thing in the sky. They tumble slowly, jolt when struck, and fall to dust when the shot goes in.
- Fishbowl holds real-looking water that sloshes, five marks on the glass, and a goldfish that stays under the surface. The aimed shot's water shows as pale blue, gold when it fills the bowl exactly, and red when it would spill.
- Aurora hangs three curtains of light behind the strings: green, blue and pink, from low to high. Their bright hems are the real lines between bands, and move when a brighter band reaches into a dark one. A dark band keeps only a faint hem.
- Eight ball's black hole is a dark disc with a ring of light that turns gold when the aimed shot would sink the ring. The ring tumbles as it rolls, and shrinks as it falls in.
- Pebble is a flat stone that spins about its own middle. Each skip spreads two rings, as on water, and its string keeps the hops.
- Live wire's cloud is lit from inside and flickers. Blue means the cloud's side and gold the mast's, on the circles as well as on the strings. The bolt is a thin thread while aiming and a white glare when it strikes, with a new shape about twenty times a second. Small sparks on both ends mean that some shot could set it off.
- Starfish's stars have one arm of light along each string in them, so their size can be counted. The arms start outside a circle with a small bright middle, so it reads as a target and its glow never looks bigger than what counts. Two strings glow coral, three amber, four gold, and a full star burns white. Flying through one rings its strings as a chord.
- Eclipse's moon is lit from the side the sun is on, with one dot for each step between them. The aimed shot draws an outline where the moon would land: pale on the way, amber for the edge, gold for the sun, red for too far. When the moon covers the sun, the sky goes dark for a moment and the corona shows.
- Snowglass's frost creeps along a string from the point where the ball crossed it, and turns it into a thick glassy rod. A frozen string only cracks when the ball hits it. It bursts from end to end once the ball is in, so a miss never looks like wasted ice.
- Puppy's meadow is a small island that floats at the lower left: two rows of grass that sway, a few daisies, and stone below. The grass the puppy can reach is bright and the rest is dark, so its reach never needs words. What each spot pays stands in the stone below it, the two biggest in gold, and the one being aimed at grows. The puppy is made of round pieces: golden, with a cream chest and muzzle, brown ears, a brown patch over one eye and a red collar. It sits and watches the ball, crouches while one is in the air, flies with its legs stretched, and bows with its tail up over a catch. After a long leap it spins and barks. When a ball is out of reach it tilts its head, comes down short, hangs its ears and trots over. The two longest leaps are in slow motion. The score waits until it has the ball.
- Shark's fish are small, orange and white, and swim in five currents of blue light over a darker patch of sky, so they stand out on a bright cloud too. While aiming, the current the shark would take turns gold, and so do the fish it would hit. The others lean the way they would flee. The biggest school glows before aiming. The shark opens its jaws as it reaches them.
- High five's earlier shots are balls of dark glass with a pale hand on them. They wait where they were thrown and fly when the ball does. Hands on dark discs mark where they can be met, and turn gold when the aim meets them. Strings stay dim in flight, or the glass would be lost over them. A slap is a ring of light and a crack of sound, each one brighter than the last.
- Seesaw stands on a playground in space: a painted plank, pale in the middle and red at the ends where a slam is hardest, with two handles and blue legs. It is tall, so nobody takes it for Beaver's river or Puppy's grass. The balls that would fly turn gold and tremble, with lights rising from them. A missed ball passes behind the plank.
- Racer's rivals are glossy striped balls in gold, lime, teal, blue and violet, the fastest first, and each flies along a line of its own colour. They wait in a fan behind the red ball with the white number one. Lines the aim beats stop being dashes and glow, and in flight they dim so the balls and their tails stand out. Lit lanes never add up to white. A chequered tape hangs across the ring and tears when the first ball breaks it. After a race the words stand below the ring on the right, where nothing flies.
- Electrons are small balls of violet light, white in the middle, on a thin circle round the ring. Their edge is where the ball can hit them. Each draws a tail, longer the faster it goes, so its way round can be seen in a still picture. A new one gathers out of thin air for 0.4 seconds before it counts. While a shot is aimed they dim, and pale outlines show where each passes closest to the ball, and where the ball is then. Outlines turn amber when it is tight and red when the two would touch. The payout stands in the middle, under the ring, gold from ×16. A bell rings for each one that joins, a step higher every time. The ball slips through to a run of notes, and past five or six time slows until it drops. A touch crackles and buzzes.
- Gongs are hammered metal with a raised boss and a folded rim, on two cords that fade into the sky. The sheen lies in two fans, as on turned metal, and wanders while the gong swings. Bronze is dark and red, silver cool, gold bright, so they differ in lightness as well as in colour. The payout stands on the metal, dark on silver and gold and light on bronze, and beside a saucer. An aim that hits the gong makes it glow. It rocks on its cords all the time, and while an aim hits it, a pale outline of its rim shows where it will be when the ball arrives. When it is hit it swings harder for a moment, rings of light leave it, and gold slows time until the ball drops. Big gongs ring low, small ones high, and gold sings on top. The ball is the head of a mallet wound in yarn.
- Lion's hoops are iron rings seen from the side, with flames in three colours: red for ×2, yellow for ×4 and blue for ×8, the hottest. A hoop that leads nowhere is dark iron with a few embers. A red mark shows where a shot would hit an edge. The lion faces the player, and its mane is one soft shape, because separate tufts looked like a pine cone.
- Payouts that stand in the sky look the same for every ball: small and pale, the biggest in gold, and the aimed one larger. Those hardly any throw can reach in this sky are faint, and never gold.
- Sparkler's fireworks are paper rockets in five colours, striped, with a gold band at each end. A cord of gold dots joins those that would go off together, and burns when the aimed shot would light it. A thin circle shows how close the ball has to come, as it does around a knot. They burst one after another, each wider and deeper than the last, into streaks that slow down in the air, fall and flicker out. The big words then move below the ring, so they never cover the show. The ball throws off small gold sparks all the time. With reduced motion the bursts stay but the sky does not flash.
- Sputnik's planet has three thin rings, and each is as far out as a pass that counts. While aiming, only the ring the shot would reach lights up, and it glows red for a crash. The planet stays darker than the ring to score in, so it never looks like the goal.
- Beaver's river lies between two dark banks at the lower left, where no ring ever hangs. A pale outline shows where the log would lie, and the logs it would join glow more the longer the row. Over a log it would crack, the outline and the words are orange, and over one it would break they are red. Neither is near the gold of a long row. A cracked log sags in the middle, with a jagged gap and torn pale wood. A broken one splits in two and sinks. Neither throws many sparks, so it never looks like a reward. Once a log lands, the river says what it did. The words sit in the water under the logs, and the hint moves to the right of the river, so neither covers anything.
- Slam's wall of air is a pane that flashes for the moment the ball strikes it. The string it leaves keeps the sharp corner.
- Gold means money: the hammer, the coins, and the marks on the rim when the hammer is up.
- One small noise texture, generated at start, feeds every sky. The game downloads no image files.
- Resolution drops automatically if the phone falls behind.
- Three.js is pinned to 0.187.
