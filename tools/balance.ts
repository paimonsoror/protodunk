// Plays every ball with simulated players and compares it with Reed, the starting ball.
//   npm run balance            table for all balls
//   npm run balance -- --tune  also rewrites the points in src/sim/balls.ts
//   npm run balance -- --write also writes docs/BALLS.md
// The players are invented: they aim well, never tap Movers and do not use the guide. This finds broken balls. It cannot say which are fun.
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BALLS, FAMILIES } from '../src/sim/balls.ts';
import { HZ } from '../src/sim/constants.ts';
import { choose, throwPlan } from '../src/sim/player.ts';
import { Rng } from '../src/sim/rng.ts';
import { Round } from '../src/sim/round.ts';

// Matched to the first real round: 62% made with about 2 seconds of aiming, close to Novice
const LEVELS = [['Expert', 0.25], ['Middle', 0.45], ['Novice', 0.7]] as const;
const AIM_SECONDS = 2;
// Bonuses multiply, so single rounds swing widely. Fewer rounds than this gave misleading averages
const ROUNDS = 240;
interface Result { points: number; throws: number; swish: number; rim: number; knots: number; crossed: number; high: number; fast: number }

function playBall(id: string, error: number, first: number, rounds: number): Result {
  const t: Result = { points: 0, throws: 0, swish: 0, rim: 0, knots: 0, crossed: 0, high: 0, fast: 0 };
  for (let k = first; k < first + rounds; k++) {
    const r = new Round(k * 7919 + 13, id);
    const rng = new Rng(k + 1);
    let ready = 0;
    while (r.phase !== 'over') {
      if (r.phase === 'aim' && ready++ > HZ * AIM_SECONDS) {
        throwPlan(r, choose(r, 'read', rng, 7), error, rng);
        ready = 0;
      }
      r.step();
    }
    const s = r.stats;
    t.points += r.score; t.throws += s.throws; t.swish += s.swishes; t.rim += s.makes - s.swishes; t.knots += s.knots; t.high += s.highs; t.fast += s.fasts; t.crossed += s.crossed / Math.max(1, s.makes) / rounds;
  }
  return t;
}

const tested = BALLS.filter((b) => !b.tap);
async function run(first: number, rounds: number): Promise<Map<string, Result[]>> {
  const SHARDS = 2;
  const jobs = LEVELS.flatMap(([, error], level) => Array.from({ length: SHARDS }, (_, shard) => new Promise<[number, [string, Result][]]>((done, fail) => {
    const p = fork(fileURLToPath(import.meta.url), ['worker', String(error), String(first), String(rounds), String(shard), String(SHARDS)]);
    p.on('message', (m) => done([level, m as [string, Result][]]));
    p.on('error', fail);
    p.on('exit', (code) => code && fail(new Error(`worker stopped with ${code}`)));
  })));
  const all = new Map<string, Result[]>();
  for (const [level, rows] of await Promise.all(jobs)) for (const [id, r] of rows) {
    const row = all.get(id) ?? [];
    row[level] = r;
    all.set(id, row);
  }
  return all;
}
const relative = (all: Map<string, Result[]>, id: string) => LEVELS.map((_, k) => all.get(id)![k]!.points / all.get('reed')![k]!.points);
const average = (x: number[]) => Math.cbrt(x[0]! * x[1]! * x[2]!);

if (process.argv[2] === 'worker') {
  const [error, first, rounds, shard, shards] = process.argv.slice(3).map(Number) as [number, number, number, number, number];
  process.send!(tested.filter((_, i) => i % shards === shard).map((b) => [b.id, playBall(b.id, error, first, rounds)]));
} else {
  const tune = process.argv.includes('--tune');
  const all = await run(tune ? 0 : 5000, ROUNDS);
  if (tune) {
    const file = fileURLToPath(new URL('../src/sim/balls.ts', import.meta.url));
    let text = readFileSync(file, 'utf8');
    for (const b of tested) {
      if (b.id === 'reed') continue;
      const by = average(relative(all, b.id));
      const make = Math.max(1, Math.round(b.makePoints / by));
      const string = b.stringPoints ? Math.max(1, Math.round(b.stringPoints / by)) : 0;
      text = text.replace(new RegExp(`(ball\\("${b.name}", "\\w+", "\\w+", )\\[\\d+, \\d+\\]`), `$1[${make}, ${string}]`);
    }
    writeFileSync(file, text);
    console.log('Points rewritten. Run again without --tune to check on fresh rounds.');
  } else {
    const rows = tested.map((b) => ({ b, rel: relative(all, b.id), m: all.get(b.id)![1]! }));
    for (const { b, rel, m } of rows) console.log(`${b.name.padEnd(13)} ${String(b.makePoints).padStart(3)} ${String(b.stringPoints).padStart(3)}  ${rel.map((x) => x.toFixed(2)).join(' ')}  avg ${average(rel).toFixed(2)} | swish ${Math.round((m.swish / m.throws) * 100)}% rim ${Math.round((m.rim / m.throws) * 100)}% knots ${Math.round((m.knots / m.throws) * 100)}% high ${Math.round((m.high / m.throws) * 100)}% fast ${Math.round((m.fast / m.throws) * 100)}% crossed ${m.crossed.toFixed(1)}`);
    const avg = rows.map((r) => average(r.rel));
    console.log(`Average against Reed: ${Math.min(...avg).toFixed(2)} to ${Math.max(...avg).toFixed(2)}`);
    if (process.argv.includes('--write')) {
      const when = { prototype: 'Prototype', launch: 'Launch', later: 'Later' } as const;
      const lines = ['# Balls', '', 'Written by `npm run balance -- --write`. Do not edit by hand.', '',
        'A family is one idea you can feel. A ball is one trade-off within it.', '',
        `The last three columns compare average points with Reed, the starting ball, over ${ROUNDS} simulated rounds at three levels of aim. The players are invented, so this finds broken balls and does not predict real scores. Movers are untested because the simulated player never taps.`, '',
        'Launch means the first 24, which include the 6 prototype balls. Add `?all` to the game address to try all 60.'];
      for (const [family, idea] of Object.entries(FAMILIES)) {
        lines.push('', `## ${family}`, '', idea, '', '| Ball | When | Strength | Weakness | Make | String | Expert | Middle | Novice |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
        for (const b of BALLS.filter((x) => x.family === family)) {
          const rel = b.tap ? ['', '', ''] : relative(all, b.id).map((x) => x.toFixed(2));
          lines.push(`| ${b.name} | ${when[b.stage]} | ${b.strength} | ${b.weakness} | ${b.makePoints} | ${b.stringPoints} | ${rel.join(' | ')} |`);
        }
      }
      writeFileSync(fileURLToPath(new URL('../docs/BALLS.md', import.meta.url)), lines.join('\n') + '\n');
    }
    LEVELS.forEach(([name], k) => console.log(`${name} best five: ${[...rows].sort((p, q) => q.rel[k]! - p.rel[k]!).slice(0, 5).map((r) => `${r.b.name} ${r.rel[k]!.toFixed(2)}`).join(', ')}`));
  }
}
