import { burst, SPARK } from './shells.ts';
import { AIM_SCALE, BANK_BONUS, BEAM_SPEED, BRAVE_BONUS, EDGES, FAST_BONUS, FAST_THROW, FIVE_BALLS, GRAVITY, HIGH_ARC, HIGH_BONUS, HZ, KNOT_BONUS, KNOT_REACH, RIM_THICKNESS, RING_RADIUS, STEP } from './constants.ts';
import { cover } from './eclipse.ts';
import type { Ball } from './balls.ts';
import { turn, type Board } from './board.ts';
import { arrive, arriveStraight, fly, landing, MOST_BOUNCES, type Arrival } from './flight.ts';
import { countAt, electronAt, isThrough } from './atom.ts';
import { BEATS, later } from './gong.ts';
import { passPay } from './planet.ts';
import { LAWN } from './puppy.ts';
import { RINGS, type RingId } from './rings.ts';
import { forecast } from './bolts.ts';
import { gapTo, trail } from './rocks.ts';
import { skipper, type Seen } from './skips.ts';
import { crosses } from './strings.ts';
import { isPast, roll, type Roll } from './table.ts';
import type { Rng } from './rng.ts';
import { ALL_IN, BOUNCE_PAY, BRIGHTEST, RIPPLE, type Round } from './round.ts';
import { RUN_PAY } from './run-pay.ts';

export interface Plan {
  vx: number;
  vy: number;
  /** Strings this arc would cross. */
  crossed: number;
  /** Passes through the lit knot. */
  threads: boolean;
  /** Space left around the ball as it enters the ring. */
  room: number;
  /** What a bank, a high arc or a fast shot would multiply the points by. */
  bonus: number;
  banked: boolean;
  /** The highest point of the arc. */
  top: number;
  /** Floor bounces on the way. */
  bounces: number;
  /** The room it leaves to a planet on the way. */
  near?: number;
  /** Seconds in the air. Long bounced throws magnify any slip of the hand. */
  time: number;
  /** Skips off strings on the way, and how often an arc like it goes in. Only for a ball that skips. */
  skips?: number;
  chance?: number;
}
/** read weighs strings against risk, safe ignores strings, casual picks any arc that fits, greedy always takes the biggest prize. */
export type Style = 'read' | 'safe' | 'casual' | 'greedy';

/** Turns an arc that lands in the ring into a plan, or null if this ball could not make it. */
function judge(r: Round, vx: number, vy: number, a: Arrival, bounces = 0): Plan | null {
  const { ball, board: b } = r;
  if (a.top > (ball.ceiling ? 7.75 - ball.radius : 7.8) || vx * vx + vy * vy > r.maxSpeed * r.maxSpeed) return null;
  const face = turn(b, Math.round((a.time * HZ) / (ball.rush ?? 1)));
  let steep = -(a.vx * face.nx + a.vy * face.ny) / Math.sqrt(a.vx * a.vx + a.vy * a.vy);
  if (b.spin) steep = Math.abs(steep);
  const ring = RINGS[b.ring];
  if (steep < (ring.wall ? 0.76 : 0.15)) return null;
  const bonus = (a.top > HIGH_ARC + 0.1 ? HIGH_BONUS : 1) * (Math.abs(vx) > FAST_THROW + 0.2 ? FAST_BONUS : 1) * (a.banked ? (r.gong ? ball.gong!.pay[r.gong.metal]! : BANK_BONUS) : 1) * (bounces ? (ball.dribble?.[bounces - 1] ?? 1) : 1) * (a.near === undefined ? 1 : passPay(ball.flyby!, a.near));
  return { vx, vy, bonus, banked: a.banked, top: a.top, bounces, time: a.time, crossed: 0, threads: false, ...(a.near !== undefined && { near: a.near }), room: RING_RADIUS * ring.size * steep - ball.radius };
}

/** Finds a throw that reaches the ring off the panel for a given upward speed. */
function solveBank(r: Round, vy: number, rising: boolean): Plan | null {
  const { ball, board: b } = r;
  const p = b.panel;
  const g = GRAVITY * ball.gravity;
  const fall = vy * vy - 2 * g * ((p?.y ?? 99) - b.oy);
  if (!p || fall < 0) return null;
  let x0 = (p.x - b.ox) / ((vy + (rising ? -1 : 1) * Math.sqrt(fall)) / g);
  let a = arrive(ball, b, x0, vy);
  if (!a?.banked) return null;
  let e0 = a.x - b.tx;
  let x1 = x0 * 1.01;
  for (let k = 0; k < 7; k++) {
    a = arrive(ball, b, x1, vy);
    if (!a?.banked) return null;
    const e1 = a.x - b.tx;
    if (Math.abs(e1) < 0.02) return judge(r, x1, vy, a);
    if (e1 === e0) return null;
    const next = x1 - (e1 * (x1 - x0)) / (e1 - e0);
    x0 = x1;
    e0 = e1;
    x1 = Math.max(x0 - 0.8, Math.min(x0 + 0.8, next));
  }
  return null;
}

/** Finds the sideways speed that lands in the centre of the ring for a given upward speed. */
function solve(r: Round, vy: number, start = 1): Plan | null {
  const { ball, board: b } = r;
  const g = GRAVITY * ball.gravity;
  let vx = (start * (b.tx - b.ox) * g) / (vy + Math.sqrt(Math.max(vy * vy - 2 * g * (b.ty - b.oy), 0.01)));
  for (let k = 0; k < 8; k++) {
    const a = arrive(ball, b, vx, vy);
    if (!a) return null;
    const miss = a.x - b.tx;
    if (Math.abs(miss) < 0.012) return judge(r, vx, vy, a);
    vx -= miss / a.time;
  }
  return null;
}

/** Finds the sideways speed that bounces in off the floor. The upward speed is negative for a slam. */
function solveFloor(r: Round, vy: number, bounces: number): Plan | null {
  const { ball, board: b } = r;
  let vx = (b.tx - b.ox) / 2;
  for (let k = 0; k < 8; k++) {
    const a = arrive(ball, b, vx, vy, undefined, bounces);
    if (!a) return null;
    const miss = a.x - b.tx;
    if (Math.abs(miss) < 0.012) return judge(r, vx, vy, a, bounces);
    vx -= miss / a.time;
  }
  return null;
}

function countCrossed(r: Round, p: Plan): void {
  const path: number[] = [];
  if (r.ball.straight) arriveStraight(r.ball, r.board, p.vx, p.vy, path);
  else arrive(r.ball, r.board, p.vx, p.vy, path, p.bounces);
  let count = 0;
  if (r.knot) {
    const reach = r.ball.radius + KNOT_REACH / 2;
    for (let i = 0; i + 3 < path.length && !p.threads; i += 2) {
      const x = path[i]!, y = path[i + 1]!, dx = path[i + 2]! - x, dy = path[i + 3]! - y;
      const u = Math.max(0, Math.min(1, ((r.knot.x - x) * dx + (r.knot.y - y) * dy) / (dx * dx + dy * dy || 1)));
      const ex = x + dx * u - r.knot.x, ey = y + dy * u - r.knot.y;
      p.threads = ex * ex + ey * ey < reach * reach;
    }
  }
  for (const h of r.strings) {
    for (let i = 2; i + 3 < path.length; i += 2) {
      if (crosses(path[i]!, path[i + 1]!, path[i + 2]!, path[i + 3]!, h.points, 5)) {
        count++;
        break;
      }
    }
  }
  p.crossed = count;
}

/** Finds every straight line into the ring, by aiming at its reflections in the edges. */
function solveStraight(r: Round): Plan[] {
  const { ball, board: b } = r, found: Plan[] = [];
  const top = EDGES.top - ball.radius, bottom = EDGES.bottom + ball.radius, left = EDGES.left + ball.radius;
  for (const across of [-0.3, -0.15, 0, 0.15, 0.3]) {
    const x = b.tx + (b.spin ? 0 : b.ny * across), y = b.ty - (b.spin ? 0 : b.nx * across);
    const tall = 2 * (top - bottom);
    // Up first and odd, or down first and even, so it always comes down onto the ring
    const heights = [y];
    for (let n = 1; n <= MOST_BOUNCES; n++) heights.push(n % 2 ? 2 * top - y + (tall * (n - 1)) / 2 : y - (tall * n) / 2);
    for (const mx of [x, 2 * left - x]) for (const my of heights) {
      const dx = mx - b.ox, dy = my - b.oy, k = BEAM_SPEED / Math.sqrt(dx * dx + dy * dy);
      const a = arriveStraight(ball, b, dx * k, dy * k);
      if (!a) continue;
      const face = turn(b, Math.round(a.time * HZ));
      let steep = -(a.vx * face.nx + a.vy * face.ny) / Math.sqrt(a.vx * a.vx + a.vy * a.vy);
      if (b.spin) steep = Math.abs(steep);
      const ring = RINGS[b.ring];
      if (steep < (ring.wall ? 0.76 : 0.15)) continue;
      const p: Plan = { vx: dx * k, vy: dy * k, bonus: BOUNCE_PAY[r.mode][a.glances]! * (a.banked ? BANK_BONUS : 1), banked: a.banked, top: 0, bounces: a.glances, time: a.time, crossed: 0, threads: false, room: (RING_RADIUS * ring.size - a.off) * steep - ball.radius };
      countCrossed(r, p);
      found.push(p);
    }
  }
  return found;
}

/** Slips of the hand to try an arc with, to see how often it still goes in. */
const SLIPS = [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4], [0.3, 0.3], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3]] as const;
/** How often a throw like this one goes in beside a gong, where a small slip can turn into a big one. */
function steady(r: Round, p: Plan): number {
  const { ball, board: b } = r, wide = RING_RADIUS * RINGS[b.ring].size;
  let good = 0;
  for (const [x, y] of SLIPS) {
    const a = arrive(ball, b, p.vx + x, p.vy + y);
    if (!a || a.banked !== p.banked) continue;
    const steep = -(a.vx * b.nx + a.vy * b.ny) / Math.sqrt(a.vx * a.vx + a.vy * a.vy);
    if ((wide - Math.abs(a.x - b.tx)) * steep > ball.radius) good++;
  }
  return Math.max(0.05, good / SLIPS.length);
}
/** Finds arcs that skip off the strings on their way in, and judges them together with the plain ones. */
function withSkips(r: Round, plain: readonly Plan[], tries: number): Plan[] {
  const go = skipper(r), side = Math.min(14, tries), goes = new Map<number, { vx: number; vy: number; seen: Seen }>();
  const plan = (vx: number, vy: number, seen: Seen): Plan => {
    let good = 0;
    for (const [x, y] of SLIPS) if ((go(vx + x, vy + y)?.room ?? -1) > 0) good++;
    const bonus = (seen.top > HIGH_ARC ? HIGH_BONUS : 1) * (Math.abs(vx) > FAST_THROW ? FAST_BONUS : 1) * (seen.banked ? BANK_BONUS : 1);
    return { vx, vy, bonus, banked: seen.banked, top: seen.top, bounces: 0, time: seen.time, crossed: seen.crossed, threads: seen.threads, room: seen.room, skips: seen.skips, chance: good / SLIPS.length };
  };
  for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
    const vx = -12.4 + (j * 10.8) / (side - 1), vy = 1.6 + (i * 12.4) / (side - 1);
    if (vx * vx + vy * vy > r.maxSpeed * r.maxSpeed) continue;
    const seen = go(vx, vy);
    if (seen?.skips && seen.room > 0 && seen.top < 7.8) goes.set(i * 100 + j, { vx, vy, seen });
  }
  // The ones with company forgive a slip, so those come first
  const company = (at: number) => [1, -1, 100, -100, 101, 99, -99, -101].filter((d) => goes.get(at + d)?.seen.skips === goes.get(at)!.seen.skips).length;
  const best = [...goes].map(([at, g]) => ({ ...g, near: company(at) + g.seen.room })).sort((a, b) => b.near - a.near);
  const skipping = [1, 2, 3].flatMap((n) => best.filter((g) => g.seen.skips === n).slice(0, n === 1 ? 5 : 3));
  const direct = plain.flatMap((p) => {
    const seen = go(p.vx, p.vy);
    return seen && seen.room > 0 && !seen.skips ? [{ vx: p.vx, vy: p.vy, seen }] : [];
  });
  return [...direct, ...skipping].map((g) => plan(g.vx, g.vy, g.seen));
}

export function options(r: Round, tries = 18): Plan[] {
  const { ball, board: b } = r;
  // So many arcs meet a string that a few more are needed to find a clear one
  if (ball.skims) tries = Math.max(tries, 12);
  if (ball.straight) {
    const all = solveStraight(r), clear = all.filter((p) => p.room > 0.05);
    return clear.length ? clear : all;
  }
  const g = GRAVITY * ball.gravity;
  const low = Math.sqrt(2 * g * (Math.max(b.oy, b.ty) + 0.45 + (RINGS[b.ring].wall ?? 0) - b.oy));
  const high = Math.min(r.maxSpeed * 0.99, Math.sqrt(2 * g * (7.7 - b.oy)) * (1 + ball.drag * 9));
  const found: Plan[] = [];
  for (let i = 0; i < tries; i++) {
    const p = solve(r, low + ((high - low) * i) / (tries - 1));
    if (!p) continue;
    countCrossed(r, p);
    found.push(p);
  }
  // A planet bends arcs so far that the usual first guess often hits it, and there can be a way in on each side of it
  for (let i = 0; b.planet && i < tries; i++) {
    const vy = low * 0.75 + ((high - low * 0.75) * i) / (tries - 1), ways: Plan[] = [];
    for (const start of [0.7, 0.85, 1, 1.15, 1.3]) {
      const p = solve(r, vy, start);
      if (!p || [...found, ...ways].some((q) => Math.abs(q.vx - p.vx) + Math.abs(q.vy - p.vy) < 0.15)) continue;
      countCrossed(r, p);
      ways.push(p);
    }
    found.push(...ways);
  }
  for (let i = 0; b.panel && i < tries * 2; i++) {
    const p = solveBank(r, low + ((high - low) * (i >> 1)) / (tries - 1), i % 2 === 1);
    if (!p) continue;
    countCrossed(r, p);
    found.push(p);
  }
  for (let n = 1; ball.dribble && n <= ball.floorBounces; n++) {
    const hard = r.maxSpeed * 0.98;
    for (let i = 0; i < tries * 2; i++) {
      const p = solveFloor(r, -hard + ((high + hard) * i) / (tries * 2 - 1), n);
      if (!p) continue;
      countCrossed(r, p);
      found.push(p);
    }
  }
  if (ball.skims && r.strings.length) {
    const all = withSkips(r, found, tries);
    if (all.length) return all;
  }
  if (r.way) {
    // Only what gets through the rocks counts, and the gap can be tighter than the ring
    const secret = solve(r, r.way.vy);
    if (secret) {
      countCrossed(r, secret);
      found.push(secret);
    }
    for (const p of found) {
      const path = trail(ball, b, p.vx, p.vy);
      p.room = Math.min(p.room, ...r.rocks.map((k) => gapTo(k, path) - ball.radius));
    }
  }
  const clean = found.filter((p) => p.room > 0.05);
  return clean.length ? clean : found;
}

/** Peaks closer than this are too hard to tell apart by hand. */
const SHAKE = 0.6;
/** A bounced throw is harder than a direct one, more so the longer it takes. */
const BOUNCED_CHANCE = 1.1;

/** How often a straight shot goes in, for a middling hand. Slips grow with distance, and each bounce is harder to read. */
const straightChance = (p: Plan): number => Math.min(1, Math.max(0.05, p.room / (0.5 * p.time))) * [0.85, 0.95, 0.9, 0.7, 0.6][p.bounces]!;
/** In 5 balls a miss also costs a ball, worth about this many plain makes to a middling hand. */
const BALL_WORTH = 60;

/** A climber takes the smallest step up it can be sure of, and leaves room above. */
function climb(r: Round, p: Plan): number {
  if (!r.ball.climbs) return 1;
  const up = Math.max(0, Math.min(1, 0.5 + (p.top - r.flag) / SHAKE));
  return (1 + up * r.ball.streakStep * Math.min(6, r.streak)) * (1 + Math.max(0, 7.8 - p.top) * (0.4 + up * r.streak));
}

/** How often the strings end up as the player meant. The bowl shows how full it would get, so mostly the hand is to blame. */
const COUNTS_RIGHT = 0.94;
/** What each number of drops still to go is worth to later throws. A guess about people. */
const DROPS_LEFT = [0, 0.5, 1, 1, 0.6, 0.4];
/** A bowl: full is the jackpot, too full is nothing, and anything else is worth what it leaves to fill. */
function fill(r: Round, drops: number, slip: number): number {
  const { brim, brimPay } = r.ball, left = brim! - r.level - drops + (slip > COUNTS_RIGHT ? (slip > (1 + COUNTS_RIGHT) / 2 ? 1 : -1) : 0);
  return left < 0 ? 0.02 : left === 0 ? brimPay! : 1 + DROPS_LEFT[Math.min(5, left)]!;
}

/** What each step of glow is worth to later throws, next to what it would pay now on a dull throw. A guess about people. */
const GLOW_AHEAD = 0.6;
/** What the glow left behind by this arc adds, set against how good a moment this is to spend it. */
function leaves(r: Round, p: Plan): number {
  if (!r.ball.bands) return 0;
  const used = r.band(p.top), late = r.mode === 'time' ? Math.min(1, r.secondsLeft / 12) : 1;
  let steps = 0;
  r.glow.forEach((g, i) => (steps += i === used ? -g : Math.min(BRIGHTEST, g + 1) - g));
  return (steps * GLOW_AHEAD * late * 3 * (r.ball.makePoints + 2.5 * r.ball.stringPoints)) / (RINGS[r.board.ring].bonus * r.multiplier);
}

/** Where throws tend to start, to judge how good a place on the table is without knowing the next throw. */
const SPOTS = [9.6, 11.7, 13.8] as const;
/** The chance that some arc on the next throw could knock a ring from here down the hole, given a throw from an ordinary place. */
function sinkable(r: Round, x: number, y: number): number {
  let ways = 0;
  for (const from of SPOTS) for (let i = 0; i < 6; i++) {
    const vy = Math.sqrt(2 * GRAVITY * (y + 0.6 + (i * (6.8 - y)) / 5 - 3)), fall = Math.sqrt(2 * GRAVITY * (0.6 + (i * (6.8 - y)) / 5));
    if (!roll(x, y, (((x - from) * GRAVITY) / (vy + fall)) * r.ball.knocks!, -fall * r.ball.knocks!, r.hole!).potted) continue;
    ways++;
    break;
  }
  return ways / SPOTS.length;
}
/** How often a new ring can be sunk at once, and how much a pot next time is worth next to points now. Guesses about people. */
const FRESH_START = 0.4, LOOKS_AHEAD = 0.6;
/** What the place an arc leaves the ring in is worth to later throws. */
function position(r: Round, to: Roll | null): number {
  if (!to) return 0;
  const chance = to.potted || isPast(to, r.hole!) ? FRESH_START : sinkable(r, to.x, to.y);
  return LOOKS_AHEAD * chance * (r.ball.makePoints + 1.5 * r.ball.stringPoints) * (r.ball.potPay! - 1);
}

/** Passing a planet with less room than this is a gamble. A guess about people. */
const SWERVE = 0.3;
/** What one more log in the river is worth to later throws, in plain shots, and one fewer costs. A crack costs less. Guesses about people. */
const A_LOG = 0.4, A_CRACK = 0.15;
/** What each firework a new one would hang beside is worth to later throws, in plain shots, and what each one that goes off costs. A guess about people. */
const A_ROCKET = 1.5;
/** What a keener puppy is worth to later throws, in plain shots, and one that sits a spot nearer an end of the lawn. Guesses about people. */
const A_STEP = 2, AT_AN_END = 1;
/** What the biggest shoal left in the sky is worth to later throws, as a share of what it would pay. */
const A_SHOAL = 0.2;
/** What one more ball on the fuller side of the seesaw is worth to later throws, in plain shots, and one fewer costs. A guess about people. */
const A_LOAD = 1;
/** How often a throw aimed at each burning hoop gets through, widest first, and how often one aimed at an edge still goes in. Guesses about people. */
const THREADS = [0.95, 0.8, 0.65], SINGED = 0.15;
/** How much a better sky for the next bolt is worth next to points now. */
const WAITS = 1.4;
const skipPay = (ball: Ball, p: Plan): number => (ball.skims ? ball.skims.pay[Math.min(p.skips ?? 0, ball.skims.pay.length - 1)]! : 1);
/** What a miss costs a careful player: the streak, and in 5 balls a ball. A long shot has to pay for that too. */
const atStake = (r: Round): number => (r.ball.makePoints + 1.5 * r.ball.stringPoints) * (4 * (1 - 1 / r.multiplier) + (r.mode === 'balls' ? 8 : 0));

function pick(r: Round, style: Style, rng: Rng, tries: number): { plan: Plan; worth: number } | null {
  const all = options(r, tries);
  if (!all.length) return null;
  if (style === 'casual') return { plan: all[Math.floor(rng.next() * all.length)]!, worth: 0 };
  const pays = (p: Plan) => (r.ball.makePoints + r.ball.stringPoints * p.crossed) * climb(r, p) * (p.threads ? KNOT_BONUS : 1) * p.bonus * (style === 'read' && r.ball.brim ? fill(r, drops.get(p)!, slips[drops.get(p)!]!) : 1) * (r.ball.bands ? r.glow[r.band(p.top)]! : 1) * (rolls.get(p)?.potted ? r.ball.potPay! : 1) * skipPay(r.ball, p) * (bolts?.get(p)!.times ?? 1) * (stars.get(p) ?? 1) * moonPay(p) * icePay(p) * logPay(p) * bangPay(p) * leapPay(p) * shoalPay(p) * hoopPay(p) * clapPay(p) * seesawPay(p) * racePay(p);
  // The guide shows which fireworks each arc would set off
  const bangPay = (p: Plan) => {
    if (!r.shells.length) return 1;
    const { waves, top } = r.sparks(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE)), goes = waves.flat();
    const joins = burst(r.shells, r.shells.filter((s) => !goes.includes(s) && Math.hypot(s.x - top.x, s.y - top.y) < SPARK)).flat().length;
    return Math.max(0.1, r.ball.shells![goes.length]! + (joins - goes.length) * A_ROCKET);
  };
  // Each frozen string on the way multiplies the shot
  const icePay = (p: Plan) => {
    let pay = 1;
    if (r.ice.length) for (const h of r.foresee(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE)).seen) if (r.ice.includes(h.id)) pay *= r.ball.frosts!;
    return pay;
  };
  // The guide shows where each arc would drop its log
  const lays = new Map(r.ball.logs ? all.map((p) => [p, r.splash(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE))!]) : []);
  const logPay = (p: Plan) => (lays.size ? r.ball.logs![lays.get(p)!.long]! + (lays.get(p)!.long ? A_LOG : lays.get(p)!.breaks ? -A_LOG : -A_CRACK) : 1);
  // The guide shows how far the puppy would have to leap
  const leaps = new Map(r.pup ? all.map((p) => [p, r.fetch(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE))!]) : []);
  const leapPay = (p: Plan) => {
    const l = leaps.get(p);
    return l ? l.pay + A_STEP * (l.pup.keen - r.pup!.keen) + AT_AN_END * Math.abs(l.pup.at - (LAWN.spots - 1) / 2) : 1;
  };
  // The guide shows how many fish each arc flies through, and where the others would flee to
  const shoalPay = (p: Plan) => {
    const bite = r.dashAt(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE));
    return bite ? bite.pay + A_SHOAL * r.ball.shoal![Math.max(...bite.fish)]! : 1;
  };
  // And which hoop it leads through
  const hoopPay = (p: Plan) => {
    if (!r.column) return 1;
    const { which, times, hit } = r.leapThrough(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE));
    return hit ? SINGED : which < 0 ? 1 : times * THREADS[which]!;
  };
  // The guide shows which of the earlier shots each arc would meet
  const clapPay = (p: Plan) => (r.echoes.length ? r.ball.claps![r.meets(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE)).length]! : 1);
  // The guide shows which balls each arc would throw off the seesaw. One more on a side is worth something to later throws
  const seesawPay = (p: Plan) => {
    const s = r.tips(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE)), heavy = (balls: readonly number[]) => Math.max(balls[0]! + balls[1]! + balls[2]!, balls[3]! + balls[4]! + balls[5]!);
    return s ? s.pay + A_LOAD * (heavy(s.balls) - heavy(r.piles)) : 1;
  };
  // The guide shows the place each arc would take in the race
  const racePay = (p: Plan) => r.racing(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE))?.times ?? 1;
  const moonPay = (p: Plan) => {
    const covered = r.moon ? cover(r.moon, p.crossed) : 0;
    return covered === 2 ? r.ball.eclipse!.leap[p.crossed]! : covered ? r.ball.eclipse!.edge : 1;
  };
  // The guide shows the star each arc would fly through
  const stars = new Map(r.ball.stars ? all.map((p) => [p, r.ball.stars![r.foresee(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE)).star?.strings.length ?? 0]!]) : []);
  const bolts = r.storm ? forecast(r, all) : null;
  // The guide shows where each arc would knock the ring
  const rolls = new Map(r.hole ? all.map((p) => [p, r.knock(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE))]) : []);
  // One guess for each number of strings, so arcs that look alike are judged alike
  const slips = r.ball.brim ? Array.from({ length: 8 }, () => rng.next()) : [];
  // The bowl shows how many drops each arc would add
  const drops = new Map(r.ball.brim ? all.map((p) => [p, r.foresee(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE)).crossed]) : []);
  let best: Plan | null = null;
  let top = -Infinity;
  // The longer a ball hangs in the wind, the more a wrong guess about it costs
  const slip = MISREAD * 0.65 * Math.abs(r.ball.breeze ?? 0);
  for (const p of all) {
    const chance = p.chance ?? (r.gong ? steady(r, p) : r.ball.straight ? straightChance(p) : Math.min(1, Math.max(0.05, p.room / (0.4 + slip * p.time * p.time))) * (p.bounces ? BOUNCED_CHANCE / p.time : 1) * (p.near === undefined ? 1 : Math.min(1, (p.near + 0.05) / SWERVE)));
    const worth = style === 'safe' ? chance : style === 'greedy' ? pays(p) + chance : chance * (pays(p) * rng.range(0.95, 1.05) + leaves(r, p) + (r.hole ? position(r, rolls.get(p)!) : 0) + (bolts ? (WAITS * bolts.get(p)!.gain) / RINGS[r.board.ring].bonus : 0)) - (r.ball.straight && r.mode === 'balls' ? (1 - chance) * BALL_WORTH * r.ball.makePoints : 0) - (r.ball.skims || r.ball.flyby || bolts || r.gong ? (1 - chance) * atStake(r) : 0);
    if (worth > top) {
      top = worth;
      best = p;
    }
  }
  return best && { plan: best, worth: top };
}

/** Follows one ball of a volley down to the ring, as x and y for every step. */
function trace(r: Round, p: Plan, index: number): number[] {
  const s = { x: r.board.ox, y: r.board.oy, vx: p.vx, vy: p.vy }, ball = r.weigh(index), path: number[] = [];
  for (let i = 0; i < 500 && (s.vy >= 0 || s.y >= r.board.ty); i++) {
    fly(s, ball, r.board, STEP);
    path.push(s.x, s.y);
  }
  return path;
}
/** The chance that two balls of a volley pass without touching. The second leaves this many steps later. A guess about people. */
function passes(a: readonly number[], b: readonly number[], later: number, reach: number): number {
  let closest = 9, apart = false;
  for (let i = later * 2, j = 0; i < a.length && j < b.length; i += 2, j += 2) {
    const dx = a[i]! - b[j]!, dy = a[i + 1]! - b[j + 1]!, gap = Math.sqrt(dx * dx + dy * dy) - reach;
    if (gap > 0.05) apart = true;
    if (apart && gap < closest) closest = gap;
  }
  return Math.max(0.12, Math.min(1, (closest + 0.1) / 0.9));
}
const volleys = new WeakMap<Round, { board: number; plans: readonly (Plan | null)[] }>();
/** What keeping a ball is worth in 5 balls, next to the points in one volley. */
const A_BALL = 15;
/** Plans every ball of a volley together, so that they miss each other. */
function planVolley(r: Round, style: Style, rng: Rng, tries: number): readonly (Plan | null)[] {
  const sets = r.ball.volley!.map((_, i) => {
    const all = options(Object.create(r, { ball: { value: r.weigh(i) } }) as Round, Math.min(tries, 9));
    const value = (p: Plan) => Math.min(1, Math.max(0.05, p.room / 0.4)) * (style === 'safe' ? 1 : (r.ball.makePoints + r.ball.stringPoints * p.crossed) * (p.threads ? KNOT_BONUS : 1) * p.bonus);
    const banked = all.filter((p) => p.banked).sort((a, b) => value(b) - value(a)).slice(0, 3);
    return [...all.filter((p) => !p.banked), ...banked].map((plan) => ({ plan, path: trace(r, plan, i), chance: Math.min(1, Math.max(0.05, plan.room / 0.4)), pays: (value(plan) / Math.min(1, Math.max(0.05, plan.room / 0.4))) * rng.range(0.95, 1.05) }));
  });
  if (sets.some((s) => !s.length) || style === 'casual') return sets.map((s) => (s.length ? s[Math.floor(rng.next() * s.length)]!.plan : null));
  const [first, second, third] = sets as [(typeof sets)[0], (typeof sets)[0], (typeof sets)[0]];
  const table = (a: typeof first, b: typeof first, later: number) => a.map((p) => b.map((q) => passes(p.path, q.path, later, r.ball.radius * 2)));
  const ab = table(first, second, RIPPLE), bc = table(second, third, RIPPLE), ac = table(first, third, RIPPLE * 2);
  let best: readonly Plan[] = [], top = -Infinity;
  first.forEach((a, i) => second.forEach((b, j) => third.forEach((c, k) => {
    const x = ab[i]![j]!, y = bc[j]![k]!, z = ac[i]![k]!;
    const landing = [{ at: a.path.length, chance: a.chance * x * z, pays: a.pays }, { at: b.path.length + RIPPLE * 2, chance: b.chance * x * y, pays: b.pays }, { at: c.path.length + RIPPLE * 4, chance: c.chance * y * z, pays: c.pays }].sort((m, n) => m.at - n.at);
    const times = (streak: number) => 1 + r.ball.streakStep * Math.min(6, streak);
    let streak = r.streak, all = 1, worth = 0;
    for (const { chance, pays } of landing) {
      worth += chance * pays * times(streak);
      streak = (streak + 1) * chance;
      all *= chance;
    }
    worth += all * ALL_IN;
    // In 5 balls, enough of them going in keeps the ball
    if (r.mode === 'balls') {
      let chances = [1];
      for (const { chance } of landing) chances = [...chances, 0].map((c, n) => c * (1 - chance) + (chances[n - 1] ?? 0) * chance);
      worth += chances.slice(r.need).reduce((sum, c) => sum + c, 0) * A_BALL;
    }
    if (worth > top) {
      top = worth;
      best = [a.plan, b.plan, c.plan];
    }
  })));
  return best;
}

/** How far off people judge the wind, as a share of it. A guess about people. */
const MISREAD = 0.25;
/** How far off a rock seems to be from the arc a person imagines, in court units. A guess until real players have tried it. */
const MISJUDGE = 0.2;

/** Picks a throw the way a player of this style would. Used by the title screen and the balance checks. With a pair of rings, it taps to the better one. */
export function choose(r: Round, style: Style, rng: Rng, tries = 18): Plan | null {
  if (r.ball.volley && r.phase === 'aim') {
    if (!r.volley.length || volleys.get(r)?.board !== r.boardIndex) volleys.set(r, { board: r.boardIndex, plans: planVolley(r, style, rng, tries) });
    return volleys.get(r)!.plans[r.volley.length] ?? null;
  }
  // Every arc would spill the bowl, so pour it out first
  if (style === 'read' && r.ball.brim && r.level && r.phase === 'aim') {
    const all = options(r, tries);
    if (all.length && all.every((p) => r.foresee(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE)).crossed > r.ball.brim! - r.level)) r.raise();
  }
  if (r.ball.breeze) {
    // Aims for the wind it thinks it sees
    const seen = r.ball.breeze * (1 + MISREAD * wobble(rng));
    return pick(Object.create(r, { ball: { value: { ...r.ball, breeze: seen } } }) as Round, style, rng, tries)?.plan ?? null;
  }
  if (r.rocks.length) {
    // Looks for the gap between the rocks as it judges them, not as they are
    const seen = r.rocks.map((k) => ({ ...k, x: k.x + MISJUDGE * wobble(rng), y: k.y + MISJUDGE * wobble(rng) }));
    return pick(Object.create(r, { rocks: { value: seen } }) as Round, style, rng, tries)?.plan ?? null;
  }
  const here = pick(r, style, rng, tries);
  if (!r.other || r.phase !== 'aim') return here?.plan ?? null;
  const there = pick(Object.create(r, { board: { value: r.other } }) as Round, style, rng, tries);
  // A tight fit is worth less than it looks, above all when a miss costs a ball
  const worth = (a: typeof here, b: Board) => {
    if (!a) return -1;
    const fit = Math.min(1, Math.max(0.05, a.plan.room / 0.7));
    return a.worth * (style === 'safe' ? 1 : RINGS[b.ring].bonus * (b.brave ? BRAVE_BONUS[r.mode] : 1)) * (r.mode === 'balls' ? fit * fit * fit : fit);
  };
  if (worth(there, r.other) <= worth(here, r.board)) return here?.plan ?? null;
  r.raise();
  return there!.plan;
}

/** How far off people judge where a ball will come down, in court units. A guess about people. */
const SEES = 0.25;
/** Nobody can tell where a ball is going the moment it leaves. Steps before the first tap that could be meant. */
const FIRST_LOOK = 50;
/** The best moment to slam the ball that is in the air: the middle of the longest stretch that goes in clean, and how long that is, both in steps. */
export function slamMoment(r: Round): { at: number; long: number } | null {
  const meets = (slamAt: number) => landing(r.body, r.ball, r.board, r.flightTicks, slamAt);
  const last = meets(-1)?.step ?? 2.5 * HZ;
  let best: { at: number; long: number } | null = null;
  for (let i = Math.max(r.flightTicks, FIRST_LOOK), from = -1; i <= last + 1; i++) {
    const good = i <= last && (meets(i)?.room ?? -1) > 0.02;
    if (good && from < 0) from = i;
    if (good || from < 0) continue;
    if (!best || i - from > best.long) best = { at: (from + i - 1) >> 1, long: i - from };
    from = -1;
  }
  return best;
}
/** Watches a throw that has just left and says on which step to slam it, or -1 to leave it alone. The slip is how far off the tap is, in seconds. */
export function wouldSlam(r: Round, rng: Rng, slip: number): number {
  const about = () => rng.next() + rng.next() + rng.next() - 1.5;
  const alone = landing(r.body, r.ball, r.board, r.flightTicks), seems = Math.abs((alone?.off ?? 9) + about() * 2 * SEES);
  if (seems < RING_RADIUS * RINGS[r.board.ring].size - r.ball.radius) return -1;
  const best = slamMoment(r);
  return best ? Math.max(r.flightTicks, Math.round(best.at + about() * 2 * slip * HZ)) : -1;
}

/** Reads the flight at one moment, blurrier the further out the ball is, and says whether to call a swish. A guess about people. */
export function wouldCall(r: Round, rng: Rng): boolean {
  const { ball, board: b } = r;
  const left = (r.body.x - b.tx) / (b.ox - b.tx);
  const s = { ...r.body };
  const reach = RING_RADIUS * RINGS[b.ring].size + 0.07;
  let closest = 9;
  for (let i = 0; i < 400 && (s.vy > 0 || (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny > 0); i++) {
    fly(s, ball, b, STEP);
    for (let e = -1; e <= 1; e += 2) {
      const dx = s.x - b.tx - b.ny * e * reach, dy = s.y - b.ty + b.nx * e * reach;
      closest = Math.min(closest, Math.sqrt(dx * dx + dy * dy) - ball.radius - RIM_THICKNESS);
    }
  }
  const across = Math.abs((s.x - b.tx) * b.ny - (s.y - b.ty) * b.nx);
  return (across < reach ? closest : -0.5) + (rng.next() + rng.next() + rng.next() - 1.5) * 1.2 * left > 0;
}

/** How many moments of a swing a player weighs before throwing at a gong that rocks. A guess about people. */
const GLANCES = 6;
/** The moment of the next swing that looks best for a throw, in steps from now, and the throw. Null if nothing rocks here. */
export function gongMoment(r: Round, style: Style, rng: Rng, tries = 18): { at: number; plan: Plan } | null {
  const g = r.gong;
  if (!g?.rock) return null;
  let best: { at: number; plan: Plan } | null = null, most = -Infinity;
  for (let k = 0; k < GLANCES; k++) {
    const at = Math.round((BEATS[g.metal]! * k) / GLANCES);
    const seen = pick(Object.create(r, { board: { value: { ...r.board, panel: later(g, at) } } }) as Round, style, rng, tries);
    if (!seen || seen.worth <= most) continue;
    most = seen.worth;
    best = { at, plan: seen.plan };
  }
  return best;
}

/** How far off the right moment a throw between electrons may be, in steps, and what a second of waiting costs on the clock, in plain shots. Guesses about people. */
const LATE = [-12, -6, 0, 6, 12] as const, WAITING = 0.7;
/** The moment that looks best for a throw between the electrons, in steps from now, and the throw. Null for any other ball. */
export function atomMoment(r: Round, rng: Rng, tries = 9): { at: number; plan: Plan } | null {
  const { atom, ball, board: b } = r, how = ball.orbits;
  if (!atom || !how) return null;
  const cycle = Math.round(how.join * HZ) * how.pay.length, out = how.reach + how.size + ball.radius, touch = how.size + ball.radius;
  // Without a clock a miss costs what a ball has brought in so far on average, which is a lot for a steady hand
  const risk = atStake(r) + (r.mode === 'balls' ? r.score / (FIVE_BALLS + 1 - r.ballsLeft) / (2 * (RUN_PAY[r.ballId] ?? 1) * r.multiplier) : 0);
  let best: { at: number; plan: Plan } | null = null, most = -Infinity;
  for (const plan of options(r, tries)) {
    // The way past the electrons is the same whenever it is thrown
    const way: number[] = [], s = { x: b.ox, y: b.oy, vx: plan.vx, vy: plan.vy };
    let enters = 0;
    for (let i = 1; i < 500 && (s.vy > 0 || s.y > b.ty); i++) {
      fly(s, ball, b, STEP);
      const dx = s.x - b.tx, dy = s.y - b.ty, d2 = dx * dx + dy * dy;
      if (isThrough(how, ball.radius, dx, dy)) break;
      if (d2 < out * out) way.push(i, dx, dy);
      if (!enters && d2 <= how.reach * how.reach) enters = i;
    }
    const clear = (age: number): boolean => {
      for (let i = 0; i < way.length; i += 3) for (let k = 0, n = countAt(how, age + way[i]!); k < n; k++) {
        const e = electronAt(atom, how, age + way[i]!, k), dx = way[i + 1]! - e.x, dy = way[i + 2]! - e.y;
        if (dx * dx + dy * dy < touch * touch) return false;
      }
      return true;
    };
    const open = Array.from({ length: cycle / 6 + 4 }, (_, i) => clear(r.age + Math.max(0, i - 2) * 6)), fits = Math.min(1, Math.max(0.05, plan.room / 0.4));
    for (let at = 0; at < cycle; at += 6) {
      const chance = (fits * LATE.filter((late) => open[(at + late) / 6 + 2]).length) / LATE.length, pays = ball.makePoints * plan.bonus * how.pay[countAt(how, r.age + at + enters) - 1]!;
      const worth = chance * pays * rng.range(0.85, 1.15) - (1 - chance) * risk - (r.mode === 'time' ? (at / HZ) * WAITING * ball.makePoints : 0);
      if (worth <= most) continue;
      most = worth;
      best = { at, plan };
    }
  }
  return best;
}

/** How swollen a player would let a puffer get, from 0 to 1: huge through a wide ring, small where it is tight. A guess about people. */
const SWELL_FOR: Record<RingId, number> = { wide: 1, soft: 0.5, normal: 0.5, lip: 0.5, spin: 0.5, hard: 0.3, tight: 0.1 };
export const wantedSwelling = (r: Round): number => SWELL_FOR[r.board.ring];

/** Aim this far past the middle, at the far edge, to be sure of hitting the rim. */
const AT_THE_RIM = 0.9;
/** Is it time to break the pig open? Weighs the next swish against losing most of what is saved. A guess about people. */
function wantsHammer(r: Round, p: Plan, error: number): boolean {
  if (!r.pot || p.banked) return false;
  if (r.secondsLeft < 4) return true;
  const room = Math.max(0.04, p.room), chance = Math.min(0.97, room / (room + error * 0.35));
  const pay = r.mode === 'balls' ? (RUN_PAY[r.ballId] ?? 1) : 1;
  const next = 2.1 * (r.ball.makePoints + r.ball.stringPoints * p.crossed) * p.bonus * (p.threads ? KNOT_BONUS : 1) * r.multiplier * pay;
  return chance * next * 0.4 < (1 - chance) * 0.8 * r.pot;
}

const wobble = (rng: Rng): number => (rng.next() + rng.next() + rng.next() - 1.5) * 2;

export function throwPlan(r: Round, p: Plan | null, error: number, rng: Rng): void {
  const e = error * r.ball.pull;
  const hammer = !!p && wantsHammer(r, p, error);
  if (r.hammer !== hammer) r.raise();
  const vx = (p?.vx ?? -6) - (r.hammer && p ? AT_THE_RIM / p.time : 0) + wobble(rng) * e;
  const vy = (p?.vy ?? 9) + wobble(rng) * e;
  r.launch(Math.round(vx * AIM_SCALE), Math.round(vy * AIM_SCALE));
}
