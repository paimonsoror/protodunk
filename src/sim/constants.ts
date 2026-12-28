/** The court is a fixed size in every orientation and on every screen, so difficulty never changes with the phone. */
export const COURT_W = 16;
export const COURT_H = 8;
export const HZ = 120;
export const STEP = 1 / HZ;
export const GRAVITY = 14;
export const RING_RADIUS = 0.86;
export const RIM_THICKNESS = 0.075;
/** Strongest throw with a pull strength of 1, in court units per second. */
export const MAX_SPEED = 15.5;
/** Aim is stored as whole numbers so a throw replays exactly on any device. */
export const AIM_SCALE = 64;
export const MIN_THROW = 2;
/** A straight ball always flies this fast, so only the direction of the pull matters. */
export const BEAM_SPEED = 16;
/** The edges a straight ball bounces off, for a ball of no size. */
export const EDGES = { left: 0.25, right: 15.75, top: 7.8, bottom: 0.35 } as const;
export const ROUND_SECONDS = 75;
/** Misses allowed in the mode without a clock. */
export const FIVE_BALLS = 5;
export const MAX_STRINGS = 5;
/** Each string is stored as this many straight pieces. */
export const STRING_PIECES = 72;
/** Threading the lit knot multiplies the shot by this. */
export const KNOT_BONUS = 1.5;
/** Gap allowed between the ball's edge and the knot. Bigger balls find knots more easily. */
export const KNOT_REACH = 0.12;
export const PERFECT_WIDTH = 0.15;
/** A ball that climbs this high before touching the rim is a high arc. The court is 8 high. */
export const HIGH_ARC = 7.2;
/** High arcs pay more than fast shots because they are harder to land. */
export const HIGH_BONUS = 1.5;
/** A throw driven sideways at least this hard is fast. Sideways only, so a lob never counts. */
export const FAST_THROW = 8.5;
export const FAST_BONUS = 1.25;
/** Banking in off a panel multiplies the shot by this. */
/** With two rings in the sky, the harder one pays this much more. */
export const BRAVE_BONUS = { time: 1.5, balls: 2 } as const;
export const BANK_BONUS = 2;
export const MAX_STREAK_STEPS = 6;
/** Where balls that bounce meet the floor. */
export const FLOOR = 0.35;
