import { makeBoard } from './board.ts';
import { GRAVITY, HZ, STRING_PIECES } from './constants.ts';
import type { HarpString } from './strings.ts';

/** The ball that once made a string, flying again. A string is cut into pieces of equal time, so this is all it takes. */
export interface Echo {
  readonly id: number;
  /** Steps from the hand to the ring. */
  readonly ticks: number;
}
/** Two balls that start side by side do not clap before they have had this many steps to swing. */
export const SWING = 30;
/** Echoes in the sky when a round starts, or the first three throws would have nobody to meet. */
const WAITING = 2;

/** Where the ball of a string is this many steps after it was thrown, or null once it is in its ring. */
export function echoAt(h: HarpString, ticks: number, step: number): { x: number; y: number } | null {
  if (step > ticks) return null;
  const at = (step / ticks) * STRING_PIECES, i = Math.min(STRING_PIECES - 1, Math.floor(at)), k = at - i, p = h.points;
  return { x: p[i * 2]! + (p[i * 2 + 2]! - p[i * 2]!) * k, y: p[i * 2 + 1]! + (p[i * 2 + 3]! - p[i * 2 + 1]!) * k };
}
/** The shots that are in the sky before the first throw: middling arcs from other skies. The same seed gives everyone the same ones. */
export function opening(seed: number, gravity: number): number[][] {
  return Array.from({ length: WAITING }, (_, k) => {
    const b = makeBoard((seed ^ 0x3c5f) + k * 101, 0), g = GRAVITY * gravity, top = Math.max(b.oy, b.ty) + 1.5, up = Math.sqrt(2 * g * (top - b.oy));
    const vx = ((b.tx - b.ox) * g) / (up + Math.sqrt(2 * g * (top - b.ty))), path: number[] = [];
    for (let i = 0, steps = Math.round(((b.tx - b.ox) / vx) * HZ); i <= steps; i++) path.push(b.ox + (vx * i) / HZ, b.oy + (up * i) / HZ - (g * i * i) / HZ / HZ / 2);
    return path;
  });
}
