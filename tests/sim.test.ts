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
    expect(s.points).toBe(30);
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
            const bonus = { normal: 1, wide: 1, soft: 1, tight: 1.5, lip: 1.25, hard: 1.25 }[r.board.ring];
            expect(e.points).toBe(Math.round(q * (10 + 10 * e.crossed) * bonus * before * 2));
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
        "score": 8718,
        "strings": 29,
        "throws": 31,
      }
    `);
  });
});
