import { GRAVITY, MAX_SPEED, STRING_PIECES } from './constants.ts';
import type { Board } from './board.ts';
import { RINGS } from './rings.ts';
import { Rng, mixSeed } from './rng.ts';
import type { HarpString } from './strings.ts';

/** A place where two strings cross. One lights up each throw, and threading it multiplies the shot. */
export interface Knot {
  readonly x: number;
  readonly y: number;
  readonly a: HarpString;
  readonly b: HarpString;
}

const STRIDE = 4;
/** Keeps knots clear of the very top of the screen. */
const HIGHEST = 6.9;

/** Can a plain ball pass through this point and still drop cleanly into the ring? */
export function reachable(b: Board, x: number, y: number): boolean {
  const full = b.ox - b.tx;
  const part = b.ox - x;
  if (part < 1 || full - part < 0.9 || y > HIGHEST) return false;
  const bend = (y - b.oy) / part - (b.ty - b.oy) / full;
  if (bend <= 0) return false;
  const vx2 = (GRAVITY * (full - part)) / (2 * bend);
  const vx = Math.sqrt(vx2);
  const slope = (b.ty - b.oy) / full + (GRAVITY * full) / (2 * vx2);
  const vy = slope * vx;
  if (vx2 + vy * vy > (MAX_SPEED - 0.5) ** 2 || b.oy + (vy * vy) / (2 * GRAVITY) > 7.5) return false;
  const endVy = vy - (GRAVITY * full) / vx;
  if (b.spin) return true;
  const steep = -(-vx * b.nx + endVy * b.ny) / Math.sqrt(vx2 + endVy * endVy);
  return steep >= (RINGS[b.ring].wall ? 0.8 : 0.66);
}

/** Chooses this throw's knot from the seed. Null when no crossing can be threaded. */
export function findKnot(b: Board, strings: readonly HarpString[], seed: number, index: number): Knot | null {
  const found: Knot[] = [];
  for (let i = 0; i < strings.length; i++) {
    for (let j = i + 1; j < strings.length; j++) {
      const p = strings[i]!.points;
      const q = strings[j]!.points;
      for (let u = STRIDE; u + STRIDE < STRING_PIECES; u += STRIDE) {
        const ax = p[u * 2]!, ay = p[u * 2 + 1]!, bx = p[(u + STRIDE) * 2]!, by = p[(u + STRIDE) * 2 + 1]!;
        for (let v = STRIDE; v + STRIDE < STRING_PIECES; v += STRIDE) {
          const cx = q[v * 2]!, cy = q[v * 2 + 1]!, dx = q[(v + STRIDE) * 2]!, dy = q[(v + STRIDE) * 2 + 1]!;
          const den = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
          if (Math.abs(den) < 1e-6) continue;
          const s = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / den;
          const t = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / den;
          if (s < 0 || s >= 1 || t < 0 || t >= 1) continue;
          const x = ax + (bx - ax) * s;
          const y = ay + (by - ay) * s;
          if (reachable(b, x, y)) found.push({ x, y, a: strings[i]!, b: strings[j]! });
        }
      }
    }
  }
  if (!found.length) return null;
  return found[Math.floor(new Rng(mixSeed(seed ^ 0x51ab, index)).next() * found.length)]!;
}
