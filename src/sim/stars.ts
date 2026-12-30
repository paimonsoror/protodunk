import { STRING_PIECES } from './constants.ts';
import type { HarpString } from './strings.ts';

/** A place where strings cross. It has an arm for every string that runs through it. */
export interface Star { readonly x: number; readonly y: number; readonly strings: readonly HarpString[] }

const STRIDE = 2;
/** Stars closer than this would look like one, so only the bigger one is lit. */
const APART = 1;
/** More than this many at once is too much to take in. */
const MOST_STARS = 3;

/** Does this string pass within reach of a point? */
function passes(x: number, y: number, h: HarpString, reach: number): boolean {
  const p = h.points;
  for (let i = 0; i < STRING_PIECES; i++) {
    const ax = p[i * 2]!, ay = p[i * 2 + 1]!, dx = p[i * 2 + 2]! - ax, dy = p[i * 2 + 3]! - ay;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), ex = ax + dx * k - x, ey = ay + dy * k - y;
    if (ex * ex + ey * ey < reach * reach) return true;
  }
  return false;
}

/**
 * Lights the biggest stars in the sky. A string belongs to a star if a ball on it would have flown through the star, so
 * a shot through a star adds an arm to it. The star shrinks, or goes out, when the oldest string fades. Between two of a size the older one stays lit, so a star does not wander.
 */
export function findStars(strings: readonly HarpString[], reach: number): Star[] {
  const found: Star[] = [];
  for (let i = 0; i < strings.length; i++) for (let j = i + 1; j < strings.length; j++) {
    const p = strings[i]!.points, q = strings[j]!.points;
    for (let u = STRIDE; u + STRIDE < STRING_PIECES; u += STRIDE) {
      const ax = p[u * 2]!, ay = p[u * 2 + 1]!, rx = p[(u + STRIDE) * 2]! - ax, ry = p[(u + STRIDE) * 2 + 1]! - ay;
      for (let v = STRIDE; v + STRIDE < STRING_PIECES; v += STRIDE) {
        const cx = q[v * 2]!, cy = q[v * 2 + 1]!, sx = q[(v + STRIDE) * 2]! - cx, sy = q[(v + STRIDE) * 2 + 1]! - cy, den = rx * sy - ry * sx;
        if (den * den < 1e-12) continue;
        const s = ((cx - ax) * sy - (cy - ay) * sx) / den, t = ((cx - ax) * ry - (cy - ay) * rx) / den;
        if (s < 0 || s >= 1 || t < 0 || t >= 1) continue;
        const x = ax + rx * s, y = ay + ry * s;
        found.push({ x, y, strings: strings.filter((h) => passes(x, y, h, reach)) });
      }
    }
  }
  const lit: Star[] = [];
  for (let size = strings.length; size > 1; size--) for (const f of found) {
    if (f.strings.length === size && lit.length < MOST_STARS && !lit.some((o) => (o.x - f.x) * (o.x - f.x) + (o.y - f.y) * (o.y - f.y) < APART * APART)) lit.push(f);
  }
  return lit;
}
