import { falloff, here, noise, stars, sway, time, type Rgb } from './shade.ts';
import { tsl } from './tsl.ts';

const { Fn, clamp, exp, float, length, max, mix, smoothstep, sqrt, vec2, vec3 } = tsl;

/** A theme is a sky and a set of colours, and nothing else. Everything on the court is shared. */
export interface Theme {
  readonly id: ThemeId;
  readonly name: string;
  readonly sky: () => any;
  readonly ink: string;
  readonly deep: string;
  readonly bloom: readonly [strength: number, radius: number, threshold: number];
  readonly colours: Readonly<Record<Tint, Rgb>>;
}
export type ThemeId = 'stardust' | 'ember';
export type Tint = 'grain' | 'grainAlt' | 'grainHot' | 'thread' | 'threadGlow' | 'ring' | 'ringDark' | 'ringEdge' | 'ballDark' | 'ballEdge' | 'light' | 'guide' | 'spark' | 'trail' | 'ripple' | 'knot';

const stardustSky = Fn(() => {
  const p = here.add(sway.mul(0.6)).mul(0.036);
  const a = noise(p.add(vec2(time.mul(0.0006), 0.1)));
  const b = noise(p.mul(1.7).add(a.rg.mul(0.3)).add(vec2(0, time.mul(0.0009))));
  const f = noise(p.mul(3.4).add(b.rg.mul(0.22)));
  const cloud = clamp(b.r.mul(0.75).add(f.g.mul(0.4)).sub(0.12), 0, 1.2);
  const core = exp(length(here.sub(vec2(5.2, 5)).mul(vec2(0.17, 0.24))).pow(2).negate());
  const lanes = smoothstep(0.62, 0.9, noise(p.mul(1.3).add(b.gr.mul(0.16)).add(0.4)).b);
  const c = vec3(0.006, 0.012, 0.018).toVar();
  c.addAssign(vec3(0.012, 0.17, 0.2).mul(smoothstep(0.25, 0.8, cloud)));
  c.addAssign(vec3(0.75, 0.24, 0.075).mul(smoothstep(0.45, 1, cloud)).mul(core.mul(1.15).add(0.12)));
  c.addAssign(vec3(1, 0.7, 0.36).mul(smoothstep(0.72, 1.1, cloud)).mul(core).mul(0.95));
  c.mulAssign(lanes.mul(0.78).oneMinus());
  c.addAssign(vec3(0.9, 0.95, 1).mul(stars(here, float(0.72)).mul(1.2).add(stars(here.mul(2.3), float(0.8)).mul(0.35))));
  return c;
});

const emberSky = Fn(() => {
  const p = here.add(sway.mul(0.5));
  const height = length(p.sub(vec2(6, -41))).sub(42.35);
  const near = exp(p.x.sub(4.8).div(6.5).pow(2).negate());
  const up = max(height, 0);
  const air = vec3(1, 0.6, 0.26).mul(falloff(2.6, up)).mul(near.mul(1.5).add(0.22)).add(vec3(0.8, 0.085, 0.028).mul(falloff(0.7, up)).mul(near.mul(0.6).add(0.2))).add(vec3(0.085, 0.007, 0.028).mul(falloff(0.24, up))).add(vec3(0.012, 0.004, 0.011));
  const veil = noise(vec2(p.x.mul(0.028).add(time.mul(0.0015)), up.mul(0.17))).r;
  const sun = length(p.sub(vec2(4.8, 1.32)).mul(vec2(0.55, 1)));
  const sky = air.mul(veil.mul(0.5).add(0.76)).add(vec3(1, 0.9, 0.78).mul(stars(p, float(0.8))).mul(smoothstep(0.8, 4.5, up)).mul(1.3)).add(vec3(1, 0.72, 0.42).mul(falloff(3.2, sun)).mul(2.4));
  const down = sqrt(max(height.negate(), 0));
  const cloud = noise(vec2(p.x.mul(0.05).add(time.mul(0.002)), down.mul(0.42)));
  const light = exp(down.mul(-2.6)).mul(near.mul(1.1).add(0.1));
  const cities = smoothstep(0.52, 0.75, cloud.g).mul(stars(vec2(p.x.mul(1.7), down.mul(6)), float(0.35)).add(stars(vec2(p.x.mul(3.1), down.mul(9)), float(0.3)).mul(0.6))).mul(smoothstep(0.3, 0.8, down)).mul(1.5);
  const land = vec3(0.028, 0.008, 0.018).add(vec3(1, 0.36, 0.15).mul(smoothstep(0.42, 0.85, cloud.r)).mul(light).mul(1.5)).add(vec3(1, 0.5, 0.2).mul(falloff(9, down)).mul(near)).add(vec3(1, 0.6, 0.25).mul(cities));
  return mix(land, sky, smoothstep(-0.02, 0.02, height));
});

export const THEMES: readonly Theme[] = [
  {
    id: 'stardust', name: 'Stardust', sky: stardustSky, ink: '#fff1de', deep: '#0c2226', bloom: [0.7, 0.5, 0.55],
    colours: {
      grain: [1.5, 1, 0.55], grainAlt: [0.35, 1.15, 1.2], grainHot: [2.4, 1.7, 1.1], thread: [1, 0.8, 0.5], threadGlow: [0.8, 0.4, 0.15],
      ring: [0.5, 1.25, 1.25], ringDark: [0.02, 0.16, 0.19], ringEdge: [0.9, 1.5, 1.4], ballDark: [0.06, 0.05, 0.045], ballEdge: [1.3, 0.8, 0.42], light: [-0.5, 0.6, 0.6],
      guide: [1.5, 1.3, 1.1], spark: [2, 1.2, 0.6], trail: [1.5, 0.85, 0.4], ripple: [0.75, 1.25, 1.15], knot: [1.1, 2.3, 2.2],
    },
  },
  {
    id: 'ember', name: 'Ember Dust', sky: emberSky, ink: '#fff3e2', deep: '#3a0e1c', bloom: [0.5, 0.5, 0.7],
    colours: {
      grain: [1.6, 0.85, 0.34], grainAlt: [1.5, 1.35, 1.15], grainHot: [2.6, 1.9, 1.2], thread: [1.4, 0.8, 0.4], threadGlow: [0.9, 0.3, 0.1],
      ring: [1.9, 0.72, 0.24], ringDark: [0.32, 0.055, 0.03], ringEdge: [1.5, 0.62, 0.25], ballDark: [0.065, 0.022, 0.037], ballEdge: [1.5, 0.5, 0.22], light: [-0.7, -0.1, 0.7],
      guide: [1.5, 2.1, 2.5], spark: [2, 1.15, 0.55], trail: [0.55, 0.68, 0.8], ripple: [1.3, 0.95, 0.6], knot: [1.5, 2.2, 2.8],
    },
  },
];
