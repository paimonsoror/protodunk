import type { Board } from './board.ts';
import { GRAVITY, MAX_SPEED, RING_RADIUS, STEP } from './constants.ts';
import { BOUNCE, bounceOffPanel, directIsOpen, distance, REAL_BOUNCE, THICK, type Panel } from './panel.ts';
import { RINGS } from './rings.ts';
import { Rng, mixSeed } from './rng.ts';

/** A gong beside the ring. A ball that bangs it on the way in is multiplied by what its metal pays. */
export interface Gong extends Panel {
  readonly half: number;
  /** 0 bronze, 1 silver, 2 gold. */
  readonly metal: number;
  /** 0 saucer, 1 plate, 2 door. */
  readonly size: number;
  /** How it rocks. A gong in an older round hangs still and has none. */
  readonly rock?: Rock;
}
export interface Rock {
  /** Where it would hang still. */
  readonly home: Panel;
  /** How far it leans at the end of a swing, as the tangent of half the angle. */
  readonly far: number;
  /** How many steps into its swing it is. */
  readonly beat: number;
}
export interface Gongs {
  /** What a shot off a bronze, a silver and a golden gong is multiplied by. */
  readonly pay: readonly number[];
  /** Half the width of a saucer, a plate and a door. */
  readonly sizes: readonly number[];
  /** How likely a shot off a saucer, a plate and a door is to go in, as a share of the straight shot. The look of a gong is a promise. */
  readonly odds: readonly number[];
  /** How often each size comes in bronze, silver and gold: a row for each size. */
  readonly share: readonly (readonly number[])[];
  /** What is paid for a gong that rings and a ball that then misses, as a share of a plain shot times what the metal pays. */
  readonly miss: number;
  /** How far a bronze, a silver and a golden gong lean at the end of a swing. */
  readonly rocks: readonly number[];
}
type Plate = Panel & { readonly half: number };

/** How high everyday arcs peak: in the middle, and the three that are tried, each a little too far and too short. */
const USUAL = 6.25, PEAKS = [5.6, 6.1, 6.6] as const, SLIPS = [-0.3, 0, 0.3] as const;
/** Good places it looks at before it takes the one that keeps the promise best, and how far off that may be. */
const TRIES = 40, NEAR = 0.02, FAR = 0.08;
/** The first gong of a round rocks this much of the full swing, and every throw adds a little. */
const CALM = 0.55, LOUDER = 0.05;
/** The usual ball. Every gong hangs where that one would want it. */
const BALL = 0.3;
/** Room that each kind of ring gives or takes: a funnel helps a ball in, and a hard edge kicks it out. */
const GIVE = { normal: 0.25, wide: 0.25, tight: 0.25, soft: 0.6, lip: 0.15, hard: 0, spin: 0.25 } as const;
/** What a ring that helps or hinders adds to the odds of a bounce, next to those of the straight shot. */
const RING_ODDS = { normal: 0, wide: 0.032, tight: 0, soft: 0.065, lip: 0.139, hard: 0, spin: 0 } as const;

/** Steps in a swing there and back, for bronze, silver and gold. Each metal keeps its own beat, so it can be learned, but no one moment suits them all. */
export const BEATS = [264, 216, 168] as const;
/** How far above a gong its cords are tied. */
export const ROPE = 1.25;
/** The tangent of half a step's turn for each of those: pi / 264, pi / 216 and pi / 168. */
const TURNS = [0.011900533920234161, 0.014545436094327735, 0.018702136295341835] as const;
/** One swing of each metal. Each step turns a little further without a sine, because phones may round those differently. */
const WAVES: readonly (readonly number[])[] = BEATS.map((beat, metal) => {
  const q = TURNS[metal]!, c = (1 - q * q) / (1 + q * q), s = (2 * q) / (1 + q * q), out: number[] = [];
  let x = 1, y = 0;
  for (let i = 0; i < beat; i++) {
    out.push(y);
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  return out;
});
/** The gong as it hangs some steps from now. */
export function later(g: Gong, steps: number): Gong {
  if (!g.rock) return g;
  const { home, far } = g.rock, wave = WAVES[g.metal]!, beat = (g.rock.beat + steps) % wave.length, q = far * wave[beat]!, c = (1 - q * q) / (1 + q * q), s = (2 * q) / (1 + q * q);
  return { ...g, x: home.x + ROPE * s, y: home.y + ROPE * (1 - c), nx: home.nx * c - home.ny * s, ny: home.nx * s + home.ny * c, rock: { home, far, beat } };
}
/** Sets a gong rocking, as far as its metal and this throw ask for, or less where it would block the straight way, hit the rim or leave the screen. */
export function rocking(b: Board, g: Gong, how: Gongs, index: number): Gong {
  const edge = RING_RADIUS * RINGS[b.ring].size + 0.07, { x, y, nx, ny } = g, beat = BEATS[g.metal]!, full = how.rocks[g.metal]! * Math.min(1, CALM + index * LOUDER);
  for (const part of [1, 0.8, 0.6, 0.4, 0.2]) {
    const free = { ...g, rock: { home: { x, y, nx, ny }, far: full * part, beat: 0 } };
    const fits = [beat / 4, (beat * 3) / 4].every((k) => {
      const e = later(free, k);
      if (e.y + Math.abs(e.nx) * e.half > 7.7 || e.x - Math.abs(e.ny) * e.half < 0.05) return false;
      return distance(e, b.tx + b.ny * edge, b.ty - b.nx * edge) > 0.7 && distance(e, b.tx - b.ny * edge, b.ty + b.nx * edge) > 0.7 && directIsOpen(b, e);
    });
    if (fits) return free;
  }
  return { ...g, rock: { home: { x, y, nx, ny }, far: full * 0.1, beat: 0 } };
}

/** No gong hangs beside a ring that turns, so that one is a wide one here. */
export const still = (b: Board): Board => (b.spin ? { ...b, spin: 0, ring: 'wide', panel: null } : { ...b, panel: null });

/** How well everyday throws at the middle of a gong do, from 0 to 1. */
function everyday(b: Board, g: Plate, px: number, py: number): number {
  const wide = RING_RADIUS * RINGS[b.ring].size, give = GIVE[b.ring], reach = g.half + 0.5;
  let good = 0;
  for (const peak of PEAKS) {
    const top = Math.max(peak, py + 0.1, b.oy + 0.1), up = Math.sqrt(2 * GRAVITY * (top - b.oy)), side = ((px - b.ox) * GRAVITY) / (up + Math.sqrt(2 * GRAVITY * (top - py)));
    for (const i of SLIPS) for (const j of SLIPS) {
      // Nothing can happen before it comes near the gong
      const vx = side + i, vy = up + j, from = Math.floor(Math.max(0, (b.ox - g.x - reach) / -vx) / STEP) * STEP;
      const s = { x: b.ox + vx * from, y: b.oy + vy * from - (GRAVITY * from * from) / 2, vx, vy: vy - GRAVITY * from };
      let rang = false;
      for (let t = 0; t < 300; t++) {
        const x = s.x, y = s.y;
        s.x += s.vx * STEP;
        s.y += (s.vy - (GRAVITY * STEP) / 2) * STEP;
        s.vy -= GRAVITY * STEP;
        if (bounceOffPanel(s, BALL, g)) rang = true;
        const before = (x - b.tx) * b.nx + (y - b.ty) * b.ny, after = (s.x - b.tx) * b.nx + (s.y - b.ty) * b.ny;
        if (before > 0 && after <= 0) {
          const k = before / (before - after), off = Math.abs((x + (s.x - x) * k - b.tx) * b.ny - (y + (s.y - y) * k - b.ty) * b.nx);
          if (off < wide + 0.9) {
            const steep = -(s.vx * b.nx + s.vy * b.ny) / Math.sqrt(s.vx * s.vx + s.vy * s.vy);
            if (rang) good += Math.max(0, Math.min(1, ((wide + 0.07 - off) * steep - 0.375 + give) / 0.4));
            break;
          }
        }
        if ((s.vy < 0 && s.y < b.ty - 1.5) || s.x < b.tx - 4) break;
      }
    }
  }
  return good / 27;
}
/** The odds of someone who throws like that and misjudges a bounce now and then, as a share of the straight shot. Fitted to two thousand gongs. */
function oddsOf(b: Board, g: Plate, px: number, py: number): number {
  const dx = g.x - b.tx, dy = g.y - b.ty;
  return 0.399 + 0.483 * everyday(b, g, px, py) + 0.146 * g.half - 0.221 * b.nx * b.nx - 0.111 * Math.sqrt(dx * dx + dy * dy) + 0.019 * (b.ox - b.tx) + RING_ODDS[b.ring];
}
/** Which size and metal hangs here, by how often each comes. */
function draw(share: Gongs['share'], rng: Rng): [size: number, metal: number] {
  let all = 0;
  for (const row of share) for (const w of row) all += w;
  let left = rng.next() * all;
  for (let size = 0; size < 3; size++) for (let metal = 0; metal < 3; metal++) if ((left -= share[size]![metal]!) < 0) return [size, metal];
  return [2, 2];
}
/**
 * Hangs a gong where a throw that bangs it drops into the middle of the ring, and where the ring can still be reached without it.
 * Of some such places it takes the one whose odds come closest to what its size promises, so that the look of a gong tells how hard it is.
 * If no place keeps the promise, the next size has a go. The same seed gives everyone the same gongs. Null if there is no room for one.
 */
export function hangGong(b: Board, how: Gongs, seed: number, index: number): Gong | null {
  const rng = new Rng(mixSeed(seed ^ 0x90a6, index)), edge = RING_RADIUS * RINGS[b.ring].size + 0.07, [first, metal] = draw(how.share, rng), turn = first === 2 ? -1 : 1;
  for (let k = 0; k < 3; k++) {
    const size = (first + k * turn + 3) % 3, half = how.sizes[size]!, want = how.odds[size]!;
    let best: Gong | null = null, gap = FAR, places = 0;
    for (let n = 0; n < 1000 && places < TRIES && gap > NEAR; n++) {
      const px = b.tx + rng.range(-2.7, 1), py = b.ty + rng.range(0.7, 2.5), apex = rng.range(USUAL - 0.35, USUAL + 0.35);
      if (px < 0.7 || py > apex - 0.1) continue;
      const up = Math.sqrt(2 * GRAVITY * (apex - b.oy)), time = (up + Math.sqrt(2 * GRAVITY * (apex - py))) / GRAVITY, vx = (px - b.ox) / time, vy = up - GRAVITY * time;
      if (vx * vx + up * up > (MAX_SPEED - 1) * (MAX_SPEED - 1)) continue;
      let last = 0;
      for (let t = 0.16; t < 0.8; t += 0.01) {
        // The way it has to leave the gong to drop into the ring, and the lean that sends it there
        const wx = (b.tx - px) / t, wy = (b.ty - py) / t + (GRAVITY * t) / 2, dx = wx - vx, dy = wy - vy, far = Math.sqrt(dx * dx + dy * dy), nx = dx / far, ny = dy / far;
        const off = -(vx * nx + vy * ny) * (1 + BOUNCE) - far, found = last !== 0 && off * last < 0;
        last = off;
        if (!found || far < REAL_BOUNCE || (nx < 0.25 && ny > -0.5)) continue;
        const endVy = wy - GRAVITY * t;
        if (-(wx * b.nx + endVy * b.ny) / Math.sqrt(wx * wx + endVy * endVy) < 0.74) continue;
        const g: Gong = { x: px - nx * (BALL + THICK), y: py - ny * (BALL + THICK), nx, ny, half, metal, size };
        if (g.y + Math.abs(nx) * half > 7.5 || g.x - Math.abs(ny) * half < 0.2) continue;
        // Leave room for the biggest ball between the gong and the rim
        if (distance(g, b.tx + b.ny * edge, b.ty - b.nx * edge) < 0.82 || distance(g, b.tx - b.ny * edge, b.ty + b.nx * edge) < 0.82) continue;
        places++;
        const miss = Math.abs(oddsOf(b, g, px, py) - want);
        if (miss >= gap || !directIsOpen(b, g)) continue;
        gap = miss;
        best = g;
      }
    }
    if (best) return best;
  }
  return null;
}
