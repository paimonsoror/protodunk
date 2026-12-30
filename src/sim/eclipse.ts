import { Rng, mixSeed } from './rng.ts';

/** The moon on its way to the sun: how many steps are left. One for every string a shot crosses. */
export interface Moon { readonly no: number; readonly left: number; readonly from: number }

// Too far for one leap, so a moon has to be led up to the sun first
const NEAREST = 6, FURTHEST = 8;
/** A new moon, this many steps from the sun. The same seed gives everyone the same ones. A round's first is only 4 or 5 away, since there are few strings to cross yet. */
export function newMoon(seed: number, no: number): Moon {
  const far = NEAREST + Math.floor(new Rng(mixSeed(seed ^ 0x5a1e, no)).next() * (FURTHEST - NEAREST + 1)), from = no ? far : far === 7 ? 5 : 4;
  return { no, left: from, from };
}
/** How well the sun is covered once the moon has gone this many steps: 2 all of it, 1 an edge, 0 not at all. */
export function cover(moon: Moon, steps: number): 0 | 1 | 2 {
  const left = moon.left - steps;
  return !steps ? 0 : left === 0 ? 2 : left === 1 || left === -1 ? 1 : 0;
}
