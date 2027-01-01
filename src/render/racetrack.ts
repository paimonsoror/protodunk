import * as THREE from 'three/webgpu';
import type { Board } from '../sim/board.ts';
import { GRAVITY, HZ, RING_RADIUS } from '../sim/constants.ts';
import { RACERS, racerAt, type Racer } from '../sim/race.ts';
import { RINGS } from '../sim/rings.ts';
import { material, quads, time } from './shade.ts';
import { tsl } from './tsl.ts';

const { abs, attribute, clamp, cos, dot, exp, floor, fract, length, max, mix, mod, normalize, pow, sign, sin, smoothstep, step, uniform, uv, vec2, vec3 } = tsl;

/** From the fastest to the slowest: gold is the one to beat, and blue and violet come in late. */
const HUES = [[1, 0.64, 0.08], [0.42, 0.95, 0.2], [0.06, 0.85, 0.78], [0.16, 0.42, 1], [0.58, 0.25, 1]] as const;
/** How far behind the player's ball they wait, and how many steps it takes each to find its lane. */
const FAN = 0.66, MERGE = 30;
/** The tape across the ring: how tall it is, and how many seconds its halves take to fall. */
const TAPE = 0.2, FALLS = 0.75;

/** What the player sees of a race. place: where the aimed or flying shot comes in, or 0 for no aim. step: how far the racers have flown, or -1 before the start. */
export interface Race { readonly board: Board; readonly racers: readonly Racer[]; readonly place: number; readonly step: number; readonly size: number }

/** Five lanes of light from the hand to the ring, the racers that fly along them, and a chequered tape to break. */
export class Racetrack {
  private readonly all = new THREE.Group();
  private readonly arc: THREE.InstancedBufferAttribute;
  private readonly run: THREE.InstancedBufferAttribute;
  private readonly ballAt: THREE.InstancedBufferAttribute;
  private readonly ballLook: THREE.InstancedBufferAttribute;
  private readonly show = uniform(0);
  private readonly band = uniform(new THREE.Vector4(0, 0, 1, 0));
  private readonly wide = uniform(1);
  /** How far the halves of the tape have fallen, from 0 to 1, and who broke it: 1 for the player. */
  private readonly torn = uniform(0);
  private readonly won = uniform(0);
  private readonly glow = new Float32Array(RACERS);
  private board: Board | null = null;
  private age = 0;

  constructor(scene: THREE.Scene) {
    const numbers = (each: number, from?: readonly (readonly number[])[]) => new THREE.InstancedBufferAttribute(from ? new Float32Array(from.flat()) : new Float32Array(RACERS * each), each).setUsage(THREE.DynamicDrawUsage);
    [this.arc, this.run, this.ballAt, this.ballLook] = [numbers(4), numbers(4), numbers(4), numbers(4)];
    const hue = attribute('hue', 'vec3');

    // A lane is the very arc its racer flies. run: seconds to the ring, how brightly it is lit, how far along its racer is, and how long it is
    const strip = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1, 56, 1);
    strip.index = plane.index;
    for (const name of ['position', 'uv']) strip.setAttribute(name, plane.getAttribute(name));
    for (const [name, a] of [['arc', this.arc], ['run', this.run], ['hue', numbers(3, HUES)]] as const) strip.setAttribute(name, a);
    strip.instanceCount = RACERS;
    const arc = attribute('arc', 'vec4'), run = attribute('run', 'vec4'), u = uv().x, t = u.mul(run.x), fall = t.mul(GRAVITY);
    const way = normalize(vec2(arc.z, arc.w.sub(fall))), at = vec2(arc.x.add(arc.z.mul(t)), arc.y.add(arc.w.mul(t)).sub(fall.mul(t).mul(0.5)));
    const off = uv().y.sub(0.5), across = abs(off).mul(2), flying = step(0, run.z), behind = run.z.sub(u), past = step(0, behind);
    const thread = smoothstep(0.16, 0.07, across), soft = pow(across.oneMinus(), 3);
    // Dashes run towards the ring, in every lane as fast as its racer would
    const dash = smoothstep(0.62, 0.5, abs(fract(u.mul(run.w).mul(1.7).sub(time.mul(run.w).div(run.x).mul(0.5))).sub(0.5)).mul(2)), lit = run.y;
    const lane = thread.mul(mix(dash.mul(0.85).add(0.15), 1, lit)).mul(lit.mul(0.62).add(0.3)).add(soft.mul(lit).mul(0.1)).mul(smoothstep(0, 0.14, u)).mul(smoothstep(1, 0.93, u));
    const tail = exp(behind.mul(run.w).mul(-1.5)).mul(past).mul(thread.mul(0.9).add(soft.mul(0.8)));
    const ribbons = new THREE.Mesh(strip, material({
      positionNode: vec3(at.add(vec2(way.y.negate(), way.x).mul(off).mul(0.3)), 0.01),
      colorNode: hue.mul(mix(lit.mul(0.35).add(0.75), 1.7, flying)),
      opacityNode: mix(lane, lane.mul(0.14).add(tail), flying).clamp(0, 1).mul(this.show),
    }, { blending: THREE.AdditiveBlending }));
    ribbons.renderOrder = 0.3;

    // A racer: glossy paint and two pale stripes
    const q = uv().sub(0.5).mul(2.8), d = length(q), inside = smoothstep(1.03, 0.95, d), N = vec3(q, pow(max(d.mul(d).oneMinus(), 0.0001), 0.5));
    const look = attribute('look', 'vec4'), c = cos(look.y), s = sin(look.y), p = vec2(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c)));
    const stripes = smoothstep(0.07, 0.02, abs(abs(p.x).sub(0.24)).sub(0.07)), paint = mix(hue.mul(0.62), vec3(0.62), stripes);
    const day = clamp(dot(N, normalize(vec3(-0.45, 0.62, 0.64))), 0, 1), gleam = pow(clamp(dot(N, normalize(vec3(-0.3, 0.42, 0.86))), 0, 1), 42), rim = pow(N.z.oneMinus(), 2.4);
    const halo = exp(d.sub(0.95).max(0).mul(-5.5)).sub(0.12).max(0).mul(inside.oneMinus()).mul(look.z);
    const place = attribute('at', 'vec4');
    const cars = new THREE.Mesh(quads(RACERS, { at: this.ballAt, look: this.ballLook, hue: numbers(3, HUES) }), material({
      positionNode: vec3(tsl.positionLocal.xy.mul(place.z).add(place.xy), 0.03),
      colorNode: mix(hue.mul(1.3), paint.mul(day.mul(0.95).add(0.2)).add(hue.mul(rim).mul(0.7)).add(gleam.mul(0.6)), inside),
      opacityNode: inside.add(halo).clamp(0, 1).mul(look.x).mul(this.show),
    }));
    cars.renderOrder = 0.8;

    // The tape, in two halves that hang from the rim once it is broken
    const half = new THREE.InstancedBufferGeometry(), piece = new THREE.PlaneGeometry(1, 1, 14, 1);
    half.index = piece.index;
    for (const name of ['position', 'uv']) half.setAttribute(name, piece.getAttribute(name));
    half.setAttribute('side', new THREE.InstancedBufferAttribute(new Float32Array([-1, 1]), 1));
    half.instanceCount = 2;
    const side = attribute('side', 'float'), from = uv().x, high = uv().y.sub(0.5), { band, wide, torn } = this, along = vec2(band.z, band.w);
    // from is 0 at the rim and 1 in the middle. A torn half swings down round the rim and flutters
    const swing = torn.mul(1.75).mul(from.mul(0.35).add(0.75)), flutter = sin(from.mul(7).sub(torn.mul(13))).mul(torn).mul(from).mul(0.12);
    const inwards = along.mul(side.negate()), down = vec2(0, -1), reach = normalize(inwards.mul(cos(swing)).add(down.mul(sin(swing)))), up = vec2(reach.y.negate(), reach.x).mul(sign(inwards.x));
    const spot = vec2(band.x, band.y).sub(inwards.mul(wide)).add(reach.mul(from.mul(wide))).add(up.mul(high.mul(TAPE).add(flutter)));
    const check = mod(floor(from.mul(wide).div(TAPE / 2)).add(floor(uv().y.mul(1.999))), 2);
    const tape = new THREE.Mesh(half, material({
      positionNode: vec3(spot, 0.0),
      colorNode: mix(vec3(0.012, 0.012, 0.02), mix(vec3(0.95), vec3(1.5, 1.05, 0.3), this.won), check),
      opacityNode: smoothstep(1, 0.55, torn).mul(0.9).mul(this.show),
    }));
    tape.renderOrder = 0.6;
    this.all.add(ribbons, tape, cars);
    this.all.traverse((o) => (o.frustumCulled = false));
    this.all.visible = false;
    scene.add(this.all);
  }
  hide(): void {
    this.all.visible = false;
    this.show.value = this.torn.value = 0;
    this.board = null;
    this.glow.fill(0);
  }
  /** Somebody is first through the ring. */
  tear(player: boolean): void {
    if (this.torn.value > 0) return;
    this.torn.value = 0.001;
    this.won.value = player ? 1 : 0;
  }
  draw(race: Race | null, calm: boolean, dt: number): void {
    this.show.value += ((race ? 1 : 0) - this.show.value) * Math.min(1, dt * 9);
    this.all.visible = this.show.value > 0.02;
    if (!race) return;
    const { board: b, racers, place, step: now, size } = race, flying = now >= 0;
    if (this.board !== b) {
      this.board = b;
      this.torn.value = this.won.value = this.age = 0;
      this.glow.fill(0);
      this.band.value.set(b.tx, b.ty, b.ny, -b.nx);
      this.wide.value = RING_RADIUS * RINGS[b.ring].size;
    }
    this.age += dt;
    if (this.torn.value > 0) this.torn.value = Math.min(1, this.torn.value + dt / FALLS);
    const here = Math.min(1, this.age * 4);
    racers.forEach((r, i) => {
      // Every lane the aim beats lights up. Before the player aims it is the fastest one that glows, because beating it pays most
      const want = place ? (i >= place - 1 ? 1 : 0.06) : i ? 0.16 : 0.62 + (calm ? 0 : Math.sin(time.value * 3.4) * 0.2);
      this.glow[i]! += (want - this.glow[i]!) * Math.min(1, dt * 20);
      const t = r.steps / HZ, far = Math.hypot(b.tx - b.ox, r.top - b.oy) + Math.abs(r.top - b.ty) * 0.6;
      this.arc.setXYZW(i, b.ox, b.oy, r.vx, r.vy);
      this.run.setXYZW(i, t, this.glow[i]! * here, flying ? now / r.steps : -1, far);
      // They wait in a fan behind the ball, lowest lane at the bottom, and shake with impatience once the player aims
      const a = (-1.08 + i * 0.54), on = flying ? Math.max(0, 1 - now / MERGE) ** 2 : 1, at = flying ? racerAt(b, r, now) : { x: b.ox, y: b.oy }, shake = flying || calm || !place ? 0 : 0.014;
      const gone = flying ? Math.max(0, Math.min(1, 1 - (now - r.steps) / 54)) : here;
      this.ballAt.setXYZW(i, at.x + Math.cos(a) * FAN * on + Math.sin(time.value * 61 + i * 2.1) * shake, at.y + Math.sin(a) * FAN * on + Math.cos(time.value * 53 + i * 1.7) * shake, size * 2.8, 0);
      this.ballLook.setXYZW(i, gone, flying ? now * 0.05 : 0.5, flying ? 0.75 : 0.25 + this.glow[i]! * 0.3, 0);
    });
    for (const a of [this.arc, this.run, this.ballAt, this.ballLook]) a.needsUpdate = true;
  }
}
