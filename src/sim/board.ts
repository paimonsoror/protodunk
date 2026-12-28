import { GRAVITY, HZ, MAX_SPEED } from './constants.ts';
import { placePanel, type Panel } from './panel.ts';
import { Rng, mixSeed } from './rng.ts';
import { CHANGED_RINGS, HARD_RINGS, RINGS, type RingId } from './rings.ts';

/** Where one throw starts, where the ring is, and which way the ring faces. */
export interface Board {
  readonly ox: number;
  readonly oy: number;
  readonly tx: number;
  readonly ty: number;
  /** Unit vector pointing out of the top of the ring. A spinning ring changes it every step. */
  nx: number;
  ny: number;
  /** Turn per step, as the tangent of half the angle. Zero for a still ring. */
  readonly spin: number;
  readonly ring: RingId;
  readonly panel: Panel | null;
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

/** Turns a spinning ring by some steps. Uses no sine or cosine, because phones may round those differently. */
export function turn(b: Board, steps: number): { nx: number; ny: number } {
  const q = b.spin;
  const c = (1 - q * q) / (1 + q * q);
  const s = (2 * q) / (1 + q * q);
  let { nx, ny } = b;
  for (let i = 0; q && i < steps; i++) {
    const x = nx * c - ny * s;
    ny = nx * s + ny * c;
    nx = x;
  }
  return { nx, ny };
}

/** Rounds without a clock get tougher: more changed rings, then only hard ones, then faster spins. */
export function makeBoard(seed: number, index: number, tougher = false): Board {
  const rng = new Rng(mixSeed(seed, index));
  const changed = rng.next() < (tougher ? Math.min(0.95, CHANGED_SHARE + index * 0.012) : CHANGED_SHARE);
  const pool = tougher && index >= 20 ? HARD_RINGS : CHANGED_RINGS;
  const which = pool[Math.floor(rng.next() * pool.length)]!;
  const ring: RingId = changed && index >= WARM_UP_THROWS ? which : 'normal';
  const twist = new Rng(mixSeed(seed ^ 0x1f3b, index));
  const speed = twist.range(1.3, 2.1) + (tougher ? Math.min(1.2, index * 0.015) : 0);
  const spin = RINGS[ring].spins ? ((twist.next() < 0.5 ? -1 : 1) * speed) / (2 * HZ) : 0;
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
      spin,
      ring,
      panel: null,
    };
    if (isFair(board)) return { ...board, panel: placePanel(board, seed, index) };
  }
}
