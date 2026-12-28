export type RingId = 'normal' | 'wide' | 'soft' | 'tight' | 'lip' | 'hard';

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
}

export const RINGS: Readonly<Record<RingId, Ring>> = {
  normal: { name: '', size: 1, bonus: 1, helps: false },
  wide: { name: 'Wide ring', size: 1.38, bonus: 1, helps: true },
  soft: { name: 'Soft funnel', size: 1, bonus: 1, helps: true, flare: 0.4 },
  tight: { name: 'Tight ring', size: 0.76, bonus: 1.5, helps: false },
  lip: { name: 'Raised edge', size: 1, bonus: 1.25, helps: false, wall: 0.5 },
  hard: { name: 'Hard edge', size: 1, bonus: 1.25, helps: false, kicks: true },
};
export const CHANGED_RINGS: readonly RingId[] = ['wide', 'soft', 'tight', 'lip', 'hard'];
