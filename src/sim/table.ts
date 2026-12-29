import { isFair, type Board } from './board.ts';
import { Rng, mixSeed } from './rng.ts';

/** A black hole that swallows a ring knocked into it. The ball flies straight past. */
export interface Hole { readonly x: number; readonly y: number }
/** How a ring rolls after a knock: every corner of its way as x, y pairs, where it ends, and whether the hole gets it. */
export interface Roll { readonly x: number; readonly y: number; readonly way: readonly number[]; readonly potted: boolean }

/** The middle of the ring stays inside this box, and the ring bounces off its sides. */
export const TABLE = { left: 1.8, right: 8.2, top: 5.6, bottom: 2.4 } as const;
/** A rolling ring whose middle comes this close to the middle of the hole falls in. */
export const HOLE_REACH = 0.6;
/** One that comes to rest this close is slowly drawn in, so a ring never sits on the edge and stays out. */
export const HOLE_EDGE = 1;

/** A ring that stops well past the hole can hardly come back, as every ball arrives from the right. It drifts off and a new one takes its place. */
export const isPast = (at: { x: number }, hole: Hole): boolean => at.x < hole.x - 0.5;

/** Rolls a ring from x, y by dx, dy. The aiming guide and the rule both use this, so they always agree. */
export function roll(x: number, y: number, dx: number, dy: number, hole: Hole): Roll {
  const way = [x, y], sunk = () => ({ x: hole.x, y: hole.y, way: [...way, hole.x, hole.y], potted: true });
  for (let n = 0; n < 6; n++) {
    // How much of the push is used up when the ring meets a side
    let k = 1, side = 0;
    if (dx < 0 && x + dx < TABLE.left) [k, side] = [(TABLE.left - x) / dx, 1];
    if (dx > 0 && x + dx > TABLE.right) [k, side] = [(TABLE.right - x) / dx, 1];
    if (dy < 0 && y + dy < TABLE.bottom && (TABLE.bottom - y) / dy < k) [k, side] = [(TABLE.bottom - y) / dy, 2];
    if (dy > 0 && y + dy > TABLE.top && (TABLE.top - y) / dy < k) [k, side] = [(TABLE.top - y) / dy, 2];
    const ex = dx * k, ey = dy * k, long = ex * ex + ey * ey;
    const u = long ? Math.max(0, Math.min(1, ((hole.x - x) * ex + (hole.y - y) * ey) / long)) : 0;
    const gx = x + ex * u - hole.x, gy = y + ey * u - hole.y;
    if (gx * gx + gy * gy < HOLE_REACH * HOLE_REACH) {
      way.push(x + ex * u, y + ey * u);
      return sunk();
    }
    x += ex;
    y += ey;
    way.push(x, y);
    if (!side) break;
    dx = (dx - ex) * (side === 1 ? -1 : 1);
    dy = (dy - ey) * (side === 2 ? -1 : 1);
  }
  const gx = x - hole.x, gy = y - hole.y;
  return gx * gx + gy * gy < HOLE_EDGE * HOLE_EDGE ? sunk() : { x, y, way, potted: false };
}

/** A new ring towards the player's side of the table, so there is somewhere to knock it. */
export function makeTable(b: Board, seed: number, index: number): Board {
  const rng = new Rng(mixSeed(seed ^ 0x2c0e, index));
  return settle(b, rng.range(5, 7.4), rng.range(3.9, 5.4), seed, index);
}

/** A hole one or two good knocks away from a new ring. It is never above it, and never near the top, where few knocks lead. */
export function makeHole(b: Board, seed: number, ringNo: number): Hole {
  const rng = new Rng(mixSeed(seed ^ 0x401e, ringNo));
  let last = { x: 3, y: 3 };
  for (let n = 0; n < 200; n++) {
    last = { x: rng.range(TABLE.left + 0.2, b.tx), y: rng.range(TABLE.bottom + 0.1, 4.6) };
    const dx = last.x - b.tx, dy = last.y - b.ty, d2 = dx * dx + dy * dy;
    if (d2 > 5 && d2 < 14 && dy < 0.4) return last;
  }
  return last;
}

/** Hangs this throw's ring where the last one came to rest. It tumbles as it rolls, so it faces a new way each time. A panel would block its way. */
export function settle(next: Board, tx: number, ty: number, seed: number, index: number): Board {
  const rng = new Rng(mixSeed(seed ^ 0x5b07, index));
  let b: Board = { ...next, tx, ty, panel: null };
  for (let n = 0; n < 200 && (b.ox - tx < 3 || !isFair(b)); n++) {
    const tilt = n < 150 ? rng.range(-0.29, 1.18) : 0, length = Math.sqrt(1 + tilt * tilt);
    b = { ...b, ox: rng.range(8.8, 14.6), oy: rng.range(2.2, 3.7), nx: tilt / length, ny: 1 / length };
  }
  return b;
}
