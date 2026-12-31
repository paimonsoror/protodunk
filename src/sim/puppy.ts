/** A strip of grass under the rings, as wide as the river: this many spots of length 1, counted from the left edge of the court. */
export const LAWN = { spots: 6, start: 3 } as const;
/** Where the puppy sits, and how keen it is. A keener puppy leaps further: 1 spot when it is calm, and one more for each step. */
export interface Pup { readonly at: number; readonly keen: number }
/** One ball for the puppy. far is how many spots away it came down. */
export interface Leap { readonly from: number; readonly to: number; readonly far: number; readonly caught: boolean; readonly pay: number; readonly pup: Pup }

/** How far this puppy can leap. pays has one entry for each distance, from 0 on. */
export const reach = (pup: Pup, pays: readonly number[]): number => Math.min(pays.length - 1, pup.keen + 1);

/** What the puppy does about a ball that comes down on this spot. Every catch makes it one step keener, also one in its lap. Out of reach, it trots over to the ball and is calm again. A throw that misses the ring changes nothing. */
export function leap(pup: Pup, to: number, pays: readonly number[]): Leap {
  const far = Math.abs(to - pup.at), caught = far <= reach(pup, pays);
  return { from: pup.at, to, far, caught, pay: caught ? pays[far]! : 1, pup: { at: to, keen: caught ? Math.min(pays.length - 2, pup.keen + 1) : 0 } };
}
