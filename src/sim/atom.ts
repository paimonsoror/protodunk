import type { Board } from './board.ts';
import type { Body } from './flight.ts';
import { HZ } from './constants.ts';
import { Rng, mixSeed } from './rng.ts';

/** Electrons that circle the ring. One more joins every so often, they make room for it, and when the last one has had its turn all but one fly off. */
export interface Orbits {
  /** What a shot is multiplied by that slips between one electron, two, three and so on. */
  readonly pay: readonly number[];
  /** Seconds from one electron joining to the next. */
  readonly join: number;
  /** How far from the middle of the ring they fly, and how big they are. */
  readonly reach: number;
  readonly size: number;
  /** Turns a second in the calmest and in the wildest sky. */
  readonly slow: number;
  readonly fast: number;
  /** What is paid for knocking an electron loose and then missing the ring, as a share of a plain shot times what the electrons were worth. */
  readonly spark: number;
}
/** The electrons of one sky: where the first one starts, and turns per step. Below 0 they go round clockwise. */
export interface Atom { readonly from: number; readonly turn: number }
export interface Electron { readonly x: number; readonly y: number }

/** Points on a circle, each turned a little further than the last without a sine, because phones may round those differently. */
const POINTS = 1440;
/** The tangent of half the turn from one point to the next: pi / 1440. */
const HALF = 0.0021816650461013037;
const CIRCLE: Float64Array = (() => {
  const c = (1 - HALF * HALF) / (1 + HALF * HALF), s = (2 * HALF) / (1 + HALF * HALF), out = new Float64Array((POINTS + 1) * 2);
  let x = 1, y = 0;
  for (let i = 0; i <= POINTS; i++) {
    out[i * 2] = x;
    out[i * 2 + 1] = y;
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  return out;
})();
/** The point this many turns round a circle of size 1, from the right and up. */
export function around(turns: number): Electron {
  const u = (turns - Math.floor(turns)) * POINTS, i = Math.floor(u), f = u - i;
  return { x: CIRCLE[i * 2]! + (CIRCLE[i * 2 + 2]! - CIRCLE[i * 2]!) * f, y: CIRCLE[i * 2 + 1]! + (CIRCLE[i * 2 + 3]! - CIRCLE[i * 2 + 1]!) * f };
}
/** Seconds the others take to make room for a new one. */
export const SQUEEZE = 0.3;

/** The same seed gives everyone the same electrons. */
export function makeAtom(how: Orbits, seed: number, index: number): Atom {
  const rng = new Rng(mixSeed(seed ^ 0xa70, index)), wild = rng.next(), speed = how.slow + (how.fast - how.slow) * wild, sense = rng.next() < 0.5 ? -1 : 1;
  return { from: rng.next(), turn: (speed * sense) / HZ };
}
/** How many electrons there are, this many steps after the ring came up. */
export function countAt(how: Orbits, age: number): number {
  const stay = Math.round(how.join * HZ), beat = age % (stay * how.pay.length);
  return 1 + Math.floor(beat / stay);
}
/** Where electron k of them is, as seen from the middle of the ring. */
export function electronAt(a: Atom, how: Orbits, age: number, k: number): Electron {
  const stay = Math.round(how.join * HZ), beat = age % (stay * how.pay.length), n = 1 + Math.floor(beat / stay), into = Math.min(1, (beat - (n - 1) * stay) / (SQUEEZE * HZ));
  const to = k / n, was = k < n - 1 ? k / (n - 1) : to, c = around(a.from + a.turn * age + was + (to - was) * into);
  return { x: how.reach * c.x, y: how.reach * c.y };
}
/** An electron throws the ball away from the ring and along its own way round, this fast in both directions. */
const FLING = 5;

/** So close to the ring that no electron can reach the ball any more. */
export const isThrough = (how: Orbits, radius: number, dx: number, dy: number): boolean => {
  const inside = how.reach - how.size - radius;
  return dx * dx + dy * dy < inside * inside;
};
/** One electron where it passes closest to an aimed ball, and the gap between the two. Below 0 they touch. */
export interface Pass extends Electron { readonly which: number; readonly gap: number }
/** How an aimed throw would get past the electrons. */
export interface Slip {
  /** Where the ball is as it comes in between them, or as one of them hits it, and the steps that takes. */
  readonly x: number;
  readonly y: number;
  readonly steps: number;
  /** How many electrons there are by then. */
  readonly count: number;
  /** The electron that hits it, or -1. */
  readonly hit: number;
  readonly passes: readonly Pass[];
}
/** Flings away a ball that touches an electron. Returns which one it was, or -1. */
export function zap(s: Body, radius: number, a: Atom, how: Orbits, age: number, b: Board): number {
  const dx = s.x - b.tx, dy = s.y - b.ty, far = how.reach + how.size + radius, close = how.reach - how.size - radius, d2 = dx * dx + dy * dy;
  if (d2 > far * far || d2 < close * close) return -1;
  for (let k = 0, n = countAt(how, age); k < n; k++) {
    const e = electronAt(a, how, age, k), x = dx - e.x, y = dy - e.y, gap = radius + how.size, q = x * x + y * y;
    if (q >= gap * gap) continue;
    const d = Math.sqrt(q) || 1e-6, nx = x / d, ny = y / d, side = a.turn < 0 ? -1 : 1;
    s.x = b.tx + e.x + nx * gap;
    s.y = b.ty + e.y + ny * gap;
    s.vx = (FLING * (e.x - side * e.y)) / how.reach;
    s.vy = (FLING * (e.y + side * e.x)) / how.reach;
    return k;
  }
  return -1;
}
