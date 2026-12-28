import { FLOOR, GRAVITY, RIM_THICKNESS, RING_RADIUS, STEP } from './constants.ts';
import type { Ball } from './balls.ts';
import type { Board } from './board.ts';
import { bounceOffPanel } from './panel.ts';

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const MAGNET_REACH = 3;

/**
 * Moves a ball forward by h seconds. The aiming guide, the computer player and the real ball all use this,
 * so the guide can never disagree with the throw. Only + - * / and square root: those are exact on every device.
 */
export function fly(s: Body, ball: Ball, b: Board, h: number): void {
  const speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
  let ax = -ball.drag * speed * s.vx - ball.curve * s.vy;
  let ay = -GRAVITY * (s.vy < 0 ? ball.fallGravity : ball.gravity) - ball.drag * speed * s.vy + ball.curve * s.vx;
  if (ball.magnet) {
    const dx = b.tx - s.x;
    const dy = b.ty - s.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    // Only on the entry side, so a ball can never orbit the ring.
    if (d < MAGNET_REACH && d > 0.05 && (b.spin ? dy : dx * b.nx + dy * b.ny) < 0.1) {
      const k = (ball.magnet * (1 - d / MAGNET_REACH)) / d;
      ax += dx * k;
      ay += dy * k;
    }
  }
  s.x += (s.vx + (ax * h) / 2) * h;
  s.y += (s.vy + (ay * h) / 2) * h;
  s.vx += ax * h;
  s.vy += ay * h;
}

/** Bounces the ball if it has a floor bounce left. */
export function bounceOffFloor(s: Body, ball: Ball, done: number): boolean {
  if (done >= ball.floorBounces || s.vy >= 0 || s.y >= FLOOR + ball.radius) return false;
  s.y = FLOOR + ball.radius;
  s.vy *= -ball.floorBounce;
  return true;
}

export interface Arrival {
  x: number;
  time: number;
  vx: number;
  vy: number;
  top: number;
  banked: boolean;
}

/** Does the ring get in the way of a ball coming up from the floor? */
function hitsRing(s: Body, ball: Ball, b: Board): boolean {
  const dx = s.x - b.tx, dy = s.y - b.ty;
  const along = b.spin ? 0 : Math.max(-RING_RADIUS, Math.min(RING_RADIUS, dx * b.ny - dy * b.nx));
  const ex = dx - b.ny * along, ey = dy + b.nx * along;
  const gap = ball.radius + RIM_THICKNESS + 0.15 + (b.spin ? RING_RADIUS : 0);
  return ex * ex + ey * ey < gap * gap;
}

/** Follows a throw until it falls past the height of the ring, after this many floor bounces. */
export function arrive(ball: Ball, b: Board, vx: number, vy: number, path?: number[], bounces = 0): Arrival | null {
  const s: Body = { x: b.ox, y: b.oy, vx, vy };
  let top = s.y;
  let banked = false;
  let floor = 0;
  for (let i = 0; i < 720; i++) {
    const { x, y } = s;
    if (path && i % 8 === 0) path.push(x, y);
    fly(s, ball, b, STEP);
    if (b.panel && bounceOffPanel(s, ball.radius, b.panel)) banked = true;
    if (floor < bounces && bounceOffFloor(s, ball, floor)) floor++;
    if (bounces && (floor < bounces || s.vy > 0) && hitsRing(s, ball, b)) return null;
    if (s.y > top) top = s.y;
    if (floor === bounces && s.vy < 0 && y >= b.ty && s.y < b.ty) {
      const k = (y - b.ty) / (y - s.y);
      return { x: x + (s.x - x) * k, time: (i + k) * STEP, vx: s.vx, vy: s.vy, top, banked };
    }
    if (s.y < -1) return null;
  }
  return null;
}
