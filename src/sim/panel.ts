import type { Board } from './board.ts';
import { GRAVITY, MAX_SPEED, RING_RADIUS } from './constants.ts';
import type { Body } from './flight.ts';
import { RINGS } from './rings.ts';
import { Rng, mixSeed } from './rng.ts';

/** A floating board beside the ring. Banking in off it multiplies the shot. */
export interface Panel {
  readonly x: number;
  readonly y: number;
  /** Unit vector pointing out of the face that the ball should hit. */
  readonly nx: number;
  readonly ny: number;
  /** Half its length, if it is not a usual panel. */
  readonly half?: number;
}

/** Half the length of a panel, seen from the side. */
export const PANEL_HALF = 0.75;
export const THICK = 0.05;
export const BOUNCE = 0.8;
const FIRST_THROW = 4;
const SHARE = 0.42;
const PLAIN = 0.3;
/** Smallest change of speed that makes a bank worth the name, rather than a graze. */
export const REAL_BOUNCE = 5;

/** Shortest distance from a point to the panel. */
export function distance(p: Panel, x: number, y: number): number {
  const half = p.half ?? PANEL_HALF;
  const along = Math.max(-half, Math.min(half, (x - p.x) * p.ny - (y - p.y) * p.nx));
  const dx = x - p.x - p.ny * along;
  const dy = y - p.y + p.nx * along;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Turns the ball away from the panel. True when it struck. */
export function bounceOffPanel(s: Body, radius: number, p: Panel): boolean {
  const half = p.half ?? PANEL_HALF;
  const along = Math.max(-half, Math.min(half, (s.x - p.x) * p.ny - (s.y - p.y) * p.nx));
  let dx = s.x - p.x - p.ny * along;
  let dy = s.y - p.y + p.nx * along;
  const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
  const gap = radius + THICK;
  if (d >= gap) return false;
  dx /= d;
  dy /= d;
  s.x += dx * (gap - d);
  s.y += dy * (gap - d);
  const v = s.vx * dx + s.vy * dy;
  if (v >= 0) return false;
  s.vx -= (1 + BOUNCE) * v * dx;
  s.vy -= (1 + BOUNCE) * v * dy;
  return true;
}

/** Is there still a clean direct shot for a plain ball? */
export function directIsOpen(b: Board, p: Panel): boolean {
  for (let apex = Math.max(b.oy, b.ty) + 0.6; apex < 7.4; apex += 0.3) {
    const vy = Math.sqrt(2 * GRAVITY * (apex - b.oy));
    const time = (vy + Math.sqrt(2 * GRAVITY * (apex - b.ty))) / GRAVITY;
    const vx = (b.tx - b.ox) / time;
    const endVy = vy - GRAVITY * time;
    if (-(vx * b.nx + endVy * b.ny) / Math.sqrt(vx * vx + endVy * endVy) < 0.74 || vx * vx + vy * vy > (MAX_SPEED - 0.5) ** 2) continue;
    let clear = true;
    for (let i = 1; i <= 40 && clear; i++) {
      const t = (time * i) / 40;
      clear = distance(p, b.ox + vx * t, b.oy + vy * t - (GRAVITY * t * t) / 2) > PLAIN + THICK + 0.12;
    }
    if (clear) return true;
  }
  return false;
}

/**
 * Finds a place and an angle that work. It picks a throw and a point near the ring, then solves for the rebound that
 * drops into the centre. Rings that face away get a panel behind them, and rings that face the player get one overhead. Only the seed and the throw number matter, so every ball meets the same panels.
 */
export function placePanel(b: Board, seed: number, index: number): Panel | null {
  const ring = RINGS[b.ring];
  if (index < FIRST_THROW || (b.ring !== 'normal' && b.ring !== 'wide')) return null;
  const rng = new Rng(mixSeed(seed ^ 0x7a3d, index));
  if (rng.next() > SHARE) return null;
  const edge = RING_RADIUS * ring.size + 0.07;
  for (let n = 0; n < 240; n++) {
    const px = b.tx + rng.range(-2.7, 1);
    const rising = rng.next() < 0.4;
    const py = b.ty + rng.range(0.7, 2.5);
    const apex = Math.max(b.oy, py) + rng.range(0.15, 1.7);
    if (px < 0.7 || py > 6.7 || apex > 7.4) continue;
    const up = Math.sqrt(2 * GRAVITY * (apex - b.oy));
    const late = Math.sqrt(2 * GRAVITY * (apex - py));
    const time = (up + (rising ? -late : late)) / GRAVITY;
    const vx = (px - b.ox) / time;
    const vy = up - GRAVITY * time;
    if (vx * vx + up * up > (MAX_SPEED - 1) ** 2) continue;
    let last = 0;
    for (let t = 0.16; t < 0.8; t += 0.01) {
      const wx = (b.tx - px) / t;
      const wy = (b.ty - py) / t + (GRAVITY * t) / 2;
      const dx = wx - vx;
      const dy = wy - vy;
      const size = Math.sqrt(dx * dx + dy * dy);
      const nx = dx / size;
      const ny = dy / size;
      const off = -(vx * nx + vy * ny) * (1 + BOUNCE) - size;
      const found = last !== 0 && off * last < 0;
      last = off;
      if (!found || size < REAL_BOUNCE || (nx < 0.25 && ny > -0.5)) continue;
      const endVy = wy - GRAVITY * t;
      if (-(wx * b.nx + endVy * b.ny) / Math.sqrt(wx * wx + endVy * endVy) < 0.74) continue;
      const p: Panel = { x: px - nx * (PLAIN + THICK), y: py - ny * (PLAIN + THICK), nx, ny };
      const tip = Math.abs(nx) * PANEL_HALF;
      if (p.y + tip > 7.5 || p.x - Math.abs(ny) * PANEL_HALF < 0.2) continue;
      // Leave room for the biggest ball between the panel and the rim
      if (distance(p, b.tx + b.ny * edge, b.ty - b.nx * edge) < 0.82 || distance(p, b.tx - b.ny * edge, b.ty + b.nx * edge) < 0.82) continue;
      if (directIsOpen(b, p)) return p;
    }
  }
  return null;
}
