import * as TSL from 'three/tsl';

/**
 * Three's shader language, untyped. Its published types reject many valid chains, and a wrong shader fails loudly
 * at start-up anyway, so shader code opts out of type checking here and nowhere else.
 */
export const tsl = TSL as unknown as Record<string, any>;
