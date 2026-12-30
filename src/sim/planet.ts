import { GRAVITY } from './constants.ts';
import type { Board } from './board.ts';
import { Rng, mixSeed } from './rng.ts';

/** A small planet on the way to the ring. It pulls the ball, and a close pass pays. */
export interface Planet { readonly x: number; readonly y: number }
export interface Flyby {
  /** How hard it pulls right at its middle, in court units per second per second. It fades to nothing at PULL_REACH. */
  readonly pull: number;
  /** What a pass is multiplied by, nearest first: the gap between ball and planet has to be smaller than this. */
  readonly bands: readonly (readonly [gap: number, times: number])[];
}
export const PLANET_RADIUS = 0.42;
export const PULL_REACH = 2.6;

/** The room between the ball and the planet. Under 0 it has crashed. */
export function gapAt(p: Planet, x: number, y: number, radius: number): number {
  const dx = x - p.x, dy = y - p.y;
  return Math.sqrt(dx * dx + dy * dy) - PLANET_RADIUS - radius;
}
/** What passing with this much room between ball and planet multiplies the shot by. */
export function passPay(how: Flyby, gap: number): number {
  for (const [within, times] of how.bands) if (gap < within) return times;
  return 1;
}
/** Hangs a planet near an arc that would go in, so there is always a close pass to be had. The same seed gives everyone the same planets. */
export function makePlanet(b: Board, seed: number, index: number): Planet {
  const rng = new Rng(mixSeed(seed ^ 0x6d2f, index));
  let best = { x: (b.ox + b.tx) / 2, y: 2 };
  for (let n = 0; n < 200; n++) {
    const apex = rng.range(Math.max(b.oy, b.ty) + 0.5, 6.6), part = rng.range(0.3, 0.65), lift = rng.range(-0.7, 0.5);
    const vy = Math.sqrt(2 * GRAVITY * (apex - b.oy)), time = (vy + Math.sqrt(2 * GRAVITY * (apex - b.ty))) / GRAVITY, t = time * part;
    best = { x: b.ox + ((b.tx - b.ox) / time) * t, y: b.oy + vy * t - (GRAVITY * t * t) / 2 + lift };
    // Clear of the hand and of the ring. On a short throw there is less room to spare
    const away = 2.1 - n * 0.005, near = (x: number, y: number) => (best.x - x) * (best.x - x) + (best.y - y) * (best.y - y) < away * away;
    if (!near(b.ox, b.oy) && !near(b.tx, b.ty) && best.y > 1 && best.y < 6.2) return best;
  }
  return best;
}
