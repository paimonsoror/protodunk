import { STRING_PIECES } from './constants.ts';

export interface HarpString {
  readonly id: number;
  /** x, y pairs along the flight that made it. */
  readonly points: Float32Array;
  /** Position in the scale, from 0 (low) to 9 (high). */
  readonly note: number;
}

/** Evenly spaced points along a recorded path, optionally bowed upwards. */
export function resample(path: readonly number[], lift: number): Float32Array {
  const last = path.length / 2 - 1;
  const out = new Float32Array((STRING_PIECES + 1) * 2);
  for (let i = 0; i <= STRING_PIECES; i++) {
    const u = i / STRING_PIECES;
    const at = u * last;
    const j = Math.max(0, Math.min(last - 1, Math.floor(at)));
    const k = at - j;
    const x0 = path[j * 2]!, y0 = path[j * 2 + 1]!;
    const x1 = path[j * 2 + 2] ?? x0, y1 = path[j * 2 + 3] ?? y0;
    out[i * 2] = x0 + (x1 - x0) * k;
    out[i * 2 + 1] = y0 + (y1 - y0) * k + lift * 4 * u * (1 - u);
  }
  return out;
}

/** Does the straight line a-b cross this string? The very ends of a string never count. */
export function crosses(ax: number, ay: number, bx: number, by: number, p: Float32Array, stride = 1): boolean {
  const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by);
  for (let i = 1; i + stride < STRING_PIECES; i += stride) {
    const cx = p[i * 2]!, cy = p[i * 2 + 1]!, dx = p[(i + stride) * 2]!, dy = p[(i + stride) * 2 + 1]!;
    if ((cx < x0 && dx < x0) || (cx > x1 && dx > x1) || (cy < y0 && dy < y0) || (cy > y1 && dy > y1)) continue;
    const c = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const d = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
    const a = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
    const b = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
    if (c * d < 0 && a * b < 0) return true;
  }
  return false;
}

/** Where the straight line a-b first meets this string: how far along a-b, from 0 to 1, and the way up from the string there. Null if it does not. */
export function meets(ax: number, ay: number, bx: number, by: number, p: Float32Array): { u: number; nx: number; ny: number } | null {
  const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by), rx = bx - ax, ry = by - ay;
  let first: { u: number; nx: number; ny: number } | null = null;
  for (let i = 1; i + 1 < STRING_PIECES; i++) {
    const cx = p[i * 2]!, cy = p[i * 2 + 1]!, dx = p[i * 2 + 2]!, dy = p[i * 2 + 3]!;
    if ((cx < x0 && dx < x0) || (cx > x1 && dx > x1) || (cy < y0 && dy < y0) || (cy > y1 && dy > y1)) continue;
    const sx = dx - cx, sy = dy - cy, den = rx * sy - ry * sx;
    if (den * den < 1e-12) continue;
    const u = ((cx - ax) * sy - (cy - ay) * sx) / den, w = ((cx - ax) * ry - (cy - ay) * rx) / den;
    if (u < 0 || u > (first?.u ?? 1) || w < 0 || w > 1) continue;
    const long = Math.sqrt(sx * sx + sy * sy) * (sx > 0 ? 1 : -1);
    first = { u, nx: -sy / long, ny: sx / long };
  }
  return first;
}
/** How a ball skips: how flat it must land, how fast it hops up again, and what the shot is multiplied by after no skips, one, two and so on. */
export interface Skims { readonly flat: number; readonly hop: number; readonly pay: readonly number[] }
/**
 * A falling ball hops off a string, if it lands flat enough. Steeper than that, it cuts straight through.
 * The hop is always the same, whatever the slope of the string, so a skip can be planned: a small slip stays small.
 */
export function skim(s: { vx: number; vy: number }, nx: number, ny: number, how: Skims): boolean {
  const into = -(s.vx * nx + s.vy * ny);
  if (s.vy >= 0 || into <= 0 || into > how.flat * Math.sqrt(s.vx * s.vx + s.vy * s.vy)) return false;
  s.vy = how.hop;
  return true;
}

/** Does any part of this string come within reach of a point? */
export function isNear(x: number, y: number, p: Float32Array, reach: number): boolean {
  for (let i = 0; i < p.length; i += 2) {
    const dx = p[i]! - x, dy = p[i + 1]! - y;
    if (dx * dx + dy * dy < reach * reach) return true;
  }
  return false;
}
