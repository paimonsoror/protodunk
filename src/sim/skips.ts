import { turn } from './board.ts';
import { HZ, KNOT_REACH, RING_RADIUS, STEP } from './constants.ts';
import { fly } from './flight.ts';
import { bounceOffPanel } from './panel.ts';
import { RINGS } from './rings.ts';
import type { Round } from './round.ts';
import { skim } from './strings.ts';

/** What an imagined throw of a skipping ball does. Only for the computer player: it leaves out the bounces off the rim. */
export interface Seen { skips: number; crossed: number; threads: boolean; top: number; banked: boolean; time: number; room: number }

const WIDE = 0.5, COLUMNS = 38, LEFT = -1.5;
const column = (x: number) => Math.max(0, Math.min(COLUMNS - 1, Math.floor((x - LEFT) / WIDE)));

/** Follows throws through this sky. The strings are sorted into columns first, because a plan takes hundreds of throws. */
export function skipper(r: Round): (vx: number, vy: number) => Seen | null {
  const { ball, board: b, knot } = r, how = ball.skims!, reach = RING_RADIUS * RINGS[b.ring].size, columns: number[][] = Array.from({ length: COLUMNS }, () => []);
  r.strings.forEach((h, n) => {
    const p = h.points;
    // Every second point is plenty here
    for (let i = 1; i + 2 < p.length / 2 - 1; i += 2) {
      const ax = p[i * 2]!, ay = p[i * 2 + 1]!, bx = p[i * 2 + 4]!, by = p[i * 2 + 5]!;
      for (let c = column(Math.min(ax, bx)); c <= column(Math.max(ax, bx)); c++) columns[c]!.push(ax, ay, bx, by, n);
    }
  });
  // Four steps in one go are exact for a ball that only falls. A panel needs every step
  const leap = b.panel ? 1 : 4;
  const tied = knot ? [r.strings.indexOf(knot.a), r.strings.indexOf(knot.b)] : [];
  return (vx, vy) => {
    const s = { x: b.ox, y: b.oy, vx, vy }, face = { ...b }, skipped = new Set<number>(), crossed = new Set<number>();
    let top = s.y, banked = false, threads = false, lastX = s.x, lastY = s.y;
    for (let i = leap; i < 3 * HZ && s.y > -1 && s.x > -1; i += leap) {
      const before = (s.x - b.tx) * face.nx + (s.y - b.ty) * face.ny, px = s.x, py = s.y;
      if (b.spin) Object.assign(face, turn(face, leap));
      fly(s, ball, b, STEP * leap);
      if (b.panel && bounceOffPanel(s, ball.radius, b.panel)) banked = true;
      if (s.y > top) top = s.y;
      if (knot && !threads) {
        // The closest it comes on this short stretch
        const lx = s.x - px, ly = s.y - py, at = Math.max(0, Math.min(1, ((knot.x - px) * lx + (knot.y - py) * ly) / (lx * lx + ly * ly || 1)));
        const dx = px + lx * at - knot.x, dy = py + ly * at - knot.y, near = ball.radius + KNOT_REACH;
        if (dx * dx + dy * dy < near * near) {
          threads = true;
          for (const n of tied) crossed.add(n);
        }
      }
      const after = (s.x - b.tx) * face.nx + (s.y - b.ty) * face.ny, falls = b.spin ? before * after <= 0 : before > 0 && after <= 0;
      if (falls) {
        const k = before / (before - after || 1), hx = px + (s.x - px) * k - b.tx, hy = py + (s.y - py) * k - b.ty, off = Math.abs(hx * face.ny - hy * face.nx);
        if (off < reach) {
          const steep = Math.abs(s.vx * face.nx + s.vy * face.ny) / Math.sqrt(s.vx * s.vx + s.vy * s.vy);
          return { skips: skipped.size, crossed: crossed.size, threads, top, banked, time: i * STEP, room: steep * (reach - off) - ball.radius };
        }
      }
      if (i % 4) continue;
      const rx = s.x - lastX, ry = s.y - lastY;
      const least = Math.min(lastY, s.y) - ball.radius, most = Math.max(lastY, s.y);
      let first = 2, nx = 0, ny = 0, on = -1;
      for (let c = column(Math.min(lastX, s.x)); c <= column(Math.max(lastX, s.x)); c++) {
        const list = columns[c]!;
        for (let j = 0; j < list.length; j += 5) {
          const ay = list[j + 1]!, end = list[j + 3]!;
          if ((ay < least && end < least) || (ay > most && end > most)) continue;
          const n = list[j + 4]!, ax = list[j]!, sx = list[j + 2]! - ax, sy = end - ay, den = rx * sy - ry * sx;
          if (den * den < 1e-12) continue;
          // Once for the middle of the ball, which crosses, and once for its belly, which skips
          for (let belly = 0; belly < 2; belly++) {
            if (belly ? s.vy >= 0 || skipped.has(n) : crossed.has(n)) continue;
            const qx = ax - lastX, qy = ay - lastY + belly * ball.radius, u = (qx * sy - qy * sx) / den, w = (qx * ry - qy * rx) / den;
            if (u < 0 || u > 1 || w < 0 || w > 1) continue;
            if (!belly) crossed.add(n);
            else if (u < first) {
              const long = Math.sqrt(sx * sx + sy * sy) * (sx > 0 ? 1 : -1);
              [first, nx, ny, on] = [u, -sy / long, sx / long, n];
            }
          }
        }
      }
      if (on >= 0 && skim(s, nx, ny, how)) {
        s.x = lastX + rx * first;
        s.y = lastY + ry * first;
        skipped.add(on);
        crossed.add(on);
      }
      lastX = s.x;
      lastY = s.y;
    }
    return null;
  };
}
