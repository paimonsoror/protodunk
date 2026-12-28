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
export const ROUND_SECONDS = 75;
export const MAX_STRINGS = 5;
/** Each string is stored as this many straight pieces. */
export const STRING_PIECES = 72;
/** Threading the lit knot multiplies the shot by this. */
export const KNOT_BONUS = 2;
/** Gap allowed between the ball's edge and the knot. Bigger balls find knots more easily. */
export const KNOT_REACH = 0.12;
export const PERFECT_WIDTH = 0.15;
export const MAX_STREAK_STEPS = 6;
