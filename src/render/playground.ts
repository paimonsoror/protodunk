import * as THREE from 'three/webgpu';
import { leanOf, SEESAW, type Slam } from '../sim/seesaw.ts';
import { lit, solid } from './shade.ts';
import type { Tint } from './themes.ts';
import { tsl } from './tsl.ts';

const { abs, attribute, mix, positionGeometry, positionLocal, smoothstep, step, uniform, vec3 } = tsl;

/** Half the length of the plank, how thick it is, and how deep. */
const HALF = SEESAW.half + 0.12, THICK = 0.2, DEEP = 0.62;
/** How far apart two balls on top of each other are, in their own size. */
const STACK = 1.95;
/** At most this many balls are drawn, on the plank and in the air. */
const MOST = 24;
/** What pulls balls in the air back down. */
const PULL = 14;

/** What is on the seesaw this frame, and what the aimed shot would do to it. */
export interface Load { readonly balls: readonly number[]; readonly aimed: Slam | null }
/** A ball in the air. to: the place it comes down on, or -1 if it is gone for good. wait: seconds until it leaves. */
interface Flyer { x: number; y: number; vx: number; vy: number; readonly to: number; wait: number; left: number; spin: number }
type Dot = (x: number, y: number, size: number, alpha: number, kind: 1 | 4) => void;

/** A tall playground seesaw at the lower left. Balls lie on it, and a hard landing throws the ones on the other side into the sky. */
export class Playground {
  private readonly all = new THREE.Group();
  private readonly plank = new THREE.Group();
  private readonly orbs: THREE.InstancedMesh;
  private readonly glow: THREE.InstancedBufferAttribute;
  /** The middle of the place an aimed shot lands on, measured from the pivot, and how clearly it shows. */
  private readonly spot = uniform(new THREE.Vector2());
  private readonly flyers: Flyer[] = [];
  private readonly heat = new Float32Array(6);
  private readonly m = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly way = new THREE.Euler();
  private readonly size: number;
  private known = false;
  private used = 0;
  private lean = 0;
  private swing = 0;
  private rise = 0;
  private clock = 0;

  constructor(scene: THREE.Scene, tints: Record<Tint, any>, a: string, b: string, glows: number, size: number) {
    this.size = size;
    const paint = (c: any, more: any = 0) => solid(lit(c.mul(0.92), c.mul(0.15).add(tints.ballDark.mul(0.4)), tints.ballEdge.mul(0.22), tints.light, 0.16, 26).add(c.mul(0.05)).add(more));
    const add = (to: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material, at: readonly [number, number, number], turn: readonly [number, number, number] = [0, 0, 0]) => {
      const p = new THREE.Mesh(g, m);
      p.position.set(...at);
      p.rotation.set(...turn);
      p.frustumCulled = false;
      p.renderOrder = 0.5;
      to.add(p);
    };
    // The plank gets warmer towards its ends, where a landing hits harder and a ball is harder to throw
    const out = abs(positionLocal.x), wood = mix(mix(vec3(0.96, 0.72, 0.3), vec3(1, 0.47, 0.06), step(1, out)), vec3(0.86, 0.17, 0.05), step(2, out));
    const seam = smoothstep(0.035, 0.02, abs(out.sub(1))).add(smoothstep(0.035, 0.02, abs(out.sub(2)))), lights = smoothstep(0.52, 0.42, abs(positionLocal.x.sub(this.spot.x))).mul(this.spot.y);
    const shape = new THREE.Shape(), R = THICK / 2;
    shape.absarc(HALF - R, -R, R, -Math.PI / 2, Math.PI / 2, false);
    shape.absarc(R - HALF, -R, R, Math.PI / 2, Math.PI * 1.5, false);
    add(this.plank, new THREE.ExtrudeGeometry(shape, { depth: DEEP, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 8, steps: 1 }).translate(0, -0.02, -DEEP / 2), paint(mix(wood, vec3(0.98, 0.9, 0.74), seam), vec3(1.1, 0.75, 0.24).mul(lights)), [0, 0, 0]);
    // A handle in front of each end seat, as on any playground
    const steel = paint(vec3(0.12, 0.15, 0.5)), brass = paint(vec3(1, 0.66, 0.16));
    for (const s of [-1, 1]) {
      add(this.plank, new THREE.CylinderGeometry(0.035, 0.035, 0.66, 10), steel, [s * 2, 0.33, -0.2]);
      add(this.plank, new THREE.CapsuleGeometry(0.05, 0.34, 4, 10), brass, [s * 2, 0.67, -0.2], [0.35, 0, Math.PI / 2 - s * 0.12]);
    }
    this.plank.position.set(SEESAW.x, SEESAW.level, 0);
    // Two pairs of legs on a round mat, with a big bolt where the plank turns
    const long = 1.42;
    for (const z of [-0.42, 0.42]) for (const s of [-1, 1]) add(this.all, new THREE.CylinderGeometry(0.05, 0.065, long, 12), steel, [SEESAW.x + s * 0.15, SEESAW.level - long / 2 - 0.02, z], [0, 0, s * 0.19]);
    add(this.all, new THREE.CylinderGeometry(0.15, 0.15, 1, 24), brass, [SEESAW.x, SEESAW.level - 0.1, 0], [Math.PI / 2, 0, 0]);
    add(this.all, new THREE.CylinderGeometry(1.15, 1.3, 0.16, 48), paint(vec3(0.035, 0.045, 0.2)), [SEESAW.x, SEESAW.level - long - 0.06, 0]);

    const bead = new THREE.SphereGeometry(1, 28, 20), one = new THREE.Color(a), two = new THREE.Color(b), c = mix(vec3(one.r, one.g, one.b), vec3(two.r, two.g, two.b), smoothstep(-0.03, 0.03, positionGeometry.y)), warm = attribute('warm', 'float');
    this.glow = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1).setUsage(THREE.DynamicDrawUsage);
    bead.setAttribute('warm', this.glow);
    this.orbs = new THREE.InstancedMesh(bead, solid(lit(c.mul(1.25), c.mul(0.16).add(tints.ballDark), tints.ballEdge, tints.light, 0.7, 60).add(c.mul(glows)).mul(mix(vec3(1), vec3(1.05, 0.82, 0.42), warm)).add(vec3(0.34, 0.17, 0.01).mul(warm))), MOST);
    this.orbs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.orbs.frustumCulled = false;
    this.orbs.renderOrder = 0.6;
    this.all.add(this.plank, this.orbs);
    this.all.visible = false;
    scene.add(this.all);
  }

  hide(): void {
    this.all.visible = this.known = false;
    this.flyers.length = this.rise = 0;
  }

  /** Where the middle of a ball is that lies here with this many under it. */
  private seat(place: number, under: number, lean = this.lean): { x: number; y: number } {
    const a = Math.atan(lean), along = place + 0.5 - SEESAW.x, up = this.size * (1 + under * STACK);
    return { x: SEESAW.x + Math.cos(a) * along - Math.sin(a) * up, y: SEESAW.level + Math.sin(a) * along + Math.cos(a) * up };
  }
  /** How low a falling ball can get above this place. */
  standsOn(place: number, balls: readonly number[]): number {
    return this.seat(place, balls[place]!).y;
  }

  /** A ball has come down. before: what lay there until then. */
  slam(s: Slam, before: readonly number[], calm: boolean): void {
    const left = s.place < SEESAW.half, after = leanOf(s.balls), gone = [...before];
    // The plank is knocked down on this side, swings a little too far and settles
    this.swing += (left ? 1 : -1) * (calm ? 1.2 : 2.1 + s.flown.length * 0.35);
    s.flown.forEach((place, i) => {
      const at = this.seat(place, --gone[place]!), home = s.back[i], wait = i * 0.045;
      // The first ones up come down again and fill the places from the middle
      if (home !== undefined) {
        const to = this.seat(home, s.balls[home]! - s.back.slice(i).filter((b) => b === home).length, after), t = 0.92 + i * 0.06;
        this.flyers.push({ ...at, vx: (to.x - at.x) / t, vy: (to.y - at.y) / t + (PULL / 2) * t, to: home, wait, left: t, spin: i });
      } else this.flyers.push({ ...at, vx: (left ? 1 : -1) * (0.3 + i * 0.45), vy: 14.6 + i * 0.5, to: -1, wait, left: 1.5, spin: i });
    });
    // A full place has no room for one more, so it bounces off
    if (before[s.place]! >= SEESAW.holds) this.flyers.push({ ...this.seat(s.place, before[s.place]!), vx: left ? -2.6 : 2.6, vy: 5.4, to: -1, wait: 0, left: 1.1, spin: 0 });
  }

  private put(x: number, y: number, z: number, spin: number, size: number, warm: number): void {
    if (this.used >= MOST) return;
    this.m.compose(new THREE.Vector3(x, y, z), this.turn.setFromEuler(this.way.set(0.45, 0.4, spin)), new THREE.Vector3(size, size, size));
    this.orbs.setMatrixAt(this.used, this.m);
    this.glow.setX(this.used++, warm);
  }

  draw(load: Load | null, dot: Dot, calm: boolean, dt: number): void {
    this.all.visible = !!load;
    if (!load) return void (this.known = false);
    const { balls, aimed } = load, to = leanOf(balls);
    this.clock += dt;
    if (!this.known) [this.lean, this.swing, this.known] = [to, 0, true];
    // A stiff spring. Small steps keep it steady when frames are slow
    for (let left = dt; left > 0; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      this.swing += ((to - this.lean) * 230 - this.swing * 13) * h;
      this.lean += this.swing * h;
    }
    this.rise += (1 - this.rise) * Math.min(1, dt * 7);
    const sunk = (1 - this.rise) * -2.6;
    this.all.position.y = sunk;
    this.plank.rotation.z = Math.atan(this.lean);
    this.spot.value.y += ((aimed ? 1 : 0) - this.spot.value.y) * Math.min(1, dt * 18);
    if (aimed) this.spot.value.x = aimed.place + 0.5 - SEESAW.x;

    this.used = 0;
    const away = [0, 0, 0, 0, 0, 0], beat = calm ? 0.5 : 0.5 + Math.sin(this.clock * 9) * 0.5;
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i]!;
      if (f.wait > 0) f.wait -= dt;
      else {
        f.x += f.vx * dt;
        f.y += f.vy * dt - (PULL / 2) * dt * dt;
        f.vy -= PULL * dt;
        f.spin -= dt * 9;
        f.left -= dt;
      }
      if (f.left <= 0) {
        this.flyers.splice(i, 1);
        continue;
      }
      if (f.to >= 0) away[f.to]!++;
      this.put(f.x, f.y, -0.5, f.spin, this.size * (f.to < 0 ? Math.min(1, f.left * 3) : 1), 0.6);
      if (f.wait <= 0) for (let k = 1; k < 6; k++) dot(f.x - f.vx * k * 0.018, f.y - f.vy * k * 0.018, 0.34 - k * 0.04, 0.5 - k * 0.07, k % 2 ? 4 : 1);
    }
    for (let place = 0; place < 6; place++) {
      const lies = balls[place]! - away[place]!, goes = aimed ? aimed.flown.filter((p) => p === place).length : 0;
      this.heat[place]! += ((goes ? 1 : 0) - this.heat[place]!) * Math.min(1, dt * 16);
      for (let k = 0; k < lies; k++) {
        // The ones that would fly glow and tremble, and lights rise from them
        const flies = k >= lies - goes, hot = flies ? this.heat[place]! : 0, at = this.seat(place, k);
        this.put(at.x, at.y + hot * beat * 0.05, 0, (place * 1.7 + k * 2.3) % 6.28, this.size, hot * (0.55 + beat * 0.45));
        if (flies && k === lies - 1) for (let n = 0; n < 4; n++) {
          const p = (n / 4 + (calm ? 0 : this.clock * 1.3)) % 1;
          dot(at.x, at.y + this.size + 0.1 + p * 1.15, 0.2, hot * Math.sin(p * Math.PI) * 0.95, aimed!.flown.length > 3 ? 4 : 1);
        }
      }
    }
    this.orbs.count = this.used;
    this.orbs.visible = this.used > 0;
    this.orbs.instanceMatrix.needsUpdate = this.glow.needsUpdate = true;
  }
}
