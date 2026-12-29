import { HZ, RING_RADIUS } from './constants.ts';
import type { Round } from './round.ts';

/** A skip a throw would make: where, how many steps after leaving, and the start of the hop as x, y pairs. */
export interface Mark { x: number; y: number; after: number; hop: number[] }

/** Close to the ring only the skip itself is shown, not the hop, or the marks would say whether the shot goes in. */
const HUSH = RING_RADIUS + 0.35;

/** Every skip this pull would make on its way to the ring. */
export function marks(r: Round, x: number, y: number): Mark[] {
  const all: Mark[] = [], ahead = r.rehearse(x, y), { tx, ty } = r.board;
  for (let i = 0, since = 99; ahead && ahead.phase === 'fly' && !ahead.rattled && i < 6 * HZ; i++) {
    ahead.step();
    const s = ahead.body, dx = s.x - tx, dy = s.y - ty, near = dx * dx + dy * dy < HUSH * HUSH;
    // Past the ring, a mark would give away a miss
    if (near && dx * ahead.board.nx + dy * ahead.board.ny < 0) break;
    if (!near && all.length && s.x < tx - HUSH) break;
    for (const e of ahead.takeEvents()) if (e.type === 'skip') [since] = [0, all.push({ x: e.x, y: e.y, after: i, hop: [] })];
    if (++since <= 28 && since % 7 === 0 && !near) all[all.length - 1]!.hop.push(s.x, s.y);
  }
  return all;
}
