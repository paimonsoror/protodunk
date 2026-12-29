import { describe, expect, it } from 'vitest';
import { BALLS } from '../src/sim/balls.ts';
import { isFair, makeBoard } from '../src/sim/board.ts';
import { AIM_SCALE } from '../src/sim/constants.ts';
import { marks } from '../src/sim/marks.ts';
import { choose, options, throwPlan, type Plan } from '../src/sim/player.ts';
import { decode, encode, toChallenge, verify } from '../src/sim/replay.ts';
import { Rng } from '../src/sim/rng.ts';
import { Round, type SimEvent } from '../src/sim/round.ts';
import { HOLE_EDGE, TABLE } from '../src/sim/table.ts';

type Of<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>;
const of = <T extends SimEvent['type']>(seen: SimEvent[], type: T) => seen.find((e): e is Of<T> => e.type === type);
const pull = (p: Plan) => [Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE)] as const;

/** Throws arcs that go in, some of them badly, and hands over the round just before and just after each one. */
function shots(ball: string, rounds: number, throws: number, before: (r: Round, x: number, y: number) => (seen: SimEvent[]) => void, slip = 0) {
  for (let seed = 1; seed <= rounds; seed++) {
    const r = new Round(seed * 61, ball, { endless: true }), rng = new Rng(seed);
    for (let i = 0; i < throws; i++) {
      while (r.phase !== 'aim') r.step();
      r.takeEvents();
      const all = options(r, 7), p = all[Math.floor(rng.next() * all.length)] ?? { vx: -6, vy: 9 } as Plan;
      const [x, y] = pull({ ...p, vx: p.vx + rng.range(-slip, slip), vy: p.vy + rng.range(-slip, slip) }), after = before(r, x, y);
      r.launch(x, y);
      const seen: SimEvent[] = [];
      while (r.phase !== 'aim') {
        r.step();
        seen.push(...r.takeEvents());
      }
      after(seen);
    }
  }
}

/** Plays a whole round as the computer player does, with an unsteady hand. */
function whole(ball: string, mode: 'time' | 'balls', seed: number): Round {
  const r = new Round(seed, ball, { mode }), rng = new Rng(seed + 1);
  for (let ready = 0; r.phase !== 'over';) {
    if (r.phase === 'aim' && ready++ > 120) {
      ready = 0;
      throwPlan(r, choose(r, 'read', rng), 0.5, rng);
    }
    r.step();
    r.takeEvents();
  }
  return r;
}

describe('eight ball', () => {
  it('knocks the ring just where the guide said, on every clean shot', () => {
    let clean = 0, potted = 0;
    shots('eight-ball', 40, 12, (r, x, y) => {
      const said = r.knock(x, y);
      return (seen) => {
        const knock = of(seen, 'knock'), score = of(seen, 'score');
        expect(!!knock).toBe(!!score);
        if (!knock || !score || score.grade === 'rim') return;
        clean++;
        if (knock.roll.potted) potted++;
        expect(knock.roll).toEqual(said);
      };
    });
    expect(clean).toBeGreaterThan(300);
    expect(potted).toBeGreaterThan(30);
  });
  it('pays eight times down the hole, and hangs the next ring where this one stopped', () => {
    const met = { potted: 0, past: 0, stopped: 0, missed: 0 };
    shots('eight-ball', 40, 12, (r) => {
      const hole = r.hole!, at = [r.board.tx, r.board.ty];
      return (seen) => {
        const knock = of(seen, 'knock'), now = [r.board.tx, r.board.ty];
        if (!knock) {
          met.missed++;
          expect(now).toEqual(at);
          return expect(r.hole).toEqual(hole);
        }
        met[knock.roll.potted ? 'potted' : knock.past ? 'past' : 'stopped']++;
        expect(of(seen, 'score')!.trick).toBe(knock.roll.potted ? 8 : 1);
        if (knock.roll.potted || knock.past) expect(r.hole).not.toEqual(hole);
        else {
          expect(now).toEqual([knock.roll.x, knock.roll.y]);
          expect(r.hole).toEqual(hole);
        }
      };
    }, 0.6);
    expect(Math.min(met.potted, met.past, met.stopped, met.missed)).toBeGreaterThan(5);
  });
  it('keeps every ring on the table, fair to throw at, clear of the edge of the hole and without a panel', () => {
    shots('eight-ball', 40, 12, (r) => {
      const b = r.board, hole = r.hole!;
      expect(isFair(b)).toBe(true);
      expect(b.panel).toBeNull();
      expect(b.tx).toBeGreaterThanOrEqual(TABLE.left);
      expect(b.tx).toBeLessThanOrEqual(TABLE.right);
      expect(b.ty).toBeGreaterThanOrEqual(TABLE.bottom);
      expect(b.ty).toBeLessThanOrEqual(TABLE.top);
      expect(Math.hypot(b.tx - hole.x, b.ty - hole.y)).toBeGreaterThanOrEqual(HOLE_EDGE);
      expect(options(r, 12).length).toBeGreaterThan(0);
      return () => {};
    });
  });
  it('replays from a link in both modes, and leaves other balls their usual rings', () => {
    for (const mode of ['time', 'balls'] as const) {
      const r = whole('eight-ball', mode, 41);
      expect(r.stats.potted).toBeGreaterThan(0);
      expect(verify(decode(encode(toChallenge(r)))!)).toBe(true);
    }
    for (const b of BALLS.filter((x) => !x.knocks)) {
      const r = new Round(7, b.id);
      expect(r.hole).toBeNull();
      expect(r.knock(-400, 500)).toBeNull();
    }
    expect(new Round(7, 'reed').board).toEqual(makeBoard(7, 0));
  });
});

describe('pebble', () => {
  const HOW = BALLS.find((b) => b.id === 'pebble')!.skims!;
  it('hops off a string it lands on flat, always equally high, and never twice off the same one', () => {
    let hops = 0, cuts = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const r = new Round(seed * 61, 'pebble', { endless: true }), rng = new Rng(seed);
      for (let i = 0; i < 12; i++) {
        while (r.phase !== 'aim') r.step();
        const all = options(r, 7), p = all[Math.floor(rng.next() * all.length)];
        if (!p) break;
        r.takeEvents();
        r.launch(...pull(p));
        while ((r.phase as string) === 'fly') {
          const falling = r.body.vy < 0;
          r.step();
          for (const e of r.takeEvents()) {
            if (e.type === 'cross' && falling && !r.rattled && !r.skips.some((h) => h.id === e.id)) cuts++;
            if (e.type !== 'skip') continue;
            hops++;
            expect(r.body.vy).toBe(HOW.hop);
            expect(e.count).toBe(r.skips.length);
          }
        }
        expect(new Set(r.skips).size).toBe(r.skips.length);
      }
    }
    expect(hops).toBeGreaterThan(80);
    expect(cuts).toBeGreaterThan(20);
  });
  it('doubles the shot with every skip, up to eight times', () => {
    const met = new Set<number>();
    shots('pebble', 40, 14, () => (seen) => {
      const score = of(seen, 'score'), skips = seen.filter((e) => e.type === 'skip').length;
      if (!score) return;
      met.add(Math.min(skips, 3));
      expect(score.trick).toBe([1, 2, 4, 8][Math.min(skips, 3)]);
    });
    expect([...met].sort()).toEqual([0, 1, 2, 3]);
  });
  it('shows every skip where it will really happen, and looking ahead changes nothing', () => {
    let skips = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const r = new Round(seed * 97, 'pebble', { endless: true }), plain = new Round(seed * 97, 'pebble', { endless: true }), rng = new Rng(seed);
      for (let i = 0; i < 12; i++) {
        while (r.phase !== 'aim') [r, plain].forEach((x) => x.step());
        const all = options(r, 7), p = all[Math.floor(rng.next() * all.length)];
        if (!p) break;
        const said: string[] = [], real: string[] = [], ahead = r.rehearse(...pull(p))!;
        r.takeEvents();
        while (ahead.phase === 'fly') ahead.step();
        for (const e of ahead.takeEvents()) if (e.type === 'skip') said.push(`${e.x} ${e.y}`);
        expect(r.takeEvents()).toEqual([]);
        r.launch(...pull(p));
        plain.launch(...pull(p));
        while ((r.phase as string) === 'fly') [r, plain].forEach((x) => x.step());
        for (const e of r.takeEvents()) if (e.type === 'skip') real.push(`${e.x} ${e.y}`);
        // A spinning ring keeps turning while you look, so only what comes before it is promised
        if (!r.board.spin) expect(real).toEqual(said);
        expect(r.score).toBe(plain.score);
        expect(r.body.x).toBe(plain.body.x);
        skips += real.length;
      }
    }
    expect(skips).toBeGreaterThan(60);
  });
  it('marks every skip on the way to a basket, and says the same whether the shot goes in or not', () => {
    let made = 0, missed = 0;
    shots('pebble', 40, 12, (r, x, y) => {
      const said = marks(r, x, y).map((m) => [m.x, m.y]), still = !r.board.spin;
      return (seen) => {
        const real = seen.filter((e): e is Of<'skip'> => e.type === 'skip').map((e) => [e.x, e.y]);
        // Nothing false is ever marked
        if (still) expect(real.slice(0, said.length)).toEqual(said);
        if (!still || !of(seen, 'score')) return void missed++;
        made++;
        expect(real).toEqual(said);
      };
    }, 0.5);
    expect(made).toBeGreaterThan(150);
    expect(missed).toBeGreaterThan(50);
  });
  it('replays from a link in both modes, and no other ball skips', () => {
    for (const mode of ['time', 'balls'] as const) {
      const r = whole('pebble', mode, 43);
      expect(r.stats.skips).toBeGreaterThan(0);
      expect(verify(decode(encode(toChallenge(r)))!)).toBe(true);
    }
    expect(BALLS.filter((b) => b.skims).map((b) => b.id)).toEqual(['pebble']);
    expect(whole('reed', 'time', 43).stats.skips).toBe(0);
  });
});
