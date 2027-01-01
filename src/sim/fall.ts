import type { Ball } from './balls.ts';
import type { Board } from './board.ts';
import { STEP } from './constants.ts';
import { fly, type Body } from './flight.ts';

/** Speed a ball keeps when it bounces off the left edge of the court. */
const EDGE = 0.6;
/** Nothing falls for longer than this many steps. */
const LONGEST = 600;

/** Moves a ball that went in on by one step, on its way down to whatever stands under the rings. */
export function drift(s: Body, ball: Ball, b: Board): void {
  fly(s, ball, b, STEP);
  if (s.x < ball.radius && s.vx < 0) {
    s.x = ball.radius;
    s.vx *= -EDGE;
  }
}
/** Follows a ball down until it meets something: where that is, and the steps it takes. */
export function fallTo(from: Body, ball: Ball, b: Board, meets: (x: number, y: number) => boolean): { steps: number; x: number; y: number } {
  const s = { ...from };
  let steps = 0;
  do {
    drift(s, ball, b);
    steps++;
  } while (steps < LONGEST && !(s.vy < 0 && meets(s.x, s.y)));
  return { steps, x: s.x, y: s.y };
}
