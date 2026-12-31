/** Half way to the ring something lives in five places, one above the other. Every ball flies past x = 8 on its way in, so its height there picks one. */
export const AIR = { x: 8, low: 3.5, step: 0.7, lanes: 5 } as const;
/** A ball this far below the lowest place, or above the highest, still touches whoever lives there. */
const TOUCH = 0.25;

/** The place a ball flies through at this height: 0 is the lowest. One less than that is below them all, and AIR.lanes is above them all. */
export function laneAt(y: number): number {
  const at = (y - AIR.low) / AIR.step;
  if (y < AIR.low - TOUCH) return -1;
  if (at > AIR.lanes + TOUCH / AIR.step) return AIR.lanes;
  return Math.max(0, Math.min(AIR.lanes - 1, Math.floor(at)));
}
/** The height of the middle of a place. */
export const heightOf = (lane: number): number => AIR.low + AIR.step * (lane + 0.5);
