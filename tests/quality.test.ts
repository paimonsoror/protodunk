import { describe, expect, it } from 'vitest';
import { QualityGuard, type QualityChange } from '../src/render/quality.ts';

/** Runs a pretend phone. `ms` gives the length of a frame at a quality level. */
function run(ms: (level: number, frame: number) => number, frames = 60000) {
  const g = new QualityGuard(1, 5), changes: QualityChange[] = [], time = [0, 0, 0, 0, 0];
  for (let i = 0; i < frames; i++) {
    const c = g.frame(ms(g.level, i));
    if (c) changes.push(c);
    time[g.level]! += 1 / frames;
  }
  return { level: g.level, changes, time };
}
const PIXELS = [2, 1.6, 1.3, 1, 0.75];

describe('picture quality', () => {
  it('leaves a smooth phone alone, and forgives one hiccup', () => {
    expect(run(() => 8.3).changes).toEqual([]);
    expect(run((_, i) => (i > 1000 && i < 1030 ? 90 : 8.3)).changes).toEqual([]);
  });
  it('goes only as low as it takes when the picture is what is slow, and tries again ever less often', () => {
    for (const [cost, level] of [[9, 2], [14, 3], [30, 4]] as const) {
      const r = run((l) => cost * PIXELS[l]! ** 2);
      expect(r.time[level]).toBeGreaterThan(0.8);
      expect(r.changes.length).toBeLessThan(18);
    }
  });
  it('goes on down when the screen hides a small gain, and stays there once it helps', () => {
    // The screen only shows whole refreshes, so 24 and 18 milliseconds both look like 33
    expect(run((l) => Math.ceil((9.5 * PIXELS[l]! ** 2) / 16.7) * 16.7).time[2]).toBeGreaterThan(0.8);
    expect(run((l) => Math.ceil((14 * PIXELS[l]! ** 2) / 16.7) * 16.7).time[3]).toBeGreaterThan(0.8);
  });
  it('gets the sharp picture back after a slow patch, but only at a quiet moment', () => {
    const r = run((_, i) => (i < 1400 && i % 10 === 0 ? 25 : 8.3), 12000);
    expect(r.changes.map((c) => c.why)).toEqual(['slow', 'slow', 'slow', 'smooth', 'smooth', 'smooth']);
    expect(r.level).toBe(1);
    // A long session with a slow patch now and then must not slide down for good
    expect(run((_, i) => (i % 9000 < 700 && i % 10 === 0 ? 25 : 8.3)).time[1]).toBeGreaterThan(0.6);
    const g = new QualityGuard(1, 5);
    for (let i = 0; i < 480; i++) g.frame(25);
    expect(g.level).toBe(2);
    for (let i = 0; i < 6000; i++) expect(g.frame(8.3, false)).toBeNull();
    expect(g.frame(8.3, true)?.level).toBe(1);
  });
  it('puts the picture back when lowering it did not help, and does not keep trying', () => {
    const r = run((_, i) => (i % 10 ? 9 : 25));
    expect(r.changes.slice(0, 4).map((c) => [c.level, c.why])).toEqual([[2, 'slow'], [3, 'slow'], [4, 'slow'], [1, 'no help']]);
    expect(r.changes.length).toBeLessThan(17);
    const low = run((_, i) => (i % 10 ? 9 : 25), 240 * 38);
    expect(low.level).toBe(1);
  });
});
