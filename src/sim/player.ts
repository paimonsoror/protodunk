import { AIM_SCALE, GRAVITY, KNOT_BONUS, KNOT_REACH, RING_RADIUS } from './constants.ts';
import { arrive } from './flight.ts';
import { RINGS } from './rings.ts';
import { crosses } from './strings.ts';
import type { Rng } from './rng.ts';
import type { Round } from './round.ts';

export interface Plan {
  vx: number;
  vy: number;
  /** Strings this arc would cross. */
  crossed: number;
  /** Passes through the lit knot. */
  threads: boolean;
  /** Space left around the ball as it enters the ring. */
  room: number;
}
/** read weighs strings against risk, safe ignores strings, casual picks any arc that fits, greedy always takes the biggest prize. */
export type Style = 'read' | 'safe' | 'casual' | 'greedy';

/** Finds the sideways speed that lands in the centre of the ring for a given upward speed. */
function solve(r: Round, vy: number): Plan | null {
  const { ball, board: b } = r;
  const g = GRAVITY * ball.gravity;
  let vx = ((b.tx - b.ox) * g) / (vy + Math.sqrt(Math.max(vy * vy - 2 * g * (b.ty - b.oy), 0.01)));
  for (let k = 0; k < 8; k++) {
    const a = arrive(ball, b, vx, vy);
    if (!a) return null;
    const miss = a.x - b.tx;
    if (Math.abs(miss) < 0.012) {
      if (a.top > (ball.ceiling ? 7.75 - ball.radius : 7.8) || vx * vx + vy * vy > r.maxSpeed * r.maxSpeed) return null;
      const steep = -(a.vx * b.nx + a.vy * b.ny) / Math.sqrt(a.vx * a.vx + a.vy * a.vy);
      const ring = RINGS[b.ring];
      if (steep < (ring.wall ? 0.76 : 0.15)) return null;
      return { vx, vy, crossed: 0, threads: false, room: RING_RADIUS * ring.size * steep - ball.radius };
    }
    vx -= miss / a.time;
  }
  return null;
}

function countCrossed(r: Round, p: Plan): void {
  const path: number[] = [];
  arrive(r.ball, r.board, p.vx, p.vy, path);
  let count = 0;
  if (r.knot) {
    const reach = r.ball.radius + KNOT_REACH / 2;
    for (let i = 0; i + 3 < path.length && !p.threads; i += 2) {
      const x = path[i]!, y = path[i + 1]!, dx = path[i + 2]! - x, dy = path[i + 3]! - y;
      const u = Math.max(0, Math.min(1, ((r.knot.x - x) * dx + (r.knot.y - y) * dy) / (dx * dx + dy * dy || 1)));
      const ex = x + dx * u - r.knot.x, ey = y + dy * u - r.knot.y;
      p.threads = ex * ex + ey * ey < reach * reach;
    }
  }
  for (const h of r.strings) {
    for (let i = 2; i + 3 < path.length; i += 2) {
      if (crosses(path[i]!, path[i + 1]!, path[i + 2]!, path[i + 3]!, h.points, 5)) {
        count++;
        break;
      }
    }
  }
  p.crossed = count;
}

export function options(r: Round, tries = 18): Plan[] {
  const { ball, board: b } = r;
  const g = GRAVITY * ball.gravity;
  const low = Math.sqrt(2 * g * (Math.max(b.oy, b.ty) + 0.45 + (RINGS[b.ring].wall ?? 0) - b.oy));
  const high = Math.min(r.maxSpeed * 0.99, Math.sqrt(2 * g * (7.7 - b.oy)) * (1 + ball.drag * 9));
  const found: Plan[] = [];
  for (let i = 0; i < tries; i++) {
    const p = solve(r, low + ((high - low) * i) / (tries - 1));
    if (!p) continue;
    countCrossed(r, p);
    found.push(p);
  }
  const clean = found.filter((p) => p.room > 0.05);
  return clean.length ? clean : found;
}

/** Picks a throw the way a player of this style would. Used by the title screen and the balance checks. */
export function choose(r: Round, style: Style, rng: Rng): Plan | null {
  const all = options(r);
  if (!all.length) return null;
  if (style === 'casual') return all[Math.floor(rng.next() * all.length)]!;
  const pays = (p: Plan) => (r.ball.makePoints + r.ball.stringPoints * p.crossed) * (p.threads ? KNOT_BONUS : 1);
  let best: Plan | null = null;
  let top = -1;
  for (const p of all) {
    const chance = Math.min(1, Math.max(0.05, p.room / 0.4));
    const worth = style === 'safe' ? chance : style === 'greedy' ? pays(p) + chance : chance * pays(p) * rng.range(0.95, 1.05);
    if (worth > top) {
      top = worth;
      best = p;
    }
  }
  return best;
}

const wobble = (rng: Rng): number => (rng.next() + rng.next() + rng.next() - 1.5) * 2;

export function throwPlan(r: Round, p: Plan | null, error: number, rng: Rng): void {
  const e = error * r.ball.pull;
  const vx = (p?.vx ?? -6) + wobble(rng) * e;
  const vy = (p?.vy ?? 9) + wobble(rng) * e;
  r.launch(Math.round(vx * AIM_SCALE), Math.round(vy * AIM_SCALE));
}
