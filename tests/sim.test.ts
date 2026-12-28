import { describe, expect, it } from 'vitest';
import { BALLS, FAMILIES } from '../src/sim/balls.ts';
import { makeBoard } from '../src/sim/board.ts';
import { AIM_SCALE, HZ, RING_RADIUS, STEP } from '../src/sim/constants.ts';
import { fly } from '../src/sim/flight.ts';
import { choose, options, throwPlan, type Plan } from '../src/sim/player.ts';
import { decode, encode, Replay, toChallenge, verify } from '../src/sim/replay.ts';
import { Rng } from '../src/sim/rng.ts';
import { ROUND_TICKS, Round, type SimEvent } from '../src/sim/round.ts';

function playRound(seed: number, ballId: string, error = 0.3): Round {
  const r = new Round(seed, ballId);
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
  it('has 60 different balls: 5 in each family, 24 for launch and 6 in the prototype', () => {
    expect(new Set(BALLS.map((b) => b.id)).size).toBe(60);
    for (const f of Object.keys(FAMILIES)) {
      expect(BALLS.filter((b) => b.family === f)).toHaveLength(5);
      expect(BALLS.filter((b) => b.family === f && b.stage !== 'later')).toHaveLength(2);
    }
    expect(BALLS.filter((b) => b.stage === 'prototype').map((b) => b.name).sort()).toEqual(['Basketball', 'Drift', 'Lodestone', 'Plumb', 'Reed', 'Skip']);
    const rules = BALLS.map(({ id: _i, name: _n, look: _l, strength: _s, weakness: _w, family: _f, stage: _t, makePoints: _m, stringPoints: _p, ...traits }) => JSON.stringify(traits));
    expect(new Set(rules).size).toBe(60);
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
    for (const b of BALLS.filter((x) => !x.walls && !x.ceiling)) {
      const r = new Round(9, b.id, { endless: true });
      const plan = options(r)[0]!;
      const x = Math.round(plan.vx * AIM_SCALE), y = Math.round(plan.vy * AIM_SCALE);
      const guide = { x: r.board.ox, y: r.board.oy, vx: x / AIM_SCALE, vy: y / AIM_SCALE };
      r.launch(x, y);
      for (let i = 0; i < 40; i++) {
        fly(guide, b, r.board, STEP);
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
  it('doubles a shot that threads the lit knot', () => {
    let seen = 0;
    for (let seed = 0; seed < 30 && seen < 5; seed++) {
      const r = new Round(seed, 'reed', { endless: true });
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
            expect(e.points).toBe(Math.round(q * (10 + 10 * e.crossed) * bonus * before * 2 * extra));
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
    const r = playRound(2026, 'reed', 0.2);
    expect({ score: r.score, throws: r.stats.throws, strings: r.drawing.length }).toMatchInlineSnapshot(`
      {
        "score": 15856,
        "strings": 30,
        "throws": 32,
      }
    `);
  });
});
