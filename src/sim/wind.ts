import { mixSeed, Rng } from './rng.ts';

/** The strongest wind, in steps. */
export const GALE = 3;
/** Sideways push for each step of wind, in court units per second squared. */
export const WIND_PUSH = 1;
/** Every step of wind raises what a shot pays by this much. */
export const WIND_BONUS = 0.25;

/**
 * The wind over one sky, from -3 to 3. Negative blows left, towards the ring. It builds, drops and turns one step at a time,
 * so the last throw always says something about the next one. The first sky is still, so everyone gets one plain throw.
 * The same seed always brings the same weather.
 */
export function windAt(seed: number, index: number): number {
  if (index === 0) return 0;
  const rng = new Rng(mixSeed(seed, 7919));
  let wind = rng.next() < 0.5 ? -1 : 1, lean = wind;
  for (let i = 1; i < index; i++) {
    const roll = rng.next();
    if (rng.next() < 0.22) lean = -lean;
    // It mostly keeps going the way it was heading. Never quite still for long
    if (roll < 0.62) wind += lean;
    else if (roll < 0.74) wind -= lean;
    if (wind > GALE) {
      wind = GALE - 1;
      lean = -1;
    } else if (wind < -GALE) {
      wind = 1 - GALE;
      lean = 1;
    }
  }
  return wind;
}
