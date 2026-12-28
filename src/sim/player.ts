import { AIM_SCALE, BANK_BONUS, FAST_BONUS, FAST_THROW, GRAVITY, HIGH_ARC, HIGH_BONUS, HZ, KNOT_BONUS, KNOT_REACH, RING_RADIUS } from './constants.ts';
import { turn } from './board.ts';
import { arrive, type Arrival } from './flight.ts';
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
  /** What a bank, a high arc or a fast shot would multiply the points by. */
  bonus: number;
  banked: boolean;
}
/** read weighs strings against risk, safe ignores strings, casual picks any arc that fits, greedy always takes the biggest prize. */
export type Style = 'read' | 'safe' | 'casual' | 'greedy';

/** Turns an arc that lands in the ring into a plan, or null if this ball could not make it. */
function judge(r: Round, vx: number, vy: number, a: Arrival): Plan | null {
  const { ball, board: b } = r;
  if (a.top > (ball.ceiling ? 7.75 - ball.radius : 7.8) || vx * vx + vy * vy > r.maxSpeed * r.maxSpeed) return null;
  const face = turn(b, Math.round(a.time * HZ));
  let steep = -(a.vx * face.nx + a.vy * face.ny) / Math.sqrt(a.vx * a.vx + a.vy * a.vy);
  if (b.spin) steep = Math.abs(steep);
  const ring = RINGS[b.ring];
  if (steep < (ring.wall ? 0.76 : 0.15)) return null;
  const bonus = (a.top > HIGH_ARC + 0.1 ? HIGH_BONUS : 1) * (Math.abs(vx) > FAST_THROW + 0.2 ? FAST_BONUS : 1) * (a.banked ? BANK_BONUS : 1);
  return { vx, vy, bonus, banked: a.banked, crossed: 0, threads: false, room: RING_RADIUS * ring.size * steep - ball.radius };
}

/** Finds a throw that reaches the ring off the panel for a given upward speed. */
function solveBank(r: Round, vy: number, rising: boolean): Plan | null {
  const { ball, board: b } = r;
  const p = b.panel;
  const g = GRAVITY * ball.gravity;
  const fall = vy * vy - 2 * g * ((p?.y ?? 99) - b.oy);
  if (!p || fall < 0) return null;
  let x0 = (p.x - b.ox) / ((vy + (rising ? -1 : 1) * Math.sqrt(fall)) / g);
  let a = arrive(ball, b, x0, vy);
  if (!a?.banked) return null;
  let e0 = a.x - b.tx;
  let x1 = x0 * 1.01;
  for (let k = 0; k < 7; k++) {
    a = arrive(ball, b, x1, vy);
    if (!a?.banked) return null;
    const e1 = a.x - b.tx;
    if (Math.abs(e1) < 0.02) return judge(r, x1, vy, a);
    if (e1 === e0) return null;
    const next = x1 - (e1 * (x1 - x0)) / (e1 - e0);
    x0 = x1;
    e0 = e1;
    x1 = Math.max(x0 - 0.8, Math.min(x0 + 0.8, next));
  }
  return null;
}

/** Finds the sideways speed that lands in the centre of the ring for a given upward speed. */
function solve(r: Round, vy: number): Plan | null {
  const { ball, board: b } = r;
  const g = GRAVITY * ball.gravity;
  let vx = ((b.tx - b.ox) * g) / (vy + Math.sqrt(Math.max(vy * vy - 2 * g * (b.ty - b.oy), 0.01)));
  for (let k = 0; k < 8; k++) {
    const a = arrive(ball, b, vx, vy);
    if (!a) return null;
    const miss = a.x - b.tx;
    if (Math.abs(miss) < 0.012) return judge(r, vx, vy, a);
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
  for (let i = 0; b.panel && i < tries * 2; i++) {
    const p = solveBank(r, low + ((high - low) * (i >> 1)) / (tries - 1), i % 2 === 1);
    if (!p) continue;
    countCrossed(r, p);
    found.push(p);
  }
  const clean = found.filter((p) => p.room > 0.05);
  return clean.length ? clean : found;
}

/** Picks a throw the way a player of this style would. Used by the title screen and the balance checks. */
export function choose(r: Round, style: Style, rng: Rng, tries = 18): Plan | null {
  const all = options(r, tries);
  if (!all.length) return null;
  if (style === 'casual') return all[Math.floor(rng.next() * all.length)]!;
  const pays = (p: Plan) => (r.ball.makePoints + r.ball.stringPoints * p.crossed) * (p.threads ? KNOT_BONUS : 1) * p.bonus;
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
