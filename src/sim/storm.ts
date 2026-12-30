import { Rng, mixSeed } from './rng.ts';
import { crosses, isNear, type HarpString } from './strings.ts';

interface Spot { readonly x: number; readonly y: number }
/** A cloud high in the sky, and the tip of a mast that stands low down. */
export interface Storm { readonly cloud: Spot; readonly mast: Spot }
/** A string this close to the middle of the cloud, or to the tip of the mast, touches it. */
export const TOUCH = 0.7;

/** High and low enough that one arc hardly ever reaches both. The mast stands clear of every ring. */
export function makeStorm(seed: number, index: number, strings: readonly HarpString[]): Storm {
  const rng = new Rng(mixSeed(seed ^ 0x570c, index));
  let storm: Storm;
  // Never one that is linked already, or any make at all would bring the lightning down
  let n = 0;
  do storm = { cloud: { x: rng.range(5.5, 9.5), y: rng.range(6.8, 7.2) }, mast: { x: rng.range(7.4, 9.6), y: rng.range(3.6, 4.2) } };
  while (++n < 40 && conduct(strings, storm));
  return storm;
}
/** Where two strings cross, as a place in each one's points, or null. */
function meeting(a: HarpString, b: HarpString): readonly [number, number] | null {
  const p = a.points, q = b.points;
  for (let i = 2; i + 5 < p.length; i += 4) if (crosses(p[i]!, p[i + 1]!, p[i + 4]!, p[i + 5]!, q, 2)) return [i, closest(q, p[i]!, p[i + 1]!)];
  return null;
}
/** Do two strings cross? */
const meet = (a: HarpString, b: HarpString): boolean => !!meeting(a, b);
/** The point of a string nearest to a spot, as a place in its points. */
function closest(p: Float32Array, x: number, y: number): number {
  let best = 0, least = Infinity;
  for (let i = 0; i < p.length; i += 2) {
    const dx = p[i]! - x, dy = p[i + 1]! - y, d = dx * dx + dy * dy;
    if (d < least) [least, best] = [d, i];
  }
  return best;
}
export const touches = (h: HarpString, at: Spot): boolean => isNear(at.x, at.y, h.points, TOUCH);
/** The shortest way for current to run from the cloud to the mast through strings that cross, or null. */
export function conduct(strings: readonly HarpString[], storm: Storm): readonly HarpString[] | null {
  let front = strings.filter((h) => touches(h, storm.cloud)).map((h) => [h]);
  const seen = new Set(front.map((way) => way[0]!));
  while (front.length) {
    const next: HarpString[][] = [];
    for (const way of front) {
      const end = way[way.length - 1]!;
      if (touches(end, storm.mast)) return way;
      for (const h of strings) if (!seen.has(h) && meet(end, h)) {
        seen.add(h);
        next.push([...way, h]);
      }
    }
    front = next;
  }
  return null;
}
/** The way lightning takes, as x, y pairs: from the cloud, along each string to where it crosses the next, down to the mast. */
export function wire(route: readonly HarpString[], storm: Storm): number[] {
  const way = [storm.cloud.x, storm.cloud.y];
  let at = closest(route[0]!.points, storm.cloud.x, storm.cloud.y);
  route.forEach((h, k) => {
    const next = route[k + 1], cross = next && meeting(h, next), end = cross ? cross[0] : closest(h.points, storm.mast.x, storm.mast.y);
    for (let i = at; i !== end; i += end > at ? 2 : -2) way.push(h.points[i]!, h.points[i + 1]!);
    way.push(h.points[end]!, h.points[end + 1]!);
    if (cross) at = cross[1];
  });
  way.push(storm.mast.x, storm.mast.y);
  return way;
}
/** Which strings hang on the cloud (1), on the mast (2), or on neither (0), directly or through other strings. */
export function sides(strings: readonly HarpString[], storm: Storm): number[] {
  const side = strings.map((h) => (touches(h, storm.cloud) ? 1 : 0) | (touches(h, storm.mast) ? 2 : 0));
  for (let again = true; again;) {
    again = false;
    strings.forEach((a, i) => strings.forEach((b, j) => {
      if (!side[i] || (side[i]! | side[j]!) === side[j] || !meet(a, b)) return;
      side[j]! |= side[i]!;
      again = true;
    }));
  }
  return side;
}
/** What the string an aimed shot would leave does to the storm: the lightning it sets off, if any, and which side it joins. */
export interface Charge { readonly route: readonly HarpString[] | null; readonly side: number }

/** What lightning multiplies the shot by, which grows with the number of strings it runs through. */
export const strikePay = (current: readonly number[], strings: number): number => current[Math.min(strings, current.length) - 1]!;
