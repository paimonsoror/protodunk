import { GRAVITY, MAX_SPEED } from './constants.ts';
import { Rng, mixSeed } from './rng.ts';
import { CHANGED_RINGS, RINGS, type RingId } from './rings.ts';

/** Where one throw starts, where the ring is, and which way the ring faces. */
export interface Board {
  readonly ox: number;
  readonly oy: number;
  readonly tx: number;
  readonly ty: number;
  /** Unit vector pointing out of the top of the ring. */
  readonly nx: number;
  readonly ny: number;
  readonly ring: RingId;
}

const WARM_UP_THROWS = 3;
const CHANGED_SHARE = 0.5;

/** Can a plain ball get in cleanly? Decided without looking at the player's ball, so everyone gets the same boards. */
function isFair(b: Board): boolean {
  const wall = RINGS[b.ring].wall ?? 0;
  for (let apex = Math.max(b.oy, b.ty) + 0.6 + wall; apex < 7.4; apex += 0.3) {
    const vy = Math.sqrt(2 * GRAVITY * (apex - b.oy));
    const time = (vy + Math.sqrt(2 * GRAVITY * (apex - b.ty))) / GRAVITY;
    const vx = (b.tx - b.ox) / time;
    const endVy = vy - GRAVITY * time;
    const steepness = -(vx * b.nx + endVy * b.ny) / Math.sqrt(vx * vx + endVy * endVy);
    if (steepness >= (wall ? 0.82 : 0.74) && vx * vx + vy * vy < (MAX_SPEED - 0.5) ** 2) return true;
  }
  return false;
}

export function makeBoard(seed: number, index: number): Board {
  const rng = new Rng(mixSeed(seed, index));
  const changed = rng.next() < CHANGED_SHARE;
  const which = CHANGED_RINGS[Math.floor(rng.next() * CHANGED_RINGS.length)]!;
  const ring: RingId = changed && index >= WARM_UP_THROWS ? which : 'normal';
  for (;;) {
    const tx = rng.range(2.3, 7);
    const ty = rng.range(3.6, 5.5);
    const tilt = rng.range(-0.29, 1.18);
    const length = Math.sqrt(1 + tilt * tilt);
    const board: Board = {
      ox: rng.range(8.8, 14.6),
      oy: rng.range(2.2, 3.7),
      tx,
      ty: tx < 4.6 ? Math.min(ty, 4.6) : ty,
      nx: tilt / length,
      ny: 1 / length,
      ring,
    };
    if (isFair(board)) return board;
  }
}
