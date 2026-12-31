import { AIR } from './midair.ts';
import type { Rng } from './rng.ts';

/** Fish in each of the five places when a round starts, lowest first. */
export const SHOAL_START: readonly number[] = [1, 1, 1, 1, 1];
/** Fish that swim from one place to the next. */
export interface Swim { readonly from: number; readonly to: number; readonly count: number }
/** What one ball does to the fish: how many it flies through, what that pays, and how the ones above and below flee. fish is the sky after that, without those it flew through. */
export interface Dash { readonly lane: number; readonly hit: number; readonly pay: number; readonly flee: readonly Swim[]; readonly fish: readonly number[] }

/** Fish right above the ball flee one place up, and those right below it one place down. Cornered at the top or the bottom, they slip past the ball to the place on its other side. */
export function dash(fish: readonly number[], lane: number, pays: readonly number[]): Dash {
  const next = fish.map(() => 0), flee: Swim[] = [], hit = fish[lane] ?? 0;
  fish.forEach((count, from) => {
    if (from === lane) return;
    const way = from === lane + 1 ? 1 : from === lane - 1 ? -1 : 0, away = from + way;
    const to = away >= 0 && away < AIR.lanes ? away : lane - way;
    next[to]! += count;
    if (count && to !== from) flee.push({ from, to, count });
  });
  return { lane, hit, pay: pays[Math.min(hit, pays.length - 1)]!, flee, fish: next };
}
/** Where the fish it flew through end up: each darts off to a place at least two away from the ball. */
export function scatter(hit: number, lane: number, rng: Rng): number[] {
  const open = Array.from({ length: AIR.lanes }, (_, i) => i).filter((i) => Math.abs(i - lane) > 1);
  return Array.from({ length: hit }, () => open[Math.floor(rng.next() * open.length)]!);
}
