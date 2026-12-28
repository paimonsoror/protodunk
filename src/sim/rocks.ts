import { COURT_H, GRAVITY, MAX_SPEED, RIM_THICKNESS, RING_RADIUS, STEP } from './constants.ts';
import type { Ball } from './balls.ts';
import type { Board } from './board.ts';
import { arrive, fly } from './flight.ts';
import { RINGS } from './rings.ts';
import { mixSeed, Rng } from './rng.ts';

export interface Rock { readonly x: number; readonly y: number; readonly r: number }
/** An arc into the middle of the ring: how it is thrown, and where it goes. */
export interface Way { readonly vx: number; readonly vy: number; readonly top: number; readonly path: readonly number[]; /** Goes in without brushing the edge of the ring. */ readonly clean: boolean }
export interface Field { readonly rocks: readonly Rock[]; readonly way: Way | null }

const TRIED = 26;
export const MOST_ROCKS = 11;

/** Where a throw goes on its way down to the height of the ring, as x and y. */
export function trail(ball: Ball, b: Board, vx: number, vy: number): number[] {
  const s = { x: b.ox, y: b.oy, vx, vy }, path: number[] = [];
  while (s.vy >= 0 || s.y >= b.ty) {
    path.push(s.x, s.y);
    for (let j = 0; j < 4; j++) fly(s, ball, b, STEP);
  }
  return path;
}
/** The same edges and walls the ball bounces off in the round. A spinning ring is a matter of timing instead. */
function clearsEdges(ball: Ball, b: Board, path: readonly number[]): boolean {
  const ring = RINGS[b.ring], height = ring.wall ?? 0, reach = RING_RADIUS * ring.size + 0.07;
  if (b.spin) return true;
  for (let side = -1; side <= 1; side += 2) {
    const ex = b.ny * side, ey = -b.nx * side;
    // Three points up the wall are close enough together to stand for all of it
    for (let up = 0; up <= (height ? 1 : 0); up += 0.5) {
      const x = b.tx + ex * reach + b.nx * height * up, y = b.ty + ey * reach + b.ny * height * up;
      if (gapTo({ x, y, r: RIM_THICKNESS }, path) < ball.radius + 0.06) return false;
    }
  }
  return true;
}
/** Every direct arc into the ring, from the lowest to the highest. */
export function waysIn(ball: Ball, b: Board): Way[] {
  const g = GRAVITY * ball.gravity, wall = RINGS[b.ring].wall ?? 0, found: Way[] = [];
  const low = Math.sqrt(2 * g * (Math.max(b.oy, b.ty) + 0.45 + wall - b.oy)), high = Math.sqrt(2 * g * (COURT_H - 0.3 - b.oy));
  for (let i = 0; i < TRIED; i++) {
    const vy = low + ((high - low) * i) / (TRIED - 1);
    let vx = ((b.tx - b.ox) * g) / (vy + Math.sqrt(Math.max(vy * vy - 2 * g * (b.ty - b.oy), 0.01)));
    for (let k = 0; k < 8; k++) {
      const a = arrive(ball, b, vx, vy);
      if (!a || a.banked) break;
      const miss = a.x - b.tx;
      if (Math.abs(miss) >= 0.012) {
        vx -= miss / a.time;
        continue;
      }
      const steep = b.spin ? 1 : -(a.vx * b.nx + a.vy * b.ny) / Math.sqrt(a.vx * a.vx + a.vy * a.vy);
      if (steep * RING_RADIUS * RINGS[b.ring].size - ball.radius < (wall ? 0.33 : 0.12) || vx * vx + vy * vy > MAX_SPEED * MAX_SPEED) break;
      const path = trail(ball, b, vx, vy);
      found.push({ vx, vy, top: a.top, path, clean: clearsEdges(ball, b, path) });
      break;
    }
  }
  return found;
}
/** The gap between a rock's edge and the middle of the ball at its closest. */
export function gapTo(rock: Rock, path: readonly number[]): number {
  let best = 1e9;
  for (let i = 0; i < path.length; i += 2) {
    const dx = path[i]! - rock.x, dy = path[i + 1]! - rock.y, d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best) - rock.r;
}

/**
 * Fills a sky with rocks around one secret arc, which is picked first and kept clear, so there is always a way through.
 * Every other arc is blocked somewhere. space is the room left on each side of the ball.
 */
export function makeField(seed: number, index: number, ball: Ball, b: Board, space: number): Field {
  const rng = new Rng(mixSeed(seed, index + 50021)), ways = waysIn(ball, b);
  if (ways.length < 6 || !ways.some((w) => w.clean)) return { rocks: [], way: null };
  const clean = ways.filter((w) => w.clean);
  let way = clean[Math.floor(rng.next() * clean.length)]!, rocks: Rock[] = [];
  for (let go = 0; go < 4; go++) {
    rocks = strew(rng, ball, b, ways, way, space);
    // Some arcs are too short for a rock to fit on. If one is still open, it becomes the secret arc
    const second = other(ways, way, ball, rocks);
    if (!second) break;
    way = second;
  }
  return { rocks, way };
}
const isOpen = (w: Way, ball: Ball, rocks: readonly Rock[]): boolean => rocks.every((r) => gapTo(r, w.path) > ball.radius);
/** The middle of a second gap, apart from the one around the secret arc. */
function other(ways: readonly Way[], way: Way, ball: Ball, rocks: readonly Rock[]): Way | null {
  const open = ways.map((w) => isOpen(w, ball, rocks)), at = ways.indexOf(way);
  let low = at, high = at;
  while (open[low - 1]) low--;
  while (open[high + 1]) high++;
  const rest = ways.filter((w, i) => w.clean && open[i] && (i < low || i > high));
  return rest[rest.length >> 1] ?? null;
}
function strew(rng: Rng, ball: Ball, b: Board, ways: readonly Way[], way: Way, space: number): Rock[] {
  const rocks: Rock[] = [];
  /** A rock must leave the secret arc, the ring and the start alone, and not touch another rock. */
  const fits = ({ x, y, r }: Rock, apart: number): boolean => {
    if (gapTo({ x, y, r }, way.path) < ball.radius + space - 0.001 || y > COURT_H - 0.1 || y < 0.3 || x < 0.4 || x > 15.6) return false;
    const tx = x - b.tx, ty = y - b.ty, ox = x - b.ox, oy = y - b.oy;
    if (tx * tx + ty * ty < (r + 1.45) * (r + 1.45) || ox * ox + oy * oy < (r + 1.05) * (r + 1.05)) return false;
    return rocks.every((q) => (q.x - x) * (q.x - x) + (q.y - y) * (q.y - y) > (q.r + r + apart) * (q.r + r + apart));
  };
  // The gate: one rock over the secret arc and one under it
  for (const side of [1, -1]) for (let go = 0; go < 14; go++) {
    const i = 2 * Math.floor((0.3 + rng.next() * 0.4) * (way.path.length / 2 - 1)), r = 0.26 + rng.next() * 0.26;
    const dx = way.path[i + 2]! - way.path[i]!, dy = way.path[i + 3]! - way.path[i + 1]!, d = Math.sqrt(dx * dx + dy * dy) || 1, off = (side * (r + ball.radius + space + 0.03)) / d;
    // The path runs left, so its normal is turned to point up
    const rock = { x: way.path[i]! + dy * off, y: way.path[i + 1]! - dx * off, r };
    if (!fits(rock, 0.12)) continue;
    rocks.push(rock);
    break;
  }
  for (let go = 0; go < 200 && rocks.length < MOST_ROCKS; go++) {
    // Block the open arc furthest from the secret one first
    const left = ways.filter((w) => w !== way && isOpen(w, ball, rocks)).sort((p, q) => Math.abs(q.top - way.top) - Math.abs(p.top - way.top));
    if (!left.length) break;
    for (const w of left) {
      const i = 2 * Math.floor((0.16 + rng.next() * 0.62) * (w.path.length / 2));
      const r = 0.24 + rng.next() * 0.3, x = w.path[i]! + (rng.next() - 0.5) * 0.3, y = w.path[i + 1]! + (rng.next() - 0.5) * 0.3;
      const rock = { x, y, r };
      if (!fits(rock, 0.12)) continue;
      rocks.push(rock);
      break;
    }
  }
  // Decoys, so the way through has to be looked for
  for (let go = 0; go < 60 && rocks.length < 8; go++) {
    const rock = { x: b.tx - 1.5 + rng.next() * (b.ox - b.tx + 3), y: 0.8 + rng.next() * 6.6, r: 0.18 + rng.next() * 0.3 };
    if (fits(rock, 0.5)) rocks.push(rock);
  }
  return rocks;
}
