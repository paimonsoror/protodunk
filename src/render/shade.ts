import * as THREE from 'three/webgpu';
import { COURT_H, COURT_W } from '../sim/constants.ts';
import { tsl } from './tsl.ts';

const { Fn, abs, dot, exp, float, floor, fract, length, max, min, mix, normalize, normalView, positionLocal, pow, clamp, screenUV, sin, smoothstep, step, texture, uniform, vec2, vec3 } = tsl;

export type Rgb = readonly [number, number, number];
export const colour = (c: Rgb) => uniform(new THREE.Vector3(...c));
export const time = uniform(0);
export const sway = uniform(new THREE.Vector2());
export const viewSize = uniform(new THREE.Vector2(COURT_W, COURT_H));
export const MIDDLE = { x: COURT_W / 2, y: COURT_H / 2 - 0.15 };
/** This pixel's position in court units. */
export const here = vec2(screenUV.x.sub(0.5).mul(viewSize.x).add(MIDDLE.x), float(0.5).sub(screenUV.y).mul(viewSize.y).add(MIDDLE.y));
export const falloff = (k: number, x: any) => exp(x.mul(-k));

export const ADD = { blending: THREE.AdditiveBlending };
export function material(nodes: Record<string, unknown>, params: THREE.MeshBasicNodeMaterialParameters = {}): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...params });
  return Object.assign(m, nodes);
}
export const solid = (colorNode: unknown) => material({ colorNode }, { transparent: false, depthWrite: true });

/** One quad drawn many times, each with its own numbers. */
export function quads(count: number, attributes: Record<string, THREE.InstancedBufferAttribute>): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  const p = new THREE.PlaneGeometry(1, 1);
  g.index = p.index;
  g.setAttribute('position', p.getAttribute('position'));
  g.setAttribute('uv', p.getAttribute('uv'));
  for (const [name, a] of Object.entries(attributes)) g.setAttribute(name, a);
  g.instanceCount = count;
  return g;
}

/** One small repeating noise picture, made at start-up, feeds every sky. No image files are downloaded. */
function makeNoise(): THREE.DataTexture {
  const SIZE = 512;
  let seed = 20;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const angles = new Float32Array(65536).map(random);
  const data = new Uint16Array(SIZE * SIZE * 4);
  const half = THREE.DataUtils.toHalfFloat;
  const value = (x: number, y: number, cells: number, layer: number) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
    const u = f * f * f * (f * (f * 6 - 15) + 10), w = g * g * g * (g * (g * 6 - 15) + 10);
    const corner = (a: number, b: number, dx: number, dy: number) => {
      const r = angles[((a % cells) * 37 + (b % cells) * 131 + layer * 977) & 65535]! * 6.2832;
      return Math.cos(r) * dx + Math.sin(r) * dy;
    };
    const a = corner(i, j, f, g), b = corner(i + 1, j, f - 1, g), c = corner(i, j + 1, f, g - 1), d = corner(i + 1, j + 1, f - 1, g - 1);
    return (a + (b - a) * u + (c - a + (a - b - c + d) * u) * w) * 1.4;
  };
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    let r = 0, g = 0, b = 0, a = 0, strength = 0.5, cells = 4;
    for (let k = 0; k < 6; k++) {
      const X = (x / SIZE) * cells, Y = (y / SIZE) * cells;
      const q = value(X, Y, cells, k + 9);
      r += strength * value(X, Y, cells, k);
      g += strength * q;
      b += strength * (1 - Math.abs(value(X, Y, cells, k + 20)) * 1.7);
      a += strength * Math.abs(q) * 2;
      strength *= 0.5;
      cells *= 2;
    }
    const i = (y * SIZE + x) * 4;
    data[i] = half(r * 0.95 + 0.5);
    data[i + 1] = half(g * 0.95 + 0.5);
    data[i + 2] = half(b);
    data[i + 3] = half(a);
  }
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
const noiseTexture = makeNoise();
export const noise = (p: any) => texture(noiseTexture, p);

const scatter = Fn(([p]: any) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)));
export const stars = Fn(([p, cut]: any) => {
  const g = p.mul(4.6), cell = floor(g), h = scatter(cell), k = scatter(cell.add(17.3));
  const at = vec2(k, fract(h.mul(91.7))).mul(0.7).add(0.15);
  const twinkle = sin(time.mul(k.mul(3).add(0.4)).add(h.mul(40))).mul(0.3).add(0.75);
  return smoothstep(0, k.mul(k).mul(0.1).add(0.025), length(fract(g).sub(at))).oneMinus().mul(step(cut, h)).mul(twinkle);
});

/** An open hand, fingers up, about as tall as a circle of size 1 is wide. Below 0 is inside. */
export const handShape = (p: any) => {
  const finger = (ax: number, ay: number, bx: number, by: number, wide: number) => {
    const d = vec2(bx - ax, by - ay), f = p.sub(vec2(ax, ay));
    return length(f.sub(d.mul(clamp(dot(f, d).div(dot(d, d)), 0, 1)))).sub(wide);
  };
  const palm = length(max(abs(p.sub(vec2(-0.02, -0.34))).sub(vec2(0.15, 0.13)), 0)).sub(0.19);
  return min(min(min(finger(0.21, -0.1, 0.29, 0.44, 0.095), finger(0.05, -0.1, 0.08, 0.63, 0.098)), min(finger(-0.12, -0.1, -0.14, 0.57, 0.095), finger(-0.27, -0.18, -0.36, 0.34, 0.085))), min(palm, finger(0.18, -0.42, 0.56, -0.03, 0.1)));
};

/** Soft light from one side, a bright edge and a highlight. */
export function lit(base: any, dark: any, rim: any, from: any, shine: number, tightness: number): any {
  const N = normalize(normalView), L = normalize(from);
  const facing = clamp(dot(N, L), 0, 1);
  const edge = pow(clamp(N.z, 0, 1).oneMinus(), 2.6);
  const glint = pow(clamp(dot(N, normalize(L.add(vec3(0, 0, 1)))), 0, 1), tightness);
  return mix(dark, base, facing).add(rim.mul(edge)).add(vec3(1, 0.98, 0.94).mul(glint).mul(shine));
}
export { positionLocal };
