import type { Board } from './board.ts';
import { isFair } from './board.ts';
import { GRAVITY } from './constants.ts';
import type { Body } from './flight.ts';
import { Rng, mixSeed } from './rng.ts';

/** Burning hoops, one above the other, half way to the ring. The smaller the hoop a ball flies through, the more the shot pays. */
export interface Hoops {
  /** Half the opening of each hoop, widest first, and what a shot through it is multiplied by. */
  readonly sizes: readonly number[];
  readonly pay: readonly number[];
}
/** The column of hoops in this sky. Neighbours share an edge. */
export interface Column {
  readonly x: number;
  /** The heights of the edges, lowest first. */
  readonly edges: readonly number[];
  /** Which hoop hangs above each edge: 0 is the widest. */
  readonly which: readonly number[];
}
/** Half as thick as the edge of a hoop. */
export const HOOP_EDGE = 0.06;
/** How much of its speed into the edge a ball gets back. */
const CLANK = 0.4;
/** A throw this short leaves no room half way, so the player stands further back. */
const LEAST_ROOM = 5.4;

/** The same board with enough sky between the hand and the ring, and no panel in it. */
export function roomy(b: Board): Board {
  if (b.ox - b.tx < LEAST_ROOM)
    for (let ox = b.tx + LEAST_ROOM; ox < 14.9; ox += 0.3) {
      const far = { ...b, ox, panel: null };
      if (isFair(far)) return far;
    }
  // A high ring that leans away can only be reached from close by, so this one hangs upright, and lower if it must
  if (b.ox - b.tx < LEAST_ROOM)
    for (let ty = b.ty; ty > 3; ty -= 0.3) {
      const near = { ...b, ox: b.tx + LEAST_ROOM, ty, nx: 0, ny: 1, panel: null };
      if (isFair(near)) return near;
    }
  return { ...b, panel: null };
}
/** A place on the way of an arc that would go in. */
export function onTheWay(b: Board, rng: Rng, from: number, to: number, jitter: number): { x: number; y: number } {
  const apex = rng.range(Math.max(b.oy, b.ty) + 0.7, 6.6), vy = Math.sqrt(2 * GRAVITY * (apex - b.oy)), time = (vy + Math.sqrt(2 * GRAVITY * (apex - b.ty))) / GRAVITY, t = time * rng.range(from, to);
  return { x: b.ox + ((b.tx - b.ox) / time) * t, y: b.oy + vy * t - (GRAVITY * t * t) / 2 + rng.range(-jitter, jitter) };
}
/** The hoops stay in this part of the sky, so none leaves the screen. */
const LOWEST = 0.7, HIGHEST = 7.4;
/** And this far from the middle of the ring, so the flames never lick at it. */
const CLEAR = 1.6;
/** How high the arc with this peak, thrown at the middle of the ring, is when it passes x. */
function heightAt(b: Board, apex: number, x: number): number {
  const vy = Math.sqrt(2 * GRAVITY * (apex - b.oy)), time = (vy + Math.sqrt(2 * GRAVITY * (apex - b.ty))) / GRAVITY, t = (time * (b.ox - x)) / (b.ox - b.tx);
  return b.oy + vy * t - (GRAVITY * t * t) / 2;
}
/**
 * Hangs the widest hoop on an arc that would go in, and the others above and below it in an order of chance.
 * It tries for a place where an arc of a usual height leads through every hoop. The same seed gives everyone the same hoops.
 */
export function makeColumn(b: Board, how: Hoops, seed: number, index: number): Column {
  const rng = new Rng(mixSeed(seed ^ 0x51c3, index)), n = how.sizes.length, from = Math.max(b.oy, b.ty) + 0.4;
  let best: Column | null = null, most = -1;
  for (let k = 0; k < 40 && most < n; k++) {
    const { x, y } = onTheWay(b, rng, 0.42, 0.55, 0.25), which = how.sizes.map((_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1)), was = which[i]!;
      which[i] = which[j]!;
      which[j] = was;
    }
    let low = y - how.sizes[0]!;
    for (let i = which.indexOf(0) - 1; i >= 0; i--) low -= 2 * how.sizes[which[i]!]!;
    const edges = [low];
    for (const i of which) edges.push(edges[edges.length - 1]! + 2 * how.sizes[i]!);
    const lo = heightAt(b, from, x), hi = heightAt(b, 6.9, x);
    let open = low < LOWEST || edges[n]! > HIGHEST || x - b.tx < CLEAR ? 0 : 0.5;
    for (let i = 0; i < n; i++) {
      const middle = (edges[i]! + edges[i + 1]!) / 2;
      if (middle > lo && middle < hi) open += open < 0.5 ? 0.1 : 1;
    }
    if (open <= most) continue;
    most = open;
    best = { x, edges, which };
  }
  return best!;
}
/** Turns the ball away from an edge it touches. Gives how hard it hit, or -1 if it touched nothing. */
export function clank(s: Body, radius: number, c: Column): number {
  const reach = radius + HOOP_EDGE, dx = s.x - c.x;
  if (dx > reach || dx < -reach) return -1;
  let hard = -1;
  for (const edge of c.edges) {
    const ex = s.x - c.x, ey = s.y - edge, d2 = ex * ex + ey * ey;
    if (d2 >= reach * reach) continue;
    const d = Math.sqrt(d2) || 1e-6, nx = ex / d, ny = ey / d, v = s.vx * nx + s.vy * ny;
    s.x = c.x + nx * reach;
    s.y = edge + ny * reach;
    hard = Math.max(hard, v < 0 ? -v : 0);
    if (v >= 0) continue;
    s.vx -= (1 + CLANK) * v * nx;
    s.vy -= (1 + CLANK) * v * ny;
  }
  return hard;
}
/** The hoop a ball at this height flies through, or -1 above and below them all. */
export function hoopAt(c: Column, y: number): number {
  for (let i = 0; i < c.which.length; i++) if (y > c.edges[i]! && y < c.edges[i + 1]!) return c.which[i]!;
  return -1;
}
