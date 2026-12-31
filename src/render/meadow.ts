import * as THREE from 'three/webgpu';
import { RIVER } from '../sim/dam.ts';
import { LAWN, reach, type Leap, type Pup } from '../sim/puppy.ts';
import { lit, material, noise, solid, time, type Rgb } from './shade.ts';
import type { Tint } from './themes.ts';
import { tsl } from './tsl.ts';

const { abs, attribute, cameraPosition, clamp, exp, float, floor, fract, length, max, mix, sin, smoothstep, step, uniform, uv, vec2, vec3 } = tsl;

/** The grass is as high as the water of the river, so a ball comes to rest on it. */
const LEVEL = RIVER.level;
/** How big the puppy is, and how far ahead of its middle it holds a ball. */
const SIZE = 0.6, MOUTH = 0.84;
/** The part of the ball's fall that the puppy spends crouching before it jumps. */
const CROUCH = 0.16;

type Three = readonly [number, number, number];
/** One round piece of the puppy: where, how big, which colour and how it is turned. */
type Piece = readonly [at: Three, size: Three, tint: Rgb, turn?: Three];
const GOLDEN: Rgb = [0.78, 0.36, 0.08], CREAM: Rgb = [0.92, 0.74, 0.5], BROWN: Rgb = [0.27, 0.09, 0.025], INK: Rgb = [0.012, 0.007, 0.006], RED: Rgb = [0.85, 0.06, 0.05], PINK: Rgb = [0.95, 0.3, 0.34], WHITE: Rgb = [1.1, 1.1, 1.1], BRASS: Rgb = [1, 0.62, 0.12];

/** What goes on over the grass this frame. fall: the ball on its way down to the puppy, how far down it is from 0 to 1, and where it will come to rest. */
export interface Play {
  readonly pup: Pup;
  readonly pays: readonly number[];
  readonly aimed: Leap | null;
  readonly fall: { readonly leap: Leap; readonly done: number; readonly x: number } | null;
  readonly ball: { readonly x: number; readonly y: number };
  readonly flying: boolean;
}
type Dot = (x: number, y: number, size: number, alpha: number, kind: 1 | 4) => void;

/** Many round pieces as one shape, so they cost one draw call. */
function sculpt(pieces: readonly Piece[]): THREE.BufferGeometry {
  const at: number[] = [], facing: number[] = [], tint: number[] = [], index: number[] = [];
  const move = new THREE.Matrix4(), turn = new THREE.Quaternion();
  for (const [p, s, c, r = [0, 0, 0]] of pieces) {
    // Small pieces need fewer corners
    const fine = Math.max(...s) > 0.2, bead = new THREE.SphereGeometry(1, fine ? 20 : 10, fine ? 14 : 8), from = at.length / 3;
    bead.applyMatrix4(move.compose(new THREE.Vector3(...p), turn.setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
    at.push(...bead.getAttribute('position').array);
    facing.push(...bead.getAttribute('normal').array);
    for (let i = from; i < at.length / 3; i++) tint.push(...c);
    for (const i of bead.index!.array) index.push(i + from);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(facing, 3));
  g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3));
  g.setIndex(index);
  return g;
}
const ease = (now: number, to: number, speed: number, dt: number): number => now + (to - now) * Math.min(1, dt * speed);
const mid = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));

/** A strip of grass that floats at the lower left, and the puppy that lives on it. */
export class Meadow {
  private readonly all = new THREE.Group();
  private readonly pup = new THREE.Group();
  private readonly trunk = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly tongue: THREE.Mesh;
  private readonly ears: readonly THREE.Group[];
  private readonly fore: readonly THREE.Group[];
  private readonly hind: readonly THREE.Group[];
  private readonly show = uniform(0);
  /** The left and right end of the stretch it can leap to, how clearly that shows, and how much the grass lights up. */
  private readonly range = uniform(new THREE.Vector4(3, 4, 0, 0));
  /** The spot an aimed shot comes down on, how clearly it shows, and whether it is out of reach. */
  private readonly spot = uniform(new THREE.Vector3());
  private readonly shade = uniform(new THREE.Vector2(3.5, 1));
  /** What the player has seen of the puppy so far. While a ball falls, the grass still shows the old reach. */
  private known: Pup | null = null;
  private x = 3.5;
  private y = 0;
  private from = 3.5;
  private falling = false;
  private landed = true;
  private side = 1;
  private yaw = 0.9;
  private sit = 1;
  private crouch = 0;
  private tilt = 0;
  private pitch = 0;
  private look = { yaw: 0, pitch: 0 };
  private joy = 0;
  private sad = 0;
  private spin = 0;
  private clock = 0;
  private wag = 0;
  private stride = 0;

  constructor(scene: THREE.Scene, tints: Record<Tint, any>) {
    const coat = attribute('tint', 'vec3'), fur = solid(lit(coat.mul(0.78), coat.mul(0.13).add(tints.ballDark.mul(0.4)), tints.ballEdge.mul(0.16), tints.light, 0.03, 20).add(coat.mul(0.04)));
    const part = (to: THREE.Group, pieces: readonly Piece[]) => {
      const m = new THREE.Mesh(sculpt(pieces), fur);
      m.frustumCulled = false;
      m.renderOrder = 0.5;
      to.add(m);
      return m;
    };
    const limb = (to: THREE.Group, at: Three, pieces: readonly Piece[]) => {
      const g = new THREE.Group();
      g.position.set(...at);
      part(g, pieces);
      to.add(g);
      return g;
    };
    // It looks along z. The trunk turns about the hips, so it can sit, bow and stretch
    part(this.trunk, [
      [[0, 0.02, 0.46], [0.37, 0.36, 0.62], GOLDEN], [[0, 0, 0.02], [0.35, 0.35, 0.36], GOLDEN], [[0, -0.05, 0.86], [0.31, 0.35, 0.29], CREAM], [[0, 0.3, 0.92], [0.25, 0.32, 0.25], GOLDEN, [0.5, 0, 0]],
      [[0, 0.36, 1.0], [0.29, 0.075, 0.27], RED, [0.55, 0, 0]], [[0, 0.17, 1.24], [0.075, 0.085, 0.04], BRASS],
    ]);
    this.head.position.set(0, 0.68, 1.08);
    part(this.head, [
      [[0, 0.06, 0], [0.43, 0.4, 0.4], GOLDEN], [[0, 0.2, 0.3], [0.09, 0.19, 0.14], CREAM], [[0, -0.09, 0.36], [0.23, 0.17, 0.25], CREAM], [[0, 0, 0.6], [0.095, 0.07, 0.06], INK],
      [[-0.2, 0.12, 0.3], [0.14, 0.16, 0.1], BROWN], [[-0.19, 0.11, 0.37], [0.075, 0.09, 0.05], INK], [[0.19, 0.11, 0.35], [0.075, 0.09, 0.05], INK], [[-0.17, 0.145, 0.415], [0.024, 0.026, 0.014], WHITE], [[0.21, 0.145, 0.395], [0.024, 0.026, 0.014], WHITE],
    ]);
    this.tongue = part(this.head, [[[0, -0.27, 0.47], [0.085, 0.13, 0.05], PINK, [-0.25, 0, 0]]]);
    this.ears = [-1, 1].map((s) => limb(this.head, [s * 0.33, 0.27, -0.02], [[[s * 0.05, -0.23, 0.02], [0.09, 0.29, 0.19], BROWN, [0, 0, s * 0.12]]]));
    this.tail.position.set(0, 0.2, -0.24);
    part(this.tail, [[[0, 0.16, -0.05], [0.09, 0.22, 0.1], GOLDEN, [-0.2, 0, 0]], [[0, 0.36, -0.06], [0.07, 0.15, 0.075], CREAM, [0.1, 0, 0]]]);
    this.fore = [-1, 1].map((s) => limb(this.trunk, [s * 0.2, -0.08, 0.86], [[[0, -0.23, 0], [0.105, 0.29, 0.11], GOLDEN], [[0, -0.49, 0.05], [0.12, 0.085, 0.16], CREAM]]));
    this.hind = [-1, 1].map((s) => limb(this.pup, [s * 0.24, 0.56, -0.4], [[[0, -0.08, 0.03], [0.15, 0.26, 0.23], GOLDEN], [[0, -0.32, -0.02], [0.095, 0.2, 0.1], GOLDEN], [[0, -0.49, 0.07], [0.12, 0.085, 0.17], CREAM]]));
    this.trunk.add(this.head, this.tail);
    this.pup.add(this.trunk);
    this.pup.scale.setScalar(SIZE);
    this.all.add(this.pup, ...this.grow(tints));
    this.all.visible = false;
    scene.add(this.all);
  }

  /** The island behind the puppy, and one row of blades in front of its feet. */
  private grow(tints: Record<Tint, any>): THREE.Mesh[] {
    const { range, spot, shade, show } = this, chance = (k: any) => fract(sin(k.mul(127.1)).mul(43758.5453));
    const sheet = (W: number, H: number, X: number, Y: number, z: number, order: number, front: boolean) => {
      const at = uv().mul(vec2(W, H)).add(vec2(X, Y)), x = at.x, y = at.y, edge = smoothstep(8.6, 10.4, x).add(smoothstep(-3.4, -5.6, x)), whole = smoothstep(10.1, 9.6, x).mul(smoothstep(-5.5, -5, x)), rough = noise(vec2(x.mul(0.17), 0.3)).r.sub(0.5);
      const ground = float(LEVEL + (front ? 0.07 : -0.03)).add(rough.mul(0.07)).sub(edge.mul(edge).mul(0.5));
      // Where this is on the plane the puppy runs in, so that light in both rows lines up from where we look
      const X0 = cameraPosition.x.add(x.sub(cameraPosition.x).mul(cameraPosition.z.add(0.2)).div(cameraPosition.z.sub(z)));
      // What it can reach is bright, and the spot an aimed shot would land on brighter still
      const inside = smoothstep(-0.12, 0.12, X0.sub(range.x)).mul(smoothstep(-0.12, 0.12, range.y.sub(X0))).mul(range.z);
      const here = smoothstep(0.62, 0.4, abs(X0.sub(spot.x).sub(0.5))).mul(spot.y), glow = mix(vec3(1.25, 0.86, 0.22), vec3(1.5, 0.34, 0.1), spot.z);
      const row = (many: number, tall: number, seed: number, drop: number) => {
        const cx = x.mul(many).add(seed), k = floor(cx), f = fract(cx).sub(0.5), r = chance(k), base = ground.sub(drop), h = r.mul(0.65).add(0.45).mul(tall).mul(inside.mul(0.3).add(0.85)).mul(smoothstep(10.4, 9.1, x).mul(smoothstep(-5.8, -4.4, x)).add(0.001)), t = y.sub(base).div(h);
        const lean = t.mul(t).mul(sin(time.mul(1.5).add(x.mul(0.9)).add(r.mul(2.5))).mul(0.16).add(chance(k.add(9.7)).sub(0.5).mul(0.5)));
        const on = smoothstep(0, 0.2, clamp(t, 0, 1).oneMinus().pow(0.8).mul(0.66).sub(abs(f.sub(lean)))).mul(step(base.sub(0.02), y)).mul(step(t, 1)).mul(whole);
        const c = mix(vec3(0.004, 0.035, 0.034), vec3(0.075, 0.34, 0.17), clamp(t, 0, 1).mul(r.mul(0.5).add(0.6)));
        return { on, c: c.mul(inside.mul(1.75).add(0.3)).add(vec3(0.42, 0.5, 0.1).mul(inside).mul(clamp(t, 0, 1)).mul(range.w.mul(0.9).add(0.16))).add(glow.mul(here).mul(clamp(t, 0, 1).mul(0.6).add(0.14))) };
      };
      const near = row(front ? 11.3 : 12.7, front ? 0.24 : 0.36, front ? 31.4 : 3.7, front ? 0.1 : 0.03);
      let paint = near.c, cover = near.on;
      if (!front) {
        const far = row(15.1, 0.5, 77.2, 0), dark = exp(X0.sub(shade.x).div(0.5).pow(2).negate()).mul(shade.y).mul(smoothstep(0.34, 0.02, abs(y.sub(ground).add(0.06))));
        // Turf, then earth and stone hang below, ragged at the bottom and thin towards the end
        const under = ground.sub(smoothstep(2.4, 10.2, x).oneMinus().mul(2.1).mul(smoothstep(-5.7, -2.6, x))).sub(whole.mul(0.16)).add(noise(vec2(x.mul(0.33), 0.71)).g.sub(0.45).mul(0.75).mul(smoothstep(10.4, 7, x)).mul(smoothstep(-5.7, -3.6, x)));
        const soil = smoothstep(0.03, -0.03, y.sub(ground)).mul(smoothstep(-0.03, 0.03, y.sub(under))).mul(smoothstep(10.35, 10.2, x)).mul(smoothstep(-5.7, -5.55, x)), depth = ground.sub(y);
        const stone = noise(at.mul(vec2(0.21, 0.42))).g, earth = mix(vec3(0.075, 0.045, 0.035), vec3(0.028, 0.03, 0.05), smoothstep(0.1, 0.8, depth)).mul(stone.mul(1.5).add(0.35)).add(tints.ballEdge.mul(exp(y.sub(under).max(0).mul(-9))).mul(0.12)).mul(smoothstep(0.02, 0.2, depth)).add(vec3(0.006, 0.05, 0.036).mul(smoothstep(0.26, 0.1, depth.add(noise(vec2(x.mul(0.9), 0.2)).b.mul(0.16)))));
        // A daisy here and there
        const c = x.mul(1.45).add(0.4), k = floor(c), r = chance(k.add(3.3)), q = vec2(fract(c).sub(0.5).sub(r.sub(0.5).mul(0.5)).div(1.45), y.sub(ground).sub(r.mul(0.12).add(0.2))), d = length(q), petal = smoothstep(0.066, 0.05, d.add(sin(q.y.atan(q.x).mul(6)).mul(0.012))).mul(step(0.42, r)).mul(step(x, 9.2)).mul(step(-4.4, x));
        paint = mix(mix(mix(earth, far.c.mul(0.62), far.on), near.c, near.on), mix(vec3(0.72, 0.74, 0.7), vec3(1.1, 0.62, 0.06), smoothstep(0.03, 0.02, d)).mul(inside.mul(0.5).add(0.45)), petal).mul(dark.mul(-0.62).add(1));
        cover = max(max(max(soil.mul(0.97), far.on), near.on), petal);
      }
      const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H).translate(X + W / 2, Y + H / 2, z), material({ colorNode: paint, opacityNode: cover.mul(show) }));
      m.frustumCulled = false;
      m.renderOrder = order;
      return m;
    };
    return [sheet(16.8, 3.1, -6.2, -1.15, -0.7, -0.6, false), sheet(16.8, 0.5, -6.2, LEVEL - 0.2, 0.26, 1.5, true)];
  }

  hide(): void {
    this.all.visible = false;
    this.show.value = 0;
    this.known = null;
  }

  draw(play: Play | null, dot: Dot, calm: boolean, dt: number): void {
    this.show.value = ease(this.show.value, play ? 1 : 0, 12, dt);
    this.all.visible = this.show.value > 0.02;
    this.pup.visible = !!play;
    if (!play) return void (this.known = null);
    const { fall, pays } = play, home = play.pup.at + 0.5;
    this.clock += dt;
    if (!this.known) {
      Object.assign(this, { x: home, y: 0, falling: false, landed: true, side: 1, sit: 1, joy: 0, sad: 0, spin: 0, known: play.pup });
    }
    if (!fall || fall.done >= 1) this.known = play.pup;
    if (fall && !this.falling) Object.assign(this, { from: this.x, falling: true, landed: false, spin: 0, joy: 0, sad: 0 });
    this.falling = !!fall;
    let run = 0, air = 0, flight = 0;
    if (fall && !this.landed) {
      const { leap } = fall, far = fall.x - this.from, way = leap.far ? Math.sign(leap.to - leap.from) : Math.sign(far) || 1;
      // Its nose gets there just as the ball does. If it cannot reach that far, it comes down short
      const end = leap.caught ? fall.x - way * MOUTH : this.from + way * (reach({ at: leap.from, keen: this.known!.keen }, pays) * 0.94), p = mid((fall.done - CROUCH) / (1 - CROUCH), 0, 1);
      this.side = way;
      this.x = this.from + (end - this.from) * p;
      this.y = (0.28 + Math.min(5, Math.abs(end - this.from)) * 0.36) * 4 * p * (1 - p);
      flight = p > 0 && p < 1 ? 1 : 0;
      air = 1 - 2 * p;
      this.crouch = ease(this.crouch, p ? 0 : 1, 40, dt);
      this.sit = ease(this.sit, 0, 40, dt);
      if (fall.done >= 1) {
        this.landed = true;
        this.y = 0;
        if (leap.caught) this.joy = 0.75 + leap.far * 0.22;
        else this.sad = 1.7;
        if (leap.caught && leap.far > 3 && !calm) this.spin = 1;
      }
    } else {
      this.joy = Math.max(0, this.joy - dt);
      this.sad = Math.max(0, this.sad - dt);
      // Out of reach it trots over to where the ball came down. After a catch it takes its place in the middle of the spot
      const rest = this.sad > 1.35 || (fall && this.joy) ? 0 : home - this.x;
      run = Math.abs(rest) > 0.03 ? 1 : 0;
      if (run) {
        this.x += Math.sign(rest) * Math.min(Math.abs(rest), dt * (Math.abs(rest) > 0.8 ? 4.2 : 1.6));
        this.side = this.spin || Math.abs(rest) < 0.6 ? this.side : Math.sign(rest);
      } else if (!this.joy) this.side = 1;
      this.spin = Math.max(0, this.spin - dt * 1.7);
      this.y = this.spin ? Math.abs(Math.sin(this.spin * Math.PI * 2)) * 0.42 : this.joy > 0 && !fall ? Math.abs(Math.sin(this.clock * 9)) * 0.12 : 0;
      this.sit = ease(this.sit, run || play.flying || this.joy || this.sad > 0.9 ? 0 : 1, 9, dt);
      // It gets ready while the ball is on its way
      this.crouch = ease(this.crouch, play.flying ? 1 : 0, 10, dt);
    }
    this.pose(play, run, flight, air, dt);
    this.light(play, dot, calm, dt);
  }

  private pose(play: Play, run: number, flight: number, air: number, dt: number): void {
    const { sit, crouch, clock } = this, keen = this.known!.keen, bow = this.falling && this.landed && this.joy ? 1 : 0, sad = Math.min(1, this.sad * 2);
    this.stride += dt * 21 * run;
    const step = Math.sin(this.stride) * run, wiggle = crouch * (1 - sit) * (1 - flight) * Math.sin(clock * 17) * 0.09, breath = Math.sin(clock * 3.2) * 0.012;
    this.yaw = ease(this.yaw, this.side * (flight ? 1.2 : run ? 1.25 : bow ? 1.05 : 0.8), 16, dt);
    // Nose up as it takes off and down as it lands. When it sits its front is up, and in a bow it is down
    this.pitch = ease(this.pitch, flight ? -air * 0.75 : bow ? 0.42 : -0.52 * sit + crouch * (1 - sit) * 0.1, flight ? 30 : 14, dt);
    const high = 0.56 - sit * 0.3 - (flight ? 0 : crouch * (1 - sit) * 0.13) + Math.abs(step) * 0.05;
    this.pup.position.set(this.x, LEVEL - 0.05 + this.y, -0.36);
    this.pup.rotation.set(0, this.yaw + this.spin * Math.PI * 2 + wiggle * 1.5, 0);
    this.trunk.position.set(wiggle * 0.5, high, -0.4);
    this.trunk.rotation.set(this.pitch, 0, 0);
    this.trunk.scale.setScalar(1 + breath);
    // Its legs bend when there is less room under it, so no paw goes into the ground
    const front = high - 0.08 * Math.cos(this.pitch) - 0.86 * Math.sin(this.pitch);
    for (const [i, leg] of this.fore.entries()) {
      leg.rotation.x = flight ? -0.5 - Math.max(0, air + 0.5) * 0.9 : -this.pitch + (bow ? -0.95 : 0) + (i ? step : -step) * 0.75 - crouch * (1 - sit) * 0.25;
      leg.scale.y = flight ? 1 : mid(front / 0.56, 0.5, 1);
    }
    for (const [i, leg] of this.hind.entries()) {
      leg.position.y = high;
      leg.rotation.x = flight ? 0.95 - Math.max(0, -air) * 1.3 : -1.05 * sit + (i ? -step : step) * 0.75 + crouch * (1 - sit) * 0.2;
      leg.scale.y = flight ? 1 : mid(high / 0.56, 0.62, 1);
    }
    // It keeps its eyes on the ball, but turns towards us enough to show its face
    const dx = play.ball.x - this.x, dy = play.ball.y - (LEVEL + 0.8), to = flight || bow ? this.side * 1.05 : Math.sign(dx || 1) * mid(Math.abs(dx) * 0.32, 0.12, 0.95);
    this.look.yaw = ease(this.look.yaw, mid(to - this.yaw, -0.9, 0.9), 12, dt);
    this.look.pitch = ease(this.look.pitch, sad && !run ? 0.5 : flight ? -0.12 : bow ? -0.1 : -mid(Math.atan2(dy, Math.abs(dx) + 1.6), -0.25, 0.75), 12, dt);
    // A shot it could not reach puzzles it
    this.tilt = ease(this.tilt, play.aimed && !play.aimed.caught ? 0.42 : 0, 10, dt);
    this.head.rotation.set(this.look.pitch - this.pitch * 0.85, this.look.yaw, this.tilt);
    this.tongue.visible = !this.sad && !crouch && (keen > 1 || this.joy > 0);
    const flap = flight ? -air * 0.9 : Math.sin(this.stride) * run * 0.3;
    for (const [i, ear] of this.ears.entries()) ear.rotation.set(0.1, 0, (i ? 1 : -1) * (sad ? -0.16 : 0.12 + Math.max(0, -flap) * 0.9 + (this.joy ? Math.abs(Math.sin(clock * 11)) * 0.35 : 0)));
    this.wag += dt * (sad ? 0 : 7 + keen * 2.6 + (this.joy ? 12 : 0));
    this.tail.rotation.set(sad ? -1.9 : -0.35 + (flight ? -0.5 : 0), 0, sad ? 0 : Math.sin(this.wag) * (0.25 + keen * 0.1 + (this.joy ? 0.3 : 0)));
  }

  private light(play: Play, dot: Dot, calm: boolean, dt: number): void {
    const R = this.range.value, S = this.spot.value, { aimed, pays } = play, pup = this.known!, far = reach(pup, pays);
    R.x = ease(R.x, Math.max(-3, pup.at - far <= 0 ? -3 : pup.at - far), 9, dt);
    R.y = ease(R.y, pup.at + far >= LAWN.spots - 1 ? 9.4 : pup.at + far + 1, 9, dt);
    R.z = ease(R.z, 1, 8, dt);
    R.w = ease(R.w, this.landed && this.joy > 0.9 ? 1.6 : 0, 7, dt);
    this.shade.value.set(this.x, Math.max(0, 1 - this.y * 0.75));
    S.y = ease(S.y, aimed ? 1 : 0, 18, dt);
    if (!aimed) return;
    if (S.y < 0.3) S.x = aimed.to;
    S.x = ease(S.x, aimed.to, 26, dt);
    S.z = aimed.caught ? 0 : 1;
    // The leap it would make, in dots. It stops short of what is out of reach
    const way = Math.sign(aimed.to - aimed.from), length = aimed.caught ? aimed.far : far, n = 3 + length * 3, big = aimed.caught && pays[aimed.far]! >= 10;
    if (!length) return;
    for (let i = 1; i <= n; i++) {
      const p = i / n;
      // None of them in its face
      if (length * p < 0.45) continue;
      const beat = calm ? 0 : Math.max(0, 1 - Math.abs(p - ((this.clock * 1.1) % 1.3)) * 6);
      dot(this.x + way * length * p, LEVEL + 0.45 * (1 - p) + 0.12 + (0.28 + length * 0.36) * 4 * p * (1 - p), (big ? 0.2 : 0.17) + beat * 0.07, aimed.caught ? 0.75 + beat * 0.25 : 0.34 * (1 - p * 0.6), big ? 4 : 1);
    }
  }
  /** Where the puppy's nose is, for the words and the sparks of a catch. */
  get nose(): { x: number; y: number } {
    return { x: this.x + this.side * MOUTH, y: LEVEL + 0.45 };
  }
}
