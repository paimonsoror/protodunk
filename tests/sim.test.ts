import { describe, expect, it } from 'vitest';
import { BALLS, FAMILIES } from '../src/sim/balls.ts';
import { makeBoard, makeSecond, PAIR_GAP } from '../src/sim/board.ts';
import { AIM_SCALE, BEAM_SPEED, BRAVE_BONUS, HZ, RING_RADIUS, STEP } from '../src/sim/constants.ts';
import { arrive, fly } from '../src/sim/flight.ts';
import { choose, options, throwPlan, type Plan } from '../src/sim/player.ts';
import { decode, encode, Replay, toChallenge, verify } from '../src/sim/replay.ts';
import { RINGS } from '../src/sim/rings.ts';
import { Rng } from '../src/sim/rng.ts';
import { BOUNCE_PAY, ROUND_TICKS, Round, type SimEvent } from '../src/sim/round.ts';
import { RUN_PAY } from '../src/sim/run-pay.ts';

function playRound(seed: number, ballId: string, error = 0.3, rules?: 3 | 4): Round {
  const r = new Round(seed, ballId, { rules });
  const rng = new Rng(seed + 1);
  let ready = 0;
  while (r.phase !== 'over') {
    if (r.phase === 'aim' && ready++ > 90) {
      // A few candidate arcs are plenty here, and keep the tests quick
      const all: Plan[] = options(r, 4);
      throwPlan(r, all[Math.floor(rng.next() * all.length)] ?? null, error, rng);
      ready = 0;
    }
    if (r.phase === 'fly' && r.ball.tap && rng.next() < 0.02) r.tap();
    r.step();
    r.takeEvents();
  }
  return r;
}

/** Plays exact shots until one drops, and returns the scoring event. */
function perfectShot(r: Round): Extract<SimEvent, { type: 'score' }> {
  for (let i = 0; i < 20; i++) {
    const plan = options(r).sort((a, b) => b.room - a.room)[0]!;
    r.launch(Math.round(plan.vx * AIM_SCALE), Math.round(plan.vy * AIM_SCALE));
    while (r.phase !== 'aim') {
      r.step();
      const s = r.takeEvents().find((e) => e.type === 'score');
      if (s) return s;
    }
  }
  throw new Error('never scored');
}

describe('balls', () => {
  it('has 70 different balls: at least 5 in each family, 24 for launch and 16 in the prototype', () => {
    expect(new Set(BALLS.map((b) => b.id)).size).toBe(70);
    expect(BALLS.filter((b) => b.stage !== 'later')).toHaveLength(24);
    expect(BALLS.filter((b) => b.stage === 'prototype')).toHaveLength(16);
    for (const f of Object.keys(FAMILIES)) {
      expect(BALLS.filter((b) => b.family === f).length).toBeGreaterThanOrEqual(5);
      expect(BALLS.filter((b) => b.family === f && b.stage !== 'later').length).toBeGreaterThanOrEqual(1);
    }
    expect(BALLS.filter((b) => b.stage === 'prototype').map((b) => b.name).sort()).toEqual(['Basketball', 'Bounce pass', 'Buzzer beater', 'Comet', 'Drift', 'Firecracker', 'Goat', 'Laser', 'Lodestone', 'Loudmouth', 'Magpie', 'Piggy', 'Plumb', 'Puffer', 'Reed', 'Skip']);
    const rules = BALLS.map(({ id: _i, name: _n, look: _l, strength: _s, weakness: _w, family: _f, stage: _t, makePoints: _m, stringPoints: _p, ...traits }) => JSON.stringify(traits));
    expect(new Set(rules).size).toBe(70);
  });
  it('never pays any ball less in 5 balls than in 75 seconds', () => {
    for (const b of BALLS) expect(RUN_PAY[b.id], b.id).toBeGreaterThanOrEqual(1);
  });
  it.each(BALLS.map((b) => b.id))('%s fits a plain ring and scores when aimed exactly', (id) => {
    const r = new Round(5, id, { endless: true });
    expect(r.ball.radius).toBeLessThan(RING_RADIUS);
    let made = 0;
    for (let i = 0; i < 12; i++) {
      const plan = options(r).sort((a, b) => b.room - a.room)[0];
      expect(plan).toBeDefined();
      r.launch(Math.round(plan!.vx * AIM_SCALE), Math.round(plan!.vy * AIM_SCALE));
      do {
        r.step();
        if (r.takeEvents().some((e) => e.type === 'score')) made++;
      } while (r.phase !== 'aim');
    }
    expect(made).toBeGreaterThanOrEqual(10);
  });
});

describe('fairness', () => {
  it('gives every ball the same rings in the same order', () => {
    const boards = Array.from({ length: 40 }, (_, i) => makeBoard(77, i));
    for (const id of ['pea', 'planetoid', 'drift']) {
      const r = new Round(77, id, { endless: true });
      for (let i = 0; i < 40; i++) {
        expect(r.board).toEqual(boards[i]);
        r.launch(200, 100);
        while (r.phase !== 'aim') r.step();
      }
    }
  });
  it('starts with three plain rings', () => {
    for (let s = 0; s < 50; s++) for (let i = 0; i < 3; i++) expect(makeBoard(s, i).ring).toBe('normal');
  });
  it('draws the guide along the path the ball really takes', () => {
    for (const b of BALLS.filter((x) => !x.walls && !x.ceiling && !x.straight)) {
      const r = new Round(9, b.id, { endless: true });
      const plan = options(r)[0]!;
      const x = Math.round(plan.vx * AIM_SCALE), y = Math.round(plan.vy * AIM_SCALE);
      const guide = { x: r.board.ox, y: r.board.oy, vx: x / AIM_SCALE, vy: y / AIM_SCALE };
      r.launch(x, y);
      for (let i = 0; i < 40 / (b.rush ?? 1); i++) {
        for (let k = 0; k < (b.rush ?? 1); k++) fly(guide, b, r.board, STEP);
        r.step();
        expect(r.body.x).toBe(guide.x);
        expect(r.body.y).toBe(guide.y);
      }
    }
  });
});

describe('scoring', () => {
  it('pays a perfect swish 3 x the make points, and grows the streak', () => {
    const r = new Round(3, 'reed', { endless: true });
    const s = perfectShot(r);
    expect(s.grade).toBe('perfect');
    expect(s.points).toBe(Math.round(30 * (s.high ? 1.5 : 1) * (s.fast ? 1.25 : 1)));
    expect(r.streak).toBe(1);
    expect(r.multiplier).toBe(1.5);
  });
  it('leaves a string for each make and never more than the ball can hold', () => {
    const r = new Round(4, 'reed', { endless: true });
    for (let i = 0; i < 9; i++) {
      perfectShot(r);
      while (r.phase !== 'aim') r.step();
      expect(r.strings.length).toBe(Math.min(i + 1, 5));
    }
    expect(r.drawing.length).toBeGreaterThanOrEqual(9);
  });
  it('keeps strings but ends the streak on a miss', () => {
    const r = new Round(4, 'reed', { endless: true });
    perfectShot(r);
    while (r.phase !== 'aim') r.step();
    r.launch(150, 60);
    while (r.phase !== 'aim') r.step();
    expect(r.streak).toBe(0);
    expect(r.strings).toHaveLength(1);
  });
  it.each([[undefined, 1.5], [4, 2]] as const)('pays half as much again for the lit knot, or double under older rules (%s)', (rules, knot) => {
    let seen = 0;
    for (let seed = 0; seed < 30 && seen < 5; seed++) {
      const r = new Round(seed, 'reed', { endless: true, rules });
      const rng = new Rng(seed);
      for (let i = 0; i < 25; i++) {
        const before = r.multiplier;
        const plan = choose(r, 'greedy', rng);
        throwPlan(r, plan, 0, rng);
        do {
          r.step();
          for (const e of r.takeEvents()) if (e.type === 'score' && e.threaded && e.grade !== 'rim') {
            const q = e.grade === 'perfect' ? 3 : 2;
            const bonus = { normal: 1, wide: 1, soft: 1, tight: 1.5, lip: 1.25, hard: 1.25, spin: 1.5 }[r.board.ring];
            const extra = (e.high ? 1.5 : 1) * (e.fast ? 1.25 : 1) * (e.banked ? 2 : 1);
            expect(e.points).toBe(Math.round(q * (10 + 10 * e.crossed) * bonus * before * knot * extra));
            seen++;
          }
        } while (r.phase !== 'aim');
      }
    }
    expect(seen).toBeGreaterThanOrEqual(5);
  });
});

describe('round', () => {
  it('lasts 75 seconds', () => {
    const r = new Round(1, 'reed');
    while (r.phase !== 'over') r.step();
    expect(r.tick).toBe(75 * HZ);
  });
  it('counts a ball already in the air at the buzzer', () => {
    const r = new Round(3, 'reed');
    while (r.tick < ROUND_TICKS - 20) r.step();
    const plan = options(r).sort((a, b) => b.room - a.room)[0]!;
    r.launch(Math.round(plan.vx * AIM_SCALE), Math.round(plan.vy * AIM_SCALE));
    r.takeEvents();
    const seen: SimEvent[] = [];
    while (r.phase !== 'over') {
      r.step();
      seen.push(...r.takeEvents());
    }
    expect(seen.find((e) => e.type === 'score')).toMatchObject({ buzzer: true });
    expect(r.score).toBeGreaterThan(0);
    expect(r.launch(-400, 600)).toBe(false);
  });
  it('ignores taps, tiny pulls and broken numbers', () => {
    const r = new Round(1, 'reed');
    expect(r.launch(10, 10)).toBe(false);
    expect(r.launch(NaN, 600)).toBe(false);
    expect(r.launch(-400.5, 600)).toBe(false);
    expect(r.launch(Infinity, 600)).toBe(false);
    expect(r.phase).toBe('aim');
    r.launch(-400, 600);
    expect(r.launch(-400, 600)).toBe(false);
    expect(r.tap()).toBe(false);
  });
  it('lets a Mover act once per throw', () => {
    const r = new Round(1, 'frog');
    r.launch(-300, 500);
    for (let i = 0; i < 30; i++) r.step();
    expect(r.tap()).toBe(true);
    expect(r.tap()).toBe(false);
  });
});

describe('high arcs and fast shots', () => {
  /** One throw on a fresh board, returning its score event. */
  const shoot = (seed: number, want: (p: Plan) => boolean) => {
    const r = new Round(seed, 'reed', { endless: true });
    const p = options(r, 30).find(want);
    if (!p) return null;
    r.launch(Math.round(p.vx * 64), Math.round(p.vy * 64));
    while (r.phase === 'fly') r.step();
    const e = r.takeEvents().find((x) => x.type === 'score');
    return e?.type === 'score' ? { e, r } : null;
  };
  const QUALITY = { miss: 0, rim: 1, swish: 2, perfect: 3 };
  const seeds = Array.from({ length: 60 }, (_, i) => i * 97 + 3);

  it('pays ×1.5 for a high arc and ×1.25 for a fast shot', () => {
    let highs = 0, fasts = 0, plain = 0;
    for (const s of seeds) {
      for (const want of [(p: Plan) => p.bonus === 1.5, (p: Plan) => p.bonus === 1.25, (p: Plan) => p.bonus === 1]) {
        const made = shoot(s, want);
        if (!made) continue;
        const { e, r } = made;
        expect(e.points).toBe(Math.round(QUALITY[e.grade] * 10 * (e.high ? 1.5 : 1) * (e.fast ? 1.25 : 1)));
        expect([r.stats.highs, r.stats.fasts]).toEqual([Number(e.high), Number(e.fast)]);
        if (e.high) highs++;
        else if (e.fast) fasts++;
        else plain++;
      }
    }
    expect(highs).toBeGreaterThan(20);
    expect(fasts).toBeGreaterThan(10);
    expect(plain).toBeGreaterThan(20);
  });
  it('forgets both bonuses before the next throw', () => {
    const r = new Round(3, 'reed', { endless: true });
    r.launch(-40, 950);
    while (r.phase !== 'aim') r.step();
    expect(r.high).toBe(true);
    r.launch(-200, 300);
    expect([r.high, r.fast]).toEqual([false, false]);
    while (r.phase !== 'aim') r.step();
    r.launch(-800, 200);
    expect(r.fast).toBe(true);
  });
});

describe('panels', () => {
  const found: { seed: number; index: number }[] = [];
  let boards = 0;
  for (let seed = 1; seed <= 60; seed++) for (let index = 0; index < 20; index++) {
    boards++;
    if (makeBoard(seed, index).panel) found.push({ seed, index });
  }
  const at = ({ seed, index }: { seed: number; index: number }): Round => {
    const r = new Round(seed, 'reed', { endless: true });
    r.board = makeBoard(seed, index);
    r.body = { x: r.board.ox, y: r.board.oy, vx: 0, vy: 0 };
    return r;
  };
  it('appear on some throws, never on the first four', () => {
    expect(found.length / boards).toBeGreaterThan(0.1);
    expect(found.length / boards).toBeLessThan(0.35);
    expect(found.every((f) => f.index >= 4)).toBe(true);
  });
  it('can always be used, and never block a direct shot', () => {
    let scored = 0;
    let bent = 0;
    for (const f of found) {
      const r = at(f);
      const all = options(r);
      expect(all.some((p) => !p.banked)).toBe(true);
      const bank = all.filter((p) => p.banked).sort((a, b) => b.room - a.room)[0];
      if (!bank) continue;
      r.launch(Math.round(bank.vx * AIM_SCALE), Math.round(bank.vy * AIM_SCALE));
      while (r.phase === 'fly') r.step();
      const e = r.takeEvents().find((x) => x.type === 'score');
      if (e?.type !== 'score' || !e.banked) continue;
      scored++;
      const q = { miss: 0, rim: 1, swish: 2, perfect: 3 }[e.grade];
      expect(e.points).toBe(Math.round(q * 10 * 2 * (e.high ? 1.5 : 1) * (e.fast ? 1.25 : 1)));
      // The string bends where the ball turned back
      const s = r.strings[0]!.points;
      let sharpest = 1;
      for (let i = 2; i + 3 < s.length; i += 2) {
        const ax = s[i]! - s[i - 2]!, ay = s[i + 1]! - s[i - 1]!, bx = s[i + 2]! - s[i]!, by = s[i + 3]! - s[i + 1]!;
        sharpest = Math.min(sharpest, (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1));
      }
      if (sharpest < 0.96) bent++;
    }
    expect(scored / found.length).toBeGreaterThan(0.95);
    expect(bent / scored).toBeGreaterThan(0.9);
  });
});

describe('what counts is what you see', () => {
  /** Plays a round of shaky throws and calls back after every step. */
  const watch = (seed: number, rules: 4 | undefined, seen: (r: Round, events: SimEvent[]) => void) => {
    const r = new Round(seed, 'reed', { mode: 'balls', rules }), rng = new Rng(seed);
    while (r.phase !== 'over' && r.stats.throws < 40) {
      if (r.phase === 'aim') throwPlan(r, choose(r, 'read', rng), 0.4, rng);
      r.step();
      seen(r, r.takeEvents());
    }
  };

  it('never calls a shot a rim shot without a rim touch the player could see', () => {
    const silent = (rules: 4 | undefined) => {
      let count = 0;
      for (let seed = 1; seed < 90; seed++) {
        let touched = false;
        watch(seed, rules, (_, events) => {
          for (const e of events) {
            if (e.type === 'launch') touched = false;
            if (e.type === 'rim') touched = true;
            if (e.type === 'score' && e.grade === 'rim' && !touched) count++;
          }
        });
      }
      return count;
    };
    expect(silent(4)).toBeGreaterThan(0);
    expect(silent(undefined)).toBe(0);
  });

  it('counts both strings when a throw threads the knot', () => {
    const short = (rules: 4 | undefined) => {
      let count = 0, knots = 0;
      for (let seed = 1; seed < 60; seed++) {
        let ids: number[] = [], pair: number[] = [];
        watch(seed, rules, (r, events) => {
          if (r.phase === 'aim' && r.knot) pair = [r.knot.a.id, r.knot.b.id];
          for (const e of events) {
            if (e.type === 'launch') ids = [];
            if (e.type === 'cross') ids.push(e.id);
            if (e.type === 'score' && e.threaded) {
              knots++;
              expect(new Set(ids).size).toBe(ids.length);
              expect(e.crossed).toBe(ids.length);
              if (!pair.every((id) => ids.includes(id))) count++;
            }
          }
        });
      }
      expect(knots).toBeGreaterThan(20);
      return count;
    };
    expect(short(4)).toBeGreaterThan(0);
    expect(short(undefined)).toBe(0);
  });
});

describe('laser', () => {
  it('flies straight at one speed, and mirrors off the edges', () => {
    const r = new Round(2, 'laser', { endless: true });
    r.launch(-2 * AIM_SCALE, 3 * AIM_SCALE);
    let bounces = 0;
    for (let i = 0; i < 60 && r.phase === 'fly' && !r.takeEvents().some((e) => e.type === 'rim' || e.type === 'bank'); i++) {
      const { vx, vy } = r.body;
      expect(Math.sqrt(vx * vx + vy * vy)).toBeCloseTo(BEAM_SPEED, 9);
      expect(Math.abs(vx / vy)).toBeCloseTo(2 / 3, 9);
      bounces = r.glances;
      r.step();
    }
    expect(bounces).toBeGreaterThan(0);
  });

  it('can get into every still ring, by one bounce or two or off a panel', () => {
    for (let seed = 1; seed < 40; seed++) for (let i = 0; i < 10; i++) {
      const r = new Round(seed, 'laser', { endless: true });
      Object.assign(r, { board: makeBoard(seed, i) });
      if (r.board.spin) continue;
      const ways = options(r).filter((p) => p.room > 0.05);
      expect(ways.some((p) => p.banked || p.bounces === 1 || p.bounces === 2)).toBe(true);
    }
  });

  it('pays by the number of bounces, and never for a high arc or a fast shot', () => {
    for (const mode of ['time', 'balls'] as const) {
      const seen = new Set<number>();
      for (let seed = 1; seed < 80; seed++) {
        const r = new Round(seed, 'laser', { endless: true, mode });
        if (r.board.spin) continue;
        for (const plan of options(r).filter((p) => !p.banked && p.room > 0.2)) {
          const q = new Round(seed, 'laser', { endless: true, mode });
          q.launch(Math.round(plan.vx * AIM_SCALE), Math.round(plan.vy * AIM_SCALE));
          while (q.phase === 'fly') q.step();
          const e = q.takeEvents().find((k) => k.type === 'score');
          if (e?.type !== 'score' || e.grade === 'rim') continue;
          expect(e).toMatchObject({ high: false, fast: false, trick: BOUNCE_PAY[mode][plan.bounces] });
          seen.add(plan.bounces);
        }
      }
      for (const n of [1, 2, 3, 4]) expect(seen.has(n)).toBe(true);
    }
  });

  it('leaves the court after its last bounce, so a throw always ends', () => {
    for (let k = 0; k < 60; k++) {
      const r = new Round(k, 'laser', { endless: true });
      r.launch(Math.round((k - 30) * 8) || 1, (k % 2 ? 1 : -1) * 6 * AIM_SCALE);
      for (let i = 0; i < 8 * HZ && r.phase === 'fly'; i++) r.step();
      expect(r.phase).not.toBe('fly');
    }
  });
});

describe('magpie', () => {
  const next = (r: Round) => {
    while (r.phase !== 'aim' && r.phase !== 'over') r.step();
  };

  it('hangs two rings apart, both of them reachable, and never two of the same special ring', () => {
    let specials = 0;
    for (let seed = 1; seed < 40; seed++) for (let i = 0; i < 25; i++) {
      const a = makeBoard(seed, i, true), b = makeSecond(a, seed, i, true);
      expect(Math.sqrt((a.tx - b.tx) ** 2 + (a.ty - b.ty) ** 2)).toBeGreaterThan(PAIR_GAP);
      expect([b.ox, b.oy, b.panel]).toEqual([a.ox, a.oy, null]);
      if (b.ring !== 'normal') {
        expect(b.ring).not.toBe(a.ring);
        specials++;
      }
      // A spinning ring can be edge-on at the start. It comes round
      if (b.spin) continue;
      const r = new Round(seed, 'magpie', { endless: true });
      Object.assign(r, { board: b });
      expect(options(r).some((p) => p.room > 0)).toBe(true);
    }
    expect(specials).toBeGreaterThan(100);
  });

  it('marks one ring of each pair as the harder one, and only that ring pays more', () => {
    let small = 0;
    for (const mode of ['time', 'balls'] as const) {
      const paid = new Set<number>();
      for (let seed = 1; seed < 30; seed++) {
        const r = new Round(seed, 'magpie', { mode, endless: true }), rng = new Rng(seed);
        for (let i = 0; i < 8; i++) {
          expect(!!r.board.brave).toBe(!r.other!.brave);
          if (r.board.ring === 'tight' && r.other!.ring === 'normal' && r.board.brave) small++;
          r.takeEvents();
          if (i % 2) r.raise();
          const { brave, ring } = r.board, before = r.multiplier;
          throwPlan(r, options(r).filter((p) => !p.banked).sort((a, b) => b.room - a.room)[0] ?? null, 0, rng);
          do r.step(); while (r.phase === 'fly');
          for (const e of r.takeEvents()) if (e.type === 'score') {
            const quality = e.grade === 'rim' ? 1 : e.grade === 'swish' ? 2 : r.ball.perfectQuality;
            const plain = quality * (r.ball.makePoints + r.ball.stringPoints * e.crossed) * before * RINGS[ring].bonus * (e.threaded ? 1.5 : 1) * (e.high ? 1.5 : 1) * (e.fast ? 1.25 : 1) * (e.banked ? 2 : 1) * (mode === 'balls' ? RUN_PAY.magpie! : 1);
            const more = Math.round((e.points / plain) * 20) / 20;
            expect(more).toBe(brave ? BRAVE_BONUS[mode] : 1);
            paid.add(more);
          }
          while (r.phase !== 'aim') r.step();
        }
      }
      expect(paid.size).toBe(2);
    }
    expect(small).toBeGreaterThan(3);
  });

  it('swaps on a tap while aiming, never in flight, and only the solid ring counts', () => {
    const r = new Round(12, 'magpie', { endless: true });
    const first = r.board, second = r.other!;
    expect(r.raise()).toBe(true);
    expect([r.board, r.other, r.swapped]).toEqual([second, first, true]);
    r.raise();
    expect([r.board, r.other, r.swapped]).toEqual([first, second, false]);
    // A good throw at the ghost goes straight through it
    r.raise();
    const plan = options(r).sort((a, b) => b.room - a.room)[0]!;
    const throwIt = (q: Round) => {
      q.launch(Math.round(plan.vx * AIM_SCALE), Math.round(plan.vy * AIM_SCALE));
      expect(q.raise()).toBe(false);
      while (q.phase === 'fly') q.step();
      return q.takeEvents().some((e) => e.type === 'score');
    };
    expect(throwIt(r)).toBe(true);
    expect(throwIt(new Round(12, 'magpie', { endless: true }))).toBe(false);
  });

  it('replays every swap from a link', () => {
    let swaps = 0;
    for (let seed = 1; seed < 12; seed++) {
      const r = new Round(seed, 'magpie', { mode: seed % 2 ? 'balls' : 'time' }), rng = new Rng(seed);
      while (r.phase !== 'over' && r.stats.throws < 60) {
        next(r);
        for (let i = 0; i < 40; i++) r.step();
        if (r.phase !== 'aim') continue;
        const plan = choose(r, 'read', rng, 6);
        if (r.swapped) swaps++;
        throwPlan(r, plan, 0.5, rng);
      }
      next(r);
      if (r.phase === 'over') expect(verify(decode(encode(toChallenge(r)))!)).toBe(true);
    }
    expect(swaps).toBeGreaterThan(20);
  });
});

describe('comet', () => {
  it('flies the same arc as Reed in a third of the time', () => {
    let made = 0, rims = 0, crossed = 0, missed = 0;
    for (let seed = 1; seed < 90; seed++) {
      const reed = new Round(seed, 'reed', { endless: true }), comet = new Round(seed, 'comet', { endless: true }), rng = new Rng(seed);
      for (let n = 0; n < 6; n++) {
        const plan = choose(reed, 'read', rng);
        const spins = !!reed.board.spin;
        const err = n % 2 ? 0.5 : 0.1;
        const x = Math.round(((plan?.vx ?? -6) + rng.range(-err, err)) * AIM_SCALE), y = Math.round(((plan?.vy ?? 9) + rng.range(-err, err)) * AIM_SCALE);
        const fly = (r: Round) => {
          r.takeEvents();
          const from = r.tick;
          r.launch(x, y);
          while (r.phase === 'fly') r.step();
          const e = r.takeEvents().find((k) => k.type === 'score' || k.type === 'miss')!;
          const ticks = r.tick - from;
          while (r.phase === 'after') r.step();
          return { ticks, e };
        };
        const a = fly(reed), b = fly(comet);
        // A spinning ring turns less while a quicker ball is in the air, so only those can differ
        if (spins) break;
        expect(b.e.type).toBe(a.e.type);
        expect(b.ticks).toBe(Math.ceil(a.ticks / 3));
        if (a.e.type === 'score' && b.e.type === 'score') {
          expect(b.e).toMatchObject({ grade: a.e.grade, crossed: a.e.crossed, high: a.e.high, fast: a.e.fast, threaded: a.e.threaded });
          made++;
          crossed += a.e.crossed;
          if (a.e.grade === 'rim') rims++;
        } else missed++;
      }
    }
    expect(Math.min(made, rims, crossed, missed)).toBeGreaterThan(10);
  });

  it('is ready to throw again sooner', () => {
    const wait = (id: string) => {
      const r = new Round(4, id, { endless: true });
      const p = choose(r, 'safe', new Rng(1))!;
      r.launch(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE));
      while (r.phase === 'fly') r.step();
      const from = r.tick;
      while (r.phase !== 'aim') r.step();
      return r.tick - from;
    };
    expect(wait('comet')).toBeLessThan(wait('reed') * 0.6);
  });
});

describe('spinning ring', () => {
  const spinning: Round[] = [];
  for (let seed = 1; spinning.length < 40; seed++) for (let i = 3; i < 12; i++) {
    const b = makeBoard(seed, i);
    if (!b.spin) continue;
    const r = new Round(seed, 'reed', { endless: true });
    r.board = b;
    r.body = { x: b.ox, y: b.oy, vx: 0, vy: 0 };
    spinning.push(r);
  }
  it('turns while the player aims, and never changes size', () => {
    const r = spinning[0]!;
    const from = r.board.nx;
    for (let i = 0; i < 60; i++) r.step();
    expect(Math.abs(r.board.nx - from)).toBeGreaterThan(0.1);
    for (let i = 0; i < 20000; i++) r.step();
    expect(Math.hypot(r.board.nx, r.board.ny)).toBeCloseTo(1, 9);
  });
  it('can be scored through with good timing, and pays ×1.5', () => {
    let made = 0;
    for (const r of spinning) {
      // Wait for a moment when a clean arc exists, as a player would
      let p: Plan | undefined;
      for (let i = 0; i < 400 && !p; i++) {
        if (i % 10 === 0) p = options(r, 6).find((x) => x.room > 0.4);
        if (!p) r.step();
      }
      if (!p) continue;
      r.launch(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE));
      while (r.phase === 'fly') r.step();
      const e = r.takeEvents().find((x) => x.type === 'score');
      if (e?.type !== 'score') continue;
      made++;
      const q = { miss: 0, rim: 1, swish: 2, perfect: 3 }[e.grade];
      expect(e.points).toBe(Math.round(q * 10 * 1.5 * (e.high ? 1.5 : 1) * (e.fast ? 1.25 : 1)));
    }
    expect(made).toBeGreaterThanOrEqual(36);
  });

  it('counts a clean pass from either side, even while the ball still rises', () => {
    let rising = 0;
    for (const spun of spinning) {
      for (const rules of [undefined, 3] as const) {
        const b = spun.board, r = new Round(1, 'reed', { endless: true, rules });
        // Rising gently through the very middle just as the ring faces the ball
        Object.assign(r.board, b, { nx: 1, ny: 0 });
        r.launch(-6 * AIM_SCALE, 4 * AIM_SCALE);
        Object.assign(r.body, { x: b.tx + 0.5, y: b.ty - 0.03, vx: -8, vy: 1 });
        r.takeEvents();
        for (let i = 0; i < 20 && r.phase === 'fly'; i++) r.step();
        const made = r.takeEvents().some((e) => e.type === 'score');
        expect(made).toBe(!rules);
        if (made) rising++;
      }
    }
    expect(rising).toBe(spinning.length);
  });
});

describe('the firecracker', () => {
  const reach = BALLS.find((b) => b.id === 'firecracker')!.blast!;
  const closest = (x: number, y: number, p: Float32Array) => {
    let d = 99;
    for (let i = 0; i < p.length; i += 2) d = Math.min(d, Math.hypot(p[i]! - x, p[i + 1]! - y));
    return d;
  };
  it('blows up on anything but a swish, and burns only the strings it reaches', () => {
    const rng = new Rng(8);
    let blasts = 0, burnt = 0, spared = 0, swishes = 0;
    for (let seed = 0; seed < 12; seed++) {
      const r = new Round(seed, 'firecracker', { endless: true });
      while (r.stats.throws < 40) {
        const all = options(r, 5);
        throwPlan(r, all[Math.floor(rng.next() * all.length)] ?? null, 0.5, rng);
        const before = [...r.strings];
        while (r.phase === 'fly') r.step();
        const events = r.takeEvents();
        const boom = events.find((e) => e.type === 'blast'), score = events.find((e) => e.type === 'score');
        expect(!!boom).toBe(!score);
        expect(events.some((e) => e.type === 'rim')).toBe(false);
        if (score) {
          expect(score.grade).not.toBe('rim');
          swishes++;
        }
        if (boom) {
          blasts++;
          burnt += boom.burnt.length;
          expect(r.gone).toBe(true);
          expect(r.streak).toBe(0);
          for (const h of before) {
            const near = closest(boom.x, boom.y, h.points) < reach;
            expect(boom.burnt.includes(h)).toBe(near);
            expect(r.strings.includes(h)).toBe(!near);
            if (!near) spared++;
          }
        }
        while (r.phase !== 'aim') r.step();
        expect(r.gone).toBe(false);
      }
    }
    for (const n of [blasts, burnt, spared, swishes]) expect(n).toBeGreaterThan(40);
  });
  it('burns nothing when it misses everything and lands on the floor', () => {
    const r = new Round(4, 'firecracker', { endless: true });
    perfectShot(r);
    while (r.phase !== 'aim') r.step();
    r.launch(150, 60);
    while (r.phase !== 'aim') r.step();
    expect(r.takeEvents().find((e) => e.type === 'blast')?.burnt).toHaveLength(0);
    expect(r.strings).toHaveLength(1);
  });
  it('costs a ball each time in 5 balls', () => {
    const r = new Round(5, 'firecracker', { mode: 'balls' });
    r.launch(200, 100);
    while (r.phase !== 'aim') r.step();
    expect(r.ballsLeft).toBe(4);
  });
});

describe('balls with a trick', () => {
  const go = (r: Round, p: Plan) => r.launch(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE));
  /** Lets this throw finish, calling a swish after some steps if asked, and returns everything that happened. */
  const land = (r: Round, callAt = -1): SimEvent[] => {
    for (let i = 0; r.phase === 'fly'; i++) {
      if (i === callAt) r.tap();
      r.step();
    }
    return r.takeEvents();
  };
  const scored = (e: SimEvent[]) => e.find((x) => x.type === 'score');
  const next = (r: Round) => {
    while (r.phase !== 'aim') r.step();
    r.takeEvents();
  };

  it('pays a bounce pass ×1.3 for one floor bounce and ×4 for two', () => {
    const seen: Record<number, number> = {};
    for (let seed = 0; seed < 30; seed++) for (const bounces of [0, 1, 2]) {
      const r = new Round(seed, 'bounce-pass', { endless: true });
      r.takeEvents();
      const plan = options(r).filter((p) => p.bounces === bounces).sort((a, b) => b.room - a.room)[0];
      if (!plan) continue;
      go(r, plan);
      const events = land(r), s = scored(events);
      if (!s) continue;
      expect(events.filter((e) => e.type === 'bounce')).toHaveLength(bounces);
      expect(s.trick).toBe([1, 1.3, 4][bounces]);
      seen[bounces] = (seen[bounces] ?? 0) + 1;
    }
    for (const bounces of [0, 1, 2]) expect(seen[bounces], `${bounces} bounces`).toBeGreaterThan(5);
  });

  it('pays the buzzer beater more the later it goes, and takes the ball away after four seconds', () => {
    const pay = [0, 1, 2, 3, 3.9].map((seconds) => {
      const r = new Round(3, 'buzzer-beater', { mode: 'balls' });
      for (let i = 0; i < seconds * HZ; i++) r.step();
      r.launch(-300, 600);
      return r.trick;
    });
    expect(pay[0]).toBe(1);
    expect(pay[4]).toBeGreaterThan(3.8);
    for (let i = 1; i < pay.length; i++) expect(pay[i]).toBeGreaterThan(pay[i - 1]!);
    const r = new Round(3, 'buzzer-beater', { mode: 'balls' });
    for (let i = 0; i <= 4 * HZ; i++) r.step();
    expect(r.takeEvents().some((e) => e.type === 'late')).toBe(true);
    expect(r.ballsLeft).toBe(4);
    for (let i = 0; i < 30 * HZ; i++) r.step();
    expect(r.phase).toBe('over');
    expect(verify(decode(encode(toChallenge(r)))!)).toBe(true);
  });

  it('pays a called swish more the sooner it is called', () => {
    const pay = [10, 60, 110].map((when) => {
      const r = new Round(6, 'loudmouth', { endless: true });
      go(r, options(r).sort((a, b) => b.room - a.room)[0]!);
      return scored(land(r, when))!;
    });
    expect(pay[0]!.trick).toBeGreaterThan(pay[1]!.trick);
    expect(pay[1]!.trick).toBeGreaterThan(pay[2]!.trick);
    expect(pay[0]!.points).toBeGreaterThan(pay[2]!.points);
    expect(pay[0]!.trick).toBeLessThanOrEqual(3);
  });

  it('snaps every string after a wrong call, and pays nothing even if the ball rattles in', () => {
    const rng = new Rng(2);
    let missed = 0, rattled = 0, quiet = 0;
    for (let seed = 0; seed < 25; seed++) {
      const r = new Round(seed, 'loudmouth', { endless: true });
      while (r.stats.throws < 24) {
        const all = options(r, 5), before = r.strings.length, had = r.score, call = rng.next() < 0.6;
        throwPlan(r, all[Math.floor(rng.next() * all.length)] ?? null, 0.45, rng);
        const events = land(r, call ? 20 : -1), s = scored(events), wrong = events.find((e) => e.type === 'wrong');
        expect(!!wrong).toBe(call && (!s || s.grade === 'rim'));
        if (wrong) {
          expect(wrong.snapped).toHaveLength(before);
          expect(r.score).toBe(had);
          expect(r.strings).toHaveLength(s ? 1 : 0);
          s ? rattled++ : missed++;
        } else if (!s) {
          expect(r.strings).toHaveLength(before);
          quiet++;
        }
        next(r);
      }
    }
    for (const n of [missed, rattled, quiet]) expect(n).toBeGreaterThan(10);
  });

  /** Scores once with the pig, so there is something inside. */
  const fed = (seed = 3) => {
    const r = new Round(seed, 'piggy', { endless: true });
    while (!r.pot) {
      go(r, options(r).sort((a, b) => b.room - a.room)[0]!);
      land(r);
      next(r);
    }
    return r;
  };
  /** Aims past the middle, at the far edge of the ring. */
  const atRim = (r: Round) => {
    const p = options(r).filter((x) => !x.banked).sort((a, b) => b.room - a.room)[0]!;
    go(r, { ...p, vx: p.vx - 0.93 / p.time });
  };
  const smashed = (e: SimEvent[]) => e.find((x) => x.type === 'smash');

  it('saves swishes in the pig instead of scoring them, and fattens it', () => {
    const r = fed();
    expect(r.score).toBe(0);
    expect(r.pot).toBeGreaterThan(0);
    expect(r.ball.radius).toBeCloseTo(0.31);
    let fattest = 0;
    for (let i = 0; i < 40; i++) {
      go(r, options(r).sort((a, b) => b.room - a.room)[0]!);
      land(r);
      next(r);
      fattest = Math.max(fattest, r.ball.radius);
    }
    expect(fattest).toBeGreaterThan(0.45);
    expect(fattest).toBeLessThanOrEqual(0.6);
    expect(BALLS.find((b) => b.id === 'piggy')!.radius).toBe(0.26);
  });

  it('pays everything for a planned smash, which still uses up the pig', () => {
    const r = fed(), { pot, ballsLeft } = r;
    expect(r.raise()).toBe(true);
    atRim(r);
    const e = smashed(land(r));
    expect(e).toMatchObject({ how: 'planned', points: pot, saved: pot });
    expect(r.score).toBe(pot);
    expect(r).toMatchObject({ pot: 0, hammer: false, streak: 0, ballsLeft: ballsLeft - 1 });
    expect(r.stats.smashes).toBe(1);
    next(r);
    expect(r.ball.radius).toBe(0.26);
  });

  it('keeps a quarter after an accident, and nothing after a wide miss', () => {
    const r = fed(), { pot, ballsLeft } = r;
    atRim(r);
    expect(smashed(land(r))).toMatchObject({ how: 'accident', points: Math.round(pot / 4), saved: pot });
    expect(r.score).toBe(Math.round(pot / 4));
    expect(r.ballsLeft).toBe(ballsLeft - 1);
    for (const up of [false, true]) {
      const q = fed();
      if (up) q.raise();
      q.launch(-2 * AIM_SCALE, 2 * AIM_SCALE);
      const events = land(q);
      expect(smashed(events)).toMatchObject({ how: 'lost', points: 0 });
      expect(events.filter((x) => x.type === 'miss')).toHaveLength(1);
      expect(q).toMatchObject({ score: 0, pot: 0, hammer: false, ballsLeft: ballsLeft - 1 });
    }
  });

  it('saves nothing from a swish with the hammer up, and keeps the pig whole', () => {
    const r = fed(), { pot, ballsLeft } = r;
    r.raise();
    go(r, options(r).sort((a, b) => b.room - a.room)[0]!);
    const e = scored(land(r));
    expect(e).toMatchObject({ points: 0, saved: true });
    expect(r).toMatchObject({ pot, score: 0, hammer: true, ballsLeft });
  });

  it('only lifts the hammer between throws, and only over a pig with something in it', () => {
    expect(new Round(1, 'reed', { endless: true }).raise()).toBe(false);
    expect(new Round(1, 'piggy', { endless: true }).raise()).toBe(false);
    const r = fed();
    expect(r.raise() && r.hammer).toBe(true);
    expect(r.raise() && !r.hammer).toBe(true);
    atRim(r);
    r.step();
    expect(r.raise()).toBe(false);
  });

  it('replays a pig with hammer throws exactly, through a link', () => {
    let planned = 0;
    for (let seed = 0; seed < 6; seed++) {
      const r = new Round(seed, 'piggy', { mode: seed % 2 ? 'balls' : 'time' }), rng = new Rng(seed);
      let wait = 0;
      while (r.phase !== 'over') {
        if (r.phase === 'aim' && ++wait > 80) {
          wait = 0;
          throwPlan(r, choose(r, 'read', rng, 6), 0.4, rng);
        }
        r.step();
      }
      planned += r.stats.smashes;
      const c = decode(encode(toChallenge(r)))!;
      expect(verify(c)).toBe(true);
      expect(verify({ ...c, score: c.score + 1 })).toBe(false);
      // Taking the hammer out of a recording changes what it earns
      if (r.stats.smashes) expect(verify({ ...c, throws: c.throws.map((t) => ({ ...t, tap: -1 })) })).toBe(false);
    }
    expect(planned).toBeGreaterThan(4);
  });

  it('swells and shrinks a puffer until it is thrown, then holds that size', () => {
    const r = new Round(4, 'puffer', { endless: true });
    const sizes: number[] = [], pays: number[] = [];
    for (let i = 0; i < 1.8 * HZ; i++) {
      r.step();
      sizes.push(r.ball.radius);
      pays.push(r.puffPay);
    }
    expect(Math.max(...sizes)).toBeCloseTo(0.72, 3);
    expect(Math.min(...sizes)).toBeCloseTo(0.2, 3);
    expect(sizes.indexOf(Math.max(...sizes)) / HZ).toBeCloseTo(0.9, 1);
    expect(pays.indexOf(Math.max(...pays))).toBe(sizes.indexOf(Math.max(...sizes)));
    for (let i = 0; i < 70; i++) r.step();
    const { radius } = r.ball, pay = r.puffPay;
    go(r, options(r)[0]!);
    for (let i = 0; i < 30; i++) r.step();
    expect(r.ball.radius).toBe(radius);
    expect(r.trick).toBe(pay);
    land(r);
    next(r);
    expect(r.ball.radius).toBe(0.2);
  });

  it('pays a big puffer far more than a small one for the same shot', () => {
    const points = (wait: number, mode: 'time' | 'balls') => {
      const r = new Round(3, 'puffer', { endless: true, mode });
      for (let i = 0; i < wait * HZ; i++) r.step();
      const clean = options(r).filter((p) => !p.banked && p.bonus === 1).sort((a, b) => b.room - a.room)[0]!;
      go(r, clean);
      return scored(land(r))!;
    };
    for (const [mode, most] of [['time', 5.5], ['balls', 11]] as const) {
      const small = points(0, mode), big = points(0.9, mode);
      expect(small.trick).toBe(1);
      expect(big.trick).toBeCloseTo(most, 1);
      expect(big.points / small.points).toBeGreaterThan(most * 0.6);
    }
  });

  it('pays no size bonus when a puffer goes in off the rim', () => {
    let rims = 0;
    for (let seed = 0; seed < 60; seed++) {
      const r = new Round(seed, 'puffer', { endless: true }), rng = new Rng(seed);
      for (let i = 0; i < 0.9 * HZ; i++) r.step();
      throwPlan(r, choose(r, 'read', rng), 0.5, rng);
      expect(r.trick).toBeGreaterThan(5);
      const s = scored(land(r));
      if (!s) continue;
      if (s.grade === 'rim') rims++;
      expect(s.trick).toBe(s.grade === 'rim' ? 1 : r.trick);
    }
    expect(rims).toBeGreaterThan(5);
  });

  it('says when the goat has reached the top, because the next arc always starts a new climb', () => {
    /** A lob that leaves the top of the court and still drops into the ring. */
    const lob = (r: Round) => {
      const vy = Math.sqrt(2 * 14 * (8.6 - r.board.oy));
      let vx = -4;
      for (let k = 0; k < 8; k++) {
        const a = arrive(r.ball, r.board, vx, vy);
        if (!a) return;
        vx -= (a.x - r.board.tx) / a.time;
      }
      r.launch(Math.round(vx * AIM_SCALE), Math.round(vy * AIM_SCALE));
    };
    let tops = 0;
    for (let seed = 0; seed < 30; seed++) {
      const r = new Round(seed, 'goat', { endless: true });
      expect(r.summit).toBe(false);
      lob(r);
      if (!scored(land(r))) continue;
      expect(r.flag).toBe(8);
      expect(r.summit).toBe(true);
      next(r);
      lob(r);
      const s = scored(land(r));
      if (!s) continue;
      expect(s.streak).toBe(1);
      tops++;
    }
    expect(tops).toBeGreaterThan(5);
  });
  it('grows the goat streak only while each arc peaks higher', () => {
    const r = new Round(9, 'goat', { endless: true });
    let higher = 0, lower = 0;
    for (let i = 0; i < 160; i++) {
      const { flag, streak } = r, all = options(r), up = all.filter((p) => p.top > flag + 0.05).sort((a, b) => a.top - b.top);
      go(r, up[0] ?? all[0]!);
      const s = scored(land(r));
      if (s) {
        expect(s.streak).toBe(r.top > flag ? streak + 1 : 1);
        expect(r.flag).toBe(r.top);
        r.top > flag ? higher++ : lower++;
      } else expect([r.streak, r.flag]).toEqual([0, 0]);
      next(r);
    }
    expect(higher).toBeGreaterThan(15);
    expect(lower).toBeGreaterThan(3);
  });
});

describe('five balls', () => {
  it('has no clock and ends on the fifth miss', () => {
    const r = new Round(5, 'reed', { mode: 'balls' });
    for (let i = 0; i < 200 * HZ; i++) r.step();
    expect(r.phase).toBe('aim');
    for (let miss = 1; miss <= 5; miss++) {
      expect(r.launch(200, 100)).toBe(true);
      while (r.phase === 'fly' || r.phase === 'after') r.step();
      expect(r.ballsLeft).toBe(5 - miss);
      expect(r.phase).toBe(miss < 5 ? 'aim' : 'over');
    }
  });
  it('gets tougher, and only after a while', () => {
    const helpful = (from: number) => {
      let n = 0;
      for (let s = 0; s < 60; s++) for (let i = from; i < from + 10; i++) if (['wide', 'soft'].includes(makeBoard(s, i, true).ring)) n++;
      return n;
    };
    expect(helpful(5)).toBeGreaterThan(50);
    expect(helpful(20)).toBe(0);
  });
  it('replays through a link', () => {
    const r = new Round(41, 'plumb', { mode: 'balls' });
    const rng = new Rng(2);
    let ready = 0;
    while (r.phase !== 'over') {
      if (r.phase === 'aim' && ready++ > 90) {
        throwPlan(r, options(r, 4)[0] ?? null, 0.6, rng);
        ready = 0;
      }
      r.step();
    }
    const c = decode(encode(toChallenge(r)))!;
    expect(c.mode).toBe('balls');
    expect(verify(c)).toBe(true);
  });
});

describe('replays', () => {
  it('replays every ball to exactly the same score through a link', () => {
    for (const [i, b] of BALLS.entries()) {
      const c = decode(encode(toChallenge(playRound(100 + i, b.id))));
      expect(c, b.id).not.toBeNull();
      expect(verify(c!), b.id).toBe(true);
    }
  });
  it('stays short enough for a message', () => {
    expect(encode(toChallenge(playRound(8, 'reed'))).length).toBeLessThan(450);
  });
  it('rejects a changed score', () => {
    const c = toChallenge(playRound(8, 'reed'));
    expect(verify({ ...c, score: c.score + 10 })).toBe(false);
  });
  it('still follows links made before the spinning ring changed', () => {
    let differ = 0;
    for (let seed = 1; seed < 60; seed++) {
      const r = new Round(seed, 'reed', { mode: 'balls', rules: 3 }), rng = new Rng(seed);
      while (r.phase !== 'over' && r.stats.throws < 60) {
        const b = r.board;
        if (r.phase === 'aim' && !b.spin) throwPlan(r, choose(r, 'casual', rng), 0.9, rng);
        else if (r.phase === 'aim') {
          // Flat and fast, so the ball is often still rising when it gets there
          const time = (b.ox - b.tx) / (r.maxSpeed * 0.9);
          r.launch(Math.round(((b.tx - b.ox) / time) * AIM_SCALE), Math.round(((b.ty - b.oy) / time + 7 * time + rng.range(-1, 1)) * AIM_SCALE));
        }
        r.step();
      }
      const c = { ...toChallenge(r), rules: 3 as const };
      const back = decode(encode(c))!;
      expect(back.rules).toBe(3);
      if (r.phase !== 'over') continue;
      expect(verify(back)).toBe(true);
      if (!verify({ ...back, rules: undefined })) differ++;
    }
    // Some of these rounds really do depend on the older rule
    expect(differ).toBeGreaterThan(0);
    expect(decode(encode(toChallenge(playRound(5, 'reed'))))!.rules).toBeUndefined();
  });

  it('survives damaged and hostile links', () => {
    const good = encode(toChallenge(playRound(8, 'reed')));
    const rng = new Rng(1);
    for (let i = 0; i < 3000; i++) {
      const at = Math.floor(rng.next() * good.length);
      const text = good.slice(0, at) + String.fromCharCode(33 + Math.floor(rng.next() * 90)) + good.slice(at + 1 + Math.floor(rng.next() * 3));
      const c = decode(text);
      if (c && i % 40 === 0) verify(c);
    }
    for (const text of ['', 'A', '%%%', 'AQ', 'x'.repeat(9999), '__proto__']) expect(decode(text)).toBeNull();
  });
  it('runs a rival beside a live round', () => {
    const r = playRound(8, 'plumb');
    const rival = new Replay(toChallenge(r));
    while (rival.round.phase !== 'over') rival.step();
    expect(rival.round.score).toBe(r.score);
  });
  it('matches the recorded result on every engine', () => {
    // If this changes, old challenge links stop working. Raise the link version when that is intended.
    const result = (rules?: 3 | 4) => {
      const r = playRound(2026, 'reed', 0.2, rules);
      return { score: r.score, throws: r.stats.throws, strings: r.drawing.length };
    };
    expect(result(4)).toEqual({ score: 15856, strings: 30, throws: 32 });
    expect(result()).toMatchInlineSnapshot(`
      {
        "score": 14376,
        "strings": 30,
        "throws": 32,
      }
    `);
  });
});
