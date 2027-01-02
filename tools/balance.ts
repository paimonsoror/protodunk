// Plays every ball with simulated players and compares it with Reed, the starting ball.
//   npm run balance            table for all balls
//   npm run balance -- --tune  also rewrites the points in src/sim/balls.ts
//   npm run balance -- --write also writes docs/BALLS.md
//   npm run balance -- --balls the same for the 5 balls mode. With --tune, rewrites src/sim/run-pay.ts
//   npm run balance -- --only firecracker,goat  a few balls against Reed, over more rounds. Works with the others
//   npm run balance -- --only pebble --rounds 400  fewer rounds, for a ball whose player is slow to plan
// The players are invented: they aim well, never tap Movers and do not use the guide. This finds broken balls. It cannot say which are fun.
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { BALLS, FAMILIES } from '../src/sim/balls.ts';
import { HZ } from '../src/sim/constants.ts';
import { atomMoment, choose, gongMoment, throwPlan, wantedSwelling, wouldCall, wouldSlam } from '../src/sim/player.ts';
import { Rng } from '../src/sim/rng.ts';
import { Round, swelling } from '../src/sim/round.ts';
import { RUN_PAY } from '../src/sim/run-pay.ts';

// Matched to the first real round: 62% made with about 2 seconds of aiming, close to Novice
const LEVELS = [['Expert', 0.25], ['Middle', 0.45], ['Novice', 0.7]] as const;
const AIM_SECONDS = 2;
/** On a shot clock: how much time each level means to leave, and how far off their release is, in seconds. */
const LEAVES: Record<number, readonly [number, number]> = { 0.25: [0.3, 0.08], 0.45: [0.4, 0.13], 0.7: [0.5, 0.2] };
/** Puffer, Slam, Gong and Atom: how far off the release or the tap is from the moment it was meant for, in seconds. */
const TIMING: Record<number, number> = { 0.25: 0.05, 0.45: 0.09, 0.7: 0.14 };
/** Loudmouth: the share of the flight still to go when the player decides. */
const CALL_AT = 0.6;
// Bonuses multiply, so single rounds swing widely. Fewer rounds than this gave misleading averages
const balls = process.argv.includes('--balls');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1]!.split(',') : null;
const asked = process.argv.includes('--rounds') ? +process.argv[process.argv.indexOf('--rounds') + 1]! : 0;
const ROUNDS = asked || (only ? 1200 : balls ? 320 : 240);
/** Long enough to separate the balls, short enough that a perfect aim still finishes. */
const MOST_THROWS = 120;
interface Result { points: number; throws: number; swish: number; rim: number; knots: number; crossed: number; high: number; fast: number }

function playBall(id: string, error: number, first: number, rounds: number): Result {
  const t: Result = { points: 0, throws: 0, swish: 0, rim: 0, knots: 0, crossed: 0, high: 0, fast: 0 };
  for (let k = first; k < first + rounds; k++) {
    const r = new Round(k * 7919 + 13, id, { mode: balls ? 'balls' : 'time' });
    const rng = new Rng(k + 1);
    const hand = new Rng(k + 77);
    let ready = 0;
    let wait = AIM_SECONDS;
    let judged = 0, slamAt = -1, moment: ReturnType<typeof gongMoment> = null;
    while (r.phase !== 'over' && r.stats.throws < MOST_THROWS * (r.ball.volley?.length ?? 1)) {
      if (r.phase !== 'aim') ready = 0;
      else if (!ready && r.ball.buzzer) wait = r.ball.buzzer - LEAVES[error]![0] + (hand.next() + hand.next() + hand.next() - 1.5) * 2 * LEAVES[error]![1];
      else if (!ready && r.ball.puffs) {
        // Picks a size, then lets go the next time it comes round after the usual time to aim
        const want = wantedSwelling(r);
        let at = HZ * AIM_SECONDS;
        for (let from = at; at < from + 240 && Math.abs(swelling(at, r.ball.puffs[1]) - want) > 0.03; at++);
        wait = Math.max(HZ, at + (hand.next() + hand.next() + hand.next() - 1.5) * 2 * TIMING[error]! * HZ) / HZ;
      }
      if (r.phase === 'fly' && r.ball.tap === 'call' && judged < r.stats.throws && (r.body.x - r.board.tx) / (r.board.ox - r.board.tx) < CALL_AT) {
        judged = r.stats.throws;
        if (wouldCall(r, hand)) r.tap();
      }
      if (r.phase === 'fly' && r.flightTicks === slamAt) r.tap();
      if (r.phase === 'aim' && (r.gong || r.atom) && !moment && ready > HZ * wait) {
        // Settles on a throw for a moment of the swing, or between electrons, and waits for it
        moment = r.atom ? atomMoment(r, rng) : gongMoment(r, 'read', rng, 7);
        if (moment) ready -= Math.max(0, Math.round(moment.at + (hand.next() + hand.next() + hand.next() - 1.5) * 2 * TIMING[error]! * HZ));
      }
      if (r.phase === 'aim' && ready++ > HZ * wait) {
        throwPlan(r, moment?.plan ?? choose(r, 'read', rng, 7), error, rng);
        moment = null;
        slamAt = r.ball.tap === 'slam' ? wouldSlam(r, hand, TIMING[error]!) : -1;
        // The next ball of a volley follows a little sooner
        if (r.volley.length) ready = HZ * 0.5;
      }
      r.step();
    }
    const s = r.stats;
    t.points += r.score; t.throws += s.throws; t.swish += s.swishes; t.rim += s.makes - s.swishes; t.knots += s.knots; t.high += s.highs; t.fast += s.fasts; t.crossed += s.crossed / Math.max(1, s.makes) / ROUNDS;
  }
  return t;
}

/** Most balls with a tap need timing nobody has measured yet. For these two there is a guess. */
const guessed = (b: (typeof BALLS)[number]) => !b.tap || b.tap === 'call' || b.tap === 'slam';
const tested = BALLS.filter((b) => guessed(b) && (!only || only.includes(b.id) || b.id === 'reed'));
/** Small jobs, longest first, so the last one never keeps the rest waiting. Leaves two processor cores free. */
async function run(first: number, rounds: number): Promise<Map<string, Result[]>> {
  const shards = only ? only.length + 1 : 6;
  // One slow ball would otherwise keep a single core busy while the rest wait
  const slices = only ? 4 : 1, size = Math.ceil(rounds / slices);
  const jobs = LEVELS.flatMap(([, error], level) => Array.from({ length: shards * slices }, (_, i) => ({ error, level, shard: i % shards, from: Math.floor(i / shards) * size })));
  const all = new Map<string, Result[]>();
  const work = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { error, level, shard, from } = job;
      const rows = await new Promise<[string, Result][]>((done, fail) => {
        const p = fork(fileURLToPath(import.meta.url), ['worker', String(error), String(first + from), String(Math.min(size, rounds - from)), String(shard), String(shards), ...process.argv.slice(2)]);
        p.on('message', (m) => done(m as [string, Result][]));
        p.on('error', fail);
        p.on('exit', (code) => code && fail(new Error(`worker stopped with ${code}`)));
      });
      for (const [id, r] of rows) {
        const row = all.get(id) ?? [];
        const sum = row[level];
        if (sum) for (const k of Object.keys(r) as (keyof Result)[]) sum[k] += r[k];
        else row[level] = r;
        all.set(id, row);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, cpus().length - 2)) }, work));
  return all;
}
const relative = (all: Map<string, Result[]>, id: string) => LEVELS.map((_, k) => all.get(id)![k]!.points / all.get('reed')![k]!.points);
const average = (x: number[]) => Math.cbrt(x[0]! * x[1]! * x[2]!);

if (process.argv[2] === 'worker') {
  const [error, first, rounds, shard, shards] = process.argv.slice(3, 8).map(Number) as [number, number, number, number, number];
  process.send!(tested.filter((_, i) => i % shards === shard).map((b) => [b.id, playBall(b.id, error, first, rounds)]));
} else {
  const tune = process.argv.includes('--tune');
  const all = await run(tune ? 0 : 5000, ROUNDS);
  if (tune && balls) {
    const file = fileURLToPath(new URL('../src/sim/run-pay.ts', import.meta.url));
    const head = readFileSync(file, 'utf8').split('= {')[0]!;
    const pay = new Map(BALLS.map((b) => [b.id, RUN_PAY[b.id] ?? RUN_PAY.reed ?? 1]));
    for (const b of tested) pay.set(b.id, pay.get(b.id)! / average(relative(all, b.id)));
    // The steadiest ball sets the floor, so the rest are paid more and none is paid less. Movers are untested and follow Reed.
    // Tuning only a few balls must never move the others, because every shared link depends on what they pay
    const least = only ? 1 : Math.min(...pay.values());
    const rows = BALLS.map((b) => `  '${b.id}': ${(pay.get(guessed(b) ? b.id : 'reed')! / least).toFixed(2)},`);
    writeFileSync(file, `${head}= {\n${rows.join('\n')}\n};\n`);
    console.log('Run pay rewritten. Run again without --tune to check on fresh runs.');
  } else if (tune) {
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
        `The last three columns compare average points with Reed, the starting ball, over ${ROUNDS} simulated rounds at three levels of aim. The players are invented, so this finds broken balls and does not predict real scores. Most Movers are untested because the simulated player never taps. Loudmouth and Slam are the exceptions, with a guess at how well people read a flight and time a tap. The players also choose one shot at a time, so they undersell balls that reward planning ahead, most of all Shark, Snowglass and Eclipse. They also seldom find the arcs through Lion's small hoops, and they bank off a gong much worse than the owner does. They also pick poor moments to slip past Atom's electrons. So the pay of those two was set with other simulated people.`, '',
        `Launch means the first ${BALLS.filter((b) => b.stage !== 'later').length}, which include the ${BALLS.filter((b) => b.stage === 'prototype').length} prototype balls. Add \`?all\` to the game address to try all ${BALLS.length}.`];
      for (const [family, idea] of Object.entries(FAMILIES)) {
        lines.push('', `## ${family}`, '', idea, '', '| Ball | When | Strength | Weakness | Make | String | Expert | Middle | Novice |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
        for (const b of BALLS.filter((x) => x.family === family)) {
          const rel = !all.has(b.id) ? ['', '', ''] : relative(all, b.id).map((x) => x.toFixed(2));
          lines.push(`| ${b.name} | ${when[b.stage]} | ${b.strength} | ${b.weakness} | ${b.makePoints} | ${b.stringPoints} | ${rel.join(' | ')} |`);
        }
      }
      writeFileSync(fileURLToPath(new URL('../docs/BALLS.md', import.meta.url)), lines.join('\n') + '\n');
    }
    LEVELS.forEach(([name], k) => console.log(`${name} best five: ${[...rows].sort((p, q) => q.rel[k]! - p.rel[k]!).slice(0, 5).map((r) => `${r.b.name} ${r.rel[k]!.toFixed(2)}`).join(', ')}`));
  }
}
