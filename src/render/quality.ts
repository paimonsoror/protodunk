/** A frame slower than this, in milliseconds, counts as slow. */
const SLOW_FRAME = 20;
/** Look at this many frames at a time. Two poor spells in a row are needed, so one hiccup changes nothing. */
const SPELL = 240;
const POOR_SHARE = 0.04;
/** Spells to wait before trying again after lowering the quality did not help. Doubles each time. */
const REST = 30;
/** Smooth spells before trying a sharper picture again. Doubles each time that turns out too much. */
const PATIENCE = 8;

interface Pace { share: number; mean: number }
export interface QualityChange { level: number; why: 'slow' | 'no help' | 'smooth'; slow: number; ms: number }

/**
 * Lowers the picture quality when frames are slow, and puts it back if that did not help.
 * A phone can be slow for reasons a softer picture cannot fix, such as heat or a busy processor.
 * It can also be slow only for a while, so after a smooth stretch it tries a sharper picture again.
 */
export class QualityGuard {
  level: number;
  private readonly best: number;
  private readonly last: number;
  private slow = 0;
  private total = 0;
  private count = 0;
  private poor: Pace[] = [];
  /** How it ran before the quality was lowered, and from which level. */
  private before: (Pace & { level: number }) | null = null;
  private rest = 0;
  private nextRest = REST;
  private good = 0;
  private patience = PATIENCE;
  /** Went up a level not long ago, so a slow spell now means that was too much. */
  private climbed = false;
  /** Smooth for long enough to go up, once there is a quiet moment. */
  private due: Pace | null = null;

  constructor(level: number, levels: number) {
    this.level = this.best = level;
    this.last = levels - 1;
  }

  /** Takes the length of one frame, and whether this is a good moment for the small hitch of a sharper picture. Returns what changed, if anything did. */
  frame(ms: number, quiet = true): QualityChange | null {
    if (this.due && quiet) {
      const pace = this.due;
      this.due = null;
      this.climbed = true;
      this.good = this.slow = this.total = this.count = 0;
      this.level--;
      return this.change('smooth', pace);
    }
    if (ms > SLOW_FRAME) this.slow++;
    this.total += ms;
    if (++this.count < SPELL) return null;
    const spell = { share: this.slow / SPELL, mean: this.total / SPELL };
    this.slow = this.total = this.count = 0;
    if (this.rest > 0) {
      this.rest--;
      return null;
    }
    if (spell.share <= POOR_SHARE) {
      // Smooth now, so whatever was lowered was worth it
      this.poor = [];
      this.before = null;
      if (++this.good < this.patience) return null;
      this.climbed = false;
      if (this.level > this.best) this.due = spell;
      return null;
    }
    this.good = 0;
    this.due = null;
    this.poor.push(spell);
    if (this.poor.length < 2) return null;
    const [a, b] = this.poor as [Pace, Pace], now = { share: (a.share + b.share) / 2, mean: (a.mean + b.mean) / 2 };
    this.poor = [];
    if (this.before && (now.share < this.before.share * 0.7 || now.mean < this.before.mean * 0.9)) this.before = null;
    if (this.level < this.last) {
      if (this.climbed) this.patience *= 2;
      this.climbed = false;
      this.before ??= { ...now, level: this.level };
      this.level++;
      return this.change('slow', now);
    }
    if (!this.before) return null;
    this.level = this.before.level;
    this.before = null;
    this.rest = this.nextRest;
    this.nextRest *= 2;
    return this.change('no help', now);
  }
  private change(why: QualityChange['why'], p: Pace): QualityChange {
    return { level: this.level, why, slow: Math.round(p.share * 100), ms: Math.round(p.mean * 10) / 10 };
  }
}
