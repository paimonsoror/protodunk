import { AIM_SCALE, GRAVITY, RING_RADIUS } from './constants.ts';
import { landing } from './flight.ts';
import { options } from './player.ts';
import { RINGS } from './rings.ts';
import type { Round } from './round.ts';

/** A place with fewer ways to it than this is next to hopeless in this sky. */
export const NO_WAY = 2;
/** Arcs from just above the ring to the top of the screen, and where each meets the ring, across its width. */
const HEIGHTS = 20, HIGHEST = 7.7, ACROSS = [-0.45, 0, 0.45];

/**
 * For each place a ball can come to, how many of a fan of throws lead there and go cleanly into the ring. A bank shot counts double, because few are tried.
 * Only for show: it tells the player which payouts this sky has to offer. It leaves the round alone. A turning ring is taken to let everything in.
 */
export function waysTo(r: Round, places: number, find: (x: number, y: number) => number | undefined): number[] {
  const { ball, board: b } = r, ring = RINGS[b.ring], wide = RING_RADIUS * ring.size, low = Math.max(b.oy, b.ty) + 0.12, ways = new Array<number>(places).fill(0);
  const add = (vx: number, vy: number, n: number) => {
    const place = find(Math.round(vx * AIM_SCALE), Math.round(vy * AIM_SCALE));
    // A ball can also pass above every place
    if (place !== undefined && place in ways) ways[place]! += n;
  };
  for (let i = 0; i < HEIGHTS; i++) for (const k of ACROSS) {
    const top = low + ((HIGHEST - low) * i) / (HEIGHTS - 1), x = b.tx + b.ny * wide * k, y = b.ty - b.nx * wide * k;
    if (top <= y) continue;
    const vy = Math.sqrt(2 * GRAVITY * (top - b.oy)), vx = ((x - b.ox) * GRAVITY) / (vy + Math.sqrt(2 * GRAVITY * (top - y)));
    if (vx * vx + vy * vy > r.maxSpeed * r.maxSpeed) continue;
    const into = landing({ x: b.ox, y: b.oy, vx, vy }, ball, b, 0);
    if (into && (b.spin || into.room - (ring.wall ?? 0) * 0.3 > 0.02)) add(vx, vy, 1);
  }
  if (b.panel) for (const p of options(r, 16)) if (p.banked && p.room > 0.05) add(p.vx, p.vy, 2);
  return ways;
}
