import type { Mode } from '../sim/round.ts';

/** Small things remembered on this device. Everything still works if the browser refuses to store them. */
export interface Saved {
  /** Best scores, by bestKey. */
  best: Record<string, number>;
  mode: Mode;
  ball: string;
  theme: string;
  sound: boolean;
  hints: string[];
  rounds: number;
}
/** Balls that pay much less than they once did start a new best, because the old one could never be beaten. */
const AFRESH: Readonly<Record<string, string>> = { gong: 'gong-rocks' };
export const bestKey = (ballId: string, mode: Mode): string => (mode === 'time' ? '' : `${mode}:`) + (AFRESH[ballId] ?? ballId);
// A new number starts fresh. Raise it when the scoring changes, because old bests could never be compared.
const KEY = 'skyharp-2';
const FRESH: Saved = { best: {}, mode: 'time', ball: 'reed', theme: 'stardust', sound: true, hints: [], rounds: 0 };

export function load(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    return {
      best: v.best && typeof v.best === 'object' ? v.best : {},
      mode: v.mode === 'balls' ? 'balls' : 'time',
      ball: typeof v.ball === 'string' ? v.ball : FRESH.ball,
      theme: typeof v.theme === 'string' ? v.theme : FRESH.theme,
      sound: v.sound !== false,
      hints: Array.isArray(v.hints) ? v.hints : [],
      rounds: Number.isFinite(v.rounds) ? v.rounds! : 0,
    };
  } catch {
    return structuredClone(FRESH);
  }
}
export function save(s: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Private browsing or full storage: carry on without saving.
  }
}
