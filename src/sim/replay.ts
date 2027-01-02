import { BALLS } from './balls.ts';
import { HZ } from './constants.ts';
import { ROUND_TICKS, Round, type Mode, type OldRules, type Throw } from './round.ts';

/** A whole round small enough to fit in a link. */
export interface Challenge {
  seed: number;
  ballId: string;
  mode: Mode;
  score: number;
  throws: Throw[];
  /** The older rules this round was played under, if any. */
  rules?: OldRules;
}

/** Raise this whenever a rule or a ball changes. Links from older rules are ignored, unless a round can still follow them. */
const VERSION = 12;
const STILL_PLAYS: readonly number[] = [3, 4, 5, 6, 7, 8, 9, 10, 11] satisfies OldRules[];
const MOST_THROWS = 400;
const LONGEST = 8192;
/** Checking a link replays all of it, so very long runs cannot be shared. */
const LONGEST_TICKS = 30 * 60 * HZ;
const longest = (mode: Mode) => (mode === 'time' ? ROUND_TICKS : LONGEST_TICKS);
export const canShare = (c: Challenge): boolean => c.throws.length <= MOST_THROWS && (c.throws[c.throws.length - 1]?.tick ?? 0) <= longest(c.mode);

export const toChallenge = (r: Round): Challenge => ({ seed: r.seed, ballId: r.ballId, mode: r.mode, score: r.score, throws: r.throws.map((t) => ({ ...t })) });

export function encode(c: Challenge): string {
  const out: number[] = [c.rules ?? VERSION];
  const put = (n: number) => {
    while (n > 127) {
      out.push((n % 128) | 128);
      n = Math.floor(n / 128);
    }
    out.push(n);
  };
  const signed = (n: number) => put(n < 0 ? -n * 2 - 1 : n * 2);
  put(c.seed);
  put(c.ballId.length);
  for (const ch of c.ballId) out.push(ch.charCodeAt(0));
  put(c.mode === 'balls' ? 1 : 0);
  put(c.score);
  put(c.throws.length);
  let last = 0;
  for (const t of c.throws) {
    put(t.tick - last);
    signed(t.x);
    signed(t.y);
    put(t.tap + 1);
    last = t.tick;
  }
  return btoa(String.fromCharCode(...out)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/** Reads a link from anywhere, including a damaged or hostile one. Anything unexpected gives null. */
export function decode(text: string): Challenge | null {
  if (!text || text.length > LONGEST || !/^[\w-]+$/.test(text)) return null;
  let raw: string;
  try {
    raw = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  } catch {
    return null;
  }
  let at = 0;
  let bad = false;
  const byte = () => {
    if (at >= raw.length) bad = true;
    return raw.charCodeAt(at++) || 0;
  };
  const get = () => {
    let n = 0;
    let scale = 1;
    for (let i = 0; i < 6; i++) {
      const b = byte();
      n += (b & 127) * scale;
      if (b < 128) return n;
      scale *= 128;
    }
    bad = true;
    return 0;
  };
  const signed = () => {
    const n = get();
    return n % 2 ? -(n + 1) / 2 : n / 2;
  };
  const version = byte();
  if (version !== VERSION && !STILL_PLAYS.includes(version)) return null;
  const seed = get();
  const length = get();
  if (bad || length > 40 || seed > 0xffffffff) return null;
  let ballId = '';
  for (let i = 0; i < length; i++) ballId += String.fromCharCode(byte());
  const kind = get();
  const mode: Mode = kind ? 'balls' : 'time';
  const score = get();
  const count = get();
  if (bad || kind > 1 || count > MOST_THROWS || !BALLS.some((b) => b.id === ballId)) return null;
  const throws: Throw[] = [];
  let tick = 0;
  for (let i = 0; i < count; i++) {
    tick += get();
    const x = signed();
    const y = signed();
    const tap = get() - 1;
    if (bad || tick > longest(mode) || Math.abs(x) > 4096 || Math.abs(y) > 4096) return null;
    throws.push({ tick, x, y, tap });
  }
  return at === raw.length ? { seed, ballId, mode, score, throws, ...(version !== VERSION && { rules: version as OldRules }) } : null;
}

/** Plays a recorded round again, one step at a time, alongside a live one. */
export class Replay {
  readonly round: Round;
  private next = 0;
  private readonly throws: readonly Throw[];
  constructor(c: Challenge) {
    this.round = new Round(c.seed, c.ballId, { mode: c.mode, rules: c.rules });
    this.throws = c.throws;
  }
  step(): void {
    const r = this.round;
    // Two pulls of a volley can share a step if the phone stalls for a moment
    for (let t = this.throws[this.next]; t && r.phase === 'aim' && t.tick === r.tick; t = this.throws[this.next]) {
      if ((t.tap === 0) !== r.raised) r.raise();
      if (!r.launch(t.x, t.y)) break;
      this.next++;
    }
    const now = this.throws[this.next - 1];
    if (now && r.phase === 'fly' && now.tap === r.flightTicks) r.tap();
    r.step();
    r.takeEvents();
  }
}

/** Replays the whole round. A score only counts if the throws really produce it. */
export function verify(c: Challenge): boolean {
  const p = new Replay(c);
  for (let i = 0; i < longest(c.mode) + 1200 && p.round.phase !== 'over'; i++) p.step();
  return p.round.phase === 'over' && p.round.score === c.score;
}
