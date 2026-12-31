/** A firework hanging at the top of the string that left it there. It goes when its string fades. */
export interface Shell { readonly x: number; readonly y: number; readonly id: number }

/** The middle of the ball has to come this close to light one. */
export const FUSE = 0.5;
/** A firework going off lights every other one this close, and those light the next. */
export const SPARK = 1.7;

const close = (a: Shell, x: number, y: number, reach: number) => (a.x - x) * (a.x - x) + (a.y - y) * (a.y - y) < reach * reach;

/** The fireworks a ball here would light. */
export const touching = (shells: readonly Shell[], x: number, y: number): Shell[] => shells.filter((s) => close(s, x, y, FUSE));

/** Everything that goes off once these are lit, one ring of sparks after another. */
export function burst(shells: readonly Shell[], lit: readonly Shell[]): Shell[][] {
  const waves: Shell[][] = [];
  let left = shells.filter((s) => !lit.includes(s)), wave = [...lit];
  while (wave.length) {
    waves.push(wave);
    const last = wave;
    wave = left.filter((s) => last.some((o) => close(s, o.x, o.y, SPARK)));
    left = left.filter((s) => !wave.includes(s));
  }
  return waves;
}

/** A firework never hangs higher than this, so all of it is on screen even when the ball flies off the top. */
export const HIGHEST = 7.5;
/** Where a throw along this path hangs its firework: the highest point, or straight below it at the top of the sky. */
export function peakOf(path: readonly number[]): { x: number; y: number } {
  let best = 0;
  for (let i = 2; i < path.length; i += 2) if (path[i + 1]! > path[best + 1]!) best = i;
  return { x: path[best]!, y: Math.min(HIGHEST, path[best + 1]!) };
}
