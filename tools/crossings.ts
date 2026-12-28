// Does reading the sky pay, and does greed cost? Run: npm run check:strings
// casual takes any arc that fits, safe takes the roomiest, greedy always takes the biggest prize, reader weighs prize against risk.
import { Rng } from '../src/sim/rng.ts';
import { Round } from '../src/sim/round.ts';
import { choose, throwPlan, type Style } from '../src/sim/player.ts';
import { HZ } from '../src/sim/constants.ts';

const ROUNDS = 30;
function play(style: Style, error: number) {
  let points = 0, makes = 0, crossed = 0, threads = 0, lit = 0, throws = 0;
  for (let k = 0; k < ROUNDS; k++) {
    const r = new Round(1000 + k, 'reed');
    const rng = new Rng(k + 1);
    let ready = 0;
    while (r.phase !== 'over') {
      if (r.phase === 'aim' && ready++ > HZ) {
        throws++;
        if (r.knot) lit++;
        throwPlan(r, choose(r, style, rng), error, rng);
        ready = 0;
      }
      r.step();
      for (const e of r.takeEvents()) if (e.type === 'score') {
        makes++;
        crossed += e.crossed;
        if (r.threaded) threads++;
      }
    }
    points += r.score;
  }
  return { points: points / ROUNDS, each: crossed / makes, threads: threads / throws, lit: lit / throws, made: makes / throws };
}
const pct = (x: number) => `${Math.round(x * 100)}%`;
const out: string[] = [];
for (const [name, error] of [['expert', 0.15], ['regular', 0.3], ['novice', 0.5]] as const) {
  const [c, s, g, r] = (['casual', 'safe', 'greedy', 'read'] as const).map((style) => play(style, error)) as [ReturnType<typeof play>, ReturnType<typeof play>, ReturnType<typeof play>, ReturnType<typeof play>];
  out.push(`  ${name.padEnd(8)} reader beats casual x${(r.points / c.points).toFixed(2)}, safe x${(r.points / s.points).toFixed(2)}, greedy x${(r.points / g.points).toFixed(2)} | makes casual ${pct(c.made)} safe ${pct(s.made)} greedy ${pct(g.made)} reader ${pct(r.made)} | knot lit ${pct(r.lit)}, threaded casual ${pct(c.threads)} safe ${pct(s.threads)} reader ${pct(r.threads)} | crossed casual ${c.each.toFixed(1)} reader ${r.each.toFixed(1)} | points ${Math.round(r.points)}`);
}
console.log(out.join("\n"));
