import type { Ball } from './balls.ts';
import type { Board } from './board.ts';
import { STEP } from './constants.ts';
import { fly, type Body } from './flight.ts';

/** The river under the rings. Its left bank is the edge of the court, and it has room for this many logs of length 1, end to end. */
export const RIVER = { logs: 6, level: 1.3 } as const;
/** Speed a ball keeps when it bounces off the left bank. */
const BANK = 0.6;
/** Nothing falls for longer than this many steps. */
const LONGEST = 600;

/** Moves a falling ball on by one step. True once it is in the water. */
export function sink(s: Body, ball: Ball, b: Board): boolean {
  fly(s, ball, b, STEP);
  if (s.x < ball.radius && s.vx < 0) {
    s.x = ball.radius;
    s.vx *= -BANK;
  }
  return s.vy < 0 && s.y <= RIVER.level + ball.radius;
}

/** Follows a ball down to the river: the place in the row it lands in, counted from the left bank, and the steps it takes. */
export function splash(from: Body, ball: Ball, b: Board): { place: number; steps: number; x: number } {
  const s = { ...from };
  let steps = 1;
  while (!sink(s, ball, b) && steps < LONGEST) steps++;
  return { place: Math.max(0, Math.min(RIVER.logs - 1, Math.floor(s.x))), steps, x: s.x };
}

/** A place in the river: 0 is water, 1 a log and 2 a log with a crack in it. */
export type Spot = 0 | 1 | 2;
/** What a ball landing in this place does. A new log joins its neighbours, and long counts the whole stretch. When it hits a log, long is 0. */
export interface Lay { readonly place: number; readonly from: number; readonly long: number; readonly full: boolean; readonly breaks: boolean; readonly logs: readonly Spot[] }
/** A log cracks on the first hit and breaks on the second. A cracked one still counts in its row. Frail logs break at once. */
export function lay(logs: readonly Spot[], place: number, frail = false): Lay {
  const hit = logs[place]!, breaks = hit === 2 || (hit === 1 && frail);
  const next = logs.map((l, i) => (i !== place ? l : breaks ? 0 : hit ? 2 : 1));
  let from = place, to = place;
  if (hit) return { place, from, long: 0, full: false, breaks, logs: next };
  while (next[from - 1]) from--;
  while (next[to + 1]) to++;
  const long = to - from + 1, full = long === RIVER.logs;
  // From bank to bank the dam bursts, and the river sweeps it clean
  return { place, from, long, full, breaks, logs: full ? next.map(() => 0) : next };
}
