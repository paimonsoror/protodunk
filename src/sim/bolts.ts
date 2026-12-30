import { makeBoard } from './board.ts';
import { AIM_SCALE, GRAVITY, HIGH_ARC, HIGH_BONUS, RING_RADIUS, STEP } from './constants.ts';
import { fly } from './flight.ts';
import type { Plan } from './player.ts';
import type { Round } from './round.ts';
import { strikePay, TOUCH, type Storm } from './storm.ts';

/** Only for the computer player: how strings hang together, and how good a sky is for lightning on the next throw. */

const COLUMNS = 56, LEFT = 1, WIDE = 0.25;
/** A string as its height in each column of the sky, so crossings are quick to find. */
type Line = Float32Array;
function lineOf(points: ArrayLike<number>): Line {
  const line = new Float32Array(COLUMNS).fill(NaN);
  for (let i = 0; i + 3 < points.length; i += 2) {
    const x = points[i]!, y = points[i + 1]!, u = points[i + 2]!, v = points[i + 3]!, from = Math.min(x, u), to = Math.max(x, u);
    for (let c = Math.max(0, Math.ceil((from - LEFT) / WIDE)); c < COLUMNS && LEFT + c * WIDE <= to; c++) line[c] = u === x ? y : y + ((v - y) * (LEFT + c * WIDE - x)) / (u - x);
  }
  return line;
}
function cross(a: Line, b: Line): boolean {
  let was = 0;
  for (let c = 0; c < COLUMNS; c++) {
    const d = a[c]! - b[c]!;
    if (d !== d) continue;
    if (was * d < 0) return true;
    was = d;
  }
  return false;
}
function touches(a: Line, at: { x: number; y: number }): boolean {
  for (let c = Math.max(0, Math.ceil((at.x - TOUCH - LEFT) / WIDE)); LEFT + c * WIDE <= at.x + TOUCH; c++) {
    const dx = LEFT + c * WIDE - at.x, dy = a[c]! - at.y;
    if (dx * dx + dy * dy < TOUCH * TOUCH) return true;
  }
  return false;
}
/** Which strings the lightning would run through, as bits, or 0. links[i] holds the strings that i crosses. */
function routeOf(n: number, links: readonly number[], cloud: number, mast: number): number {
  const from = new Int8Array(n).fill(-1);
  let front = cloud, seen = cloud;
  while (front) {
    for (let i = 0; i < n; i++) if ((front >> i) & (mast >> i) & 1) {
      let used = 0;
      for (let k = i; k >= 0; k = from[k]!) used |= 1 << k;
      return used;
    }
    let next = 0;
    for (let i = 0; i < n; i++) for (let j = 0; (front >> i) & 1 && j < n; j++) if (!((seen >> j) & 1) && (links[i]! >> j) & 1) {
      seen |= 1 << j;
      next |= 1 << j;
      from[j] = i;
    }
    front = next;
  }
  return 0;
}
const count = (bits: number): number => (bits ? (bits & 1) + count(bits >> 1) : 0);

/** Throws like the ones that may come next. Nobody knows the next sky, so the player weighs up a few of them. */
let skies: readonly (readonly { line: Line; worth: number }[])[] | null = null;
const nextThrows = () => (skies ??= Array.from({ length: 12 }, (_, k) => {
  const b = makeBoard(k * 97 + 11, 6);
  return Array.from({ length: 6 }, (_, i) => {
    const low = Math.max(b.oy, b.ty) + 0.5, top = low + (i * (7.4 - low)) / 5, up = Math.sqrt(2 * GRAVITY * (top - b.oy)), down = Math.sqrt(2 * GRAVITY * (top - b.ty)), vx = ((b.tx - b.ox) * GRAVITY) / (up + down);
    const points: number[] = [];
    for (let t = 0; t <= (up + down) / GRAVITY; t += 0.03) points.push(b.ox + vx * t, b.oy + up * t - (GRAVITY * t * t) / 2);
    const room = (RING_RADIUS * -(vx * b.nx - down * b.ny)) / Math.sqrt(vx * vx + down * down) - 0.3;
    return { line: lineOf(points), worth: Math.min(1, Math.max(0.05, room / 0.4)) * (top > HIGH_ARC ? HIGH_BONUS : 1) };
  });
}));

/** What the best next throw is worth on average, with these strings up. */
function promise(r: Round, web: readonly Line[], storm: Storm): number {
  const n = web.length, bit = 1 << n, near = web.map((a, i) => web.reduce((bits, b, j) => bits | (i !== j && cross(a, b) ? 1 << j : 0), 0));
  const mark = (at: Storm['cloud']) => web.reduce((bits, a, i) => bits | (touches(a, at) ? 1 << i : 0), 0);
  const cloud = mark(storm.cloud), mast = mark(storm.mast);
  let sum = 0;
  for (const sky of nextThrows()) {
    let best = 0;
    for (const { line, worth } of sky) {
      const meets = web.reduce((bits, b, i) => bits | (cross(line, b) ? 1 << i : 0), 0);
      const used = routeOf(n + 1, [...near.map((bits, i) => bits | ((meets >> i) & 1 ? bit : 0)), meets], cloud | (touches(line, storm.cloud) ? bit : 0), mast | (touches(line, storm.mast) ? bit : 0));
      best = Math.max(best, worth * (r.ball.makePoints + r.ball.stringPoints * count(meets)) * (used ? strikePay(r.ball.current!, count(used)) : 1));
    }
    sum += best;
  }
  return sum / nextThrows().length;
}

/** For each arc: what lightning multiplies it by, and how much better or worse the sky is for the next throw afterwards. */
export function forecast(r: Round, plans: readonly Plan[]): Map<Plan, { times: number; gain: number }> {
  const storm = r.storm!, all = r.strings.map((h) => lineOf(h.points)), now = promise(r, all.slice(-r.ball.maxStrings + 1), storm), kept = all.slice(-r.ball.maxStrings + 1);
  return new Map(plans.map((p) => {
    const s = { x: r.board.ox, y: r.board.oy, vx: Math.round(p.vx * AIM_SCALE) / AIM_SCALE, vy: Math.round(p.vy * AIM_SCALE) / AIM_SCALE }, path = [s.x, s.y];
    for (let i = 0; i < p.time / STEP / 3; i++) {
      fly(s, r.ball, r.board, STEP * 3);
      path.push(s.x, s.y);
    }
    const web = [...kept, lineOf(path)], n = web.length, bits = (test: (a: Line) => boolean) => web.reduce((sum, a, i) => sum | (test(a) ? 1 << i : 0), 0);
    const used = routeOf(n, web.map((a, i) => web.reduce((sum, b, j) => sum | (i !== j && cross(a, b) ? 1 << j : 0), 0)), bits((a) => touches(a, storm.cloud)), bits((a) => touches(a, storm.mast)));
    return [p, { times: used ? strikePay(r.ball.current!, count(used)) : 1, gain: promise(r, web.filter((_, i) => !((used >> i) & 1)).slice(-r.ball.maxStrings + 1), storm) - now }];
  }));
}
