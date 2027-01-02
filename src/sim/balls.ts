import { MAX_STRINGS } from './constants.ts';
import type { Orbits } from './atom.ts';
import type { Gongs } from './gong.ts';
import type { Hoops } from './hoops.ts';
import type { Flyby } from './planet.ts';
import type { Skims } from './strings.ts';

export type Pattern = 'plain' | 'seams' | 'stripes' | 'dots' | 'halves' | 'swirl' | 'cracks' | 'band' | 'pig' | 'puffer' | 'puff' | 'bowl' | 'chevrons' | 'eight' | 'stone' | 'bolt' | 'starfish' | 'eclipse' | 'snow' | 'satellite' | 'beaver' | 'sparkler' | 'paw' | 'shark' | 'lion' | 'hand' | 'racer' | 'mallet' | 'atom';
export type TapAction = 'slam' | 'dash' | 'drop' | 'hop' | 'stop' | 'turn' | 'call';

/** Everything that makes a ball different. A ball is a row of data: no ball has code of its own. */
export interface BallTraits {
  readonly gravity: number;
  readonly fallGravity: number;
  readonly radius: number;
  /** How much speed it keeps after hitting the rim. */
  readonly bounce: number;
  readonly drag: number;
  /** Sideways lift. Positive dips, negative floats. */
  readonly curve: number;
  /** Pull towards the ring from the entry side. Negative pushes away. */
  readonly magnet: number;
  /** Strength of a full pull. Higher also means touchier aim. */
  readonly pull: number;
  /** Dots in the aiming guide. */
  readonly guide: number;
  readonly rimQuality: number;
  readonly perfectQuality: number;
  readonly streakStep: number;
  readonly maxStrings: number;
  /** Times it can pass through the rim. */
  readonly ghost: number;
  readonly floorBounces: number;
  readonly floorBounce: number;
  readonly walls?: boolean;
  readonly ceiling?: boolean;
  readonly tap?: TapAction;
  readonly pops?: boolean;
  /** Anything but a swish sets it off, and burns every string within this distance. */
  readonly blast?: number;
  /** What a shot is multiplied by after one floor bounce, two bounces and so on. */
  readonly dribble?: readonly number[];
  /** Seconds on this ball's own shot clock. The later you let go the more it pays, and too late is a miss. */
  readonly buzzer?: number;
  /** The streak grows when an arc peaks higher than the last one that scored, and only then. */
  readonly climbs?: boolean;
  /** Swishes are saved inside it, not scored, and each one adds this much to its radius. Breaking it open pays out. */
  readonly fattens?: number;
  /** Swells and shrinks until it is thrown: the largest radius, and the seconds from one swelling to the next. Bigger pays more. */
  readonly puffs?: readonly [largest: number, seconds: number];
  /** Plays the flight this many times faster. The arc, the aim and every bonus stay the same. */
  readonly rush?: number;
  /** Flies dead straight and bounces off the edges of the court. */
  readonly straight?: boolean;
  /** Two rings hang in the sky, and a tap before the throw swaps which one is solid. */
  readonly pair?: boolean;
  /** The wind pushes it, and the aiming guide does not show that. Stronger wind pays more. */
  readonly windy?: boolean;
  /** Every sky is strewn with rocks that leave one way through. */
  readonly rocky?: boolean;
  /** A bowl of water. Each string crossed on the way in adds a drop. This many exactly pays the jackpot, and more spills. A tap pours it out. */
  readonly brim?: number;
  /** What the shot that fills the bowl exactly is multiplied by. */
  readonly brimPay?: number;
  /** Drops in it when the round starts, so the first few throws can fill it and teach the rule. */
  readonly brimStart?: number;
  /** Heights that split the sky into bands. A make pays by how brightly the band it peaks in glows, then leaves it dark. The others glow brighter. */
  readonly bands?: readonly number[];
  /** Skips off its own strings like a stone on water. */
  readonly skims?: Skims;
  /** Lights a star wherever strings cross, in place of the knot. What a shot through one is multiplied by with no strings in it, one, two and so on. */
  readonly stars?: readonly number[];
  /** Every make hangs a firework at the top of its arc. What a shot is multiplied by when it sets off none, one, two and so on. */
  readonly shells?: readonly number[];
  /** A puppy leaps for every ball that goes in. What a leap pays, by how many spots it is long. */
  readonly leaps?: readonly number[];
  /** Fish swim half way to the ring and flee from the ball. What a shot is multiplied by when it flies through none, one, two and so on. */
  readonly shoal?: readonly number[];
  /** Burning hoops hang on the way. The smaller the one it flies through, the more the shot pays. */
  readonly hoops?: Hoops;
  /** Every ball that goes in comes down on a giant seesaw, stays there, and throws up those on the other side. What the shot is multiplied by when none, one, two and so on fly. */
  readonly launches?: readonly number[];
  /** Every string in the sky plays its shot again with each throw. What a shot is multiplied by when it meets none of those balls in the air, one, two and so on. */
  readonly claps?: readonly number[];
  /** How many of those balls, oldest first, a miss sends home. */
  readonly sulk?: number;
  /** Five racers leave the hand with it and fly to the same ring. What a shot is multiplied by when it gets there before none of them, one, two and so on. */
  readonly races?: readonly number[];
  /** A gong hangs by nearly every ring. What it pays to bang it on the way in, and how big and how hard each kind is. */
  readonly gong?: Gongs;
  /** Electrons circle the ring, one more every second or so. Each one the ball slips past doubles the shot. */
  readonly orbits?: Orbits;
  /** Freezes every string it crosses. A frozen one is smashed instead, is gone, and multiplies the shot by this. */
  readonly frosts?: number;
  /** Every string crossed moves the moon a step towards the sun. What covering its edge pays, and all of it after a leap of no steps, one, two and so on. */
  readonly eclipse?: { readonly edge: number; readonly leap: readonly number[] };
  /** A storm hangs in the sky. The shot whose string links the cloud to the mast is multiplied by one of these: the first if lightning runs through one string, the second for two, and so on. Those strings burn. */
  readonly current?: readonly number[];
  /** Every make knocks the ring on by this share of the ball's speed, and a black hole waits to swallow it. */
  readonly knocks?: number;
  /** What the shot that knocks the ring down the hole is multiplied by. */
  readonly potPay?: number;
  /** Every make drops a log into the river below. What the shot is multiplied by when it hits a log, lands alone, joins up two, three and so on. */
  readonly logs?: readonly number[];
  /** How hard the wind over this sky pushes it, set by the round. */
  readonly breeze?: number;
  /** Thrown as a volley: one pull for each weight, then they all leave together. */
  readonly volley?: readonly number[];
  /** A small planet on the way pulls it. The closer it passes without a crash, the more the shot pays. */
  readonly flyby?: Flyby;
  readonly twin?: boolean;
  readonly cuts?: boolean;
  readonly renews?: boolean;
  readonly noString?: boolean;
}

export interface Ball extends BallTraits {
  readonly id: string;
  readonly name: string;
  readonly family: Family;
  readonly stage: Stage;
  readonly makePoints: number;
  readonly stringPoints: number;
  readonly look: { readonly a: string; readonly b: string; readonly pattern: Pattern; readonly glow: number };
  readonly strength: string;
  readonly weakness: string;
}

export type Stage = 'prototype' | 'launch' | 'later';

export const FAMILIES = {
  "Earthlings": "Balls you know from home.",
  "Heavies": "Fall fast, so you throw more often.",
  "Floaters": "Hang in the air. Fewer throws, a gentler pull.",
  "Draggers": "Air grabs them, so they slow down and drop steeply.",
  "Spinners": "Curve in flight.",
  "Shifters": "Gravity changes at the top of the arc.",
  "Bouncers": "Get a second chance off the floor or walls.",
  "Sizes": "Size decides how much room the ring gives you.",
  "Magnets": "Feel a pull or a push near the ring.",
  "Ghosts": "Pass through the rim.",
  "Movers": "Tap once in flight to act.",
  "Weavers": "Change the strings themselves.",
} as const;
export type Family = keyof typeof FAMILIES;

const PLAIN: BallTraits = {
  gravity: 1, fallGravity: 1, radius: 0.3, bounce: 0.5, drag: 0, curve: 0, magnet: 0, pull: 1, guide: 11,
  rimQuality: 1, perfectQuality: 3, streakStep: 0.5, maxStrings: MAX_STRINGS, ghost: 0, floorBounces: 0, floorBounce: 0.8,
};

function ball(
  name: string, family: Family, stage: Stage, [makePoints, stringPoints]: [number, number], [a, b, pattern, glow]: [string, string, Pattern, number],
  strength: string, weakness: string, traits: Partial<BallTraits> = {},
): Ball {
  return {
    ...PLAIN, fallGravity: traits.gravity ?? 1, ...traits, id: name.toLowerCase().replaceAll(' ', '-'), name, family, stage, makePoints, stringPoints,
    look: { a, b, pattern, glow }, strength, weakness,
  };
}

/** Points are [a make, each string]. They are tuned with tools/balance.ts so no ball outranks the others. */
export const BALLS: readonly Ball[] = [
  ball("Basketball", "Earthlings", "prototype", [10, 10], ["#e0702e", "#2b1309", "seams", 0.12],
    "Swish streaks grow 50% faster", "Big, so flat shots clip the rim", { radius: 0.35, bounce: 0.7, streakStep: 0.75 }),
  ball("Buzzer beater", "Earthlings", "prototype", [5, 5], ["#1d1b22", "#ff3b30", "seams", 0.5],
    "The later you let go, the more it pays", "Four seconds to shoot. Too late is a miss", { buzzer: 4 }),
  ball("Tennis ball", "Earthlings", "later", [8, 8], ["#d4ec45", "#fbfff0", "swirl", 0.12],
    "Small, with plenty of room", "Air slows it, and it leaps off the rim", { radius: 0.22, bounce: 0.85, drag: 0.012, pull: 1.08 }),
  ball("Golf ball", "Earthlings", "later", [10, 10], ["#ffffff", "#aab6c0", "dots", 0.12],
    "Tiny, and backspin keeps it up", "A touchy pull", { radius: 0.18, bounce: 0.6, curve: -0.1, pull: 1.2 }),
  ball("Beach ball", "Earthlings", "later", [15, 15], ["#fdf3e0", "#e8412f", "swirl", 0.12],
    "Slow to read, and every shot pays far more", "Barely fits the ring", { gravity: 0.6, radius: 0.46, bounce: 0.55, drag: 0.02, pull: 0.95 }),
  ball("Bowling ball", "Earthlings", "later", [9, 9], ["#2c3f9e", "#0d1230", "cracks", 0.12],
    "Dies on the rim instead of bouncing away", "Big, with a touchy pull", { gravity: 1.5, radius: 0.36, bounce: 0.04, pull: 1.22 }),
  ball("Plumb", "Heavies", "prototype", [4, 10], ["#8d97a6", "#4a5261", "band", 0.12],
    "Fast, and best at crossing strings", "A plain make pays little", { gravity: 1.4, pull: 1.18 }),
  ball("Anvil", "Heavies", "later", [8, 8], ["#4d5057", "#24262b", "halves", 0.12],
    "Very fast, and dead on the rim", "A touchy pull", { gravity: 1.7, bounce: 0.08, pull: 1.3 }),
  ball("Comet", "Heavies", "prototype", [6, 6], ["#14c98a", "#e2fff0", "swirl", 0.6],
    "The usual arc, three times faster", "Each shot pays a little less", { rush: 3 }),
  ball("Cannonball", "Heavies", "later", [17, 10], ["#3a3d42", "#c9803a", "band", 0.12],
    "A plain make pays well", "The touchiest heavy, and big", { gravity: 1.35, radius: 0.33, pull: 1.4 }),
  ball("Meteorite", "Heavies", "later", [8, 8], ["#6b3a24", "#ff9a3d", "cracks", 0.35],
    "Fast and small", "Flies off the rim", { gravity: 1.5, radius: 0.26, bounce: 0.8, pull: 1.22 }),
  ball("Neutron", "Heavies", "later", [10, 10], ["#dff3ff", "#6fb4ff", "plain", 0.8],
    "Tiny and very fast", "Holds only 3 strings", { gravity: 2, radius: 0.2, pull: 1.42, maxStrings: 3 }),
  ball("Drift", "Floaters", "prototype", [12, 12], ["#cfe8f2", "#7fb3cc", "swirl", 0.12],
    "A gentle pull", "Slow", { gravity: 0.6, pull: 0.78 }),
  ball("Lantern", "Floaters", "later", [14, 14], ["#ffb35c", "#c4491d", "stripes", 0.8],
    "The longest aiming guide", "Very slow", { gravity: 0.5, pull: 0.72, guide: 18 }),
  ball("Soap bubble", "Floaters", "later", [18, 18], ["#d8f4ff", "#f3b8ec", "swirl", 0.3],
    "The softest pull of all", "Pops if it touches the rim", { gravity: 0.38, pull: 0.66, pops: true }),
  ball("Moonlet", "Floaters", "later", [14, 14], ["#d9d5c8", "#a19b8a", "dots", 0.12],
    "Lively rim bounces, slow enough to watch", "Big", { gravity: 0.7, radius: 0.34, bounce: 0.9, pull: 0.84 }),
  ball("Cloudlet", "Floaters", "later", [11, 16], ["#ffffff", "#b8c8e6", "cracks", 0.12],
    "Strings pay extra", "Holds only 4 strings", { gravity: 0.55, pull: 0.75, maxStrings: 4 }),
  ball("Shuttle", "Draggers", "later", [8, 8], ["#fbf6ea", "#d0402e", "halves", 0.12],
    "Small, and falls steeply", "Needs a hard pull", { radius: 0.24, drag: 0.03, pull: 1.3 }),
  ball("Dandelion", "Draggers", "prototype", [9, 9], ["#6b5a2c", "#fff6dc", "puff", 0.04],
    "The harder it blows, the more each shot pays", "Wind pushes it off the arc you see", { windy: true, guide: 40 }),
  ball("Parachute", "Draggers", "later", [14, 10], ["#e9573f", "#fff4e2", "stripes", 0.12],
    "A plain make pays well", "Needs a huge pull", { drag: 0.045, pull: 1.65 }),
  ball("Wool", "Draggers", "later", [8, 8], ["#b25f8a", "#e7a9c6", "swirl", 0.12],
    "Barely bounces on the rim", "Big", { radius: 0.33, bounce: 0.1, drag: 0.025, pull: 1.2 }),
  ball("Snowball", "Draggers", "later", [14, 10], ["#f4fbff", "#c3dcec", "cracks", 0.12],
    "A plain make pays well", "Swish streaks grow half as fast", { drag: 0.018, pull: 1.15, streakStep: 0.25 }),
  ball("Dipper", "Spinners", "later", [9, 9], ["#38b6a4", "#0c4f4a", "swirl", 0.12],
    "Dives into the ring from above", "Curves short of where you point", { curve: 0.22, pull: 1.1 }),
  ball("Riser", "Spinners", "later", [10, 10], ["#f2c14e", "#a8611a", "swirl", 0.12],
    "Carries far on a small pull", "Arrives flat", { curve: -0.22 }),
  ball("Corkscrew", "Spinners", "launch", [8, 11], ["#ee4d6a", "#fff0ea", "stripes", 0.12],
    "Strings pay extra", "A fierce curve to learn", { curve: 0.42, pull: 1.3 }),
  ball("Boomerang", "Spinners", "later", [16, 11], ["#7a4fd0", "#f4d35e", "halves", 0.12],
    "A plain make pays well", "Floats past a careless aim", { curve: -0.36, pull: 1.05 }),
  ball("Slider", "Spinners", "later", [9, 9], ["#4da3ff", "#0b2c66", "band", 0.12],
    "Small, with a soft dip", "Holds only 4 strings", { radius: 0.25, curve: 0.12, maxStrings: 4 }),
  ball("Cinder", "Shifters", "launch", [9, 9], ["#ff7a2f", "#3a0d08", "cracks", 0.7],
    "Falls hard and steep", "Its aim guide bends sharply", { pull: 1.05, fallGravity: 1.7 }),
  ball("Kite", "Shifters", "later", [11, 11], ["#26b4d8", "#ffe066", "halves", 0.12],
    "Glides a long way", "Arrives flat", { gravity: 1.3, pull: 1.15, fallGravity: 0.65 }),
  ball("Hailstone", "Shifters", "later", [9, 9], ["#dff6ff", "#8cc9e6", "dots", 0.12],
    "Small, slow up and fast down", "Bends hard at the top", { gravity: 0.75, radius: 0.24, pull: 0.95, fallGravity: 1.8 }),
  ball("Thistle", "Shifters", "later", [7, 12], ["#a070d8", "#5b9c4a", "halves", 0.12],
    "Strings pay extra", "Slow to land, and arrives flat", { gravity: 1.1, pull: 1.02, fallGravity: 0.55 }),
  ball("Trapdoor", "Shifters", "later", [13, 13], ["#2a2433", "#f0b429", "band", 0.12],
    "Drops almost straight down", "Swish streaks grow half as fast", { gravity: 0.6, pull: 0.9, streakStep: 0.25, fallGravity: 2.2 }),
  ball("Skip", "Bouncers", "prototype", [14, 14], ["#7fc8a9", "#2f6f63", "stripes", 0.12],
    "Bounces once off the floor", "Swish streaks grow half as fast", { streakStep: 0.25, floorBounces: 1, floorBounce: 0.92 }),
  ball("Bounce pass", "Bouncers", "prototype", [11, 11], ["#c98b4b", "#24507a", "seams", 0.12],
    "Slam it in off the floor for more, twice for ×4", "A straight shot pays less, and two bounces run wild", { floorBounces: 2, floorBounce: 0.92, dribble: [1.3, 4] }),
  ball("Laser", "Bouncers", "prototype", [8, 8], ["#ff2d6f", "#fff4f7", "band", 0.7],
    "Flies dead straight, and pays more the more it bounces", "Streaks barely grow, and many rings need a bounce",
    { gravity: 0, radius: 0.32, bounce: 0.8, streakStep: 0.15, guide: 7, straight: true }),
  ball("Superball", "Bouncers", "later", [12, 12], ["#ff4fa3", "#37e0ff", "swirl", 0.12],
    "Three floor bounces", "Wild on the rim", { bounce: 0.95, floorBounces: 3, floorBounce: 0.96 }),
  ball("Spring", "Bouncers", "later", [10, 10], ["#c7f04a", "#4d7a12", "stripes", 0.12],
    "Bounces higher than it fell", "A touchy pull", { gravity: 1.2, pull: 1.1, floorBounces: 1, floorBounce: 1.12 }),
  ball("Banker", "Bouncers", "later", [8, 10], ["#1f7a4d", "#f3e6c0", "band", 0.12],
    "Bounces off the side walls", "A plain make pays less", { walls: true }),
  ball("Squash ball", "Bouncers", "later", [8, 8], ["#23262b", "#ffd23f", "dots", 0.12],
    "Floor, walls and ceiling all help", "Very high arcs hit the ceiling", { radius: 0.24, floorBounces: 1, walls: true, ceiling: true }),
  ball("Puffer", "Sizes", "prototype", [8, 8], ["#ff9a1f", "#d9bd8c", "puffer", 0.06],
    "Swells and shrinks as you aim. Swish it big for far more", "Bigger leaves less room, and the rim takes the bonus", { radius: 0.2, puffs: [0.72, 1.8] }),
  ball("Pea", "Sizes", "later", [7, 8], ["#8fd14f", "#4c8a1f", "plain", 0.12],
    "The most room in any ring", "Every shot pays less", { radius: 0.13 }),
  ball("Marble", "Sizes", "later", [9, 9], ["#5fd3e8", "#f7a072", "swirl", 0.12],
    "Small", "Skitters off the rim", { radius: 0.2, bounce: 0.88 }),
  ball("Pearl", "Sizes", "later", [8, 8], ["#fff2ec", "#e8cfe0", "plain", 0.25],
    "Perfect swishes score half as much again", "Rim shots score half", { radius: 0.25, rimQuality: 0.5, perfectQuality: 4.5 }),
  ball("Boulder", "Sizes", "later", [18, 9], ["#8b7a68", "#5a4c3f", "cracks", 0.12],
    "A plain make pays well", "Very little room in the ring", { gravity: 1.1, radius: 0.42, bounce: 0.2, pull: 1.05 }),
  ball("Planetoid", "Sizes", "later", [20, 16], ["#d8925a", "#8a4a35", "stripes", 0.12],
    "Every shot pays far more", "Needs a near-perfect entry", { gravity: 0.8, radius: 0.5, pull: 0.9 }),
  ball("Lodestone", "Magnets", "prototype", [6, 6], ["#c8323c", "#dfe3e8", "halves", 0.12],
    "The ring pulls it in", "Every shot pays less", { magnet: 60 }),
  ball("Compass", "Magnets", "later", [9, 9], ["#f5efe0", "#c8323c", "band", 0.12],
    "A light pull to the ring", "Swish streaks grow half as fast", { magnet: 32, streakStep: 0.25 }),
  ball("Ferrite", "Magnets", "later", [5, 5], ["#3b3f4a", "#8fa1b8", "cracks", 0.12],
    "The strongest pull to the ring", "Every shot pays less", { gravity: 1.3, magnet: 105, pull: 1.15 }),
  ball("Contrary", "Magnets", "later", [14, 14], ["#2757d6", "#dfe3e8", "halves", 0.12],
    "Every shot pays more", "The ring pushes it away", { magnet: -16 }),
  ball("Tide", "Magnets", "later", [7, 7], ["#2b8fa8", "#d6fbff", "swirl", 0.12],
    "The ring pulls it in", "Big, and slowed by air", { radius: 0.36, drag: 0.015, magnet: 48, pull: 1.15 }),
  ball("Ghost", "Ghosts", "launch", [5, 6], ["#eaf6ff", "#9fc3e0", "plain", 0.45],
    "Slips through the rim once", "Every shot pays less", { ghost: 1 }),
  ball("Mist", "Ghosts", "later", [7, 7], ["#c4d8dc", "#eef8f8", "cracks", 0.3],
    "Never touches the rim", "Slow, and every shot pays less", { gravity: 0.6, pull: 0.78, ghost: 9 }),
  ball("Phantom", "Ghosts", "later", [5, 5], ["#5a4b8a", "#b9a6ff", "swirl", 0.3],
    "Slips through the rim once, and falls fast", "Very big, and every shot pays less", { gravity: 1.2, radius: 0.4, pull: 1.1, ghost: 1 }),
  ball("Glimpse", "Ghosts", "later", [6, 6], ["#fff9c9", "#f2d64b", "stripes", 0.4],
    "Never touches the rim", "Short aiming guide, and pays less", { guide: 4, ghost: 9 }),
  ball("Veil", "Ghosts", "later", [8, 10], ["#f3c6d8", "#8c3f66", "halves", 0.3],
    "Slips through once. Best at crossing strings", "Holds only 3 strings", { maxStrings: 3, ghost: 1 }),
  ball("Loudmouth", "Movers", "prototype", [10, 10], ["#ffd21f", "#d4145a", "halves", 0.2],
    "Tap to call a swish. Sooner pays more, up to ×3", "Call it wrong: no points, and every string snaps", { tap: "call", streakStep: 0.25 }),
  ball("Slam", "Movers", "prototype", [9, 8], ["#c6ff3d", "#12233f", "chevrons", 0.22],
    "Thrown too far? Tap to slam it down into the ring", "A slam saves your streak, but pays only half", { tap: "slam" }),
  ball("Rocket", "Movers", "later", [9, 9], ["#e8ecf0", "#e23b2e", "band", 0.12],
    "Tap to surge forward", "Every shot pays a little less", { tap: "dash" }),
  ball("Plummet", "Movers", "later", [9, 9], ["#59636f", "#ffb02e", "band", 0.12],
    "Tap to drop straight down", "Every shot pays a little less", { tap: "drop" }),
  ball("Frog", "Movers", "later", [9, 9], ["#5fbf4a", "#e9f7b0", "dots", 0.12],
    "Tap to jump again in mid-air", "Every shot pays a little less", { tap: "hop" }),
  ball("Halt", "Movers", "later", [9, 9], ["#d8342b", "#ffffff", "band", 0.12],
    "Tap to stop dead, then fall", "Every shot pays a little less", { tap: "stop" }),
  ball("Swerve", "Movers", "later", [9, 9], ["#ff8f1f", "#1f2a44", "swirl", 0.12],
    "Tap to turn back", "Every shot pays a little less", { tap: "turn" }),
  ball("Reed", "Weavers", "prototype", [10, 10], ["#ffe2ae", "#ffc46b", "plain", 0.45],
    "No weakness. Everyone starts here", "No special strength"),
  ball("Firecracker", "Weavers", "prototype", [29, 12], ["#e3202b", "#ffd24a", "stripes", 0.4],
    "Every swish pays far more", "Blows up unless you swish, and burns the strings it reaches", { blast: 1.25 }),
  ball("Goat", "Weavers", "prototype", [6, 6], ["#f3efe6", "#6f7f5a", "halves", 0.12],
    "Each arc that peaks higher than the last pays far more", "Peak lower, or miss, and the climb starts again", { climbs: true, streakStep: 2 }),
  ball("Magpie", "Weavers", "prototype", [7, 7], ["#12141f", "#f4f7ff", "halves", 0.22],
    "Two rings to choose from. The harder one pays more", "Each shot pays a little less", { pair: true }),
  ball("Triple shot", "Weavers", "prototype", [2, 5], ["#ffe3b3", "#2b1a4d", "band", 0.12],
    "Three balls fly at once. Land all three for 500 extra", "Each is heavier, and matching arcs collide", { volley: [0.8, 1, 1.2], guide: 4 }),
  ball("Probe", "Weavers", "prototype", [20, 16], ["#c9d3e2", "#e8963a", "band", 0.08],
    "Every shot pays far more", "One way through the rocks, and you see only the start of your arc", { rocky: true, guide: 4 }),
  ball("Aurora", "Weavers", "prototype", [6, 5], ["#0e2a3f", "#5dffb0", "swirl", 0.5],
    "Bands of sky glow brighter the longer you leave them, up to ×6", "The band you just used is dark, and pays nothing", { bands: [5.6, 6.8] }),
  ball("Fishbowl", "Weavers", "prototype", [7, 8], ["#bfeaff", "#ff8a2b", "bowl", 0.1],
    "Each string adds a drop. Fill it exactly for ×6", "A drop too many spills it, and the shot pays nothing", { radius: 0.36, brim: 5, brimPay: 6, brimStart: 2, maxStrings: 3 }),
  ball("Eight ball", "Weavers", "prototype", [3, 3], ["#0d0e14", "#fff6e4", "eight", 0.35],
    "Each shot knocks the ring. Down the black hole pays ×8", "Roll it past the hole and you start over with a new ring", { knocks: 0.22, potPay: 8 }),
  ball("Pebble", "Weavers", "prototype", [8, 8], ["#788d9b", "#f4f8fa", "stone", 0.08],
    "Skips off your strings, and every skip doubles the shot", "Come down on a string by accident and it skips away", { radius: 0.24, skims: { flat: 0.85, hop: 3.5, pay: [1, 2, 4, 8] } }),
  ball("Live wire", "Weavers", "prototype", [3, 2], ["#16223f", "#8df6ff", "bolt", 0.35],
    "Link cloud to mast: ×3 for each string in the bolt", "A shortcut makes a short bolt. The strings in it burn", { current: [3, 9, 27, 81, 243] }),
  ball("Starfish", "Weavers", "prototype", [2, 2], ["#ff7a4d", "#ffd9a0", "starfish", 0.2],
    "Fly through a star. Every string in it doubles the shot", "Miss the stars and a shot pays very little", { stars: [1, 1, 2, 4, 8, 16] }),
  ball("Eclipse", "Weavers", "prototype", [2, 5], ["#14121f", "#ffb84d", "eclipse", 0.5],
    "Strings move the moon. Leap onto the sun: up to ×12", "Short leaps pay little. Leap too far and it starts over", { eclipse: { edge: 2, leap: [1, 2, 3, 5, 8, 12] } }),
  ball("Snowglass", "Weavers", "prototype", [2, 2], ["#cdeeff", "#2a86c8", "snow", 0.24],
    "Freezes strings. Smash a frozen one to triple the shot", "Smashed strings are gone, so the sky starts again", { frosts: 3 }),
  ball("Sparkler", "Weavers", "prototype", [2, 3], ["#2b2440", "#ffd98a", "sparkler", 0.2],
    "Each shot hangs a firework. Near ones go off together: ×32", "Light it too soon and you only get a little bang", { shells: [1, 2, 4, 8, 16, 32] }),
  ball("Sputnik", "Weavers", "prototype", [4, 3], ["#c9ced8", "#ff5a4d", "satellite", 0.2],
    "Skim past the planet. The closer, the more: up to ×8", "It bends your arc, and a crash ruins most shots",
    { radius: 0.2, bounce: 0.2, flyby: { pull: 12, bands: [[0.15, 8], [0.35, 3], [0.7, 2]] } }),
  ball("Beaver", "Weavers", "prototype", [12, 0], ["#8a5a34", "#e9c496", "beaver", 0.12],
    "Drops logs below the ring. Joined logs pay up to ×18", "Hit a log and it cracks. Hit it again and it breaks", { noString: true, logs: [1, 1, 3, 5, 8, 12, 18] }),
  ball("Puppy", "Weavers", "prototype", [4, 0], ["#d63a2a", "#fff0d6", "paw", 0.12],
    "A puppy leaps for the ball. The longer the leap, the more", "Drop it out of reach and the puppy calms down again", { noString: true, leaps: [1, 2, 4, 10, 20, 50] }),
  ball("Shark", "Weavers", "prototype", [6, 0], ["#7d8fa3", "#eef4f8", "shark", 0.12],
    "Fish flee from it. Each one it hits doubles the shot", "A big bite scatters the shoal, so herd it again", { noString: true, shoal: [1, 2, 4, 8, 16, 32] }),
  ball("Lion", "Weavers", "prototype", [4, 3], ["#d98a2c", "#74290d", "lion", 0.05],
    "Leaps through burning hoops. The smallest pays ×8", "Clip a hoop and it knocks you off your line", { radius: 0.2, hoops: { sizes: [0.7, 0.53, 0.44], pay: [2, 4, 8] } }),
  ball("Racer", "Weavers", "prototype", [4, 0], ["#d8121e", "#f4f5f8", "racer", 0.06],
    "Five rivals race you to the ring. Beat them all for ×15", "To win you must fly flat, and the ring looks narrow then", { radius: 0.18, noString: true, streakStep: 2, races: [2, 3, 4, 6, 9, 15] }),
  ball("Seesaw", "Weavers", "prototype", [7, 0], ["#ff6b5a", "#fff0d6", "halves", 0.12],
    "Slam one end. Each ball that flies off doubles the shot", "Land near the middle and only the light ones fly", { noString: true, launches: [1, 2, 4, 8, 16, 32] }),
  ball("High five", "Weavers", "prototype", [20, 0], ["#ffcf3f", "#3b2a86", "hand", 0.25],
    "Your last shots fly again. Meet them in the air, up to ×6", "Meet nobody and it pays little. A miss sends one home", { radius: 0.3, claps: [1, 2, 3, 4, 5, 6], sulk: 1, streakStep: 0.25 }),
  ball("Gong", "Weavers", "prototype", [6, 0], ["#8f0f1c", "#f2a65e", "mallet", 0.05],
    "Bang the gong on the way in: ×4, ×8 or ×20", "Gongs rock, gold the fastest. Time it or you miss",
    { noString: true, streakStep: 2, gong: { pay: [4, 8, 20], sizes: [0.14, 0.4, 0.72], odds: [0.33, 0.53, 0.8], share: [[1, 1, 1.1], [1.5, 1.2, 0.6], [2.5, 0.8, 0.3]], miss: 0.5, rocks: [0.13, 0.17, 0.21] } }),
  ball("Atom", "Weavers", "prototype", [4, 0], ["#1b2a6b", "#7ff0ff", "atom", 0.3],
    "Slip between the electrons. Each one doubles the shot", "More keep coming. Hit one and it flings you away",
    { noString: true, streakStep: 2, orbits: { pay: [1, 2, 4, 8, 16, 32], join: 0.9, reach: 1.65, size: 0.22, slow: 0.19, fast: 0.95, spark: 0.25 } }),
  ball("Piggy", "Weavers", "prototype", [30, 30], ["#f58fae", "#c2486d", "pig", 0.16],
    "Saves every swish. Smash it on the rim to get paid", "Gets fatter. Break it by accident and most is gone", { radius: 0.26, fattens: 0.05 }),
  ball("Twin", "Weavers", "later", [14, 9], ["#ff9ecb", "#7de0ff", "halves", 0.12],
    "Leaves two strings per make", "Old strings vanish twice as fast", { twin: true }),
  ball("Reaper", "Weavers", "later", [10, 48], ["#2a2d3a", "#9dff6e", "swirl", 0.2],
    "Strings pay a fortune", "Cuts every string it crosses", { cuts: true }),
  ball("Keeper", "Weavers", "later", [8, 10], ["#d9b45a", "#6b4a12", "stripes", 0.12],
    "Strings it crosses become new again", "A plain make pays less", { renews: true }),
  ball("Soloist", "Weavers", "later", [56, 0], ["#ffffff", "#101018", "halves", 0.12],
    "A plain make pays a fortune", "Leaves no strings and earns none", { noString: true }),
];
