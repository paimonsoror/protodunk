import { describe, expect, it } from 'vitest';
import { countAt, electronAt, isThrough } from '../src/sim/atom.ts';
import { BALLS } from '../src/sim/balls.ts';
import { isFair, makeBoard } from '../src/sim/board.ts';
import { AIM_SCALE, HZ, RING_RADIUS, RIM_THICKNESS, STEP } from '../src/sim/constants.ts';
import { lay, RIVER, type Spot } from '../src/sim/dam.ts';
import { SWING } from '../src/sim/echo.ts';
import { newMoon } from '../src/sim/eclipse.ts';
import { fly } from '../src/sim/flight.ts';
import { BEATS, later } from '../src/sim/gong.ts';
import { marks } from '../src/sim/marks.ts';
import { gapAt, makePlanet, passPay, PLANET_RADIUS, PULL_REACH } from '../src/sim/planet.ts';
import { choose, options, throwPlan, type Plan } from '../src/sim/player.ts';
import { decode, encode, toChallenge, verify } from '../src/sim/replay.ts';
import { FEW_WAYS, hoopAt, waysOn } from '../src/sim/hoops.ts';
import { AIR, heightOf, laneAt } from '../src/sim/midair.ts';
import { LAWN, leap, reach } from '../src/sim/puppy.ts';
import { finish, photo, racerAt, RACERS } from '../src/sim/race.ts';
import { NO_WAY, waysTo } from '../src/sim/reach.ts';
import { RINGS } from '../src/sim/rings.ts';
import { Rng } from '../src/sim/rng.ts';
import { Round, type SimEvent } from '../src/sim/round.ts';
import { burst, FUSE, HIGHEST, peakOf, SPARK } from '../src/sim/shells.ts';
import { ENDS, leanOf, SEESAW, SEESAW_START, slam } from '../src/sim/seesaw.ts';
import { dash, scatter, SHOAL_START } from '../src/sim/shoal.ts';
import { conduct, makeStorm, sides, strikePay, touches, wire } from '../src/sim/storm.ts';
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

describe('live wire', () => {
  const PAY = BALLS.find((b) => b.id === 'live-wire')!.current!;
  it('hangs every storm in reach, and never one that the strings link already', () => {
    let linked = 0, storms = 0;
    shots('live-wire', 30, 14, (r) => {
      const { cloud, mast } = r.storm!, was = r.storm;
      expect(cloud.y).toBeGreaterThan(6.7);
      expect(mast.y).toBeLessThan(4.3);
      expect(mast.x).toBeGreaterThan(7.3);
      return () => {
        if (r.storm === was) return;
        storms++;
        if (conduct(r.strings, r.storm!)) linked++;
      };
    });
    expect(storms).toBeGreaterThan(40);
    expect(linked).toBe(0);
    expect(makeStorm(9, 2, [])).toEqual(makeStorm(9, 2, []));
  });
  it('strikes just when the guide says so, triples for each string in the bolt, and burns those strings only', () => {
    const lengths = new Set<number>();
    let bolts = 0, quiet = 0, rims = 0;
    shots('live-wire', 60, 14, (r, x, y) => {
      const said = r.charge(x, y)!, before = [...r.strings], storm = r.storm!, strikes = r.stats.strikes;
      return (seen) => {
        const e = of(seen, 'score'), bolt = of(seen, 'lightning');
        if (!e) return void expect([bolt, r.storm, r.strings]).toEqual([undefined, storm, before]);
        expect(e.trick).toBe(bolt ? strikePay(PAY, bolt.burnt.length) : 1);
        // A ball that rattles on the rim leaves another string than the one that was aimed
        if (e.grade === 'rim' || r.board.spin) return void rims++;
        expect(!!bolt).toBe(!!said.route);
        if (!bolt) {
          expect(r.storm).toBe(storm);
          return void quiet++;
        }
        bolts++;
        lengths.add(bolt.burnt.length);
        expect(bolt.burnt.map((h) => h.id).sort()).toEqual(said.route!.map((h) => h.id).sort());
        expect(e.trick).toBe(3 ** bolt.burnt.length);
        expect(r.strings.some((h) => bolt.burnt.includes(h))).toBe(false);
        expect(r.strings.length + bolt.burnt.length).toBe(Math.min(5, before.length + 1));
        expect(r.stats.strikes).toBe(strikes + 1);
        expect(r.storm).not.toBe(storm);
      };
    });
    expect(bolts).toBeGreaterThan(60);
    expect(quiet).toBeGreaterThan(200);
    expect(rims).toBeGreaterThan(0);
    expect(lengths.size).toBeGreaterThanOrEqual(3);
  });
  it('draws the bolt from the cloud to the mast without a gap, along the strings it burns', () => {
    let drawn = 0;
    shots('live-wire', 40, 14, (r, x, y) => {
      const storm = r.storm!, { route } = r.charge(x, y)!;
      if (route) {
        const way = wire(route, storm), end = way.length - 2;
        expect([way[0], way[1], way[end], way[end + 1]]).toEqual([storm.cloud.x, storm.cloud.y, storm.mast.x, storm.mast.y]);
        for (let i = 2; i < way.length; i += 2) expect(Math.hypot(way[i]! - way[i - 2]!, way[i + 1]! - way[i - 1]!)).toBeLessThan(1);
        expect(touches(route[0]!, storm.cloud) && touches(route[route.length - 1]!, storm.mast)).toBe(true);
        expect(sides(route, storm).every((s) => s === 3)).toBe(true);
        drawn++;
      }
      return () => {};
    });
    expect(drawn).toBeGreaterThan(40);
  });
  it('changes nothing by looking ahead, replays from a link in both modes, and no other ball has a storm', () => {
    const r = new Round(61, 'live-wire', { endless: true }), plain = new Round(61, 'live-wire', { endless: true }), rng = new Rng(3);
    for (let i = 0; i < 20; i++) {
      while (r.phase !== 'aim') [r, plain].forEach((x) => x.step());
      const p = options(r, 7)[0] ?? { vx: -6, vy: 9 } as Plan;
      for (let k = 0; k < 4; k++) r.charge(Math.round(rng.range(-10, 2) * AIM_SCALE), Math.round(rng.range(4, 12) * AIM_SCALE));
      r.launch(...pull(p));
      plain.launch(...pull(p));
      while ((r.phase as string) === 'fly') [r, plain].forEach((x) => x.step());
      expect([r.score, r.storm, r.body]).toEqual([plain.score, plain.storm, plain.body]);
    }
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('live-wire', mode, 43);
      expect(w.stats.strikes).toBeGreaterThan(0);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
    }
    expect(BALLS.filter((b) => b.current).map((b) => b.id)).toEqual(['live-wire']);
    expect(whole('reed', 'time', 43).storm).toBe(null);
  });
});

describe('starfish', () => {
  const PAY = BALLS.find((b) => b.id === 'starfish')!.stars!;
  it('takes just the star the guide showed, and doubles the shot for every string in it after the first', () => {
    const sizes = new Set<number>();
    let taken = 0, none = 0, rims = 0, close = 0;
    shots('starfish', 60, 14, (r, x, y) => {
      const { star: said, near } = r.foresee(x, y), stars = r.stars;
      expect(stars.length).toBeLessThanOrEqual(3);
      return (seen) => {
        const e = of(seen, 'score'), stops = seen.filter((v): v is Of<'star'> => v.type === 'star');
        if (!e) return;
        const last = stops[stops.length - 1];
        expect(e.trick).toBe(last ? 2 ** (last.size - 1) : 1);
        if (last) expect(e.trick).toBe(PAY[last.size]);
        if (e.grade === 'rim' || r.board.spin) return void rims++;
        expect(last && [last.x, last.y, last.size]).toEqual(said ? [said.x, said.y, said.strings.length] : undefined);
        // One it is said to only just miss is bigger than what it takes, and is not taken
        if (near) {
          close++;
          expect(near.strings.length).toBeGreaterThan(last?.size ?? 0);
        }
        if (!said) return void none++;
        taken++;
        sizes.add(said.strings.length);
      };
    });
    expect(taken).toBeGreaterThan(150);
    expect(none).toBeGreaterThan(50);
    expect(close).toBeGreaterThan(30);
    expect(rims).toBeGreaterThan(0);
    expect([...sizes].sort()).toEqual([2, 3, 4, 5]);
  });
  it('lights stars only where strings really meet, well apart, and the string of a shot through one joins it', () => {
    let grew = 0, looked = 0;
    shots('starfish', 40, 14, (r) => {
      for (const s of r.stars) {
        expect(s.strings.length).toBeGreaterThan(1);
        for (const h of s.strings) {
          let least = 9;
          for (let i = 0; i < h.points.length; i += 2) least = Math.min(least, Math.hypot(h.points[i]! - s.x, h.points[i + 1]! - s.y));
          expect(least).toBeLessThan(r.ball.radius + 0.12);
        }
        for (const o of r.stars) if (o !== s) expect(Math.hypot(o.x - s.x, o.y - s.y)).toBeGreaterThanOrEqual(1);
      }
      expect(r.knot).toBe(null);
      const full = r.strings.length === 5;
      return (seen) => {
        const e = of(seen, 'score'), star = r.taken;
        if (!e || !star || e.grade === 'rim' || full) return;
        looked++;
        const mine = r.strings[r.strings.length - 1]!;
        if (r.stars.some((s) => s.strings.includes(mine) && s.strings.length > star.strings.length)) grew++;
      };
    });
    expect(looked).toBeGreaterThan(40);
    expect(grew / looked).toBeGreaterThan(0.9);
  });
  it('replays from a link in both modes, and leaves other balls their knots', () => {
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('starfish', mode, 43);
      expect(w.stats.starred).toBeGreaterThan(0);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
    }
    expect(BALLS.filter((b) => b.stars).map((b) => b.id)).toEqual(['starfish']);
    const reed = whole('reed', 'time', 43);
    expect(reed.stars).toEqual([]);
    expect(reed.stats.starred).toBe(0);
  });
});

describe('eclipse', () => {
  const { edge, leap } = BALLS.find((b) => b.id === 'eclipse')!.eclipse!;
  it('moves the moon a step for each string, just as the guide said, and pays for where it lands', () => {
    const seen = { full: 0, edge: 0, short: 0, past: 0 };
    shots('eclipse', 60, 14, (r, x, y) => {
      const said = r.foresee(x, y).crossed, was = r.moon!;
      expect(was.left).toBeGreaterThan(0);
      return (all) => {
        const e = of(all, 'score'), m = of(all, 'moon');
        if (!e) {
          // A miss leaves the moon alone
          expect(m).toBeUndefined();
          return void expect(r.moon).toEqual(was);
        }
        if (e.grade !== 'rim' && !r.board.spin) expect(e.crossed).toBe(said);
        expect(m).toMatchObject({ from: was.left, steps: e.crossed });
        const left = was.left - e.crossed;
        expect(e.trick).toBe(!e.crossed ? 1 : left === 0 ? leap[e.crossed] : Math.abs(left) === 1 ? edge : 1);
        if (left > 0) expect(r.moon).toEqual({ ...was, left });
        else expect(r.moon).toMatchObject({ no: was.no + 1 });
        seen[left === 0 ? 'full' : Math.abs(left) === 1 ? 'edge' : left > 0 ? 'short' : 'past']++;
      };
    });
    for (const n of Object.values(seen)) expect(n).toBeGreaterThan(5);
  });
  it('sends the first moon out close by and every later one too far away for one leap, and the same ones to everybody', () => {
    const first = new Set<number>(), later = new Set<number>();
    for (let seed = 1; seed < 40; seed++) for (let no = 0; no < 5; no++) (no ? later : first).add(newMoon(seed, no).from);
    expect([...first].sort()).toEqual([4, 5]);
    expect([...later].sort()).toEqual([6, 7, 8]);
    expect(newMoon(7, 3)).toEqual(newMoon(7, 3));
    expect(leap).toHaveLength(6);
  });
  it('replays from a link in both modes, and leaves other balls without a moon', () => {
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('eclipse', mode, 43);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
    }
    expect(BALLS.filter((b) => b.eclipse).map((b) => b.id)).toEqual(['eclipse']);
    const reed = whole('reed', 'time', 43);
    expect(reed.moon).toBe(null);
    expect(reed.stats.eclipses).toBe(0);
  });
});

describe('snowglass', () => {
  it('freezes the strings it crosses and smashes the frozen ones, just those the guide showed, and only if it goes in', () => {
    const seen = { froze: 0, smashed: 0, both: 0, misses: 0, past: 0 };
    shots('snowglass', 60, 14, (r, x, y) => {
      const said = r.foresee(x, y), ice = [...r.ice], hung = r.strings.map((h) => h.id), ids = [...said.seen].map((h) => h.id), brushed = said.brushed.map((h) => h.id);
      for (const id of ice) expect(hung).toContain(id);
      for (const id of brushed) expect(ice.includes(id) && !ids.includes(id)).toBe(true);
      return (all) => {
        const e = of(all, 'score'), now = of(all, 'ice'), left = r.strings.map((h) => h.id);
        if (!e) {
          seen.misses++;
          expect(now).toBeUndefined();
          expect(r.ice).toEqual(ice);
          return void expect(left).toEqual(hung);
        }
        const smashed = now?.smashed.map((h) => h.id) ?? [];
        expect(e.trick).toBe(3 ** smashed.length);
        for (const id of smashed) expect(ice.includes(id) && !left.includes(id) && !r.ice.includes(id)).toBe(true);
        if (e.grade === 'rim' || r.board.spin) return;
        expect([...smashed].sort()).toEqual(ids.filter((id) => ice.includes(id)).sort());
        const fresh = ids.filter((id) => !ice.includes(id));
        expect(now?.frozen ?? 0).toBe(fresh.length);
        for (const id of fresh) expect(r.ice.includes(id) || !left.includes(id)).toBe(true);
        if (brushed.length) seen.past++;
        if (smashed.length && fresh.length) seen.both++;
        else if (smashed.length) seen.smashed++;
        else if (fresh.length) seen.froze++;
      };
    }, 0.12);
    for (const n of Object.values(seen)) expect(n).toBeGreaterThan(8);
  });
  it('replays from a link in both modes, and no other ball freezes anything', () => {
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('snowglass', mode, 43);
      expect(w.stats.shattered).toBeGreaterThan(0);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
    }
    expect(BALLS.filter((b) => b.frosts).map((b) => b.id)).toEqual(['snowglass']);
    const reed = whole('reed', 'time', 43);
    expect(reed.ice).toEqual([]);
    expect(reed.stats.shattered).toBe(0);
  });
});

describe('sputnik', () => {
  const { bands } = BALLS.find((b) => b.id === 'sputnik')!.flyby!;
  it('pays for how close it passes, just as the guide said, and nothing extra once it has crashed', () => {
    const paid = new Map<number, number>(), seen = { crashes: 0, savedCrashes: 0, clean: 0 };
    shots('sputnik', 60, 14, (r, x, y) => {
      const said = r.passing(x, y);
      return (all) => {
        const e = of(all, 'score'), crash = of(all, 'crash'), passes = all.flatMap((p) => (p.type === 'pass' ? [p.times] : []));
        // Each ring counts once, on the way in
        expect(passes).toEqual([...passes].sort((a, b) => a - b));
        expect(new Set(passes).size).toBe(passes.length);
        // A ball that rolls along the planet does not crash over and over
        expect(all.filter((p) => p.type === 'crash').length).toBeLessThan(8);
        if (crash) seen.crashes++;
        // A knock on the rim first can send it anywhere, so only then may the guide be wrong
        if (crash && !of(all, 'rim')) expect(said).toBe(0);
        if (!e) return;
        if (crash) {
          seen.savedCrashes++;
          return void expect([e.trick, e.grade]).toEqual([1, 'rim']);
        }
        if (e.grade === 'rim') return;
        seen.clean++;
        expect(e.trick).toBe(said);
        paid.set(e.trick, (paid.get(e.trick) ?? 0) + 1);
      };
    }, 0.35);
    for (const times of [1, ...bands.map(([, t]) => t)]) expect(paid.get(times) ?? 0, `×${times}`).toBeGreaterThan(5);
    expect(Math.min(seen.crashes, seen.clean)).toBeGreaterThan(20);
    expect(seen.savedCrashes).toBeGreaterThan(0);
  });
  it('hangs the same planet for everybody, on the screen, clear of the hand and the ring, and always leaves a way in', () => {
    let blocked = 0, bent = 0;
    for (let seed = 1; seed < 40; seed++) {
      const r = new Round(seed * 97, 'sputnik', { endless: true });
      for (let i = 0; i < 10; i++) {
        while (r.phase !== 'aim') r.step();
        const { board: b } = r, p = b.planet!;
        expect(p).toEqual(makePlanet(b, r.seed, r.boardIndex));
        expect(p.y - PLANET_RADIUS).toBeGreaterThan(0.5);
        expect(p.y + PLANET_RADIUS).toBeLessThan(7);
        if (r.knot) expect(gapAt(p, r.knot.x, r.knot.y, 0)).toBeGreaterThanOrEqual(0);
        for (const [x, y] of [[b.ox, b.oy], [b.tx, b.ty]] as const) expect(gapAt(p, x, y, r.ball.radius)).toBeGreaterThan(0.4);
        if (!b.spin && !options(r, 24).length) blocked++;
        // Pulled towards it, and only from close by
        const s = { x: p.x + 1, y: p.y, vx: 0, vy: 0 }, far = { x: p.x + PULL_REACH + 0.1, y: p.y, vx: 0, vy: 0 };
        fly(s, r.ball, b, STEP);
        fly(far, r.ball, b, STEP);
        if (s.vx < 0 && far.vx === 0) bent++;
        r.launch(-300, 300);
      }
    }
    expect(bent).toBe(390);
    // Very few skies defeat the finder. Tried by hand, even those had ways in
    expect(blocked).toBeLessThanOrEqual(3);
  });
  it('pays more the closer the gap, and replays from a link in both modes. No other ball has a planet', () => {
    expect([0, 0.14, 0.2, 0.5, 0.7].map((gap) => passPay({ pull: 1, bands }, gap))).toEqual([8, 8, 3, 2, 1]);
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('sputnik', mode, 43);
      expect(w.stats.passes).toBeGreaterThan(0);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
    }
    expect(BALLS.filter((b) => b.flyby).map((b) => b.id)).toEqual(['sputnik']);
    const reed = whole('reed', 'time', 43);
    expect(reed.board.planet).toBeUndefined();
    expect(reed.stats.passes).toBe(0);
  });
});

describe('sparkler', () => {
  const PAY = BALLS.find((b) => b.id === 'sparkler')!.shells!;
  it('sets off just the fireworks the guide showed on every clean shot, pays for how many, and hangs its own where the guide said', () => {
    const sizes = new Map<number, number>();
    let rims = 0, missed = 0, veered = 0;
    shots('sparkler', 60, 14, (r, x, y) => {
      const { waves, top } = r.sparks(x, y), said = waves.flat().map((s) => s.id), up = r.shells;
      return (seen) => {
        const e = of(seen, 'score'), went = of(seen, 'burst');
        if (!e) {
          // A miss sets nothing off, even if it lit a fuse
          missed++;
          expect(went).toBe(undefined);
          return void expect(r.shells).toEqual(up);
        }
        const gone = went?.waves.flat().map((s) => s.id) ?? [], mine = r.shells[r.shells.length - 1]!;
        expect(went?.count ?? 0).toBe(gone.length);
        expect(e.trick).toBe(PAY[gone.length]);
        // What went off is gone, the new one hangs, and the rest stay as long as their strings
        const strung = new Set(r.strings.map((h) => h.id));
        expect(mine.id).toBe(r.strings[r.strings.length - 1]!.id);
        expect(r.shells).toEqual([...up.filter((s) => !gone.includes(s.id) && strung.has(s.id)), mine]);
        if (e.grade === 'rim') return void rims++;
        // A ring that turns can take the ball a moment sooner or later
        if (r.board.spin && gone.join() !== said.join()) return void veered++;
        expect(gone).toEqual(said);
        expect(Math.hypot(mine.x - top.x, mine.y - top.y)).toBeLessThan(0.02);
        sizes.set(gone.length, (sizes.get(gone.length) ?? 0) + 1);
      };
    }, 0.25);
    expect([...sizes.keys()].sort()).toEqual(expect.arrayContaining([0, 1, 2, 3, 4]));
    expect(sizes.get(1)! + sizes.get(2)!).toBeGreaterThan(80);
    expect(rims).toBeGreaterThan(20);
    expect(missed).toBeGreaterThan(20);
    expect(veered).toBeLessThan(4);
  });
  it('passes the spark on from one firework to the next, never further than it can jump, and hangs none off the screen', () => {
    const at = (id: number, x: number, y = 5) => ({ id, x, y }), far = SPARK - 0.01;
    const row = [at(1, 4), at(2, 4 + far), at(3, 4 + far * 2), at(4, 4 + far * 3 + 0.1), at(5, 4, 5 - far)];
    expect(burst(row, []).length).toBe(0);
    expect(burst(row, [row[0]!]).map((w) => w.map((s) => s.id))).toEqual([[1], [2, 5], [3]]);
    expect(burst(row, [row[3]!]).map((w) => w.map((s) => s.id))).toEqual([[4]]);
    expect(burst(row, [row[3]!, row[1]!]).map((w) => w.map((s) => s.id))).toEqual([[4, 2], [1, 3], [5]]);
    expect(peakOf([9, 2, 8, 5, 7, 6, 6, 5, 5, 3])).toEqual({ x: 7, y: 6 });
    expect(peakOf([9, 2, 8, 7, 7, 9, 6, 7, 5, 3])).toEqual({ x: 7, y: HIGHEST });
    expect(FUSE).toBeLessThan(SPARK);
    expect(PAY).toHaveLength(6);
  });
  it('changes nothing by looking ahead, replays from a link in both modes, and no other ball hangs fireworks', () => {
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('sparkler', mode, 43);
      expect(w.stats.bang).toBeGreaterThan(1);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
    }
    const a = new Round(9, 'sparkler', { endless: true }), b = new Round(9, 'sparkler', { endless: true });
    for (let i = 0; i < 8; i++) {
      for (const r of [a, b]) while (r.phase !== 'aim') r.step();
      const p = options(a, 9)[0];
      if (!p) break;
      for (let k = 0; k < 5; k++) a.sparks(...pull({ ...p, vx: p.vx + k * 0.3 }));
      for (const r of [a, b]) r.launch(...pull(p));
      for (const r of [a, b]) while (r.phase === 'fly') r.step();
      expect(a.score).toBe(b.score);
      expect(a.shells).toEqual(b.shells);
    }
    expect(whole('reed', 'time', 43).shells).toEqual([]);
  });
});

describe('puppy', () => {
  const PAY = BALLS.find((b) => b.id === 'puppy')!.leaps!;
  it('leaps as the guide showed on every clean shot, pays for the length, stays where it lands, and a miss changes nothing', () => {
    const lengths = new Map<string, number>();
    let rims = 0, missed = 0;
    shots('puppy', 60, 14, (r, x, y) => {
      const said = r.fetch(x, y)!, was = r.pup!;
      return (seen) => {
        const e = of(seen, 'score');
        if (!e) {
          missed++;
          expect(of(seen, 'leap')).toBe(undefined);
          return void expect(r.pup).toEqual(was);
        }
        const { leap: did, x: down } = of(seen, 'leap')!;
        expect(e.trick).toBe(did.caught ? PAY[did.far] : 1);
        expect(did).toEqual(leap(was, Math.max(0, Math.min(LAWN.spots - 1, Math.floor(e.grade === 'rim' ? down : did.to))), PAY));
        expect(r.pup).toEqual(did.pup);
        expect(r.pup!.at).toBe(did.to);
        // It comes down on the grass that is drawn
        expect(down).toBeGreaterThan(0);
        expect(down).toBeLessThan(9.3);
        if (e.grade === 'rim') return void rims++;
        if (!r.board.spin) expect(did).toEqual(said);
        const k = did.caught ? String(did.far) : 'out';
        lengths.set(k, (lengths.get(k) ?? 0) + 1);
      };
    }, 0.25);
    expect([...lengths.keys()].sort()).toEqual(['0', '1', '2', '3', '4', '5', 'out']);
    expect(lengths.get('5')!).toBeGreaterThan(15);
    expect(rims).toBeGreaterThan(20);
    expect(missed).toBeGreaterThan(20);
  });
  it('leaps one spot further after every catch, up to the whole lawn, and is calm again after a ball it cannot reach', () => {
    let pup = { at: 0, keen: 0 };
    expect(reach(pup, PAY)).toBe(1);
    expect(leap(pup, 2, PAY)).toEqual({ from: 0, to: 2, far: 2, caught: false, pay: 1, pup: { at: 2, keen: 0 } });
    for (const [to, far] of [[1, 1], [3, 2], [0, 3], [4, 4], [0, 4], [5, 5], [5, 0], [0, 5]] as const) {
      const l = leap(pup, to, PAY);
      expect([l.far, l.caught, l.pay]).toEqual([far, true, PAY[far]]);
      pup = l.pup;
    }
    expect(reach(pup, PAY)).toBe(LAWN.spots - 1);
    expect(PAY).toHaveLength(LAWN.spots);
    expect([...PAY].sort((a, b) => a - b)).toEqual(PAY);
  });
  it('gets every ball, also the last one of a round, and so do the river of Beaver and the seesaw', () => {
    for (const [id, type] of [['puppy', 'leap'], ['beaver', 'log'], ['seesaw', 'seesaw']] as const) {
      let late = 0;
      for (let seed = 1; seed <= 24; seed++) {
        const r = new Round(seed * 17, id), p = new Rng(seed);
        let made = 0, down = 0, last = 0;
        while (r.phase !== 'over') {
          if (r.phase === 'aim') {
            // Easy arcs early on, then one that is still in the air when time runs out
            const all = r.tick < 2500 || r.tick > 8880 ? options(r, 6) : [], o = all[Math.floor(p.next() * all.length)];
            if (o) r.launch(...pull(o));
          }
          r.step();
          for (const e of r.takeEvents()) if (e.type === 'score') [made, last] = [made + 1, r.tick];
          else if (e.type === type) down++;
        }
        expect(down).toBe(made);
        if (last > 8900) late++;
      }
      expect(late).toBeGreaterThan(3);
    }
  });
  it('changes nothing by looking ahead, replays from a link in both modes, and no other ball has a puppy', () => {
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('puppy', mode, 43);
      expect(w.stats.farthest).toBeGreaterThan(2);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
    }
    const a = new Round(9, 'puppy', { endless: true }), b = new Round(9, 'puppy', { endless: true });
    for (let i = 0; i < 8; i++) {
      for (const r of [a, b]) while (r.phase !== 'aim') r.step();
      const p = options(a, 9)[0];
      if (!p) break;
      for (let k = 0; k < 5; k++) a.fetch(...pull({ ...p, vx: p.vx + k * 0.3 }));
      for (const r of [a, b]) r.launch(...pull(p));
      for (const r of [a, b]) while (r.phase === 'fly') r.step();
      expect(a.score).toBe(b.score);
      expect(a.pup).toEqual(b.pup);
    }
    expect(whole('reed', 'time', 43).pup).toBe(null);
  });
});

describe('shark', () => {
  const PAY = BALLS.find((b) => b.id === 'shark')!.shoal!, sum = (n: readonly number[]) => n.reduce((a, b) => a + b, 0);
  it('flies through the fish the guide showed on every clean shot, pays for how many, and a miss leaves them alone', () => {
    const bites = [0, 0, 0, 0, 0, 0];
    let missed = 0, rims = 0;
    shots('shark', 60, 14, (r, x, y) => {
      const said = r.dashAt(x, y)!, was = [...r.fish];
      return (seen) => {
        const e = of(seen, 'score'), by = of(seen, 'pass by');
        if (!e) {
          missed++;
          expect(of(seen, 'shoal')).toBe(undefined);
          return void expect(r.fish).toEqual(was);
        }
        const { dash: did, back } = of(seen, 'shoal')!;
        expect(did).toEqual(dash(was, by!.lane, PAY));
        // It is seen to fly through them too
        expect(by!.lane).toBe(laneAt(by!.y));
        expect(e.trick).toBe(PAY[did.hit]);
        expect(back).toHaveLength(did.hit);
        for (const to of back) expect(Math.abs(to - did.lane)).toBeGreaterThan(1);
        expect(sum(r.fish)).toBe(sum(SHOAL_START));
        if (e.grade === 'rim') return void rims++;
        expect(did).toEqual(said);
        bites[did.hit]!++;
      };
    }, 0.25);
    expect(sum(bites)).toBeGreaterThan(200);
    for (const n of bites.slice(0, 4)) expect(n).toBeGreaterThan(10);
    expect(rims).toBeGreaterThan(20);
    expect(missed).toBeGreaterThan(20);
  });
  it('makes the fish beside it flee up and down, past it when cornered, and scatters those it hit', () => {
    expect(dash([1, 1, 1, 1, 1], 2, PAY)).toMatchObject({ hit: 1, pay: 2, fish: [2, 0, 0, 0, 2] });
    expect(dash([2, 0, 0, 0, 3], 4, PAY)).toMatchObject({ hit: 3, pay: 8, fish: [2, 0, 0, 0, 0] });
    // Cornered at the bottom, the fish there slips past to the other side
    expect(dash([1, 0, 4, 0, 0], 1, PAY)).toMatchObject({ hit: 0, pay: 1, fish: [0, 0, 1, 4, 0] });
    expect(dash([0, 0, 0, 0, 5], 3, PAY)).toMatchObject({ hit: 0, fish: [0, 0, 5, 0, 0] });
    // Below and above them all it hits none
    expect(dash([5, 0, 0, 0, 0], -1, PAY)).toMatchObject({ hit: 0, pay: 1, fish: [0, 5, 0, 0, 0] });
    expect(PAY).toHaveLength(sum(SHOAL_START) + 1);
    for (let n = 1; n < PAY.length; n++) expect(PAY[n]!).toBe(PAY[n - 1]! * 2);
    for (let lane = 0; lane < AIR.lanes; lane++) {
      expect(laneAt(heightOf(lane))).toBe(lane);
      expect(new Set(scatter(60, lane, new Rng(lane + 1)))).toEqual(new Set([0, 1, 2, 3, 4].filter((i) => Math.abs(i - lane) > 1)));
    }
  });
  it('changes nothing by looking ahead, replays from a link in both modes, and no other ball has fish', () => {
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('shark', mode, 43);
      expect(w.stats.shoal).toBeGreaterThan(1);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
    }
    const a = new Round(9, 'shark', { endless: true }), b = new Round(9, 'shark', { endless: true });
    for (let i = 0; i < 8; i++) {
      for (const r of [a, b]) while (r.phase !== 'aim') r.step();
      const p = options(a, 9)[0];
      if (!p) break;
      for (let k = 0; k < 5; k++) a.dashAt(...pull({ ...p, vx: p.vx + k * 0.3 }));
      for (const r of [a, b]) r.launch(...pull(p));
      for (const r of [a, b]) while (r.phase === 'fly') r.step();
      expect(a.score).toBe(b.score);
      expect(a.fish).toEqual(b.fish);
    }
    expect(BALLS.filter((b) => b.shoal).map((b) => b.id)).toEqual(['shark']);
    expect(whole('reed', 'time', 43).fish).toEqual([]);
  });
});

describe('lion', () => {
  const { sizes, pay } = BALLS.find((b) => b.id === 'lion')!.hoops!;
  it('leaps through the hoop the guide showed on every clean shot, and a hoop it hits pays nothing extra', () => {
    const leapt = [0, 0, 0], met = { past: 0, singed: 0, saved: 0 };
    shots('lion', 60, 12, (r, x, y) => {
      const said = r.leapThrough(x, y), c = r.column!, { tx, ty } = r.board;
      return (seen) => {
        const e = of(seen, 'score'), hoop = of(seen, 'hoop'), singe = of(seen, 'singe');
        // Whatever the ring does afterwards, the hoops come first and the guide shows them
        const first = seen.find((s) => s.type === 'hoop' || s.type === 'singe');
        if (said.hit) {
          expect(first?.type).toBe('singe');
          expect([singe!.x, singe!.y]).toEqual([said.hit.x, said.hit.y]);
        } else if (said.which >= 0) {
          expect(first).toMatchObject({ type: 'hoop', which: said.which, times: pay[said.which] });
          expect(hoopAt(c, hoop!.y)).toBe(said.which);
        }
        if (singe) {
          met.singed++;
          // A graze too soft to hear is no hit
          expect(singe.speed).toBeGreaterThan(0.8);
          if (e) {
            met.saved++;
            // The string follows it all the way, not only to the hoop
            const p = r.drawing.at(-1)!.points;
            if (!hoop) expect(Math.hypot(p.at(-2)! - tx, p.at(-1)! - ty)).toBeLessThan(1.35);
            expect([e.trick, e.grade]).toEqual([1, 'rim']);
          }
          return;
        }
        if (!e) return;
        expect(e.trick).toBe(hoop ? pay[hoop.which] : 1);
        if (hoop) leapt[hoop.which]!++;
        else met.past++;
      };
    }, 0.25);
    for (const n of leapt) expect(n).toBeGreaterThan(10);
    expect(met.singed).toBeGreaterThan(40);
    expect(met.saved).toBeGreaterThan(5);
    expect(met.past).toBeGreaterThan(5);
  });
  it('hangs the same three hoops for everybody, in any order, on the screen, clear of the hand and the ring', () => {
    const orders = new Set<string>();
    for (let seed = 1; seed <= 25; seed++) {
      const a = new Round(seed, 'lion', { endless: true }), b = new Round(seed, 'lion', { endless: true });
      for (let i = 0; i < 6; i++) {
        for (const r of [a, b]) while (r.phase !== 'aim') r.step();
        const { x, edges, which } = a.column!;
        expect(a.column).toEqual(b.column);
        expect([...which].sort()).toEqual([0, 1, 2]);
        which.forEach((w, k) => expect(edges[k + 1]! - edges[k]!).toBeCloseTo(2 * sizes[w]!, 6));
        expect(edges[0]!).toBeGreaterThan(0.3);
        expect(edges[3]!).toBeLessThan(7.9);
        expect(x - a.board.tx).toBeGreaterThan(1.6);
        expect(a.board.ox - x).toBeGreaterThan(1.5);
        expect(a.board.panel).toBe(null);
        expect(isFair(a.board)).toBe(true);
        orders.add(which.join());
        for (const r of [a, b]) {
          const o = options(r, 7)[0];
          r.launch(...pull(o ?? ({ vx: -6, vy: 9 } as Plan)));
          while (r.phase === 'fly') r.step();
        }
      }
    }
    expect(orders.size).toBe(6);
    // The smaller, the more it pays, and even the smallest lets the ball through
    for (let i = 1; i < sizes.length; i++) expect([sizes[i]! < sizes[i - 1]!, pay[i]! > pay[i - 1]!]).toEqual([true, true]);
    expect(Math.min(...sizes)).toBeGreaterThan(BALLS.find((b) => b.id === 'lion')!.radius * 1.5);
  });
  it('burns low only where hardly any throw leads on into the ring', () => {
    const low: number[] = [], high: number[] = [];
    for (let seed = 1; seed <= 36; seed++) {
      const first = new Round(seed * 97, 'lion', { endless: true }), c = first.column!;
      if (first.board.spin) continue;
      const before = JSON.stringify([first.board, c]), ways = waysOn(first.board, c, first.ball.radius), made = c.which.map(() => 0);
      expect(JSON.stringify([first.board, c])).toBe(before);
      // Every pull half a unit apart, flown for real. Half as close as waysOn looks, so a quarter as many
      for (let vx = -15; vx <= -2; vx += 0.5)
        for (let vy = 0; vy <= 11; vy += 0.5) {
          const r = new Round(seed * 97, 'lion', { endless: true });
          const { which } = r.leapThrough(vx * AIM_SCALE, vy * AIM_SCALE);
          if (which < 0 || !r.launch(vx * AIM_SCALE, vy * AIM_SCALE)) continue;
          while (r.phase === 'fly') r.step();
          if (r.stats.makes && r.jumped >= 0) made[c.which.indexOf(which)]!++;
        }
      ways.forEach((n, i) => (n < FEW_WAYS ? low : high).push(made[i]!));
    }
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    expect([low.length > 8, high.length > 40]).toEqual([true, true]);
    // Some go in off the rim, which waysOn does not count
    expect(mean(low)).toBeLessThan(mean(high) / 5);
    // It never calls a hoop free that nobody gets through
    expect(high.filter((n) => n < 1).length).toBeLessThan(high.length * 0.03);
  });
  it('changes nothing by looking ahead, replays from a link in both modes, and no other ball has hoops', () => {
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('lion', mode, 43);
      expect(w.stats.hoops).toBeGreaterThan(1);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
    }
    const a = new Round(9, 'lion', { endless: true }), b = new Round(9, 'lion', { endless: true });
    for (let i = 0; i < 8; i++) {
      for (const r of [a, b]) while (r.phase !== 'aim') r.step();
      const p = options(a, 9)[0];
      if (!p) break;
      for (let k = 0; k < 5; k++) a.leapThrough(...pull({ ...p, vx: p.vx + k * 0.3 }));
      for (const r of [a, b]) r.launch(...pull(p));
      for (const r of [a, b]) while (r.phase === 'fly') r.step();
      expect(a.score).toBe(b.score);
      expect(a.column).toEqual(b.column);
    }
    expect(BALLS.filter((b) => b.hoops).map((b) => b.id)).toEqual(['lion']);
    expect(whole('reed', 'time', 43).column).toBe(null);
  });
});

describe('beaver', () => {
  const PAY = BALLS.find((b) => b.id === 'beaver')!.logs!;
  it('drops a log just where the guide said on every clean shot, and pays for the row it joins', () => {
    const seen = { clean: 0, rim: 0, alone: 0, joined: 0, cracked: 0, broken: 0, misses: 0 };
    shots('beaver', 40, 18, (r, x, y) => {
      const said = r.splash(x, y)!, logs = [...r.logs];
      expect(said).toEqual(lay(logs, said.place));
      return (all) => {
        const e = of(all, 'score'), log = of(all, 'log');
        // Only a basket reaches the river, and each one does
        expect(!!log).toBe(!!e);
        if (!e || !log) {
          seen.misses++;
          return void expect(r.logs).toEqual(logs);
        }
        expect(log.lay).toEqual(lay(logs, log.lay.place));
        expect(r.logs).toEqual(log.lay.logs);
        expect(e.trick).toBe(PAY[log.lay.long]);
        if (log.lay.breaks) seen.broken++;
        else if (!log.lay.long) seen.cracked++;
        else if (log.lay.long > 1) seen.joined++;
        else seen.alone++;
        if (e.grade === 'rim') return void seen.rim++;
        seen.clean++;
        expect(log.lay.place).toBe(said.place);
        // It is seen to fall there too
        expect(Math.abs(Math.min(RIVER.logs, log.x) - said.place - 0.5)).toBeLessThan(0.6);
      };
    }, 0.2);
    for (const [what, n] of Object.entries(seen)) expect(n, what).toBeGreaterThan(8);
  });
  it('counts the whole row a log joins, cracks a log that is hit and then breaks it, and washes a full dam away', () => {
    const row = (s: string) => [...s].map((c) => Number(c) as Spot);
    expect(lay(row('000000'), 3)).toMatchObject({ from: 3, long: 1, full: false, logs: row('000100') });
    expect(lay(row('110100'), 2)).toMatchObject({ from: 0, long: 4, full: false, logs: row('111100') });
    expect(lay(row('100001'), 2)).toMatchObject({ from: 2, long: 1, full: false });
    expect(lay(row('111000'), 1)).toMatchObject({ long: 0, full: false, breaks: false, logs: row('121000') });
    expect(lay(row('121000'), 1)).toMatchObject({ long: 0, full: false, breaks: true, logs: row('101000') });
    // A cracked log still counts in its row, and stays cracked
    expect(lay(row('120000'), 2)).toMatchObject({ from: 0, long: 3, breaks: false, logs: row('121000') });
    expect(lay(row('121012'), 3)).toMatchObject({ from: 0, long: RIVER.logs, full: true, logs: row('000000') });
    // A longer row always pays more, and hitting a log never pays more than a new one
    expect(PAY).toHaveLength(RIVER.logs + 1);
    for (let n = 2; n <= RIVER.logs; n++) expect(PAY[n]!).toBeGreaterThan(PAY[n - 1]!);
    expect(PAY[0]!).toBeLessThanOrEqual(PAY[1]!);
  });
  it('breaks a log on the first hit and pays a little more under older rules', () => {
    let hits = 0, scores = 0;
    for (let seed = 1; seed <= 14; seed++) {
      const now = new Round(seed, 'beaver', { endless: true }), then = new Round(seed, 'beaver', { endless: true, rules: 9 });
      for (const r of [now, then]) r.logs = [1, 1, 1, 1, 1, 0];
      for (const p of options(now, 6).slice(0, 1)) {
        const [a, b] = [now, then].map((r) => {
          while (r.phase !== 'aim') r.step();
          r.takeEvents();
          r.launch(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE));
          for (let i = 0; i < 1200 && r.phase !== 'aim'; i++) r.step();
          return r.takeEvents();
        }) as [SimEvent[], SimEvent[]];
        const e = of(a, 'score'), f = of(b, 'score');
        if (!e || !f) continue;
        scores++;
        expect(f.points / e.points).toBeCloseTo(13 / 12, 1);
        if (e.trick > 1) continue;
        hits++;
        const { place } = of(a, 'log')!.lay;
        expect([now.logs[place], then.logs[place]]).toEqual([2, 0]);
      }
    }
    expect(scores).toBeGreaterThan(8);
    expect(hits).toBeGreaterThan(5);
  });
  it('lets the log land before the next throw, replays from a link in both modes, and no other ball has a river', () => {
    shots('beaver', 12, 10, (r) => {
      expect(r.falling).toBeNull();
      return (all) => {
        const types = all.map((e) => e.type);
        if (types.includes('score')) expect(types.indexOf('log')).toBeGreaterThan(types.indexOf('score'));
      };
    });
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('beaver', mode, 43);
      expect(w.stats.dam).toBeGreaterThan(1);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
    }
    expect(BALLS.filter((b) => b.logs).map((b) => b.id)).toEqual(['beaver']);
    const reed = whole('reed', 'time', 43);
    expect(reed.logs).toEqual([]);
    expect(reed.stats.dam).toBe(0);
  });
});

describe('high five', () => {
  const PAY = BALLS.find((b) => b.id === 'high-five')!.claps!;
  it('claps with the earlier shots the guide showed on every clean shot, pays for how many, and a miss sends the oldest one home', () => {
    const counts = [0, 0, 0, 0, 0, 0];
    let missed = 0, rims = 0;
    shots('high-five', 60, 14, (r, x, y) => {
      const said = r.meets(x, y).map((m) => m.id).sort(), was = r.echoes, sky = r.strings.map((h) => h.id), start = r.tick;
      let soon = 0;
      return (seen) => {
        const e = of(seen, 'score'), claps = seen.filter((c): c is Of<'clap'> => c.type === 'clap'), went = claps.map((c) => c.id).sort();
        claps.forEach((c, i) => {
          expect(c.count).toBe(i + 1);
          expect(c.times).toBe(PAY[i + 1]);
          expect(sky).toContain(c.id);
        });
        if (r.tick - start < SWING) soon++;
        expect(soon).toBe(0);
        // There is one echo for every string, always
        expect(r.echoes.map((h) => h.id).sort()).toEqual(r.strings.map((h) => h.id).sort());
        if (!e) {
          missed++;
          expect(r.echoes).toEqual(was.slice(1));
          return void expect(of(seen, 'hush')?.gone.map((h) => h.id) ?? []).toEqual(was.slice(0, 1).map((h) => h.id));
        }
        expect(e.trick).toBe(PAY[claps.length]);
        if (e.grade === 'rim') return void rims++;
        if (!r.board.spin) expect(went).toEqual(said);
        counts[claps.length]!++;
      };
    }, 0.25);
    for (const n of counts.slice(0, 5)) expect(n).toBeGreaterThan(8);
    expect(rims).toBeGreaterThan(20);
    expect(missed).toBeGreaterThan(20);
    for (let n = 1; n < PAY.length; n++) expect(PAY[n]!).toBeGreaterThan(PAY[n - 1]!);
  });
  it('starts with two shots already flying, the same ones for everybody in that sky, and hands stand only where they can be met', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const a = new Round(seed * 7, 'high-five', { mode: 'time' }), b = new Round(seed * 7, 'high-five', { mode: 'balls' });
      expect(a.echoes).toHaveLength(2);
      expect(a.strings).toHaveLength(2);
      expect(a.echoes).toEqual(b.echoes);
      expect(a.strings).toEqual(b.strings);
      for (const m of a.meetingSpots()) {
        expect(m.step).toBeGreaterThanOrEqual(SWING);
        expect(a.echoes.map((e) => e.id)).toContain(m.id);
      }
    }
  });
  it('changes nothing by looking ahead, replays from a link in both modes, and no other ball has echoes', () => {
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('high-five', mode, 43);
      expect(w.stats.claps).toBeGreaterThan(2);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
    }
    const a = new Round(9, 'high-five', { endless: true }), b = new Round(9, 'high-five', { endless: true });
    for (let i = 0; i < 8; i++) {
      for (const r of [a, b]) while (r.phase !== 'aim') r.step();
      const p = options(a, 9)[0];
      if (!p) break;
      a.meetingSpots();
      for (let k = 0; k < 5; k++) a.meets(...pull({ ...p, vx: p.vx + k * 0.3 }));
      for (const r of [a, b]) r.launch(...pull(p));
      for (const r of [a, b]) while (r.phase === 'fly') r.step();
      expect(a.score).toBe(b.score);
      expect(a.echoes).toEqual(b.echoes);
    }
    expect(BALLS.filter((b) => b.claps).map((b) => b.id)).toEqual(['high-five']);
    expect(whole('reed', 'time', 43).echoes).toEqual([]);
  });
});

describe('seesaw', () => {
  const PAY = BALLS.find((b) => b.id === 'seesaw')!.launches!;
  it('comes down where the guide showed on every basket, also off the rim, pays for the balls it launches, and a miss leaves them alone', () => {
    const flew = [0, 0, 0, 0, 0, 0];
    let missed = 0, rims = 0, edges = 0;
    shots('seesaw', 60, 14, (r, x, y) => {
      const said = r.tips(x, y)!, was = r.piles;
      return (seen) => {
        const e = of(seen, 'score');
        if (!e) {
          missed++;
          expect(of(seen, 'seesaw')).toBe(undefined);
          return void expect(r.piles).toEqual(was);
        }
        const { slam: did, x: down, before } = of(seen, 'seesaw')!;
        if (!e.banked) expect(did).toEqual(said);
        expect(before).toEqual(was);
        expect(e.trick).toBe(PAY[did.flown.length]);
        expect(r.piles).toEqual(did.balls);
        // It is seen to come to rest in the place that counts
        expect(Math.floor(down)).toBe(did.place);
        if (down === ENDS[0] || down === ENDS[1]) edges++;
        if (e.grade === 'rim') return void rims++;
        flew[did.flown.length]!++;
      };
    }, 0.25);
    for (const n of flew.slice(1, 5)) expect(n).toBeGreaterThan(8);
    expect(edges).toBeGreaterThan(5);
    expect(rims).toBeGreaterThan(20);
    expect(missed).toBeGreaterThan(20);
  });
  it('falls to the place it counts in, also when a tilted ring catches it on the way up. Older rounds keep the old fall', () => {
    for (const [ball, rules] of [['seesaw', undefined], ['beaver', undefined], ['puppy', undefined], ['beaver', 10], ['puppy', 10]] as const) {
      let baskets = 0, astray = 0;
      for (let seed = 1; seed <= 120; seed++) {
        const r = new Round(seed * 29, ball, { endless: true, ...(rules && { rules }) }), rng = new Rng(seed);
        for (let i = 0; i < 14; i++) {
          while (r.phase !== 'aim') r.step();
          // So fast and flat that some still climb at the ring
          const { ox, oy, tx, ty } = r.board, t = rng.range(0.4, 0.75);
          r.takeEvents();
          r.launch(...pull({ vx: (tx - ox) / t, vy: (ty - oy) / t + 7 * t } as Plan));
          let e: Of<'score'> | undefined;
          for (let gone = false; !e && !gone; gone = r.events.some((h) => h.type === 'miss')) {
            r.step();
            e = of(r.events, 'score');
          }
          const down = r.falling ?? r.leaping ?? r.dropping;
          if (!down || e?.grade === 'rim') continue;
          for (let k = 0; k < down.steps; k++) r.step();
          baskets++;
          const place = r.falling?.lay.place ?? r.leaping?.leap.to ?? r.dropping!.event.slam.place, x = Math.max(0, Math.min(6, r.body.x));
          if (x < place - 0.15 || x > place + 1.15) astray++;
        }
      }
      expect(baskets).toBeGreaterThan(400);
      if (rules) expect(astray, ball).toBeGreaterThan(10);
      else expect(astray, ball).toBeLessThan(3);
    }
  });
  it('throws up the nearest balls first, for as long as the blow lasts, and half of them come back', () => {
    // At the end it has force for 9: one beside the middle takes 1, the next 2 and the last 3
    expect(slam(SEESAW_START, 0, PAY)).toEqual({ place: 0, flown: [3, 4, 5], back: [3, 3], pay: 8, balls: [2, 1, 1, 2, 0, 0] });
    expect(slam(SEESAW_START, 2, PAY)).toEqual({ place: 2, flown: [3, 4], back: [3], pay: 4, balls: [1, 1, 2, 1, 0, 1] });
    expect(slam([0, 0, 0, 2, 2, 2], 0, PAY)).toMatchObject({ flown: [3, 3, 4, 4, 5], back: [3, 3, 4], pay: 32, balls: [1, 0, 0, 2, 1, 1] });
    expect(slam([0, 0, 0, 0, 0, 1], 2, PAY)).toMatchObject({ flown: [5], back: [3], pay: 2, balls: [0, 0, 1, 1, 0, 0] });
    // Nobody on the other side, and a place that is already full
    expect(slam([0, 0, 0, 0, 2, 0], 4, PAY)).toMatchObject({ flown: [], pay: 1, balls: [0, 0, 0, 0, 2, 0] });
    expect(leanOf([0, 0, 1, 0, 0, 0])).toBe(SEESAW.lean);
    expect(leanOf([0, 1, 0, 0, 0, 1])).toBe(-SEESAW.lean);
    expect(leanOf(SEESAW_START)).toBe(0);
    for (let n = 1; n < PAY.length; n++) expect(PAY[n]!).toBe(PAY[n - 1]! * 2);
  });
  it('changes nothing by looking ahead, replays from a link in both modes, and no other ball has a seesaw', () => {
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('seesaw', mode, 43);
      expect(w.stats.launched).toBeGreaterThan(2);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
    }
    const a = new Round(9, 'seesaw', { endless: true }), b = new Round(9, 'seesaw', { endless: true });
    for (let i = 0; i < 8; i++) {
      for (const r of [a, b]) while (r.phase !== 'aim') r.step();
      const p = options(a, 9)[0];
      if (!p) break;
      for (let k = 0; k < 5; k++) a.tips(...pull({ ...p, vx: p.vx + k * 0.3 }));
      for (const r of [a, b]) r.launch(...pull(p));
      for (const r of [a, b]) while (r.phase === 'fly') r.step();
      expect(a.score).toBe(b.score);
      expect(a.piles).toEqual(b.piles);
    }
    expect(BALLS.filter((b) => b.launches).map((b) => b.id)).toEqual(['seesaw']);
    expect(whole('reed', 'time', 43).piles).toEqual([]);
  });
});

describe('racer', () => {
  const PAY = BALLS.find((b) => b.id === 'racer')!.races!;
  it('comes in where the guide showed on every clean shot, pays for the place, and a miss takes no place', () => {
    const places = [0, 0, 0, 0, 0, 0];
    let missed = 0, rims = 0;
    shots('racer', 90, 14, (r, x, y) => {
      const said = r.racing(x, y)!, { racers } = r;
      return (seen) => {
        const e = of(seen, 'score'), end = of(seen, 'finish')?.finish;
        if (!e) {
          missed++;
          expect(r.finish).toBe(null);
          return void expect(end).toBe(undefined);
        }
        expect(r.finish).toEqual(end);
        expect(e.trick).toBe(PAY[RACERS + 1 - end!.place]);
        // Everybody it beat comes later, and everybody else was there before it
        const steps = e.grade === 'rim' ? r.flightTicks : said.steps;
        expect(racers.filter((q) => q.steps > steps)).toHaveLength(RACERS + 1 - end!.place);
        if (e.grade === 'rim') return void rims++;
        expect(said).toMatchObject({ ...end, near: true });
        places[end!.place - 1]!++;
      };
    }, 0.25);
    for (const n of places) expect(n).toBeGreaterThan(8);
    expect(rims).toBeGreaterThan(10);
    expect(missed).toBeGreaterThan(20);
    for (let n = 1; n < PAY.length; n++) expect(PAY[n]!).toBeGreaterThan(PAY[n - 1]!);
  });
  it('sends every rival cleanly through the ring, in order, and always leaves a way to win', () => {
    // The same sky as far into a round as this, for a throw that changes nothing else
    const sky = (seed: number, mode: 'time' | 'balls', index: number): Round => {
      const r = new Round(seed * 131, 'racer', { mode, endless: true });
      for (let i = 0; i < index; i++) (r as unknown as { nextBoard(): void }).nextBoard();
      r.phase = 'aim';
      return r;
    };
    const rings = new Map<string, number>();
    for (let seed = 1; seed <= 40; seed++) for (const mode of ['time', 'balls'] as const) for (const index of [0, 6, 13, 20]) {
      const { board: b, racers } = sky(seed, mode, index), first = racers[0]!;
      rings.set(b.ring, (rings.get(b.ring) ?? 0) + 1);
      expect(racers).toHaveLength(RACERS);
      expect(b.spin).toBe(0);
      expect(b.panel).toBe(null);
      racers.forEach((c, i) => {
        if (i) expect(c.steps).toBeGreaterThan(racers[i - 1]!.steps);
        if (i) expect(c.top).toBeGreaterThan(racers[i - 1]!.top + 0.149);
        // Where it goes through, it is well inside the ring
        const { x, y } = racerAt(b, c, c.steps), off = Math.abs((x - b.tx) * b.ny - (y - b.ty) * b.nx);
        expect(off).toBeLessThan(RING_RADIUS * RINGS[b.ring].size - RIM_THICKNESS);
      });
      // Around the throw of the fastest there is one that gets there first
      let won = false;
      for (let i = -12; i <= 12 && !won; i++) for (let j = -12; j <= 4 && !won; j++) {
        const x = Math.round((first.vx + i * 0.07) * AIM_SCALE), y = Math.round((first.vy + j * 0.07) * AIM_SCALE), r = sky(seed, mode, index), said = r.racing(x, y)!;
        if (said.place > 1 || !said.near) continue;
        r.launch(x, y);
        while (r.phase === 'fly') r.step();
        won = r.finish?.place === 1;
      }
      expect(won, `seed ${seed} ${mode} ${index} ${b.ring}`).toBe(true);
    }
    expect([...rings.keys()].sort()).toEqual(['hard', 'lip', 'normal', 'soft', 'tight', 'wide']);
    expect(Math.min(...rings.values())).toBeGreaterThan(8);
  });
  it('counts who was there first, and knows a close finish', () => {
    const field = [60, 64, 70, 80, 99].map((steps) => ({ vx: -8, vy: 9, steps, top: 5 }));
    expect(finish(field, 58, PAY)).toEqual({ place: 1, times: 15, ahead: 2, behind: 0 });
    expect(finish(field, 60, PAY)).toEqual({ place: 2, times: 9, ahead: 4, behind: 0 });
    expect(finish(field, 75, PAY)).toEqual({ place: 4, times: 4, ahead: 5, behind: 5 });
    expect(finish(field, 120, PAY)).toEqual({ place: 6, times: 2, ahead: 0, behind: 21 });
    expect([56, 55, 61, 64, 66].map((n) => photo(finish(field, n, PAY)))).toEqual([true, false, true, false, false]);
    expect(4 / HZ).toBeLessThan(0.034);
  });
  it('changes nothing by looking ahead, replays from a link in both modes, and no other ball has rivals', () => {
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('racer', mode, 43);
      expect(w.stats.wins).toBeGreaterThan(0);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
    }
    const a = new Round(9, 'racer', { endless: true }), b = new Round(9, 'racer', { endless: true });
    for (let i = 0; i < 8; i++) {
      for (const r of [a, b]) while (r.phase !== 'aim') r.step();
      const p = options(a, 9)[0];
      if (!p) break;
      for (let k = 0; k < 5; k++) a.racing(...pull({ ...p, vx: p.vx + k * 0.3 }));
      for (const r of [a, b]) r.launch(...pull(p));
      for (const r of [a, b]) while (r.phase === 'fly') r.step();
      expect(a.score).toBe(b.score);
      expect(a.finish).toEqual(b.finish);
    }
    expect(BALLS.filter((b) => b.races).map((b) => b.id)).toEqual(['racer']);
    expect(whole('reed', 'time', 43).racers).toEqual([]);
  });
});

describe('gong', () => {
  const ball = BALLS.find((b) => b.id === 'gong')!, GONG = ball.gong!;
  /** The same sky as far into a round as this, for a throw that changes nothing else. */
  const sky = (seed: number, mode: 'time' | 'balls', index: number): Round => {
    const r = new Round(seed * 131, 'gong', { mode, endless: true });
    for (let i = 0; i < index; i++) (r as unknown as { nextBoard(): void }).nextBoard();
    r.phase = 'aim';
    return r;
  };
  it('rings when the guide said so, pays for its metal, and a ball that then misses still gets a little', () => {
    const paid = [0, 0, 0];
    let rang = 0, straight = 0, hummed = 0, blocked = 0;
    shots('gong', 70, 14, (r, x, y) => {
      const { gong: g } = r, said = r.bangs(x, y), before = r.score;
      return (seen) => {
        const hit = of(seen, 'gong'), e = of(seen, 'score'), hum = of(seen, 'hum');
        expect(of(seen, 'bank')).toBe(undefined);
        expect(seen.filter((s) => s.type === 'gong').length).toBeLessThanOrEqual(1);
        // A ball that touched the rim first goes its own way, and so does one that only meets the gong after that
        const rim = seen.findIndex((s) => s.type === 'rim'), bell = seen.findIndex((s) => s.type === 'gong');
        if (rim < 0 || (bell >= 0 && bell < rim)) expect(!!said && !said.rim).toBe(!!hit);
        else {
          // The guide never leads through the ring to the gong
          expect(said?.rim ?? true).toBe(true);
          if (said) blocked++;
        }
        if (hit) {
          rang++;
          // Still the same gong, a little further into its swing
          expect(hit.gong).toMatchObject({ metal: g!.metal, size: g!.size, rock: { home: g!.rock!.home } });
          expect(hit.times).toBe(GONG.pay[g!.metal]);
          if (said && !said.rim && (rim < 0 || bell < rim)) expect(Math.hypot(hit.x - said.x, hit.y - said.y)).toBeLessThan(0.5);
        }
        if (e) {
          expect(hum).toBe(undefined);
          expect(e.trick).toBe(hit ? GONG.pay[g!.metal] : 1);
          if (hit) paid[g!.metal]!++;
          else straight++;
          return;
        }
        if (!hit) return void expect(hum).toBe(undefined);
        hummed++;
        expect(hum!.points).toBe(Math.round(ball.makePoints * hit.times * GONG.miss));
        expect(r.score).toBe(before + hum!.points);
      };
    }, 0.25);
    for (const n of paid) expect(n).toBeGreaterThan(5);
    expect(rang).toBeGreaterThan(70);
    expect(straight).toBeGreaterThan(100);
    expect(blocked).toBeGreaterThan(0);
    expect(hummed).toBeGreaterThan(20);
    expect(GONG.pay[0]!).toBeLessThan(GONG.pay[1]!);
    expect(GONG.pay[1]!).toBeLessThan(GONG.pay[2]!);
  });
  it('hangs on the screen in every size and metal, can be hit, and never blocks the straight way', () => {
    const kinds = new Map<string, number>();
    let skies = 0, none = 0;
    for (let seed = 1; seed <= 45; seed++) for (const mode of ['time', 'balls'] as const) for (const index of [0, 5, 11, 17]) {
      const r = sky(seed, mode, index), { board: b, gong: g } = r;
      skies++;
      expect(b.spin).toBe(0);
      expect(b.panel).toBe(g);
      const all = options(r, 30);
      expect(all.some((p) => !p.banked), `straight, seed ${seed} ${mode} ${index}`).toBe(true);
      if (!g) {
        none++;
        continue;
      }
      kinds.set(`${g.size}${g.metal}`, (kinds.get(`${g.size}${g.metal}`) ?? 0) + 1);
      expect(g.half).toBe(GONG.sizes[g.size]);
      expect(g.nx * g.nx + g.ny * g.ny).toBeCloseTo(1, 9);
      expect(g.y + Math.abs(g.nx) * g.half).toBeLessThanOrEqual(7.5);
      expect(g.x - Math.abs(g.ny) * g.half).toBeGreaterThanOrEqual(0.2);
      // And so at both ends of its swing, where the straight way is open too
      const beat = BEATS[g.metal]!;
      for (const k of [beat / 4, (beat * 3) / 4]) {
        const end = later(g, k);
        expect(end.y + Math.abs(end.nx) * end.half).toBeLessThanOrEqual(7.8);
        expect(end.x - Math.abs(end.ny) * end.half).toBeGreaterThanOrEqual(0);
        if (seed > 15) continue;
        r.board = { ...b, panel: end };
        expect(options(r, 30).some((p) => !p.banked), `straight at the end of a swing, seed ${seed} ${mode} ${index}`).toBe(true);
      }
    }
    // In about one sky of seven there is no place for a gong that keeps its promise, and the shot is a plain one
    expect(none / skies).toBeLessThan(0.22);
    expect([...kinds.keys()].sort()).toEqual(['00', '01', '02', '10', '11', '12', '20', '21', '22']);
    // Gold is mostly small and bronze is mostly big
    expect(kinds.get('02')!).toBeGreaterThan(kinds.get('22')!);
    expect(kinds.get('20')!).toBeGreaterThan(kinds.get('00')!);
  });
  it('rocks to a steady beat, gold the most and the quickest, and further as the round goes on', () => {
    expect(BEATS[0]).toBeGreaterThan(BEATS[1]!);
    expect(BEATS[1]).toBeGreaterThan(BEATS[2]!);
    const lean = [[], [], []] as number[][], early: number[] = [], late: number[] = [];
    for (let seed = 1; seed <= 60; seed++) for (const index of [0, 12]) {
      const g = sky(seed, 'time', index).gong;
      if (!g) continue;
      const { home, far } = g.rock!, beat = BEATS[g.metal]!;
      expect(far).toBeGreaterThan(0);
      expect(far).toBeLessThanOrEqual(GONG.rocks[g.metal]!);
      if (index) lean[g.metal]!.push(far);
      (index ? late : early).push(far / GONG.rocks[g.metal]!);
      // It starts in the middle, comes back there, and leans as far to one side as to the other
      for (const k of [0, beat / 2, beat]) for (const at of ['x', 'y', 'nx', 'ny'] as const) expect(later(g, k)[at]).toBeCloseTo(home[at], 9);
      expect(later(g, beat / 4).x - home.x).toBeCloseTo(home.x - later(g, (beat * 3) / 4).x, 9);
      expect(later(later(g, 30), 47)).toEqual(later(g, 77));
    }
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(mean(lean[1]!)).toBeGreaterThan(mean(lean[0]!));
    expect(mean(lean[2]!)).toBeGreaterThan(mean(lean[1]!));
    expect(mean(late)).toBeGreaterThan(mean(early));
  });
  it('makes the moment count: the same pull goes in at one time and not at another', () => {
    let pulls = 0, turned = 0;
    for (let seed = 1; seed <= 40; seed++) {
      // The first pull off the gong that goes in when it is let go at once
      const after = (p: Plan, eighths: number) => {
        const r = sky(seed, 'time', 12);
        for (let i = 0; i < (eighths * BEATS[r.gong!.metal]!) / 8; i++) r.step();
        r.takeEvents();
        r.launch(...pull(p));
        while (r.phase === 'fly') r.step();
        return !!of(r.takeEvents(), 'score');
      };
      const p = options(sky(seed, 'time', 12), 15).find((o) => o.banked && o.room > 0.1 && after(o, 0));
      if (!p) continue;
      pulls++;
      expect(after(p, 8)).toBe(true);
      if ([1, 2, 3, 4, 5, 6, 7].some((k) => !after(p, k))) turned++;
    }
    expect(pulls).toBeGreaterThan(20);
    expect(turned / pulls).toBeGreaterThan(0.7);
  });
  it('hangs still in rounds from before it could rock, and pays what it paid then', () => {
    const old = new Round(5 * 131, 'gong', { rules: 11, endless: true }), now = new Round(5 * 131, 'gong', { endless: true });
    expect(old.ball.makePoints).toBe(11);
    expect(now.ball.makePoints).toBe(ball.makePoints);
    for (let i = 0; i < 12; i++) {
      for (const r of [old, now]) (r as unknown as { nextBoard(): void }).nextBoard();
      const { gong: g } = old;
      expect(g?.rock).toBe(undefined);
      expect(!!g).toBe(!!now.gong);
      if (!g) continue;
      expect(now.gong!.rock!.home).toMatchObject({ x: g.x, y: g.y, nx: g.nx, ny: g.ny });
      old.step();
      expect(old.gong).toBe(g);
    }
  });
  it('shows the way off the gong but never the way into the ring', () => {
    let seen = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const r = sky(seed, 'time', seed % 9), { board: b } = r, before = JSON.stringify(r);
      for (const p of options(r, 12)) {
        const said = r.bangs(...pull(p));
        expect(!!said).toBe(p.banked);
        if (!said) continue;
        seen++;
        expect(said.way.length).toBeLessThanOrEqual(4);
        for (let i = 0; i < said.way.length; i += 2) expect((said.way[i]! - b.tx) * b.nx + (said.way[i + 1]! - b.ty) * b.ny).toBeGreaterThan(0);
      }
      expect(JSON.stringify(r)).toBe(before);
    }
    expect(seen).toBeGreaterThan(40);
  });
  it('replays from a link in both modes, gives everyone the same gongs, and no other ball has one', () => {
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('gong', mode, 47);
      expect(w.stats.gongs).toBeGreaterThan(0);
      expect(w.stats.golds).toBeLessThanOrEqual(w.stats.gongs);
      expect(w.stats.banks).toBe(w.stats.gongs);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
      for (const index of [0, 4, 9]) expect(sky(8, mode, index).gong).toEqual(sky(8, mode, index).gong);
    }
    expect(BALLS.filter((b) => b.gong).map((b) => b.id)).toEqual(['gong']);
    const reed = whole('reed', 'time', 47);
    expect(reed.gong).toBe(null);
    expect(reed.stats.gongs + reed.stats.golds).toBe(0);
  });
});

describe('atom', () => {
  const ball = BALLS.find((b) => b.id === 'atom')!, HOW = ball.orbits!, STAY = Math.round(HOW.join * HZ), CYCLE = STAY * HOW.pay.length;
  /** A sky with electrons, this many steps after its ring came up. */
  const sky = (seed: number, age: number, index = 0): Round => {
    const r = new Round(seed * 131, 'atom', { endless: true });
    for (let i = 0; i < index; i++) (r as unknown as { nextBoard(): void }).nextBoard();
    r.phase = 'aim';
    for (let i = 0; i < age; i++) r.step();
    r.takeEvents();
    return r;
  };
  it('doubles the shot for every electron the ball slips past, and the guide says how many and which one would hit', () => {
    const seen = new Map<number, number>();
    let zaps = 0, loose = 0, out = 0;
    for (let seed = 1; seed <= 60; seed++) for (let turn = 0; turn < 12; turn++) {
      const r = sky(seed, (turn * 53 + seed * 17) % CYCLE, seed % 5), rng = new Rng(seed * 100 + turn), all = options(r, 7), p = all[Math.floor(rng.next() * all.length)];
      if (!p) continue;
      const [x, y] = pull({ ...p, vx: p.vx + rng.range(-0.4, 0.4), vy: p.vy + rng.range(-0.4, 0.4) }), said = r.slips(x, y)!, before = r.score;
      r.launch(x, y);
      while (r.phase === 'fly') r.step();
      const events = r.takeEvents(), slip = of(events, 'slip'), zap = of(events, 'zap'), e = of(events, 'score'), spark = of(events, 'loose'), rim = events.findIndex((s) => s.type === 'rim'), first = events.findIndex((s) => s.type === 'slip' || s.type === 'zap');
      expect(events.filter((s) => s.type === 'slip').length).toBeLessThanOrEqual(1);
      // The guide keeps its word, unless the ball has touched the ring before
      if (first >= 0 && (rim < 0 || first < rim)) {
        expect(said.hit >= 0).toBe(events[first]!.type === 'zap');
        if (slip) expect(slip.count).toBe(said.count);
        else expect([zap!.which, zap!.count]).toEqual([said.hit, said.count]);
      }
      if (slip) expect(slip.times).toBe(HOW.pay[slip.count - 1]);
      if (zap) zaps++;
      if (e) {
        expect(e.trick).toBe(zap ? 1 : HOW.pay[slip!.count - 1]);
        expect(r.stats.electrons).toBe(zap ? 0 : slip!.count);
        if (!zap) seen.set(slip!.count, (seen.get(slip!.count) ?? 0) + 1);
        expect(spark).toBe(undefined);
        continue;
      }
      out++;
      expect(!!spark).toBe(!!zap);
      if (!spark) continue;
      loose++;
      expect(spark.points).toBe(Math.round(ball.makePoints * HOW.pay[zap!.count - 1]! * HOW.spark));
      expect(r.score).toBe(before + spark.points);
    }
    expect([...seen.keys()].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(seen.get(1)!).toBeGreaterThan(seen.get(6)!);
    expect(zaps).toBeGreaterThan(100);
    expect(loose).toBeGreaterThan(80);
    expect(out).toBeGreaterThan(loose);
    HOW.pay.forEach((n, i) => expect(n).toBe(2 ** i));
  });
  it('adds one electron at a time, makes room for it without a jump, and starts again with one', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = sky(seed, 0, seed % 4), a = r.atom!;
      expect(r.board.spin).toBe(0);
      expect(r.board.panel).toBe(null);
      let last = electronAt(a, HOW, 0, 0), others: (typeof last)[] = [last];
      for (let age = 1; age < CYCLE * 2; age++) {
        const n = countAt(HOW, age), now = Array.from({ length: n }, (_, k) => electronAt(a, HOW, age, k));
        expect(n).toBe(1 + Math.floor((age % CYCLE) / STAY));
        for (const e of now) expect(Math.hypot(e.x, e.y)).toBeCloseTo(HOW.reach, 4);
        // The ones that were there already only glide
        const fastest = HOW.reach * 2 * Math.PI * (HOW.fast / HZ + 0.5 / (0.3 * HZ)) + 0.001;
        now.slice(0, Math.min(n, others.length)).forEach((e, k) => expect(Math.hypot(e.x - others[k]!.x, e.y - others[k]!.y)).toBeLessThan(fastest));
        others = now;
        last = now[0]!;
      }
      // Once they have settled there is the same room between all of them
      const six = Array.from({ length: 6 }, (_, k) => electronAt(a, HOW, CYCLE - 1, k)), gaps = six.map((e, k) => Math.hypot(e.x - six[(k + 1) % 6]!.x, e.y - six[(k + 1) % 6]!.y));
      for (const g of gaps) expect(g).toBeCloseTo(HOW.reach, 3);
      expect(HOW.reach - 2 * HOW.size - 2 * ball.radius).toBeGreaterThan(0.4);
    }
  });
  it('makes the moment count, and nearly always leaves a way in at every number of electrons', () => {
    let skies = 0, open = 0, pulls = 0, both = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const r = sky(seed, 0, seed % 6), all = options(r, 9).map(pull);
      for (let n = 1; n <= 6; n++) {
        skies++;
        let found = false;
        for (const p of all) {
          let clear = 0, shut = 0;
          for (let k = 0; k < STAY; k += 9) {
            r.age = (n - 1) * STAY + k + CYCLE - 100;
            const s = r.slips(...p);
            if (s && s.count === n) s.hit < 0 ? clear++ : shut++;
          }
          found ||= clear > 0;
          if (n < 3 || clear + shut < 5) continue;
          pulls++;
          if (clear && shut) both++;
        }
        if (found) open++;
      }
    }
    expect(open / skies).toBeGreaterThan(0.93);
    expect(both / pulls).toBeGreaterThan(0.7);
  });
  it('shows outlines where they pass closest, never the way into the ring, and looking changes nothing', () => {
    let looked = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const r = sky(seed, (seed * 71) % CYCLE, seed % 7), { board: b } = r, before = JSON.stringify(r);
      for (const p of options(r, 9)) {
        const s = r.slips(...pull(p));
        if (!s) continue;
        looked++;
        expect(isThrough(HOW, ball.radius, s.x - b.tx, s.y - b.ty)).toBe(false);
        expect(s.passes.some((q) => q.gap < 0)).toBe(s.hit >= 0);
        for (const q of s.passes) expect(Math.hypot(q.x - b.tx, q.y - b.ty)).toBeCloseTo(HOW.reach, 4);
      }
      expect(JSON.stringify(r)).toBe(before);
    }
    expect(looked).toBeGreaterThan(150);
  });
  it('replays from a link in both modes, gives everyone the same electrons, and no other ball has them', () => {
    for (const mode of ['time', 'balls'] as const) {
      const w = whole('atom', mode, 47);
      expect(w.stats.makes).toBeGreaterThan(0);
      expect(verify(decode(encode(toChallenge(w)))!)).toBe(true);
    }
    expect(sky(8, 0, 4).atom).toEqual(sky(8, 0, 4).atom);
    expect(BALLS.filter((b) => b.orbits).map((b) => b.id)).toEqual(['atom']);
    const reed = whole('reed', 'time', 47);
    expect([reed.atom, reed.stats.electrons, reed.slips(-400, 600)]).toEqual([null, 0, null]);
  });
});

describe('payouts within reach', () => {
  const find = { seesaw: (r: Round) => (x: number, y: number) => r.tips(x, y)?.place, puppy: (r: Round) => (x: number, y: number) => r.fetch(x, y)?.to, shark: (r: Round) => (x: number, y: number) => r.dashAt(x, y)?.lane };
  it.each(['seesaw', 'puppy', 'shark'] as const)('%s: a bright number can be hit, a faint one hardly ever, and looking changes nothing', (id) => {
    let bright = 0, hit = 0, faint = 0, astray = 0;
    for (let seed = 1; seed <= 60; seed++) for (const index of [0, 5, 11]) {
      const sky = (): Round => {
        const r = new Round(seed * 53, id, { endless: true });
        for (let i = 0; i < index; i++) (r as unknown as { nextBoard(): void }).nextBoard();
        r.phase = 'aim';
        return r;
      };
      const r = sky(), before = JSON.stringify(r), ways = waysTo(r, id === 'shark' ? 5 : LAWN.spots, find[id](r));
      expect(JSON.stringify(r)).toBe(before);
      expect(ways.every((n) => n >= 0)).toBe(true);
      expect(ways).toHaveLength(id === 'shark' ? 5 : LAWN.spots);
      if (r.board.spin) continue;
      // Arcs that leave room around them, thrown to see where they end
      const went = new Set<number>();
      for (const p of options(r, 30)) {
        if (p.room < 0.15) continue;
        const [x, y] = pull(p), place = find[id](r)(x, y), t = sky();
        if (place === undefined || went.has(place)) continue;
        t.launch(x, y);
        while (t.phase === 'fly') t.step();
        if (t.stats.makes) went.add(place);
      }
      ways.forEach((n, place) => {
        if (n >= 6) {
          bright++;
          if (went.has(place)) hit++;
        } else if (n < NO_WAY) {
          faint++;
          if (went.has(place)) astray++;
        }
      });
    }
    expect(bright).toBeGreaterThan(200);
    expect(faint).toBeGreaterThan(80);
    expect(hit / bright).toBeGreaterThan(0.9);
    expect(astray / faint).toBeLessThan(0.12);
  });
});
