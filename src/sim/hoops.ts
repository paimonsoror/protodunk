import type { Board } from './board.ts';
import { isFair, turn } from './board.ts';
import { GRAVITY, HZ, MAX_SPEED, RIM_THICKNESS, RING_RADIUS } from './constants.ts';
import type { Body } from './flight.ts';
import { RINGS } from './rings.ts';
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

/** Pulls this far apart are tried, up to arcs that peak here and pulls a little past full speed. */
const PULL_STEP = 0.25, HIGHEST_ARC = 7.7, LONGEST_PULL = 18;
/** Fewer ways than this, and a throw through the hoop hardly ever goes in. In 900 skies the odds were 0 to 0.3 for a hand that is steady on two throws of three. */
export const FEW_WAYS = 3;
/** A throw that flies cleanly through a hoop, and which one that is, counted from the lowest. */
export interface Leap { readonly vx: number; readonly vy: number; readonly place: number }
/** Every pull that leads cleanly through a hoop, wherever it goes after that. */
export function leaps(b: Board, c: Column, radius: number): Leap[] {
  const room = radius + HOOP_EDGE, found: Leap[] = [];
  const rows = Math.sqrt(2 * GRAVITY * (HIGHEST_ARC - b.oy)) / PULL_STEP, lowest = c.edges[0]!, highest = c.edges[c.edges.length - 1]!;
  for (let j = 0; j <= rows; j++)
    for (let i = 8; i <= LONGEST_PULL / PULL_STEP; i++) {
      let vx = -i * PULL_STEP, vy = j * PULL_STEP;
      const speed = Math.sqrt(vx * vx + vy * vy);
      if (speed > LONGEST_PULL) break;
      if (speed > MAX_SPEED) [vx, vy] = [(vx * MAX_SPEED) / speed, (vy * MAX_SPEED) / speed];
      // Past the hoops first, because most pulls miss them or touch an edge
      const t = (c.x - b.ox) / vx, y = b.oy + vy * t - (GRAVITY * t * t) / 2, slope = (vy - GRAVITY * t) / vx;
      if (y < lowest || y > highest || c.edges.some((e) => (y - e) * (y - e) < room * room * (1 + slope * slope))) continue;
      found.push({ vx, vy, place: c.edges.findIndex((e) => e > y) - 1 });
    }
  return found;
}
/**
 * For each hoop, lowest first, how many of these throws go on into the ring without touching it, if the player let go now.
 * Only for show: the hoops burn as high as this is large. It leaves the round alone.
 */
export function waysOn(b: Board, c: Column, radius: number, all: readonly Leap[] = leaps(b, c, radius)): number[] {
  const ring = RINGS[b.ring], wide = RING_RADIUS * ring.size, wall = ring.wall ?? 0, ways = c.which.map(() => 0);
  // A turning ring is met the way it will face when the ball gets there
  const faces: Board[] = [b];
  for (let i = 0; b.spin && i < 30; i++) faces.push({ ...b, ...turn(faces[i]!, HZ / 15) });
  for (const { vx, vy, place } of all) {
    const into = meets(b, faces, vx, vy);
    if (!into) continue;
    const { off, steep } = into, gap = (wide + 0.07 - off) * steep - (wall / 2) * Math.sqrt(Math.max(0, 1 - steep * steep));
    if (gap >= radius + RIM_THICKNESS) ways[place]!++;
  }
  return ways;
}
/** Where a throw meets the line through the ring: how far from the middle, and how squarely it goes in. Null if it comes from behind. */
function meets(b: Board, faces: readonly Board[], vx: number, vy: number): { off: number; steep: number } | null {
  const dx = b.ox - b.tx, dy = b.oy - b.ty;
  let time = -dx / vx, { nx, ny } = b;
  for (let n = 0; n < (b.spin ? 4 : 1); n++) {
    if (b.spin) ({ nx, ny } = faces[Math.min(faces.length - 1, Math.round(time * 15))]!);
    const p = (-GRAVITY / 2) * ny, q = vx * nx + vy * ny, r = dx * nx + dy * ny, root = q * q - 4 * p * r;
    if (root < 0) return null;
    const both = Math.abs(p) < 1e-6 ? [-r / q] : [(-q - Math.sqrt(root)) / (2 * p), (-q + Math.sqrt(root)) / (2 * p)];
    let best = Infinity;
    for (const t of both) {
      const x = dx + vx * t, y = dy + vy * t - (GRAVITY * t * t) / 2, d = x * x + y * y;
      if (t > 0 && d < best) [best, time] = [d, t];
    }
    if (best === Infinity) return null;
  }
  const fall = vy - GRAVITY * time, x = dx + vx * time, y = dy + vy * time - (GRAVITY * time * time) / 2, steep = -(vx * nx + fall * ny) / Math.sqrt(vx * vx + fall * fall);
  // A turning ring counts from both sides
  return steep > 0 || b.spin ? { off: Math.abs(x * ny - y * nx), steep: Math.abs(steep) } : null;
}
