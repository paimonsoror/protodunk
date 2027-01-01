/** A giant seesaw under the rings. Its left end is the edge of the court, and it is split into six places of length 1, three on each side of the middle. */
export const SEESAW = { x: 3, half: 3, level: 1.3, lean: 0.12, holds: 2, force: 3 } as const;
/** Balls on each place when a round starts, from the left. */
export const SEESAW_START: readonly number[] = [1, 1, 1, 1, 1, 1];
/** How far out a place is: 1 beside the middle, 3 at the end. */
export const armOf = (place: number): number => (place < SEESAW.half ? SEESAW.half - place : place - SEESAW.half + 1);
/** The places on one side, from the middle outwards. */
const sideOf = (left: boolean): readonly number[] => (left ? [2, 1, 0] : [3, 4, 5]);
/** How the board leans: the heavier side is down, and above 0 that is the left one. Only the drawing and the moment of landing feel it. */
export function leanOf(balls: readonly number[]): number {
  let turn = 0;
  balls.forEach((n, i) => (turn += n * armOf(i) * (i < SEESAW.half ? 1 : -1)));
  return turn > 0 ? SEESAW.lean : turn < 0 ? -SEESAW.lean : 0;
}
/** Does a ball here touch the board? */
export const onBoard = (x: number, y: number, radius: number, lean: number): boolean => y <= SEESAW.level + radius + lean * (Math.min(6, x) - SEESAW.x);
export const seatAt = (x: number): number => Math.max(0, Math.min(5, Math.floor(x)));

/** The ends of the stretch a ball can come to rest on. Anything that would fly past an end is caught there. */
export const ENDS = [0.3, 5.7] as const;

/** What one ball does. flown lists the places on the other side a ball flies off from, nearest the middle first, and back the places where some of them come down again. */
export interface Slam { readonly place: number; readonly flown: readonly number[]; readonly back: readonly number[]; readonly pay: number; readonly balls: readonly number[] }
/** A falling ball hits three times as hard as it weighs, and harder the further out it lands. It throws up the balls on the other side, the lightest first, for as long as that lasts: one beside the middle takes 1, one at the end takes 3. Half of them fall back onto their side, beside the middle first. The others are gone for good. The ball itself stays where it landed. */
export function slam(balls: readonly number[], place: number, pays: readonly number[]): Slam {
  const next = [...balls], flown: number[] = [], back: number[] = [], other = sideOf(place >= SEESAW.half);
  let force = SEESAW.force * armOf(place);
  for (const i of other) for (; next[i]! > 0 && force >= armOf(i); force -= armOf(i)) {
    next[i]!--;
    flown.push(i);
  }
  for (const i of other) for (; next[i]! < SEESAW.holds && back.length < flown.length / 2; back.push(i)) next[i]!++;
  next[place] = Math.min(SEESAW.holds, next[place]! + 1);
  return { place, flown, back, pay: pays[Math.min(flown.length, pays.length - 1)]!, balls: next };
}
