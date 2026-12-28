import { BEAM_SPEED, EDGES, FLOOR, GRAVITY, RIM_THICKNESS, RING_RADIUS, STEP } from './constants.ts';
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
/** After this many bounces a straight ball leaves the court. */
export const MOST_BOUNCES = 4;

/**
 * Moves a ball forward by h seconds. The aiming guide, the computer player and the real ball all use this,
 * so the guide can never disagree with the throw. Only + - * / and square root: those are exact on every device.
 */
export function fly(s: Body, ball: Ball, b: Board, h: number): void {
  const speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
  let ax = -ball.drag * speed * s.vx - ball.curve * s.vy + (ball.breeze ?? 0);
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

/** A straight ball ignores how hard the pull was. */
export function beamOut(vx: number, vy: number): { vx: number; vy: number } {
  const k = BEAM_SPEED / Math.sqrt(vx * vx + vy * vy);
  return { vx: vx * k, vy: vy * k };
}
/** Turns a straight ball back at the edge of the court, like light off a mirror. */
export function glance(s: Body, radius: number): boolean {
  const left = EDGES.left + radius, right = EDGES.right - radius, top = EDGES.top - radius, bottom = EDGES.bottom + radius;
  let hit = false;
  if ((s.x < left && s.vx < 0) || (s.x > right && s.vx > 0)) {
    s.x = 2 * (s.vx < 0 ? left : right) - s.x;
    s.vx = -s.vx;
    hit = true;
  }
  if ((s.y > top && s.vy > 0) || (s.y < bottom && s.vy < 0)) {
    s.y = 2 * (s.vy > 0 ? top : bottom) - s.y;
    s.vy = -s.vy;
    hit = true;
  }
  return hit;
}
/** Follows a straight ball until it enters the ring. */
export function arriveStraight(ball: Ball, b: Board, vx: number, vy: number, path?: number[]): (Arrival & { glances: number; off: number }) | null {
  const s: Body = { x: b.ox, y: b.oy, ...beamOut(vx, vy) };
  let glances = 0, banked = false;
  for (let i = 0; i < 300; i++) {
    const { x, y } = s;
    if (path && i % 4 === 0) path.push(x, y);
    fly(s, ball, b, STEP);
    if (glance(s, ball.radius) && ++glances > MOST_BOUNCES) return null;
    if (b.panel && bounceOffPanel(s, ball.radius, b.panel)) banked = true;
    const before = (x - b.tx) * b.nx + (y - b.ty) * b.ny, after = (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny;
    // A spinning ring is judged by its middle
    const near = b.spin ? (s.x - b.tx) * (s.x - b.tx) + (s.y - b.ty) * (s.y - b.ty) < 0.02 : before > 0 && after <= 0;
    if (!near) continue;
    const k = b.spin ? 1 : before / (before - after), hx = x + (s.x - x) * k, hy = y + (s.y - y) * k;
    const off = Math.abs((hx - b.tx) * b.ny - (hy - b.ty) * b.nx);
    if (off < RING_RADIUS) return { x: hx, time: (i + k) * STEP, vx: s.vx, vy: s.vy, top: 0, banked, glances, off };
  }
  return null;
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
