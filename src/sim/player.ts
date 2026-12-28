import { AIM_SCALE, BANK_BONUS, BEAM_SPEED, BRAVE_BONUS, EDGES, FAST_BONUS, FAST_THROW, GRAVITY, HIGH_ARC, HIGH_BONUS, HZ, KNOT_BONUS, KNOT_REACH, RIM_THICKNESS, RING_RADIUS, STEP } from './constants.ts';
import { turn, type Board } from './board.ts';
import { arrive, arriveStraight, fly, MOST_BOUNCES, type Arrival } from './flight.ts';
import { RINGS, type RingId } from './rings.ts';
import { crosses } from './strings.ts';
import type { Rng } from './rng.ts';
import { BOUNCE_PAY, type Round } from './round.ts';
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
  /** Seconds in the air. Long bounced throws magnify any slip of the hand. */
  time: number;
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
  const bonus = (a.top > HIGH_ARC + 0.1 ? HIGH_BONUS : 1) * (Math.abs(vx) > FAST_THROW + 0.2 ? FAST_BONUS : 1) * (a.banked ? BANK_BONUS : 1) * (bounces ? (ball.dribble?.[bounces - 1] ?? 1) : 1);
  return { vx, vy, bonus, banked: a.banked, top: a.top, bounces, time: a.time, crossed: 0, threads: false, room: RING_RADIUS * ring.size * steep - ball.radius };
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
function solve(r: Round, vy: number): Plan | null {
  const { ball, board: b } = r;
  const g = GRAVITY * ball.gravity;
  let vx = ((b.tx - b.ox) * g) / (vy + Math.sqrt(Math.max(vy * vy - 2 * g * (b.ty - b.oy), 0.01)));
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

export function options(r: Round, tries = 18): Plan[] {
  const { ball, board: b } = r;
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

function pick(r: Round, style: Style, rng: Rng, tries: number): { plan: Plan; worth: number } | null {
  const all = options(r, tries);
  if (!all.length) return null;
  if (style === 'casual') return { plan: all[Math.floor(rng.next() * all.length)]!, worth: 0 };
  const pays = (p: Plan) => (r.ball.makePoints + r.ball.stringPoints * p.crossed) * climb(r, p) * (p.threads ? KNOT_BONUS : 1) * p.bonus;
  let best: Plan | null = null;
  let top = -Infinity;
  for (const p of all) {
    const chance = r.ball.straight ? straightChance(p) : Math.min(1, Math.max(0.05, p.room / 0.4)) * (p.bounces ? BOUNCED_CHANCE / p.time : 1);
    const worth = style === 'safe' ? chance : style === 'greedy' ? pays(p) + chance : chance * pays(p) * rng.range(0.95, 1.05) - (r.ball.straight && r.mode === 'balls' ? (1 - chance) * BALL_WORTH * r.ball.makePoints : 0);
    if (worth > top) {
      top = worth;
      best = p;
    }
  }
  return best && { plan: best, worth: top };
}

/** Picks a throw the way a player of this style would. Used by the title screen and the balance checks. With a pair of rings, it taps to the better one. */
export function choose(r: Round, style: Style, rng: Rng, tries = 18): Plan | null {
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
