import * as THREE from 'three/webgpu';
import { HOOP_EDGE, type Column, type Hoops } from '../sim/hoops.ts';
import { ADD, lit, material, noise, quads, solid, time, type Rgb } from './shade.ts';
import type { Tint } from './themes.ts';
import { tsl } from './tsl.ts';

const { abs, attribute, clamp, float, length, max, mix, positionLocal, smoothstep, step, uniform, uv, vec2, vec3 } = tsl;

/** The hotter a hoop burns, the more it pays: red, then yellow, then blue. Each flame has a heart and a tip. */
const FIRES: readonly (readonly [heart: Rgb, tip: Rgb])[] = [[[1.5, 0.52, 0.12], [0.95, 0.09, 0.012]], [[1.6, 1.25, 0.46], [1.15, 0.5, 0.03]], [[0.3, 0.85, 1.9], [0.03, 0.16, 1.7]]];
/** We look at the hoops from the side, so they are this narrow for their height. */
const NARROW = 0.36;
/** Room around a hoop for its flames, in court units. */
const ROOM = 0.75;

/** What the aimed shot would do: fly through one of the hoops, or hit an edge here. */
export interface Aimed { readonly which: number; readonly hit: { readonly x: number; readonly y: number } | null }

/** Burning hoops, one above the other, for the lion to leap through. */
export class Circus {
  private readonly all = new THREE.Group();
  private readonly rings: readonly THREE.Mesh[];
  private readonly at: THREE.InstancedBufferAttribute;
  /** How high each hoop burns: 0 is out, 1 is a steady flame. */
  private readonly heat = uniform(new THREE.Vector3(0, 0, 0));
  /** Where the aimed shot would hit an edge, how clearly that shows, and how big the hoops are drawn while they appear. */
  private readonly mark = uniform(new THREE.Vector4(0, 0, 0, 1));
  private readonly flash = [0, 0, 0];
  private readonly jolt = { x: 0, y: 0 };
  private column: Column | null = null;
  private age = 0;
  private fade = 0;

  private readonly how: Hoops;

  constructor(scene: THREE.Scene, tints: Record<Tint, any>, how: Hoops) {
    this.how = how;
    const { heat, mark } = this, n = how.sizes.length, pick = (which: any, values: readonly any[]) => values.reduce((sum, v, i) => sum.add(v.mul(step(abs(which.sub(i)), 0.5))), vec3(0));
    const hearts = FIRES.map(([h]) => vec3(...h)), tips = FIRES.map(([, t]) => vec3(...t)), heats = [vec3(heat.x), vec3(heat.y), vec3(heat.z)];
    // The hoops themselves are iron, glowing from the fire on them, and dark where it burns low
    const which = attribute('which', 'float'), iron = solid(lit(vec3(0.2, 0.17, 0.16), vec3(0.035, 0.025, 0.025), pick(which, hearts).mul(0.5), tints.light, 0.7, 30).mul(clamp(pick(which, heats).mul(0.95).add(0.12), 0, 1)).add(mix(pick(which, tips), pick(which, hearts), 0.4).mul(pick(which, heats)).mul(0.42)));
    this.rings = how.sizes.map((size, i) => {
      const g = new THREE.TorusGeometry(size, HOOP_EDGE * 0.9, 10, 56), m = new THREE.Mesh(g, iron);
      g.setAttribute('which', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(i), 1));
      m.rotation.y = Math.acos(NARROW);
      m.renderOrder = 0.8;
      return m;
    });
    // Fire: the outline of the hoop, dragged upwards by moving noise
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const at = attribute('at', 'vec4'), size = at.z, me = at.w, wide = size.add(ROOM), p = uv().sub(0.5).mul(2).mul(wide), hot = pick(me, heats).x;
    const outline = (q: any) => {
      const r = vec2(size.mul(NARROW), size), a = length(q.div(r)), b = length(q.div(r.mul(r))).max(0.001);
      return abs(a.mul(a.sub(1)).div(b));
    };
    const slow = noise(vec2(p.x.mul(0.34).add(me.mul(0.31)), p.y.mul(0.2).sub(time.mul(0.34)))), quick = noise(vec2(p.x.mul(0.62).add(me.mul(0.17)), p.y.mul(0.36).sub(time.mul(0.62)))), lift = slow.g.mul(0.62).add(quick.r.mul(0.4)).sub(0.12).max(0);
    const sideways = slow.r.sub(0.5).mul(0.3), near = outline(p), high = hot.mul(0.45).add(0.55);
    const low = outline(p.sub(vec2(sideways.mul(0.4), lift.mul(0.2).mul(high)))), tall = outline(p.sub(vec2(sideways, lift.mul(0.56).mul(high))));
    const heart = smoothstep(0.13, 0.01, low), tip = smoothstep(0.17, 0.03, tall).mul(smoothstep(0.28, 0.62, quick.g.add(slow.b.mul(0.25)))), glow = smoothstep(0.7, 0, near).pow(2).mul(0.16);
    const fire = pick(me, hearts).mul(heart.mul(0.62)).add(pick(me, tips).mul(tip.mul(0.8).add(glow))).mul(hot);
    const flames = new THREE.Mesh(quads(n, { at: this.at }), material({ positionNode: vec3(positionLocal.xy.mul(wide).mul(2).add(at.xy), 0.2), colorNode: fire.mul(mark.w) }, ADD));
    flames.renderOrder = 1.6;
    // Behind them the sky is darker, or they would be lost over a bright cloud. A red light marks the edge an aimed shot would hit
    const shade = new THREE.Mesh(quads(n, { at: this.at }), material({ positionNode: vec3(positionLocal.xy.mul(wide).mul(2).add(at.xy), -0.4), colorNode: vec3(0.004, 0.006, 0.014), opacityNode: smoothstep(1, 0.25, length(p.div(vec2(wide.mul(0.8), wide)))).mul(0.4).mul(clamp(mark.w, 0, 1)) }));
    shade.renderOrder = -0.5;
    const d = uv().sub(0.5).length().mul(2), warn = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), material({ positionNode: vec3(positionLocal.xy.add(mark.xy), 0.3), colorNode: vec3(1.7, 0.1, 0.03).mul(max(smoothstep(0.075, 0.03, abs(d.sub(float(0.52)))), smoothstep(1, 0, d).pow(2).mul(0.55))).mul(mark.z) }, ADD));
    warn.renderOrder = 1.7;
    this.all.add(shade, ...this.rings, flames, warn);
    this.all.traverse((o) => (o.frustumCulled = false));
    this.all.visible = false;
    scene.add(this.all);
  }
  hide(): void {
    this.all.visible = false;
    this.column = null;
    this.fade = 0;
  }
  /** Through! The hoop flares up. */
  through(which: number): void {
    this.flash[which] = 1.5;
  }
  /** The ball hit an edge, and the whole stack shakes. */
  hit(vx: number, vy: number): void {
    Object.assign(this.jolt, { x: vx, y: vy });
    this.flash.fill(0.6);
  }
  /** open says how freely each hoop leads on to the ring, from 0 to 1. One that leads nowhere burns low. */
  draw(column: Column | null, aimed: Aimed | null, open: readonly number[], still: boolean, dt: number): void {
    if (column && column !== this.column) {
      this.age = 0;
      this.flash.fill(0);
    }
    this.column = column ?? this.column;
    this.age += dt;
    this.fade += ((column ? 1 : 0) - this.fade) * Math.min(1, dt * 9);
    this.all.visible = this.fade > 0.02;
    const c = this.column, H = this.heat.value, M = this.mark.value;
    if (!c || !this.all.visible) return;
    this.jolt.x *= Math.exp(-dt * 8);
    this.jolt.y *= Math.exp(-dt * 8);
    M.w = this.fade;
    c.which.forEach((which, i) => {
      // They light one after another, from the bottom up
      const pop = Math.min(1, Math.max(0, (this.age - i * 0.07) / 0.2)), size = this.how.sizes[which]!, y = (c.edges[i]! + c.edges[i + 1]!) / 2, key = (['x', 'y', 'z'] as const)[which]!;
      const shake = still ? 0 : Math.sin(this.age * 38 + i) * 0.5 + 0.5, x = c.x + this.jolt.x * shake, up = y + this.jolt.y * shake;
      this.flash[which]! *= Math.exp(-dt * 2.6);
      const free = open[i] ?? 1, want = (aimed ? (aimed.which === which ? 1.5 * (0.35 + 0.65 * free) : 0.62 * (0.2 + 0.8 * free)) : 0.95 * (0.14 + 0.86 * free)) * pop + this.flash[which]!;
      H[key] += (want - H[key]) * Math.min(1, dt * (this.age < 0.6 || aimed ? 14 : 7));
      this.rings[which]!.position.set(x, up, 0);
      this.rings[which]!.scale.setScalar(Math.max(0.001, pop * (1 + 0.12 * Math.sin(pop * Math.PI)) * this.fade));
      this.at.setXYZW(which, x, up, size, which);
    });
    this.at.needsUpdate = true;
    const hit = aimed?.hit;
    if (hit) [M.x, M.y] = [hit.x, hit.y];
    M.z += ((hit ? 0.75 + (still ? 0 : Math.sin(this.age * 12) * 0.25) : 0) - M.z) * Math.min(1, dt * 18);
  }
}
