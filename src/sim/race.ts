import type { Board } from './board.ts';
import { GRAVITY, HZ, MAX_SPEED, RIM_THICKNESS, RING_RADIUS } from './constants.ts';
import { RINGS } from './rings.ts';
import { Rng, mixSeed } from './rng.ts';

/** A ball that leaves the hand with the player's and flies an arc of its own into the same ring. All fall alike, so the lower arc is always the faster one. */
export interface Racer {
  readonly vx: number;
  readonly vy: number;
  /** Steps from the hand to the ring. */
  readonly steps: number;
  /** How high it flies. */
  readonly top: number;
}
/** How a race ended for the player. Steps ahead of the next racer and behind the one before, or 0 when there is none. */
export interface Finish { readonly place: number; readonly times: number; readonly ahead: number; readonly behind: number }
export const RACERS = 5;
export const PLACES = ['1st', '2nd', '3rd', '4th', '5th', 'Last'] as const;
/** Is the fight for first place closer than a thirtieth of a second? */
export const photo = (f: Finish): boolean => (f.place === 1 && f.ahead <= 4) || (f.place === 2 && f.behind <= 4);
/** For a race the ring hangs nearly level. If it leaned towards the hand, the flattest throw would be the easiest as well. */
const MOST_LEAN = 0.3, LEAST_LEAN = -0.1;
/** Few racers fly higher than this. */
const HIGHEST = 7;
/** The flattest arc that wins may just graze the ring, but not a raised edge, which would throw it out. The fastest racer flies this much higher, and no two are closer than this. */
const GRAZE = 0.02, CLEAR = -0.02, OVER = 0.03, APART = 0.15;

/** The ring for a race. A turning one would make it a matter of waiting, so that becomes a wide one. */
export function track(b: Board): Board {
  const turning = b.spin !== 0, lean = turning ? 0 : Math.max(LEAST_LEAN, Math.min(MOST_LEAN, (b.nx / b.ny) * MOST_LEAN)), length = Math.sqrt(1 + lean * lean);
  return { ...b, nx: lean / length, ny: 1 / length, panel: null, spin: 0, ring: turning ? 'wide' : b.ring };
}
/** The throw that climbs to this height and comes down through the middle of the ring, or this far above the middle. */
function arcTo(b: Board, top: number, above: number): { vx: number; vy: number; time: number } {
  const tx = b.tx + b.nx * above, ty = b.ty + b.ny * above, vy = Math.sqrt(2 * GRAVITY * (top - b.oy)), time = (vy + Math.sqrt(2 * GRAVITY * (top - ty))) / GRAVITY;
  return { vx: (tx - b.ox) / time, vy, time };
}
/** How deep a ball on this arc cuts into the rim, the raised edge or the funnel. Below 0 it touches nothing. */
function cuts(b: Board, v: { vx: number; vy: number; time: number }, radius: number): number {
  const ring = RINGS[b.ring], reach = RING_RADIUS * ring.size + 0.07, height = ring.wall ?? ring.flare ?? 0, lean = ring.flare ? 0.38 : 0;
  let most = -9;
  for (let i = Math.max(1, Math.floor(v.time * HZ) - 45); i <= v.time * HZ + 12; i++) {
    const t = i / HZ, x = b.ox + v.vx * t - b.tx, y = b.oy + v.vy * t - (GRAVITY * t * t) / 2 - b.ty;
    for (let side = -1; side <= 1; side += 2) {
      const ex = b.ny * side, ey = -b.nx * side, wx = b.nx * height + ex * lean, wy = b.ny * height + ey * lean, ax = x - ex * reach, ay = y - ey * reach;
      const length2 = wx * wx + wy * wy, k = length2 ? Math.max(0, Math.min(1, (ax * wx + ay * wy) / length2)) : 0, dx = ax - wx * k, dy = ay - wy * k;
      most = Math.max(most, radius + RIM_THICKNESS - Math.sqrt(dx * dx + dy * dy));
    }
  }
  return most;
}
/** The step on which an arc comes down through the ring. */
function home(b: Board, v: { vx: number; vy: number }): number {
  for (let i = 1; i < 500; i++) {
    const t = i / HZ;
    if (v.vy < GRAVITY * t && (b.ox + v.vx * t - b.tx) * b.nx + (b.oy + v.vy * t - (GRAVITY * t * t) / 2 - b.ty) * b.ny <= 0) return i;
  }
  return 499;
}
/**
 * Five racers, the fastest first. Most of them fly low, where a little lower costs the most.
 * There is always an arc below the fastest that fits the ring, so every race can be won. The same seed gives everyone the same races.
 */
export function makeRacers(b: Board, seed: number, index: number, radius: number): Racer[] {
  const rng = new Rng(mixSeed(seed ^ 0x2f6e1b, index)), fastest = MAX_SPEED - 0.5, { wall } = RINGS[b.ring], above = (wall ?? 0) / 2;
  // Between raised edges they fly down the middle of the gap
  let low = Math.max(b.oy, b.ty + above) + 0.15;
  for (; low < 6.6; low += 0.05) {
    const v = arcTo(b, low, above);
    if (v.vx * v.vx + v.vy * v.vy < fastest * fastest && cuts(b, v, radius) < (wall ? CLEAR : GRAZE)) break;
  }
  low += OVER;
  const span = Math.max(0.3, HIGHEST - low), tops = Array.from({ length: RACERS }, () => {
    const u = rng.next();
    return low + span * u * u;
  }).sort((p, q) => p - q);
  for (let i = 1; i < RACERS; i++) tops[i] = Math.max(tops[i]!, tops[i - 1]! + APART);
  return tops.map((top) => {
    const v = arcTo(b, top, above);
    return { vx: v.vx, vy: v.vy, steps: home(b, v), top };
  });
}
/** What a ball that needs this many steps to the ring makes of the race. Level with a racer, it comes in behind it. */
export function finish(racers: readonly Racer[], steps: number, pays: readonly number[]): Finish {
  const first = racers.filter((r) => r.steps <= steps), next = racers[first.length];
  return { place: first.length + 1, times: pays[racers.length - first.length]!, ahead: next ? next.steps - steps : 0, behind: first.length ? steps - first[first.length - 1]!.steps : 0 };
}
/** Where a racer is this many steps after the start. Past the ring it falls on. */
export function racerAt(b: Board, r: Racer, steps: number): { x: number; y: number } {
  const t = steps / HZ;
  return { x: b.ox + r.vx * t, y: b.oy + r.vy * t - (GRAVITY * t * t) / 2 };
}
