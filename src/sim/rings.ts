export type RingId = 'normal' | 'wide' | 'soft' | 'tight' | 'lip' | 'hard' | 'spin';

export interface Ring {
  readonly name: string;
  readonly size: number;
  readonly bonus: number;
  readonly helps: boolean;
  /** Height of a wall around the rim. */
  readonly wall?: number;
  /** Height of an outward funnel around the rim. */
  readonly flare?: number;
  /** Any touch kicks the ball away. */
  readonly kicks?: boolean;
  /** Turns end over end, so the throw has to be timed. */
  readonly spins?: boolean;
}

export const RINGS: Readonly<Record<RingId, Ring>> = {
  normal: { name: '', size: 1, bonus: 1, helps: false },
  wide: { name: 'Wide ring', size: 1.38, bonus: 1, helps: true },
  soft: { name: 'Soft funnel', size: 1, bonus: 1, helps: true, flare: 0.4 },
  tight: { name: 'Tight ring', size: 0.76, bonus: 1.5, helps: false },
  lip: { name: 'Raised edge', size: 1, bonus: 1.25, helps: false, wall: 0.5 },
  hard: { name: 'Hard edge', size: 1, bonus: 1.25, helps: false, kicks: true },
  spin: { name: 'Spinning ring', size: 1, bonus: 1.5, helps: false, spins: true },
};
export const CHANGED_RINGS: readonly RingId[] = ['wide', 'soft', 'tight', 'lip', 'hard', 'spin'];
/** What is left once a long run gets tough. */
export const HARD_RINGS: readonly RingId[] = ['tight', 'lip', 'hard', 'spin'];
