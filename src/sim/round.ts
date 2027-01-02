import {
  AIM_SCALE, COURT_H, GRAVITY, HZ, MAX_SPEED, MAX_STREAK_STEPS, MIN_THROW, PERFECT_WIDTH, RIM_THICKNESS, RING_RADIUS, ROUND_SECONDS, STEP, KNOT_BONUS, KNOT_REACH,
  BANK_BONUS, BRAVE_BONUS, FAST_BONUS, FIVE_BALLS, FAST_THROW, FLOOR, HIGH_ARC, HIGH_BONUS,
} from './constants.ts';
import { gapAt, makePlanet, passPay, PLANET_RADIUS } from './planet.ts';
import { BALLS, type Ball } from './balls.ts';
import { fromRim, makeBoard, makeSecond, markBrave, turn, type Board } from './board.ts';
import { beamOut, bounceOffFloor, fly, glance, MOST_BOUNCES, landing, type Body, slamDown } from './flight.ts';
import { findKnot, type Knot } from './knot.ts';
import { bounceOffPanel } from './panel.ts';
import { RUN_PAY } from './run-pay.ts';
import { burst, peakOf, touching, type Shell } from './shells.ts';
import { AIR, laneAt } from './midair.ts';
import { dash, scatter, SHOAL_START, type Dash } from './shoal.ts';
import { Rng, mixSeed } from './rng.ts';
import { LAWN, leap, type Leap, type Pup } from './puppy.ts';
import { RINGS } from './rings.ts';
import { GALE, WIND_BONUS, WIND_PUSH, windAt } from './wind.ts';
import { gapTo, makeField, type Rock, type Way } from './rocks.ts';
import { crosses, isNear, meets, resample, skim, type HarpString, type Skims } from './strings.ts';
import { lay, RIVER, sink, splash, type Lay, type Spot } from './dam.ts';
import { cover, newMoon, type Moon } from './eclipse.ts';
import { drift, fallTo } from './fall.ts';
import { ENDS, leanOf, onBoard, seatAt, SEESAW_START, slam as slamOn, type Slam } from './seesaw.ts';
import { echoAt, opening, SWING, type Echo } from './echo.ts';
import { countAt, electronAt, isThrough, makeAtom, zap, type Atom, type Pass, type Slip } from './atom.ts';
import { hangGong, later, rocking, still, type Gong } from './gong.ts';
import { finish, makeRacers, track, type Finish, type Racer } from './race.ts';
import { clank, hoopAt, makeColumn, roomy, type Column } from './hoops.ts';
import { findStars, type Star } from './stars.ts';
import { conduct, makeStorm, sides, strikePay, wire, type Charge, type Storm } from './storm.ts';
import { isPast, makeHole, makeTable, roll, settle, type Hole, type Roll } from './table.ts';

export type Grade = 'miss' | 'rim' | 'swish' | 'perfect';
/** planned: hammer up, so it all counts. accident: clipped the rim. lost: missed the ring altogether. */
export type Smash = 'planned' | 'accident' | 'lost';
export type Phase = 'aim' | 'fly' | 'after' | 'over';

export type SimEvent =
  | { type: 'board' }
  | { type: 'launch'; fast: boolean }
  | { type: 'high'; x: number; y: number }
  | { type: 'bank'; x: number; y: number }
  | { type: 'rim'; x: number; y: number; speed: number }
  | { type: 'pass'; x: number; y: number; times: number }
  | { type: 'crash'; x: number; y: number; speed: number }
  | { type: 'hoop'; x: number; y: number; which: number; times: number }
  | { type: 'singe'; x: number; y: number; speed: number }
  | { type: 'clap'; x: number; y: number; id: number; count: number; times: number }
  | { type: 'hush'; gone: readonly HarpString[] }
  | { type: 'seesaw'; x: number; y: number; slam: Slam; before: readonly number[] }
  | { type: 'finish'; x: number; y: number; finish: Finish }
  | { type: 'gong'; x: number; y: number; gong: Gong; times: number }
  /** Past the electrons, where none of them can reach the ball any more. */
  | { type: 'slip'; x: number; y: number; count: number; times: number }
  | { type: 'zap'; x: number; y: number; which: number; count: number }
  /** An electron was knocked loose, and then the ball missed the ring. */
  | { type: 'loose'; x: number; y: number; points: number }
  | { type: 'hum'; x: number; y: number; points: number }
  | { type: 'bounce'; x: number; y: number }
  | { type: 'tap'; x: number; y: number }
  | { type: 'pop'; x: number; y: number }
  | { type: 'blast'; x: number; y: number; burnt: readonly HarpString[] }
  | { type: 'late' }
  | { type: 'wrong'; x: number; y: number; snapped: readonly HarpString[] }
  | { type: 'cross'; x: number; y: number; id: number; note: number; count: number }
  | { type: 'score'; x: number; y: number; grade: Grade; points: number; crossed: number; streak: number; threaded: boolean; high: boolean; fast: boolean; banked: boolean; trick: number; prize: number; buzzer: boolean; saved: boolean; note: number }
  | { type: 'knot'; x: number; y: number; notes: [number, number] }
  | { type: 'hammer'; up: boolean }
  | { type: 'swap' }
  | { type: 'pour'; level: number }
  | { type: 'band'; x: number; y: number; band: number; glow: number }
  | { type: 'fill'; x: number; y: number; level: number; drops: number; how: 'more' | 'full' | 'spilt' }
  | { type: 'rock'; x: number; y: number; index: number; speed: number }
  | { type: 'load'; count: number }
  | { type: 'leave'; index: number }
  | { type: 'bump'; x: number; y: number }
  | { type: 'burst'; waves: readonly (readonly Shell[])[]; count: number }
  | { type: 'crack'; x: number; y: number; id: number; count: number }
  | { type: 'fuse'; x: number; y: number }
  | { type: 'ice'; frozen: number; smashed: readonly HarpString[] }
  | { type: 'moon'; from: number; steps: number; covered: 0 | 1 | 2 }
  | { type: 'star'; x: number; y: number; size: number }
  | { type: 'lightning'; bolt: readonly number[]; burnt: readonly HarpString[] }
  | { type: 'leap'; x: number; y: number; leap: Leap }
  | { type: 'log'; x: number; y: number; lay: Lay }
  | { type: 'pass by'; x: number; y: number; lane: number }
  | { type: 'shoal'; y: number; dash: Dash; back: readonly number[] }
  | { type: 'skip'; x: number; y: number; id: number; note: number; count: number }
  | { type: 'knock'; roll: Roll; past: boolean }
  | { type: 'smash'; x: number; y: number; how: Smash; points: number; saved: number }
  | { type: 'miss'; lost: boolean }
  | { type: 'over' };

/** One throw, as recorded for replays. tap is the number of steps after launch, or -1. */
export interface Throw {
  tick: number;
  x: number;
  y: number;
  tap: number;
}

export interface RoundStats {
  throws: number;
  makes: number;
  swishes: number;
  perfects: number;
  bestStreak: number;
  mostCrossed: number;
  crossed: number;
  knots: number;
  highs: number;
  fasts: number;
  banks: number;
  /** Pigs broken open on purpose. */
  smashes: number;
  slams: number;
  skips: number;
  strikes: number;
  starred: number;
  eclipses: number;
  /** Baskets that came close enough to the planet to pay more. */
  passes: number;
  /** Baskets through a burning hoop, and through the smallest one. */
  hoops: number;
  smallest: number;
  /** The most echoes one basket met on its way. */
  claps: number;
  /** The most balls one shot threw off the seesaw. */
  launched: number;
  /** Races won. */
  wins: number;
  /** Baskets off a gong, and off a golden one. */
  gongs: number;
  golds: number;
  /** The most electrons a basket slipped between. */
  electrons: number;
  /** The most logs joined up by one shot. */
  dam: number;
  /** The most fireworks one shot has set off. */
  bang: number;
  /** The puppy's longest leap that ended in a catch. */
  farthest: number;
  /** The most fish one shot flew through. */
  shoal: number;
  shattered: number;
  /** Rings knocked down the black hole. */
  potted: number;
}

/** time: 75 seconds. balls: no clock, and the fifth miss ends it. */
export type Mode = 'time' | 'balls';

/** A band of sky multiplies a shot by how brightly it glows: 0 when it was used last, and 1 more for every make it is left alone, up to this. */
export const BRIGHTEST = 6;
/** An arc that peaks this close to a line between bands counts for the brighter one. */
const ON_THE_LINE = 0.15;

export type OldRules = 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export interface RoundOptions {
  mode?: Mode;
  /** Practice and the title screen have no clock. */
  endless?: boolean;
  /**
   * Follow older rules, for older links. In 3, a spinning ring ignored a ball that was still rising. In 3 and 4, a rim
   * touch too soft to see or hear still counted, and the knot paid double but could count only one of its two strings.
   * In 3 to 5, a high arc paid half as much again instead of double. In 6, any miss in a volley cost a ball in 5 balls.
   * In 7, one of a volley going in always kept it. In 3 to 8, a full volley tripled its last ball instead of paying extra.
   * In 9, a log in the river broke on the first hit, and Beaver paid a little more. In 11, gongs hung still.
   */
  rules?: OldRules;
}

/** One ball of a volley, with everything a throw has to remember. */
export interface Flyer {
  body: Body; prev: { x: number; y: number }; ball: Ball; touched: boolean; inRim: boolean; high: boolean; fast: boolean; banked: boolean; threaded: boolean; trick: number; top: number;
  /** How it was thrown. */
  startX: number; startY: number;
  path: number[]; lastX: number; lastY: number; crossedNow: HarpString[]; flightTicks: number; state: 'wait' | 'fly' | 'in' | 'out';
}
const SWAPPED = ['body', 'ball', 'touched', 'inRim', 'high', 'fast', 'banked', 'threaded', 'trick', 'top', 'path', 'lastX', 'lastY', 'crossedNow', 'flightTicks'] as const;
/** Steps between one ball of a volley leaving and the next. Without the gap a heavier ball always gets there first, and they never meet. */
export const RIPPLE = 16;
/** Landing the whole volley pays this much extra. A fixed sum, so it is worth the most while the sky is still empty. */
export const ALL_IN = 500;
/** What it multiplied the last ball by before that. */
const OLD_ALL_IN = 3;
/** In 5 balls, one of a volley going in keeps the ball at first. After every this many volleys, one more is needed. */
export const BAR_RISES = 8;

/** Steps before the ring from which a clean shot can no longer be slammed by a stray tap. */
const ALL_BUT_IN = 0.2 * HZ;
const GAP_START = 0.6, GAP_END = 0.42;
/** After this many steps among the rocks, a ball that has not found the ring is lost. */
const LOST_IN_ROCKS = 200;
export const ROUND_TICKS = ROUND_SECONDS * HZ;
/** A shot let go exactly on its own shot clock pays 1 plus this. */
const BUZZER_BONUS = 3;
/** A puffer let go at its largest pays 1 plus this, if it swishes. A miss costs more in 5 balls, so size has to pay more there. */
/** What a few balls paid in 5 balls before the given versions, oldest first, for older links. */
const OLD_RUN_PAY: Readonly<Record<string, readonly (readonly [before: number, pay: number])[]>> = { reaper: [[6, 2.36]], soloist: [[6, 2.36]], 'triple-shot': [[7, 2.9], [8, 0.35]], beaver: [[10, 2.2]], gong: [[12, 2.25]] };
/** What a few balls paid under older rules: until the knot stopped paying double, for Beaver while a log still broke on the first hit, and for Gong while it hung still. */
const OLD_POINTS: Readonly<Record<string, readonly [before: number, make: number, string: number]>> = { goat: [5, 7, 7], reaper: [5, 13, 60], soloist: [5, 68, 0], beaver: [10, 13, 0], gong: [12, 11, 0] };

/** What a straight ball's shot is multiplied by after no bounces, one, two and so on. A miss costs more in 5 balls. */
export const BOUNCE_PAY: Record<Mode, readonly number[]> = { time: [1, 1, 1.5, 3, 5], balls: [1, 1, 2, 8, 16] };
const PUFF_BONUS: Record<Mode, number> = { time: 4.5, balls: 10 };
/** How swollen a puffer is, from 0 to 1, this many steps after it was ready. It lingers at both ends. */
export function swelling(held: number, seconds: number): number {
  const turn = (held % (seconds * HZ)) / (seconds * HZ);
  const t = turn < 0.5 ? turn * 2 : 2 - turn * 2;
  return t * t * (3 - 2 * t);
}
/** The fattest a pig can get, and the share of its savings that survives an accident. */
const MOST_FAT = 0.6;
const ACCIDENT_SHARE = 0.25;
const AFTER_SCORE = 0.42;
const AFTER_MISS = 0.12;
/** How far the aiming guide follows the ball off a gong: this many dots, this many steps apart, and never up to the ring. */
const WAY_DOTS = 2, WAY_STEPS = 6, WAY_ENDS = 0.3;
/** Seconds a new log is seen in the river before the next throw. */
const SETTLES = 0.2;
/** A rim touch slower than this makes no spark and no sound. */
const SOFTEST = -0.8;

/** Where a throw meets an echo, and how many steps after the hand lets go. */
export interface Meeting { readonly id: number; readonly x: number; readonly y: number; readonly step: number }

/** Longer throws make lower notes, like a real harp. A second string from the same throw is a little higher. */
const noteFor = (dx: number, dy: number, lift = 0): number => Math.max(0, Math.min(9, Math.round((12.3 - Math.sqrt(dx * dx + dy * dy)) * 1.05) + (lift ? 2 : 0)));

/** One round of Skyharp. No browser code, no clock of its own and no hidden randomness: same inputs, same result. */
export class Round {
  /** Changes size during the round if it is a pig or a puffer. */
  ball: Ball;
  private readonly thin: Ball;
  tick = 0;
  score = 0;
  streak = 0;
  phase: Phase = 'aim';
  board: Board;
  boardIndex = 0;
  body: Body;
  /** Position one step ago, for smooth drawing between steps. */
  prev = { x: 0, y: 0 };
  strings: HarpString[] = [];
  /** Every string made this round, for the picture at the end. */
  readonly drawing: HarpString[] = [];
  readonly throws: Throw[] = [];
  readonly stats: RoundStats = { throws: 0, makes: 0, swishes: 0, perfects: 0, bestStreak: 0, mostCrossed: 0, crossed: 0, knots: 0, highs: 0, fasts: 0, banks: 0, smashes: 0, slams: 0, skips: 0, strikes: 0, starred: 0, eclipses: 0, passes: 0, dam: 0, bang: 0, farthest: 0, shoal: 0, hoops: 0, smallest: 0, claps: 0, launched: 0, wins: 0, gongs: 0, golds: 0, electrons: 0, shattered: 0, potted: 0 };
  events: SimEvent[] = [];
  flightTicks = 0;
  readonly seed: number;
  readonly ballId: string;
  readonly mode: Mode;
  /** Misses left before the round ends. Only counts in the balls mode. */
  ballsLeft = FIVE_BALLS;
  private lastNx = 0;
  private lastNy = 1;
  private readonly options: RoundOptions;
  private wait = 0;
  private touched = false;
  private tapped = false;
  private ghosts = 0;
  private inRim = false;
  /** Bounces off the edges of the court on this throw. */
  glances = 0;
  private floorBounces = 0;
  private path: number[] = [];
  private lastX = 0;
  private lastY = 0;
  private crossedNow: HarpString[] = [];
  private nextId = 1;
  private buzzer = false;
  knot: Knot | null = null;
  threaded = false;
  /** The ball popped or blew up, so there is nothing left to draw. */
  gone = false;
  /** Bonuses this throw has earned so far. They only pay if it goes in. */
  high = false;
  fast = false;
  banked = false;

  /** What the ball's own trick multiplies this shot by: floor bounces, the shot clock, or a called swish. */
  trick = 1;
  /** Has the player called a swish? */
  called = false;
  /** Steps since this ball was ready to throw. */
  held = 0;
  /** The highest point of this throw, and of the last one that scored. Nothing counts above the court. */
  top = 0;
  flag = 0;
  /** Points saved in the pig but not scored yet, and whether the hammer is up. */
  pot = 0;
  hammer = false;
  /** Drops in the bowl, and whether it was poured out before this throw. */
  level = 0;
  poured = false;
  /** Strings crossed on this throw before it touched the rim. A rattle on the rim never fills the bowl. */
  drops = 0;
  /** How brightly each band of the sky glows, lowest first, from 0 to BRIGHTEST. */
  glow: readonly number[] = [];
  /** The other ring of a pair, which the ball flies straight through, and whether the two have been swapped. */
  other: Board | null = null;
  /** The balls of a volley, loaded one pull at a time. */
  volley: Flyer[] = [];
  /** What this volley has scored so far. */
  haul = 0;
  sinceRelease = 0;
  private apart: boolean[] = [];
  swapped = false;
  /** The wind over this sky, from -3 to 3. Only a windy ball feels it. */
  wind = 0;
  /** The rocks in this sky, and the one arc that gets through them. */
  rocks: readonly Rock[] = [];
  way: Way | null = null;
  private struck = 0;
  /** The stars where strings cross, and the biggest one this throw has flown through. */
  stars: readonly Star[] = [];
  taken: Star | null = null;
  /** The fireworks hanging in the sky, and those this throw has lit. They only go off if it scores. */
  shells: Shell[] = [];
  lit: Shell[] = [];
  /** Strings frozen solid, by id, and how many this throw has smashed. */
  ice: readonly number[] = [];
  smashed = 0;
  /** Strings this throw crossed before it touched anything. */
  private cold: number[] = [];
  /** The moon on its way to the sun, and how this throw moved it. */
  moon: Moon | null = null;
  leapt: { steps: number; covered: 0 | 1 | 2 } | null = null;
  /** What lies in each place in the river, from the left bank. And after a make, the log on its way down and the steps until it lands. */
  logs: readonly Spot[] = [];
  falling: { lay: Lay; steps: number; before: readonly Spot[] } | null = null;
  /** The puppy, and after a make the ball on its way down to it. */
  pup: Pup | null = null;
  leaping: { leap: Leap; steps: number; x: number } | null = null;
  private sunk = 0;
  /** The fish in each place half way to the ring, lowest first. */
  fish: readonly number[] = [];
  /** How high this throw flew past the half way line, once it has. */
  passed: number | null = null;
  /** The cloud and the mast that strings can link. */
  storm: Storm | null = null;
  /** The strings this throw has skipped off. */
  skips: HarpString[] = [];
  /** The black hole, how the ring rolled after the last make, and how many rings there have been. */
  hole: Hole | null = null;
  roll: Roll | null = null;
  private rings = 0;
  /** The smallest gap to the planet on this throw, before it touched anything. */
  closest = 99;
  /** The burning hoops in this sky, and the one this throw flew through: -1 for none. */
  column: Column | null = null;
  jumped = -1;
  /** Knocked aside by a burning hoop, but not by the ring yet. Its string shows the whole way. */
  private singed = false;
  /** Balls on the six places of the seesaw. After a basket, the ball on its way down to it and what it will do there. */
  piles: readonly number[] = [];
  dropping: { event: Extract<SimEvent, { type: 'seesaw' }>; steps: number } | null = null;
  /** The balls that made the strings in the sky, which fly again with every throw, and those this throw has met. */
  echoes: readonly Echo[] = [];
  clapped: number[] = [];
  /** The balls that race this one to the ring, the fastest first, and how the last race ended. */
  racers: readonly Racer[] = [];
  finish: Finish | null = null;
  /** The electrons round this ring, and the steps since it came up. */
  atom: Atom | null = null;
  age = 0;
  /** How many of them the ball has slipped between, whether it is past them, and how many there were when it hit one. */
  slipped = 0;
  through = false;
  zapped = 0;
  /** How the ball in the air was thrown. */
  sent: { vx: number; vy: number } | null = null;

  constructor(seed: number, ballId: string, options: RoundOptions = {}) {
    const ball = BALLS.find((b) => b.id === ballId);
    if (!ball) throw new Error(`Unknown ball: ${ballId}`);
    this.seed = seed;
    this.ballId = ballId;
    this.options = options;
    const old = OLD_POINTS[ballId];
    this.ball = this.thin = old && this.older(old[0]) ? { ...ball, makePoints: old[1], stringPoints: old[2] } : ball;
    this.mode = options.mode ?? 'time';
    this.level = ball.brimStart ?? 0;
    if (ball.bands) this.glow = [1, ...ball.bands.map(() => 1)];
    this.board = makeBoard(seed, 0, this.mode === 'balls');
    if (ball.knocks) this.newRing();
    if (ball.current) this.storm = makeStorm(seed, 0, []);
    if (ball.logs) this.logs = Array.from({ length: RIVER.logs }, () => 0);
    if (ball.leaps) this.pup = { at: LAWN.start, keen: 1 };
    if (ball.shoal) this.fish = SHOAL_START;
    if (ball.launches) this.piles = SEESAW_START;
    if (ball.claps) for (const path of opening(seed, ball.gravity)) {
      const n = path.length;
      this.strings.push({ id: this.nextId, points: resample(path, 0), note: noteFor(path[0]! - path[n - 2]!, path[1]! - path[n - 1]!) });
      this.echoes = [...this.echoes, { id: this.nextId++, ticks: n / 2 - 1 }];
    }
    if (ball.eclipse) this.moon = newMoon(seed, 0);
    this.body = { x: 0, y: 0, vx: 0, vy: 0 };
    this.place();
  }

  /** Whether this round follows rules from before the given version. */
  private older(than: number): boolean {
    return (this.options.rules ?? than) < than;
  }
  /** How many of a volley must go in to keep the ball, in 5 balls. */
  get need(): number {
    const most = this.thin.volley?.length ?? 1;
    return this.older(7) ? most : this.older(8) ? 1 : Math.min(most, 1 + Math.floor(this.boardIndex / BAR_RISES));
  }
  private get clock(): boolean {
    return !this.options.endless && this.mode === 'time';
  }
  get secondsLeft(): number {
    return !this.clock ? ROUND_SECONDS : Math.max(0, ROUND_TICKS - this.tick) / HZ;
  }
  get multiplier(): number {
    return 1 + this.ball.streakStep * Math.min(this.streak, MAX_STREAK_STEPS);
  }
  /** What letting go right now would multiply the shot by. Climbs slowly at first, then fast. */
  get buzzerPay(): number {
    const u = this.ball.buzzer ? this.held / (this.ball.buzzer * HZ) : 0;
    return 1 + BUZZER_BONUS * u * u;
  }
  /** Room on each side of the ball on the way through the rocks. It narrows as the round goes on. */
  get gapWidth(): number {
    return Math.max(GAP_END, GAP_START - this.boardIndex * 0.012);
  }
  /** What the wind multiplies the shot by. */
  get windPay(): number {
    return this.ball.windy ? 1 + WIND_BONUS * Math.abs(this.wind) : 1;
  }
  /** How swollen the puffer is, and what letting go right now would multiply the shot by. */
  get swollen(): number {
    return this.ball.puffs ? swelling(this.held, this.ball.puffs[1]) : 0;
  }
  get puffPay(): number {
    return 1 + PUFF_BONUS[this.mode] * this.swollen * this.swollen;
  }
  /** The last arc went as high as counts, so no arc can beat it and the next climb starts from the bottom. */
  get summit(): boolean {
    return !!this.ball.climbs && this.flag >= COURT_H;
  }
  get maxSpeed(): number {
    return MAX_SPEED * this.ball.pull;
  }

  /** Throws the ball. x and y are velocity in whole 1/64ths, so replays are exact. */
  launch(x: number, y: number): boolean {
    if (this.phase !== 'aim' || (x | 0) !== x || (y | 0) !== y) return false;
    let { vx, vy } = this.leaving(x, y);
    if (Math.sqrt(vx * vx + vy * vy) < MIN_THROW) return false;
    if (this.ball.volley) return this.load(x, y, vx, vy);
    // Raised before the throw, so it is recorded as a tap at the very start
    this.throws.push({ tick: this.tick, x, y, tap: this.raised ? 0 : -1 });
    if (this.ball.straight) ({ vx, vy } = beamOut(vx, vy));
    this.body.vx = vx;
    this.body.vy = vy;
    this.phase = 'fly';
    this.flightTicks = 0;
    this.touched = this.tapped = this.inRim = this.buzzer = this.high = this.banked = false;
    // A straight ball has one speed and no arc. Its bounces are its bonus
    this.fast = !this.ball.straight && Math.abs(vx) >= FAST_THROW;
    this.trick = this.buzzerPay * this.puffPay * this.windPay;
    this.called = false;
    this.top = 0;
    this.ghosts = this.ball.ghost;
    this.floorBounces = this.glances = 0;
    this.path = [this.body.x, this.body.y];
    this.lastX = this.body.x;
    this.lastY = this.body.y;
    this.struck = 0;
    this.closest = 99;
    this.jumped = -1;
    this.singed = false;
    this.clapped = [];
    this.finish = null;
    this.sent = { vx: this.body.vx, vy: this.body.vy };
    this.crossedNow = [];
    this.skips = [];
    this.taken = this.leapt = null;
    this.passed = null;
    this.lit = [];
    this.cold = [];
    this.smashed = 0;
    this.slipped = this.zapped = 0;
    this.through = false;
    this.stats.throws++;
    this.events.push({ type: 'launch', fast: this.fast });
    return true;
  }

  /** The speed a pull gives the ball, which is never more than this ball can take. */
  private leaving(x: number, y: number): { vx: number; vy: number } {
    const vx = x / AIM_SCALE, vy = y / AIM_SCALE, speed = Math.sqrt(vx * vx + vy * vy), k = speed > this.maxSpeed ? this.maxSpeed / speed : 1;
    return { vx: vx * k, vy: vy * k };
  }

  /** Sets one ball of a volley. The last one sends them all off. */
  private load(x: number, y: number, vx: number, vy: number): boolean {
    this.throws.push({ tick: this.tick, x, y, tap: -1 });
    this.stats.throws++;
    const { x: ox, y: oy } = this.body;
    this.volley.push({
      body: { x: ox, y: oy, vx, vy }, prev: { x: ox, y: oy }, ball: this.ball, touched: false, inRim: false, high: false, fast: Math.abs(vx) >= FAST_THROW, banked: false, threaded: false, trick: 1, top: 0, startX: vx, startY: vy,
      path: [ox, oy], lastX: ox, lastY: oy, crossedNow: [], flightTicks: 0, state: 'wait',
    });
    this.events.push({ type: 'load', count: this.volley.length });
    if (this.volley.length === this.ball.volley!.length) this.release();
    else this.ball = this.weigh(this.volley.length);
    return true;
  }
  /** Has the ball touched the rim, or a rock, on this throw? */
  get rattled(): boolean {
    return this.touched;
  }
  /** The ball that would complete a full volley, once the others are in. */
  get lastOne(): Flyer | null {
    if (this.volley.length !== this.thin.volley?.length) return null;
    const left = this.volley.filter((f) => f.state !== 'in');
    return left.length === 1 && left[0]!.state === 'fly' ? left[0]! : null;
  }
  /** The ball at this place in the volley. */
  weigh(index: number): Ball {
    const w = this.thin.volley![index]!;
    return { ...this.thin, gravity: w, fallGravity: w };
  }
  private release(): void {
    this.phase = 'fly';
    this.buzzer = false;
    this.sinceRelease = this.haul = 0;
    this.apart = [];
    this.events.push({ type: 'launch', fast: this.volley.some((f) => f.fast) });
  }
  private stepVolley(): void {
    const nx = this.lastNx, ny = this.lastNy;
    this.volley.forEach((f, i) => {
      Object.assign(f.prev, { x: f.body.x, y: f.body.y });
      if (f.state === 'wait') {
        if (this.sinceRelease < i * RIPPLE) return;
        f.state = 'fly';
        this.events.push({ type: 'leave', index: i });
      }
      if (f.state !== 'fly') return fly(f.body, f.ball, this.board, STEP);
      const self = this as unknown as Record<string, unknown>, mine = f as unknown as Record<string, unknown>;
      for (const k of SWAPPED) self[k] = mine[k];
      const makes = this.stats.makes;
      this.lastNx = nx;
      this.lastNy = ny;
      this.stepFlight();
      for (const k of SWAPPED) mine[k] = self[k];
      if (this.phase !== 'fly') f.state = this.stats.makes > makes ? 'in' : 'out';
      this.phase = 'fly';
    });
    this.sinceRelease++;
    this.bump();
    if (this.volley.every((f) => f.state === 'in' || f.state === 'out')) this.phase = 'after';
  }
  /** Balls of a volley knock into each other once they have been clear of each other. A knock is no swish. */
  private bump(): void {
    const v = this.volley;
    for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) {
      const a = v[i]!, b = v[j]!;
      if (a.state !== 'fly' || b.state !== 'fly') continue;
      const dx = b.body.x - a.body.x, dy = b.body.y - a.body.y, d = Math.sqrt(dx * dx + dy * dy) || 1e-6, reach = a.ball.radius + b.ball.radius, pair = i * v.length + j;
      if (d > reach + 0.05) this.apart[pair] = true;
      if (!this.apart[pair] || d >= reach) continue;
      const nx = dx / d, ny = dy / d, closing = (a.body.vx - b.body.vx) * nx + (a.body.vy - b.body.vy) * ny;
      if (closing <= 0) continue;
      const push = (1.8 * closing) / (1 / a.ball.gravity + 1 / b.ball.gravity);
      a.body.vx -= (push / a.ball.gravity) * nx;
      a.body.vy -= (push / a.ball.gravity) * ny;
      b.body.vx += (push / b.ball.gravity) * nx;
      b.body.vy += (push / b.ball.gravity) * ny;
      a.touched = b.touched = true;
      this.events.push({ type: 'bump', x: (a.body.x + b.body.x) / 2, y: (a.body.y + b.body.y) / 2 });
    }
  }

  /** Was there a tap before this throw that changed something? It is saved with the throw. */
  get raised(): boolean {
    return this.hammer || this.swapped || this.poured;
  }
  /** The heights where one band really gives way to the next right now. The brighter of two reaches a little into the other. */
  get bandEdges(): number[] {
    return (this.ball.bands ?? []).map((line, i) => line + (this.glow[i + 1]! > this.glow[i]! ? -ON_THE_LINE : ON_THE_LINE));
  }
  /** Which band of the sky an arc that peaks here belongs to, lowest first. On a line it gets the brighter side, so a hair's breadth never costs the shot. */
  band(top: number): number {
    let low = 0, high = 0;
    for (const line of this.ball.bands ?? []) {
      if (top >= line + ON_THE_LINE) low++;
      if (top >= line - ON_THE_LINE) high++;
    }
    return this.glow[high]! > this.glow[low]! ? high : low;
  }
  /** The strings a throw would cross on its way in, how high it would climb, the biggest star it would fly through and any bigger one it would only brush past, worked out just as the flight does it. brushed: frozen strings its edge would touch without smashing them. */
  foresee(x: number, y: number): { crossed: number; seen: ReadonlySet<HarpString>; brushed: readonly HarpString[]; top: number; star: Star | null; near: Star | null } {
    // A copy of the ring, because a spinning one turns while the ball is in the air
    const b = { ...this.board }, s = { x: b.ox, y: b.oy, ...this.leaving(x, y) }, seen = new Set<HarpString>(), solid = this.strings.filter((h) => this.ice.includes(h.id)), brushed = new Set<HarpString>();
    let star: Star | null = null, near: Star | null = null, top = 0, lastX = s.x, lastY = s.y, before = (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny;
    for (let i = 1; i < 6 * HZ && (s.vy > 0 || s.y > b.ty - 1); i++) {
      const px = s.x, py = s.y;
      if (b.spin) Object.assign(b, turn(b, 1));
      fly(s, this.ball, b, STEP);
      if (b.panel) bounceOffPanel(s, this.ball.radius, b.panel);
      top = Math.max(top, Math.min(COURT_H, s.y));
      star = this.starAt(s.x, s.y, star);
      near = this.starAt(s.x, s.y, near, 2);
      if (this.knot) {
        // Threading a knot crosses both of its strings
        const dx = s.x - this.knot.x, dy = s.y - this.knot.y, reach = this.ball.radius + KNOT_REACH;
        if (dx * dx + dy * dy <= reach * reach) seen.add(this.knot.a).add(this.knot.b);
      }
      if (i % 4 === 0) {
        for (const h of this.strings) if (!seen.has(h) && crosses(lastX, lastY, s.x, s.y, h.points)) seen.add(h);
        for (const h of solid) if (isNear(s.x, s.y, h.points, this.ball.radius)) brushed.add(h);
        lastX = s.x;
        lastY = s.y;
      }
      const after = (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny;
      if (b.spin ? before * after <= 0 && before !== after : before > 0 && after <= 0) {
        const k = before / (before - after), hx = px + (s.x - px) * k, hy = py + (s.y - py) * k;
        if (Math.abs((hx - b.tx) * b.ny - (hy - b.ty) * b.nx) < RING_RADIUS * RINGS[b.ring].size) {
          for (const h of this.strings) if (!seen.has(h) && crosses(lastX, lastY, s.x, s.y, h.points)) seen.add(h);
          break;
        }
      }
      before = after;
    }
    return { crossed: seen.size, seen, brushed: [...brushed].filter((h) => !seen.has(h)), top, star, near: near && near.strings.length > (star?.strings.length ?? 0) ? near : null };
  }

  /** What a pull would do to the fireworks: those that go off, wave by wave, and where it would hang its own. It says nothing about whether the shot goes in. */
  sparks(x: number, y: number): { waves: Shell[][]; top: { x: number; y: number } } {
    const b = { ...this.board }, s = { x: b.ox, y: b.oy, ...this.leaving(x, y) }, lit: Shell[] = [], path = [s.x, s.y];
    for (let i = 1; i < 6 * HZ && (s.vy > 0 || s.y > b.ty - 1); i++) {
      const before = (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny;
      if (b.spin) Object.assign(b, turn(b, 1));
      fly(s, this.ball, b, STEP);
      if (b.panel) bounceOffPanel(s, this.ball.radius, b.panel);
      path.push(s.x, s.y);
      for (const k of touching(this.shells, s.x, s.y)) if (!lit.includes(k)) lit.push(k);
      if (before > 0 && (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny <= 0 && Math.abs((s.x - b.tx) * b.ny - (s.y - b.ty) * b.nx) < RING_RADIUS * RINGS[b.ring].size) break;
    }
    return { waves: burst(this.shells, lit), top: peakOf(path) };
  }

  /** A copy of this round with this pull already let go, to look ahead with. Stepping it changes nothing here. */
  rehearse(x: number, y: number): Round | null {
    const copy: Round = Object.assign(Object.create(Round.prototype), this, {
      board: { ...this.board }, body: { ...this.body }, prev: { ...this.prev }, strings: [...this.strings], drawing: [], throws: [], stats: { ...this.stats }, events: [],
    });
    return copy.launch(x, y) ? copy : null;
  }
  /** How this pull would pass the planet: what that multiplies the shot by, or 0 for a crash. It says nothing about whether the shot goes in. */
  passing(x: number, y: number): number {
    const { ball, board: b } = this, s: Body = { x: b.ox, y: b.oy, ...this.leaving(x, y) };
    let near = 99;
    for (let i = 0; i < 3 * HZ && ball.flyby && b.planet && s.y > -1; i++) {
      const before = (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny;
      fly(s, ball, b, STEP);
      const gap = gapAt(b.planet, s.x, s.y, ball.radius);
      if (gap < 0) return 0;
      near = Math.min(near, gap);
      // Past the ring, a pass no longer counts
      if (before > 0 && (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny <= 0 && Math.abs(s.x - b.tx) < 2) break;
    }
    return passPay(ball.flyby!, near);
  }
  /** How far down to the puppy the ball is, from 0 to 1. */
  get fallen(): number {
    const down = this.leaping ?? this.dropping;
    return down ? this.sunk / down.steps : 0;
  }
  /** The ball is under water and a log now, or one of those on the seesaw. */
  get sunken(): boolean {
    const down = this.falling ?? this.dropping;
    return !!down && this.sunk >= down.steps;
  }
  /** What a clean shot from this pull would do in the river. It is worked out for any arc, and says nothing about whether the shot goes in. */
  splash(x: number, y: number): Lay | null {
    const { vx, vy } = this.leaving(x, y);
    return this.ball.logs ? lay(this.logs, this.drop(vx, vy), this.older(10)) : null;
  }
  /** What the puppy would do about a clean shot from this pull. It is worked out for any arc, and says nothing about whether the shot goes in. */
  fetch(x: number, y: number): Leap | null {
    const { vx, vy } = this.leaving(x, y);
    return this.pup && leap(this.pup, this.drop(vx, vy), this.ball.leaps!);
  }
  /** The height a pull would fly past the half way line at. It says nothing about whether the shot goes in. */
  private passing8(x: number, y: number): number {
    const { ball, board: b } = this, s = { x: b.ox, y: b.oy, ...this.leaving(x, y) };
    for (let i = 0; i < 5 * HZ; i++) {
      const px = s.x, py = s.y;
      fly(s, ball, b, STEP);
      if (b.panel) bounceOffPanel(s, ball.radius, b.panel);
      if (px > AIR.x && s.x <= AIR.x) return py + ((s.y - py) * (px - AIR.x)) / (px - s.x);
    }
    return -9;
  }
  /** Where on the seesaw a ball comes down that leaves the hand at this speed, if only a panel can turn it. */
  private comesDown(vx: number, vy: number): number {
    const { board: b, ball } = this, s = { x: b.ox, y: b.oy, vx, vy };
    for (let i = 0; i < 5 * HZ && (s.vy > 0 || s.y > b.ty); i++) {
      drift(s, ball, b);
      if (b.panel) bounceOffPanel(s, ball.radius, b.panel);
    }
    return this.toSeesaw(s).x;
  }
  private toSeesaw(from: Body): { x: number; y: number; steps: number } {
    const lean = leanOf(this.piles);
    return fallTo(from, this.ball, this.board, (x, y) => onBoard(x, y, this.ball.radius, lean));
  }
  /** What a basket from this pull would do on the seesaw, for the aiming guide. It is worked out for any arc, and says nothing about whether the shot goes in. */
  tips(x: number, y: number): Slam | null {
    if (!this.ball.launches) return null;
    const { vx, vy } = this.leaving(x, y);
    return slamOn(this.piles, seatAt(this.comesDown(vx, vy)), this.ball.launches);
  }
  /** Which echoes this pull would meet, and where, in the order they clap. It says nothing about whether the shot goes in. */
  meets(x: number, y: number): Meeting[] {
    const { ball } = this, b = { ...this.board }, s: Body = { x: b.ox, y: b.oy, ...this.leaving(x, y) }, met: Meeting[] = [], reach = 2 * ball.radius;
    const left = this.echoes.map(({ id, ticks }) => ({ id, ticks, h: this.strings.find((h) => h.id === id)! }));
    for (let i = 1; left.length && i < 6 * HZ && s.y > -1; i++) {
      const before = (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny;
      if (b.spin) Object.assign(b, turn(b, 1));
      fly(s, ball, b, STEP);
      if (b.panel) bounceOffPanel(s, ball.radius, b.panel);
      if (i >= SWING) for (let k = left.length; k--; ) {
        const { id, ticks, h } = left[k]!, e = echoAt(h, ticks, i);
        if (!e || (e.x - s.x) * (e.x - s.x) + (e.y - s.y) * (e.y - s.y) >= reach * reach) continue;
        met.push({ id, x: e.x, y: e.y, step: i });
        left.splice(k, 1);
      }
      const after = (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny;
      if ((b.spin ? before * after <= 0 : before > 0 && after <= 0) && Math.abs((s.x - b.tx) * b.ny - (s.y - b.ty) * b.nx) < RING_RADIUS * RINGS[b.ring].size) break;
    }
    return met;
  }
  /** The places on the strings where a shot at the middle of the ring would meet their echoes, to light up before the player aims. */
  meetingSpots(): Meeting[] {
    const b = this.board, g = 2 * GRAVITY * this.ball.gravity, spots = new Map<number, Meeting[]>();
    for (let top = Math.max(b.oy, b.ty) + 0.1; top < HIGH_ARC; top += 0.1) {
      const up = Math.sqrt(g * (top - b.oy)), vx = ((b.tx - b.ox) * g) / 2 / (up + Math.sqrt(g * (top - b.ty)));
      if (vx * vx + up * up > this.maxSpeed * this.maxSpeed) continue;
      for (const m of this.meets(Math.round(vx * AIM_SCALE), Math.round(up * AIM_SCALE))) spots.set(m.id, [...(spots.get(m.id) ?? []), m]);
    }
    // The arcs in the middle of those that meet it have the most room for a slip
    return [...spots.values()].map((all) => all[all.length >> 1]!);
  }
  /** How this pull would do in the race, the steps it needs, and whether it gets there at all. Past the ring it is the moment it was level with it. It says nothing about the rim. */
  racing(x: number, y: number): (Finish & { steps: number; near: boolean }) | null {
    const { ball, board: b } = this, s: Body = { x: b.ox, y: b.oy, ...this.leaving(x, y) };
    if (!ball.races) return null;
    for (let i = 1; i < 5 * HZ; i++) {
      const before = (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny;
      fly(s, ball, b, STEP);
      const near = before > 0 && (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny <= 0 && Math.abs((s.x - b.tx) * b.ny - (s.y - b.ty) * b.nx) < RING_RADIUS * RINGS[b.ring].size;
      if (near || s.x < b.tx - 1 || (s.vy < 0 && s.y < b.ty - 1)) return { ...finish(this.racers, i, ball.races), steps: i, near };
    }
    return null;
  }
  /** The gong beside the ring as it hangs right now, if this ball has one and there is room for it. */
  get gong(): Gong | null {
    return this.ball.gong ? (this.board.panel as Gong | null) : null;
  }
  /**
   * Where this pull would bang the gong if it left right now, the steps it needs, and the first bit of the way it then takes. It says nothing about whether the shot goes in.
   * If the ring is in the way, it is where the ball hits the rim instead, and rim is true.
   */
  bangs(x: number, y: number): { x: number; y: number; steps: number; way: readonly number[]; rim: boolean } | null {
    const { ball, board: b, gong: g } = this, s: Body = { x: b.ox, y: b.oy, ...this.leaving(x, y) }, edge = RING_RADIUS * RINGS[b.ring].size;
    const above = () => (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny, aside = () => Math.abs((s.x - b.tx) * b.ny - (s.y - b.ty) * b.nx);
    let clip: { x: number; y: number; steps: number } | null = null;
    for (let i = 1; g && i < 5 * HZ && (s.vy > 0 || s.y > b.ty - 1.5); i++) {
      const before = above();
      fly(s, ball, b, STEP);
      if (before > 0 && above() <= 0 && aside() < edge) return null;
      if (!clip) {
        const { dx, dy, d } = fromRim(b, s.x - b.tx, s.y - b.ty);
        if (d < ball.radius + RIM_THICKNESS && (s.vx * dx + s.vy * dy) / (d || 1e-6) < SOFTEST) clip = { x: s.x, y: s.y, steps: i };
      }
      if (!bounceOffPanel(s, ball.radius, later(g, i))) continue;
      if (clip) return { ...clip, way: [], rim: true };
      const at = { x: s.x, y: s.y, steps: i, rim: false }, way: number[] = [];
      for (let k = 1; k <= WAY_DOTS * WAY_STEPS && (above() > WAY_ENDS || aside() > edge + WAY_ENDS); k++) {
        fly(s, ball, b, STEP);
        bounceOffPanel(s, ball.radius, later(g, i + k));
        if (k % WAY_STEPS === 0) way.push(s.x, s.y);
      }
      return { ...at, way };
    }
    return null;
  }
  /**
   * How this pull would get past the electrons if it left right now, or null if it never comes near them. Each electron is where it passes closest to the ball,
   * because they move while it comes in. It says nothing about whether the shot goes in.
   */
  slips(x: number, y: number): Slip | null {
    const { ball, board: b, atom } = this, how = ball.orbits, s: Body = { x: b.ox, y: b.oy, ...this.leaving(x, y) };
    if (!how || !atom) return null;
    const passes: Pass[] = [], out = how.reach + how.size + ball.radius;
    let at: { x: number; y: number; steps: number; count: number } | null = null;
    const found = (hit: number) => ({ ...at!, hit, passes: passes.filter((p) => p) });
    for (let i = 1; i < 5 * HZ && (s.vy > 0 || s.y > b.ty - out); i++) {
      fly(s, ball, b, STEP);
      const dx = s.x - b.tx, dy = s.y - b.ty, d2 = dx * dx + dy * dy, age = this.age + i;
      if (d2 > out * out) {
        // On its way up it can fly past them and still come down between them
        if (at) break;
        continue;
      }
      if (isThrough(how, ball.radius, dx, dy)) break;
      const count = countAt(how, age);
      let hit = -1;
      for (let k = 0; k < count; k++) {
        const e = electronAt(atom, how, age, k), ex = dx - e.x, ey = dy - e.y, gap = Math.sqrt(ex * ex + ey * ey) - ball.radius - how.size;
        if (!passes[k] || gap < passes[k]!.gap) passes[k] = { x: b.tx + e.x, y: b.ty + e.y, which: k, gap };
        if (gap < 0 && hit < 0) hit = k;
      }
      if (hit >= 0) {
        at = { x: s.x, y: s.y, steps: i, count };
        return found(hit);
      }
      if (!at && d2 <= how.reach * how.reach) at = { x: s.x, y: s.y, steps: i, count };
    }
    return at && found(-1);
  }
  /** What the fish would do about this pull, for the aiming guide. */
  dashAt(x: number, y: number): Dash | null {
    return this.ball.shoal ? dash(this.fish, laneAt(this.passing8(x, y)), this.ball.shoal) : null;
  }
  /** The place in the river, or on the grass, a ball thrown at this speed falls into if nothing but a panel touches it. */
  private drop(vx: number, vy: number): number {
    const { board: b, ball } = this, s = { x: b.ox, y: b.oy, vx, vy };
    // The ring stays out of it, but a panel in the way turns the ball
    for (let i = 0; b.panel && i < 5 * HZ && (s.vy > 0 || s.y > b.ty); i++) {
      fly(s, ball, b, STEP);
      bounceOffPanel(s, ball.radius, b.panel);
    }
    return splash(s, ball, b).place;
  }
  /** Where a clean shot from this pull would knock the ring, or null if the ball never gets as high as the ring. It says nothing about whether the shot goes in. */
  knock(x: number, y: number): Roll | null {
    const { vx, vy } = this.leaving(x, y);
    return this.push(vx, vy);
  }
  /** What counts is the speed the ball falls past the middle of the ring with, so where in the ring it drops makes no difference. */
  private push(vx: number, vy: number): Roll | null {
    const { ball, board: b, hole } = this, left = vy * vy - 2 * GRAVITY * ball.gravity * (b.ty - b.oy);
    return hole && ball.knocks && left >= 0 ? roll(b.tx, b.ty, vx * ball.knocks, -Math.sqrt(left) * ball.knocks, hole) : null;
  }

  /** A tap between throws: lifts or lowers the hammer if there is something to break open, swaps a pair of rings, or pours out a bowl. */
  raise(): boolean {
    if (this.ball.brim) {
      if (this.phase !== 'aim' || !this.level) return false;
      this.events.push({ type: 'pour', level: this.level });
      this.level = 0;
      this.poured = true;
      return true;
    }
    if (this.other) {
      if (this.phase !== 'aim') return false;
      [this.board, this.other] = [this.other, this.board];
      this.swapped = !this.swapped;
      this.events.push({ type: 'swap' });
      return true;
    }
    if ((this.phase !== 'aim' && this.phase !== 'after') || !this.pot) return false;
    this.hammer = !this.hammer;
    this.events.push({ type: 'hammer', up: this.hammer });
    return true;
  }

  /** The one action a Mover can take in flight. */
  /** About to drop in clean by itself? Then a tap does nothing, because it is most likely a finger coming down early for the next pull. */
  private goesInSoon(): boolean {
    const l = this.touched ? null : landing(this.body, this.ball, this.board, this.flightTicks);
    return !!l && l.room > 0.02 && l.step - this.flightTicks < ALL_BUT_IN;
  }
  /** Was this throw slammed down in flight? */
  get slammed(): boolean {
    return this.tapped && this.ball.tap === 'slam';
  }
  tap(): boolean {
    const action = this.ball.tap;
    if (this.phase !== 'fly' || !action || this.tapped) return false;
    if (action === 'slam' && this.goesInSoon()) return false;
    this.tapped = true;
    this.throws[this.throws.length - 1]!.tap = this.flightTicks;
    const s = this.body;
    if (action === 'dash') {
      s.vx *= 1.5;
      s.vy = s.vy * 1.2 + 1;
    } else if (action === 'drop') {
      s.vx *= 0.1;
      s.vy = -9;
    } else if (action === 'slam') slamDown(s);
    else if (action === 'call') {
      this.called = true;
      this.trick = 1 + 2 * Math.max(0, Math.min(1, (s.x - this.board.tx) / (this.board.ox - this.board.tx)));
    } else if (action === 'hop') s.vy = 6.5;
    else if (action === 'stop') s.vx = s.vy = 0;
    else s.vx *= -0.9;
    this.events.push({ type: 'tap', x: s.x, y: s.y });
    return true;
  }

  step(): void {
    if (this.phase === 'over') return;
    this.prev.x = this.body.x;
    this.prev.y = this.body.y;
    this.tick++;
    this.lastNx = this.board.nx;
    this.lastNy = this.board.ny;
    if (this.board.spin) Object.assign(this.board, turn(this.board, 1));
    if (this.gong?.rock) Object.assign(this.board, { panel: later(this.gong, 1) });
    this.age++;
    if (this.other?.spin) Object.assign(this.other, turn(this.other, 1));
    if (this.phase === 'fly' && this.volley.length) this.stepVolley();
    else if (this.phase === 'fly') {
      for (let i = 0; i < (this.ball.rush ?? 1) && this.phase === 'fly'; i++) {
        this.stepFlight();
        // The ring turns once a step, however fast the ball is
        this.lastNx = this.board.nx;
        this.lastNy = this.board.ny;
      }
    } else if (this.phase === 'aim') {
      if (this.ball.buzzer || this.ball.puffs) this.held++;
      if (this.ball.puffs) this.ball = { ...this.thin, radius: this.thin.radius + (this.ball.puffs[0] - this.thin.radius) * this.swollen };
      if (this.ball.buzzer && this.held > this.ball.buzzer * HZ) {
        this.stats.throws++;
        this.events.push({ type: 'late' });
        this.missed();
      }
    } else if (this.phase === 'after') {
      if (this.volley.length) for (const f of this.volley) {
        Object.assign(f.prev, { x: f.body.x, y: f.body.y });
        fly(f.body, f.ball, this.board, STEP);
      }
      else if (this.falling || this.leaping) {
        // It drops into the river and is a log from then on, or down to the puppy
        const { falling, leaping } = this, { steps } = (falling ?? leaping)!;
        if (this.sunk < steps) {
          sink(this.body, this.ball, this.board);
          if (++this.sunk === steps) this.events.push(falling ? { type: 'log', x: this.body.x, y: this.body.y, lay: falling.lay } : { type: 'leap', x: this.body.x, y: this.body.y, leap: leaping!.leap });
        }
      } else if (this.dropping) {
        if (this.sunk < this.dropping.steps) {
          drift(this.body, this.ball, this.board);
          if (++this.sunk === this.dropping.steps) this.events.push(this.dropping.event);
        }
      } else for (let i = 0; i < (this.ball.rush ?? 1); i++) fly(this.body, this.ball, this.board, STEP);
      // A ball in a hurry does not wait around for long either
      if ((this.wait -= this.ball.rush ? STEP * 2 : STEP) <= 0) {
        if (this.mode === 'balls' && !this.options.endless && this.ballsLeft <= 0) {
          this.phase = 'over';
          this.events.push({ type: 'over' });
        } else this.nextBoard();
      }
    }
    // A ball already in the air when the clock stops still counts.
    if (this.clock && this.tick >= ROUND_TICKS) {
      // Whatever is loaded when the time runs out goes off by itself
      if (this.phase === 'aim' && this.volley.length) this.release();
      if (this.phase === 'fly') this.buzzer = true;
      // A log or a ball for the puppy or the seesaw still gets all the way down
      else if (this.phase === 'aim' || this.wait <= (this.falling || this.leaping || this.dropping ? SETTLES : AFTER_SCORE) / 2) {
        this.phase = 'over';
        this.events.push({ type: 'over' });
      }
    }
  }

  takeEvents(): SimEvent[] {
    const e = this.events;
    if (e.length) this.events = [];
    return e;
  }

  private place(): void {
    this.body = { x: this.board.ox, y: this.board.oy, vx: 0, vy: 0 };
    this.prev = { x: this.body.x, y: this.body.y };
    this.phase = 'aim';
    this.crossedNow = [];
    this.falling = this.leaping = this.dropping = null;
    this.threaded = this.gone = this.poured = false;
    this.held = this.drops = 0;
    this.swapped = false;
    if (this.ball.pair) {
      this.other = makeSecond(this.board, this.seed, this.boardIndex, this.mode === 'balls');
      markBrave(this.board, this.other);
    }
    if (this.ball.puffs) this.ball = this.thin;
    if (this.thin.volley) this.ball = this.weigh(0);
    if (this.thin.rocky) {
      // A panel would open a second way in, and so would the slope of a funnel
      const { ring } = this.board;
      this.board = { ...this.board, panel: null, ring: ring === 'soft' ? 'wide' : ring };
      const { rocks, way } = makeField(this.seed, this.boardIndex, this.thin, this.board, this.gapWidth);
      Object.assign(this, { rocks, way });
    }
    // A bank has no room for a planet as well
    if (this.thin.flyby) this.board = { ...this.board, panel: null, planet: makePlanet(this.board, this.seed, this.boardIndex) };
    if (this.thin.hoops) {
      this.board = roomy(this.board);
      this.body.x = this.prev.x = this.board.ox;
      this.column = makeColumn(this.board, this.thin.hoops, this.seed, this.boardIndex);
    }
    if (this.thin.gong) {
      this.board = still(this.board);
      const g = hangGong(this.board, this.thin.gong, this.seed, this.boardIndex);
      this.board = { ...this.board, panel: g && !this.older(12) ? rocking(this.board, g, this.thin.gong, this.boardIndex) : g };
    }
    this.age = 0;
    if (this.thin.orbits) {
      // A ring that turns as well would be two clocks at once
      this.board = still(this.board);
      this.atom = makeAtom(this.thin.orbits, this.seed, this.boardIndex);
    }
    if (this.thin.races) {
      this.board = track(this.board);
      this.racers = makeRacers(this.board, this.seed, this.boardIndex, this.thin.radius);
    }
    if (this.thin.windy) {
      // A ball blown sideways cannot get over a raised edge, so no gales there
      const most = RINGS[this.board.ring].wall ? GALE - 1 : GALE;
      this.wind = Math.max(-most, Math.min(most, windAt(this.seed, this.boardIndex)));
      this.ball = { ...this.thin, breeze: this.wind * WIND_PUSH };
    }
    this.volley = [];
    // Stars take the place of the knot
    if (this.thin.stars) this.stars = findStars(this.strings, this.ball.radius);
    else this.knot = findKnot(this.board, this.strings, this.seed, this.boardIndex);
    // Nobody can fly through a knot inside the planet
    if (this.board.planet && this.knot && gapAt(this.board.planet, this.knot.x, this.knot.y, 0) < 0) this.knot = null;
    // A knot off the only way through would just lead into a rock
    if (this.way && this.knot && gapTo({ x: this.knot.x, y: this.knot.y, r: 0 }, this.way.path) > this.ball.radius + KNOT_REACH) this.knot = null;
    this.events.push({ type: 'board' });
  }

  private nextBoard(): void {
    const { tx, ty } = this.board, rolled = this.roll;
    this.board = makeBoard(this.seed, ++this.boardIndex, this.mode === 'balls');
    this.roll = null;
    if (this.hole) {
      if (rolled && (rolled.potted || isPast(rolled, this.hole))) this.newRing();
      else this.board = settle(this.board, rolled?.x ?? tx, rolled?.y ?? ty, this.seed, this.boardIndex);
    }
    this.place();
  }
  /** A new ring, and a new hole to knock it down. */
  private newRing(): void {
    this.board = makeTable(this.board, this.seed, this.boardIndex);
    this.hole = makeHole(this.board, this.seed, this.rings++);
  }

  private stepFlight(): void {
    const s = this.body;
    const b = this.board;
    const px = s.x;
    const py = s.y;
    this.flightTicks++;
    fly(s, this.ball, b, STEP);
    this.bounceOffCourt();
    // A bank is still clean. Only the rim ends a streak.
    if (b.panel && bounceOffPanel(s, this.ball.radius, b.panel)) {
      const { gong } = this, x = s.x - b.panel.nx * this.ball.radius, y = s.y - b.panel.ny * this.ball.radius;
      // A gong rings once. Hitting it again changes nothing
      if (gong && !this.banked) {
        this.trick = this.ball.gong!.pay[gong.metal]!;
        this.events.push({ type: 'gong', x, y, gong, times: this.trick });
      } else if (!gong) this.events.push({ type: 'bank', x, y });
      this.banked = true;
    }
    if (this.rocks.length) this.hitRocks();
    if (b.planet) this.passPlanet();
    if (this.atom) this.passElectrons();
    if (this.ball.shoal && this.passed === null && px > AIR.x && s.x <= AIR.x) {
      this.passed = py + ((s.y - py) * (px - AIR.x)) / (px - s.x);
      this.events.push({ type: 'pass by', x: AIR.x, y: this.passed, lane: laneAt(this.passed) });
    }
    if (this.column) this.passHoops(px);
    if (!this.hitRim()) return;
    if (!this.touched || this.singed) this.path.push(s.x, s.y);
    if (!this.touched) {
      this.top = Math.max(this.top, Math.min(COURT_H, s.y));
      if (!this.high && !this.ball.straight && s.y >= HIGH_ARC) {
        this.high = true;
        this.events.push({ type: 'high', x: s.x, y: s.y });
      }
    }
    this.touchKnot();
    if (this.stars.length && !this.touched) this.touchStar();
    if (this.echoes.length && !this.touched && this.flightTicks >= SWING) this.meetEchoes();
    if (this.shells.length && !this.touched) for (const s of touching(this.shells, this.body.x, this.body.y)) if (!this.lit.includes(s)) {
      this.lit.push(s);
      this.events.push({ type: 'fuse', x: s.x, y: s.y });
    }
    if (this.flightTicks % 4 === 0) this.touchStrings();
    // A spinning ring can sweep past the ball, so each moment uses the way the ring faced then. It counts from either side
    const before = (px - b.tx) * this.lastNx + (py - b.ty) * this.lastNy;
    const after = (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny;
    if (b.spin ? before * after <= 0 && before !== after && (s.vy < 0 || !this.older(4)) : before > 0 && after <= 0) {
      const k = before / (before - after);
      const hx = px + (s.x - px) * k;
      const hy = py + (s.y - py) * k;
      const off = Math.abs((hx - b.tx) * b.ny - (hy - b.ty) * b.nx);
      if (off < RING_RADIUS * RINGS[b.ring].size) return this.made(hx, hy, off);
    }
    if (s.y < (this.ball.blast ? FLOOR : -1.4) || s.x < -2.5 || s.x > 18.5 || (this.ball.straight && s.y > 9) || this.flightTicks > 7 * HZ || (this.struck && this.flightTicks - this.struck > LOST_IN_ROCKS)) this.missed();
  }

  /** Between two electrons it takes what they are worth. Hitting one knocks the ball aside, and then it is worth nothing extra. */
  private passElectrons(): void {
    const s = this.body, how = this.ball.orbits!, b = this.board, which = zap(s, this.ball.radius, this.atom!, how, this.age, b), count = countAt(how, this.age);
    if (which >= 0) {
      this.touched = true;
      this.trick = 1;
      if (!this.zapped) this.events.push({ type: 'zap', x: s.x, y: s.y, which, count });
      this.zapped ||= count;
      return;
    }
    if (this.zapped || this.through) return;
    const dx = s.x - b.tx, dy = s.y - b.ty;
    if (!this.slipped && dx * dx + dy * dy <= how.reach * how.reach) {
      this.slipped = count;
      this.trick = how.pay[count - 1]!;
    }
    // Nothing is said before it is past them for good
    if (!isThrough(how, this.ball.radius, dx, dy)) return;
    this.through = true;
    this.events.push({ type: 'slip', x: s.x, y: s.y, count: this.slipped, times: this.trick });
  }

  private bounceOffCourt(): void {
    const s = this.body;
    const { radius: r, walls, ceiling, straight } = this.ball;
    let hit = false;
    if (straight) {
      if (this.touched || this.glances >= MOST_BOUNCES || !glance(s, r)) return;
      this.trick = BOUNCE_PAY[this.mode][++this.glances]!;
      this.path.push(s.x, s.y);
      hit = true;
    }
    if (bounceOffFloor(s, this.ball, this.floorBounces)) {
      this.trick = this.ball.dribble?.[this.floorBounces] ?? this.trick;
      this.floorBounces++;
      hit = true;
    }
    if (walls && ((s.x < 0.25 + r && s.vx < 0) || (s.x > 15.75 - r && s.vx > 0))) {
      s.vx *= -0.82;
      hit = true;
    }
    if (ceiling && s.y > 7.8 - r && s.vy > 0) {
      s.vy *= -0.85;
      hit = true;
    }
    if (hit) this.events.push({ type: 'bounce', x: s.x, y: s.y });
  }

  /** Seen side on, the ring is two edges. A raised edge or a funnel turns each edge into a short wall. False ends the throw. */
  private hitRim(): boolean {
    const s = this.body;
    const b = this.board;
    const ring = RINGS[b.ring];
    const ball = this.ball;
    const reach = RING_RADIUS * ring.size + 0.07;
    const height = ring.wall ?? ring.flare ?? 0;
    const lean = ring.flare ? 0.38 : 0;
    let near = false;
    for (let side = -1; side <= 1; side += 2) {
      const ex = b.ny * side;
      const ey = -b.nx * side;
      const ax = b.tx + ex * reach;
      const ay = b.ty + ey * reach;
      const wx = b.nx * height + ex * lean;
      const wy = b.ny * height + ey * lean;
      const length2 = wx * wx + wy * wy;
      const k = length2 ? Math.max(0, Math.min(1, ((s.x - ax) * wx + (s.y - ay) * wy) / length2)) : 0;
      let dx = s.x - ax - wx * k;
      let dy = s.y - ay - wy * k;
      const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
      const gap = ball.radius + RIM_THICKNESS;
      if (d >= gap) continue;
      near = true;
      if (this.ghosts > 0) continue;
      if (ball.pops || ball.blast || this.pot) {
        this.gone = true;
        if (this.pot) {
          this.breakOpen(this.hammer ? 'planned' : 'accident');
          return false;
        }
        if (ball.pops) this.events.push({ type: 'pop', x: s.x, y: s.y });
        this.missed();
        return false;
      }
      dx /= d;
      dy /= d;
      s.x += dx * (gap - d);
      s.y += dy * (gap - d);
      // The edge of a spinning ring is moving, and flicks the ball
      const swing = (b.spin * 2 * HZ * reach) / (ball.rush ?? 1);
      const v = (s.vx + swing * ey) * dx + (s.vy - swing * ex) * dy;
      // Only a touch the player can see and hear counts against a swish
      if (v < SOFTEST || this.older(5)) [this.touched, this.singed] = [true, false];
      if (v < 0) {
        const bounce = ring.kicks ? 0.92 : ring.flare ? 0.2 : ball.bounce;
        s.vx -= (1 + bounce) * v * dx;
        s.vy -= (1 + bounce) * v * dy;
        if (ring.kicks && (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny > -0.08) {
          s.vx = b.nx * 3.6 + ex * 3.2;
          s.vy = b.ny * 3.6 + ey * 3.2;
        }
        if (v < SOFTEST) this.events.push({ type: 'rim', x: s.x - dx * ball.radius, y: s.y - dy * ball.radius, speed: -v });
      }
    }
    if (this.ghosts > 0 && this.inRim && !near) this.ghosts--;
    this.inRim = near;
    return true;
  }

  /** Bounces off a rock like a rim, and like the rim it spoils a swish. */
  private hitRocks(): void {
    const s = this.body;
    for (let i = 0; i < this.rocks.length; i++) {
      const k = this.rocks[i]!, dx = s.x - k.x, dy = s.y - k.y, reach = k.r + this.ball.radius, d2 = dx * dx + dy * dy;
      if (d2 >= reach * reach) continue;
      const d = Math.sqrt(d2) || 1e-6, nx = dx / d, ny = dy / d, v = s.vx * nx + s.vy * ny;
      s.x = k.x + nx * reach;
      s.y = k.y + ny * reach;
      if (v >= 0) continue;
      s.vx -= 1.5 * v * nx;
      s.vy -= 1.5 * v * ny;
      this.touched = true;
      this.struck ||= this.flightTicks;
      if (v < SOFTEST) this.events.push({ type: 'rock', x: k.x + nx * k.r, y: k.y + ny * k.r, index: i, speed: -v });
    }
  }

  /** A close pass counts from the gap that is left. A crash is like a knock on the rim, only worse. */
  private passPlanet(): void {
    const s = this.body, p = this.board.planet!, dx = s.x - p.x, dy = s.y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1e-6, gap = d - PLANET_RADIUS - this.ball.radius;
    if (gap >= 0) {
      if (this.touched || gap >= this.closest) return;
      this.closest = gap;
      const times = passPay(this.ball.flyby!, gap);
      if (times > this.trick) this.events.push({ type: 'pass', x: s.x, y: s.y, times: (this.trick = times) });
      return;
    }
    const nx = dx / d, ny = dy / d, v = s.vx * nx + s.vy * ny;
    s.x -= nx * gap;
    s.y -= ny * gap;
    const first = !this.struck;
    this.touched = true;
    this.trick = 1;
    this.struck ||= this.flightTicks;
    if (v >= 0) return;
    s.vx -= 1.5 * v * nx;
    s.vy -= 1.5 * v * ny;
    // A ball that rolls along it crashed only once
    if (first || v < SOFTEST) this.events.push({ type: 'crash', x: s.x, y: s.y, speed: -v });
  }

  /** Through a hoop it catches fire. The edge of one is like a knock on the rim. */
  private passHoops(px: number): void {
    const s = this.body, c = this.column!, how = this.ball.hoops!, hard = clank(s, this.ball.radius, c);
    // As on the ring, a touch too soft to see or hear does not count
    if (hard > -SOFTEST) {
      this.events.push({ type: 'singe', x: s.x, y: s.y, speed: hard });
      this.singed ||= !this.touched;
      this.touched = true;
      this.trick = 1;
      this.jumped = -1;
      return;
    }
    if (this.touched || this.jumped >= 0 || px <= c.x || s.x > c.x) return;
    this.jumped = hoopAt(c, s.y);
    if (this.jumped < 0) return;
    this.trick = how.pay[this.jumped]!;
    this.events.push({ type: 'hoop', x: s.x, y: s.y, which: this.jumped, times: this.trick });
  }
  /** Which hoop this pull would fly through and what that pays, or how high it would hit the edge of one. It says nothing about whether the shot goes in. */
  leapThrough(x: number, y: number): { which: number; times: number; hit: { x: number; y: number } | null } {
    const { ball, board: b, column: c } = this, s: Body = { x: b.ox, y: b.oy, ...this.leaving(x, y) }, none = { which: -1, times: 1, hit: null };
    for (let i = 0; c && i < 3 * HZ && s.y > -1; i++) {
      const px = s.x;
      fly(s, ball, b, STEP);
      if (clank(s, ball.radius, c) > -SOFTEST) return { ...none, hit: { x: s.x, y: s.y } };
      if (px <= c.x || s.x > c.x) continue;
      const which = hoopAt(c, s.y);
      // It can still brush the edge on its way out
      for (let j = 0; j < 40 && s.x > c.x - 1; j++) {
        fly(s, ball, b, STEP);
        if (clank(s, ball.radius, c) > -SOFTEST) return { ...none, hit: { x: s.x, y: s.y } };
      }
      return { which, times: which < 0 ? 1 : ball.hoops!.pay[which]!, hit: null };
    }
    return none;
  }
  private touchStrings(): void {
    const s = this.body;
    if (this.ball.skims && !this.touched) this.skipOff(this.ball.skims);
    for (const h of this.strings) {
      if (this.crossedNow.includes(h) || !crosses(this.lastX, this.lastY, s.x, s.y, h.points)) continue;
      this.cross(h, s.x, s.y);
    }
    this.lastX = s.x;
    this.lastY = s.y;
  }

  /** The belly of the ball lands on a string from above. Each string throws it back only once. */
  private skipOff(how: Skims): void {
    const s = this.body, r = this.ball.radius;
    let first: { u: number; nx: number; ny: number } | null = null, on: HarpString | null = null;
    for (const h of this.strings) {
      const m = this.skips.includes(h) ? null : meets(this.lastX, this.lastY - r, s.x, s.y - r, h.points);
      if (m && (!first || m.u < first.u)) [first, on] = [m, h];
    }
    if (!first || !on || !skim(s, first.nx, first.ny, how)) return;
    s.x = this.lastX + (s.x - this.lastX) * first.u;
    s.y = this.lastY + (s.y - this.lastY) * first.u;
    this.skips.push(on);
    this.trick = how.pay[Math.min(this.skips.length, how.pay.length - 1)]!;
    this.events.push({ type: 'skip', x: s.x, y: s.y - r, id: on.id, note: on.note, count: this.skips.length });
    if (!this.crossedNow.includes(on)) this.cross(on, s.x, s.y - r);
  }

  private cross(h: HarpString, x: number, y: number): void {
    this.crossedNow.push(h);
    if (!this.touched) this.drops++;
    this.events.push({ type: 'cross', x, y, id: h.id, note: h.note, count: this.crossedNow.length });
    if (!this.ball.frosts || this.touched) return;
    this.cold.push(h.id);
    if (!this.ice.includes(h.id)) return;
    this.trick *= this.ball.frosts;
    this.events.push({ type: 'crack', x, y, id: h.id, count: ++this.smashed });
  }
  /** Once the ball is in, the frozen strings it crossed are gone, and the rest of what it crossed is frozen. A miss leaves the ice alone. */
  private freeze(): void {
    const { ice, cold } = this, smashed = this.strings.filter((h) => cold.includes(h.id) && ice.includes(h.id));
    this.strings = this.strings.filter((h) => !smashed.includes(h));
    const fresh = cold.filter((id) => !ice.includes(id));
    this.ice = [...ice.filter((id) => !cold.includes(id)), ...fresh];
    this.stats.shattered += smashed.length;
    if (cold.length) this.events.push({ type: 'ice', frozen: fresh.length, smashed });
  }

  private touchKnot(): void {
    const k = this.knot;
    if (!k || this.threaded || this.touched) return;
    const dx = this.body.x - k.x;
    const dy = this.body.y - k.y;
    const reach = this.ball.radius + KNOT_REACH;
    if (dx * dx + dy * dy > reach * reach) return;
    this.threaded = true;
    this.events.push({ type: 'knot', x: k.x, y: k.y, notes: [k.a.note, k.b.note] });
    // The knot is where two strings meet, so threading it crosses both
    if (!this.older(5)) for (const h of [k.a, k.b]) if (!this.crossedNow.includes(h)) this.cross(h, k.x, k.y);
  }

  /** The biggest star a ball here covers the middle of, or the one it already had. wide 2 finds those it merely looks to touch. */
  private starAt(x: number, y: number, had: Star | null, wide = 1): Star | null {
    const reach = this.ball.radius * wide;
    for (const k of this.stars) if (k.strings.length > (had?.strings.length ?? 0) && (x - k.x) * (x - k.x) + (y - k.y) * (y - k.y) <= reach * reach) had = k;
    return had;
  }
  private touchStar(): void {
    const star = this.starAt(this.body.x, this.body.y, this.taken);
    if (!star || star === this.taken) return;
    this.taken = star;
    this.trick = this.ball.stars![star.strings.length]!;
    this.events.push({ type: 'star', x: star.x, y: star.y, size: star.strings.length });
  }

  /** Two balls that touch in the air clap, and fly on. */
  private meetEchoes(): void {
    const s = this.body, reach = 2 * this.ball.radius, pay = this.ball.claps!;
    for (const { id, ticks } of this.echoes) {
      if (this.clapped.includes(id)) continue;
      const e = echoAt(this.strings.find((h) => h.id === id)!, ticks, this.flightTicks);
      if (!e || (e.x - s.x) * (e.x - s.x) + (e.y - s.y) * (e.y - s.y) >= reach * reach) continue;
      this.clapped.push(id);
      this.trick = pay[Math.min(this.clapped.length, pay.length - 1)]!;
      this.events.push({ type: 'clap', x: (e.x + s.x) / 2, y: (e.y + s.y) / 2, id, count: this.clapped.length, times: this.trick });
    }
  }

  private addString(lift: number): number {
    const b = this.board;
    const note = noteFor(b.ox - b.tx, b.oy - b.ty, lift);
    const h: HarpString = { id: this.nextId++, points: resample(this.path, lift), note };
    this.strings.push(h);
    this.drawing.push(h);
    return note;
  }

  /** What 5 balls multiplies every shot of this ball by. */
  private runPay(): number {
    if (this.mode !== 'balls') return 1;
    const old = OLD_RUN_PAY[this.ballId]?.find(([before]) => this.older(before));
    return old?.[1] ?? RUN_PAY[this.ballId] ?? 1;
  }
  private made(x: number, y: number, off: number): void {
    this.touchStrings();
    const ball = this.ball;
    const ring = RINGS[this.board.ring];
    const clean = !this.touched;
    const grade: Grade = clean ? (off < PERFECT_WIDTH && !this.slammed ? 'perfect' : 'swish') : 'rim';
    // A slam saves the shot and the streak, but it is no swish
    const slam = clean && this.slammed, quality = slam ? 1 : grade === 'perfect' ? ball.perfectQuality : grade === 'swish' ? 2 : ball.rimQuality;
    const crossed = this.crossedNow.length;
    const bonus = this.runPay() * ring.bonus * (this.board.brave ? BRAVE_BONUS[this.mode] : 1) * (this.threaded ? (this.older(5) ? 2 : KNOT_BONUS) : 1) * (this.high ? (this.older(6) ? 1.5 : HIGH_BONUS) : 1) * (this.fast ? FAST_BONUS : 1) * (this.banked && !ball.gong ? BANK_BONUS : 1);
    if (ball.climbs && this.top <= this.flag) this.streak = 0;
    // Size only pays for a clean swish. Off the rim, a funnel let huge ones in for nothing
    const full = !!this.lastOne, prize = full && !this.older(9) ? ALL_IN : 0;
    if (full && !prize) this.trick = OLD_ALL_IN;
    const left = (ball.brim ?? 0) - this.level - this.drops;
    if (ball.brim) this.trick = left < 0 ? 0 : left ? 1 : ball.brimPay!;
    if (ball.bands) {
      const band = this.band(this.top), glow = this.glow[band]!;
      this.trick = glow;
      this.glow = this.glow.map((g, i) => (i === band ? 0 : Math.min(BRIGHTEST, g + 1)));
      this.events.push({ type: 'band', x, y, band, glow });
    }
    if (this.hole && ball.knocks) {
      // A rattle on the rim changes its speed, so then the guide's promise is off
      const { vx, vy } = this.body;
      this.roll = (clean && this.sent && this.push(this.sent.vx, this.sent.vy)) || roll(this.board.tx, this.board.ty, vx * ball.knocks, vy * ball.knocks, this.hole);
      this.trick = this.roll.potted ? ball.potPay! : 1;
    }
    const route = this.storm && this.conducts(this.path);
    if (this.storm) this.trick = route ? strikePay(ball.current!, route.length) : 1;
    if (this.moon) {
      const { moon } = this, covered = cover(moon, crossed), left = moon.left - crossed;
      if (covered) this.trick = covered === 2 ? ball.eclipse!.leap[crossed]! : ball.eclipse!.edge;
      // On the sun or past it, a new moon sets out
      this.moon = left > 0 ? { ...moon, left } : newMoon(this.seed, moon.no + 1);
      this.leapt = { steps: crossed, covered };
      this.events.push({ type: 'moon', from: moon.left, steps: crossed, covered });
    }
    if (ball.shells) {
      const waves = burst(this.shells, this.lit), gone = waves.flat();
      this.trick = ball.shells[gone.length]!;
      this.shells = this.shells.filter((s) => !gone.includes(s));
      this.stats.bang = Math.max(this.stats.bang, gone.length);
      if (gone.length) this.events.push({ type: 'burst', waves, count: gone.length });
    }
    if (ball.shoal) {
      // Right at the edge of the widest rings a ball can drop in just before the line
      const height = this.passed ?? y, lane = laneAt(height);
      const bite = dash(this.fish, lane, ball.shoal), back = scatter(bite.hit, lane, new Rng(mixSeed(this.seed ^ 0x5a1c, this.stats.makes)));
      this.trick = bite.pay;
      this.fish = bite.fish.map((n, i) => n + back.filter((b) => b === i).length);
      this.stats.shoal = Math.max(this.stats.shoal, bite.hit);
      this.events.push({ type: 'shoal', y: height, dash: bite, back });
    }
    if (ball.races) {
      // A graze too light to count as a touch can hold the ball up for a moment. The guide keeps its word
      const { x: px, y: py } = this.throws[this.throws.length - 1]!, told = clean ? this.racing(px, py) : null;
      this.finish = finish(this.racers, told?.near ? told.steps : this.flightTicks, ball.races);
      this.trick = this.finish.times;
      if (this.finish.place === 1) this.stats.wins++;
      this.events.push({ type: 'finish', x, y, finish: this.finish });
    }
    if (ball.launches) {
      // Every basket comes down where the pull pointed, also one that rattled in off the rim. The guide keeps its word
      const { body: s, board: b, sent } = this, to = this.comesDown(sent!.vx, sent!.vy), lands = Math.max(ENDS[0], Math.min(ENDS[1], to));
      if (clean && !this.banked) Object.assign(s, { vx: sent!.vx, vy: this.climbing(s) * Math.sqrt(Math.max(0, sent!.vy * sent!.vy - 2 * GRAVITY * ball.gravity * (s.y - b.oy))) });
      const fall = this.toSeesaw(s), did = slamOn(this.piles, seatAt(to), ball.launches);
      if (Math.abs(fall.x - lands) > 0.05) s.vx = (lands - s.x) / (fall.steps * STEP);
      this.dropping = { event: { type: 'seesaw', x: lands, y: fall.y, slam: did, before: this.piles }, steps: fall.steps };
      this.trick = did.pay;
      this.piles = did.balls;
      this.stats.launched = Math.max(this.stats.launched, did.flown.length);
      this.sunk = 0;
    }
    if (ball.logs || this.pup) {
      // A graze too light to see still counts as clean, so it must not push the ball out of the place the guide showed
      const { body: s, board: b, sent } = this, kept = clean && sent ? this.drop(sent.vx, sent.vy) : -1;
      if (sent && kept >= 0 && !this.banked) Object.assign(s, { vx: sent.vx, vy: this.climbing(s) * Math.sqrt(Math.max(0, sent.vy * sent.vy - 2 * GRAVITY * ball.gravity * (s.y - b.oy))) });
      const fall = splash(s, ball, b), { steps } = fall, place = kept < 0 ? fall.place : kept;
      if (ball.logs) {
        this.falling = { lay: lay(this.logs, place, this.older(10)), steps, before: this.logs };
        this.trick = ball.logs[this.falling.lay.long]!;
        this.logs = this.falling.lay.logs;
      } else if (this.pup) {
        const jump = leap(this.pup, place, ball.leaps!);
        this.leaping = { leap: jump, steps, x: fall.x };
        this.trick = jump.pay;
        this.pup = jump.pup;
        if (jump.caught) this.stats.farthest = Math.max(this.stats.farthest, jump.far);
      }
      this.sunk = 0;
    }
    const trick = ball.puffs && !clean ? 1 : this.trick;
    const wrong = this.called && !clean;
    const points = wrong || this.hammer ? 0 : Math.round(quality * (ball.makePoints + ball.stringPoints * crossed) * bonus * trick * this.multiplier) + prize;
    // With the hammer up a swish is no use: nothing is saved, and the pig stays whole
    const saved = !!ball.fattens;
    this.haul += points;
    if (!saved) this.score += points;
    else if (points) {
      this.pot += points;
      this.ball = { ...ball, radius: Math.min(MOST_FAT, ball.radius + ball.fattens) };
    }
    this.streak = slam ? this.streak : clean || ball.climbs ? this.streak + 1 : ring.flare ? this.streak : 0;
    if (ball.brim) {
      this.level = left > 0 ? this.level + this.drops : 0;
      this.events.push({ type: 'fill', x, y, level: this.level, drops: this.drops, how: left < 0 ? 'spilt' : left ? 'more' : 'full' });
    }
    this.flag = this.top;
    for (const h of this.crossedNow) {
      if (ball.cuts || ball.renews) this.strings.splice(this.strings.indexOf(h), 1);
      if (ball.renews) this.strings.push(h);
    }
    if (ball.frosts) this.freeze();
    if (wrong) this.wrongCall();
    let note = 4;
    if (!ball.noString) {
      note = this.addString(0);
      if (ball.twin) this.addString(0.55);
    }
    if (ball.claps) {
      this.echoes = [...this.echoes, { id: this.nextId - 1, ticks: this.path.length / 2 - 1 }];
      this.stats.claps = Math.max(this.stats.claps, this.clapped.length);
    }
    while (this.strings.length > ball.maxStrings) this.strings.shift();
    if (ball.claps) this.echoes = this.echoes.filter((e) => this.strings.some((h) => h.id === e.id));
    if (ball.shells) this.shells = [...this.shells, { ...peakOf(this.path), id: this.nextId - 1 }].filter((s) => this.strings.some((h) => h.id === s.id));
    // Ice goes with the string it was on
    if (this.ice.length) this.ice = this.ice.filter((id) => this.strings.some((h) => h.id === id));
    const st = this.stats;
    st.makes++;
    if (slam) st.slams++;
    else if (clean) st.swishes++;
    if (grade === 'perfect') st.perfects++;
    st.bestStreak = Math.max(st.bestStreak, this.streak);
    st.mostCrossed = Math.max(st.mostCrossed, crossed);
    st.crossed += crossed;
    if (this.threaded) st.knots++;
    if (this.high) st.highs++;
    if (this.fast) st.fasts++;
    if (this.banked) st.banks++;
    if (this.banked && ball.gong) st.gongs++;
    if (this.banked && this.gong?.metal === 2) st.golds++;
    if (!this.zapped) st.electrons = Math.max(st.electrons, this.slipped);
    if (this.roll?.potted) st.potted++;
    st.skips += this.skips.length;
    if (route) st.strikes++;
    if (this.taken) st.starred++;
    if (this.leapt?.covered === 2) st.eclipses++;
    if (ball.flyby && trick > 1) st.passes++;
    if (this.jumped >= 0) st.hoops++;
    if (ball.hoops && this.jumped === ball.hoops.sizes.length - 1) st.smallest++;
    if (this.falling) st.dam = Math.max(st.dam, this.falling.lay.long);
    this.events.push({ type: 'score', x, y, grade, points, crossed, streak: this.streak, threaded: this.threaded, high: this.high, fast: this.fast, banked: this.banked, trick, prize, buzzer: this.buzzer, saved, note });
    if (this.roll) this.events.push({ type: 'knock', roll: this.roll, past: !this.roll.potted && isPast(this.roll, this.hole!) });
    if (route && this.storm) {
      // Every string it ran through burns, the new one with them, and the storm moves on
      const burnt = this.strings.filter((h) => route.some((k) => k.id === h.id));
      this.events.push({ type: 'lightning', bolt: wire(route, this.storm), burnt });
      this.strings = this.strings.filter((h) => !burnt.includes(h));
      this.storm = makeStorm(this.seed, st.strikes, this.strings);
    }
    this.phase = 'after';
    const down = this.falling ?? this.leaping ?? this.dropping;
    this.wait = Math.max(AFTER_SCORE, down ? down.steps * STEP + SETTLES : 0);
  }
  /** Some balls still climb when a turning ring catches them. For a while they were all drawn falling from there. */
  private climbing(s: Body): 1 | -1 {
    return s.vy > 0 && !this.older(11) ? 1 : -1;
  }
  /** The strings lightning would run through if this path hung in the sky as well, or null. */
  private conducts(path: readonly number[]): readonly HarpString[] | null {
    return conduct(this.with(path), this.storm!);
  }
  private with(path: readonly number[]): HarpString[] {
    return [...this.strings.slice(-this.ball.maxStrings + 1), { id: this.nextId, points: resample(path, 0), note: 0 }];
  }
  /** What the string from this pull would do to the storm. It is worked out in or out, and says nothing about whether the shot goes in. */
  charge(x: number, y: number): Charge | null {
    const storm = this.storm, ahead = storm && this.rehearse(x, y);
    if (!storm || !ahead) return null;
    const b = ahead.board, s = ahead.body;
    let path = ahead.path;
    // A make ends at the ring's plane, not at its height, and the string must be just as long here
    for (let i = 0; i < 5 * HZ && ahead.phase === 'fly' && !ahead.touched && (s.vy > 0 || s.y > b.ty || (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny > 0); i++) {
      ahead.step();
      path = ahead.path;
    }
    const web = this.with(path);
    return { route: conduct(web, storm), side: sides(web, storm)[web.length - 1]! };
  }

  /**
   * Every way a pig can end. In 5 balls each one uses up a ball, even when planned: a free smash let players keep the
   * hammer up all the time and build streaks at no risk. The next pig always starts thin.
   */
  private breakOpen(how: Smash): void {
    const saved = this.pot, points = how === 'planned' ? saved : how === 'accident' ? Math.round(saved * ACCIDENT_SHARE) : 0;
    this.score += points;
    this.pot = 0;
    this.hammer = false;
    this.ball = this.thin;
    this.events.push({ type: 'smash', x: this.body.x, y: this.body.y, how, points, saved });
    if (how === 'accident') this.missed();
    if (how !== 'planned') return;
    this.streak = 0;
    this.ballsLeft--;
    this.stats.makes++;
    this.stats.smashes++;
    this.phase = 'after';
    this.wait = AFTER_SCORE;
  }

  /** Would clipping the rim now burn this string? Shown while aiming, so the risk is never a surprise. */
  atRisk(h: HarpString): boolean {
    const { blast } = this.ball, b = this.board;
    if (!blast || this.phase !== 'aim') return false;
    const reach = RING_RADIUS * RINGS[b.ring].size, dx = b.ny * reach, dy = -b.nx * reach;
    return isNear(b.tx + dx, b.ty + dy, h.points, blast) || isNear(b.tx - dx, b.ty - dy, h.points, blast);
  }

  /** Burns the strings close by. The knot goes too if it was tied in one of them. */
  private blowUp(reach: number): void {
    const { x, y } = this.body;
    const burnt = this.strings.filter((h) => isNear(x, y, h.points, reach));
    this.strings = this.strings.filter((h) => !burnt.includes(h));
    if (this.knot && (burnt.includes(this.knot.a) || burnt.includes(this.knot.b))) this.knot = null;
    this.gone = true;
    this.events.push({ type: 'blast', x, y, burnt });
  }

  /** Called a swish that never came: every string snaps, and the knot with them. */
  private wrongCall(): void {
    this.events.push({ type: 'wrong', x: this.body.x, y: this.body.y, snapped: this.strings });
    this.strings = [];
    this.knot = null;
  }

  private missed(): void {
    const { blast } = this.ball;
    if (this.phase === 'fly' && this.called) this.wrongCall();
    if (this.pot) this.breakOpen('lost');
    // In a volley the first miss keeps the streak, and a second breaks it. It costs a ball once too few are left to clear the bar
    const out = this.volley.filter((f) => f.state === 'out').length;
    if (out || !this.volley.length) this.streak = this.flag = 0;
    const lost = !this.volley.length || out === this.volley.length - this.need;
    if (lost) this.ballsLeft--;
    this.phase = 'after';
    this.wait = blast ? AFTER_SCORE : AFTER_MISS;
    if (blast) this.blowUp(blast);
    if (this.gong && this.banked) {
      // The gong still hums, and that is worth a little
      const points = Math.round(this.ball.makePoints * this.runPay() * this.trick * this.ball.gong!.miss);
      this.score += points;
      this.events.push({ type: 'hum', x: this.gong.x, y: this.gong.y, points });
    }
    if (this.zapped) {
      // A loose electron is worth a little
      const { pay, spark } = this.ball.orbits!, points = Math.round(this.ball.makePoints * this.runPay() * pay[this.zapped - 1]! * spark);
      this.score += points;
      this.events.push({ type: 'loose', x: this.body.x, y: this.body.y, points });
    }
    this.events.push({ type: 'miss', lost });
    if (!this.ball.sulk || !this.echoes.length) return;
    // The oldest echoes go home, and their strings go with them
    const gone = this.strings.slice(0, this.ball.sulk);
    this.strings = this.strings.slice(this.ball.sulk);
    this.echoes = this.echoes.filter((e) => this.strings.some((h) => h.id === e.id));
    this.events.push({ type: 'hush', gone });
  }
}
