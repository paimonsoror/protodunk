import * as THREE from 'three/webgpu';
import { around, countAt, electronAt, type Atom, type Orbits, type Slip } from '../sim/atom.ts';
import type { Board } from '../sim/board.ts';
import { HZ } from '../sim/constants.ts';
import { ADD, material, noise, quads, time } from './shade.ts';
import { tsl } from './tsl.ts';

const { abs, attribute, atan, cos, exp, float, length, max, mix, positionLocal, pow, sin, smoothstep, uniform, uv, vec2, vec3 } = tsl;

/** The most electrons at once. As many again can be on their way out, and one on its way in. */
const MOST = 6, HEADS = MOST * 2 + 1, MARKS = 5;
/** Seconds in which a new one can be seen coming, and in which the others fly off at the end. */
const COMES = 0.4, GOES = 0.45;
/** An outline is only drawn for an electron that comes at least this close to the aimed ball. */
const NEAR = 1;
/** How long the ball and an electron crackle when they touch. */
const CRACKLE = 0.4;

/** Electrons that circle the ring: their path, a tail of light behind each, and outlines of where they will be when the aimed ball gets there. */
export class Swarm {
  private readonly all = new THREE.Group();
  private readonly head: THREE.InstancedBufferAttribute;
  private readonly heat: THREE.InstancedBufferAttribute;
  private readonly tail: THREE.InstancedBufferAttribute;
  private readonly mark: THREE.InstancedBufferAttribute;
  private readonly tone: THREE.InstancedBufferAttribute;
  private readonly orbit: THREE.Mesh;
  private readonly crackle: THREE.Mesh;
  private readonly strips: THREE.Mesh;
  private readonly marks: THREE.Mesh;
  /** How brightly the path glows, and how long the tails are, in turns. */
  private readonly path = uniform(0);
  private readonly long = uniform(0.1);
  private readonly reach = uniform(1.65);
  private readonly snap = uniform(9);
  private atom: Atom | null = null;
  private shown = 0;
  /** Seconds since the ball got through, and since it touched one, and which. */
  private cheer = 9;
  private hit = { age: 9, which: -1 };
  private aimed = 0;

  constructor(scene: THREE.Scene) {
    const numbers = (count: number, each: number) => new THREE.InstancedBufferAttribute(new Float32Array(count * each), each).setUsage(THREE.DynamicDrawUsage);
    [this.head, this.heat, this.tail, this.mark, this.tone] = [numbers(HEADS, 4), numbers(HEADS, 1), numbers(MOST, 4), numbers(MARKS, 4), numbers(MARKS, 1)];
    const violet = vec3(0.5, 0.24, 1.5), pale = vec3(1.25, 1.05, 1.7), { reach } = this;

    // The path: a thread of light with a slow shimmer running round it
    const p = uv().sub(0.5).mul(5), out = length(p), turn = atan(p.y, p.x);
    this.orbit = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), material({
      colorNode: mix(violet, pale, 0.35),
      opacityNode: exp(abs(out.sub(reach)).mul(-46)).mul(sin(turn.mul(3).add(time.mul(1.3))).mul(0.25).add(0.75)).add(exp(abs(out.sub(reach)).mul(-7)).sub(0.05).max(0).mul(0.16)).mul(this.path).clamp(0, 1),
    }, ADD));
    this.orbit.renderOrder = 0.2;

    // A tail follows the path and narrows to nothing. tail: where its head is as an angle, which way it goes round, and how bright it is
    const strip = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1, 28, 1), tail = attribute('tail', 'vec4');
    strip.index = plane.index;
    for (const name of ['position', 'uv']) strip.setAttribute(name, plane.getAttribute(name));
    strip.setAttribute('tail', this.tail);
    strip.instanceCount = MOST;
    const back = uv().x, side = uv().y.sub(0.5), angle = tail.x.sub(back.mul(this.long).mul(6.2832).mul(tail.y)), far = reach.add(side.mul(mix(float(0.5), float(0.06), back)));
    this.strips = new THREE.Mesh(strip, material({
      positionNode: vec3(cos(angle).mul(far), sin(angle).mul(far), 0.01),
      colorNode: mix(pale, violet, smoothstep(0, 0.45, back)),
      opacityNode: pow(back.oneMinus(), 1.7).mul(pow(abs(side).mul(2).oneMinus(), 1.3)).mul(tail.z).clamp(0, 1),
    }, ADD));
    this.strips.renderOrder = 0.9;

    // An electron: a small ball of light, white in the middle, whose edge is where the ball can hit it
    const q = uv().sub(0.5).mul(6), d = length(q), at = attribute('at', 'vec4'), hot = attribute('hot', 'float');
    const inside = smoothstep(1.04, 0.94, d), glint = exp(length(q.sub(vec2(-0.28, 0.32))).mul(-3.2)), body = mix(violet.mul(0.75), pale, exp(d.mul(d).mul(-2.2))).add(glint.mul(0.8)).add(smoothstep(0.7, 0.98, d).mul(0.5).mul(pale));
    const halo = exp(d.sub(0.9).max(0).mul(-2.6)).sub(0.01).max(0).mul(hot.mul(0.5).add(0.5)).mul(smoothstep(3, 2.2, d));
    const heads = new THREE.Mesh(quads(HEADS, { at: this.head, hot: this.heat }), material({
      positionNode: vec3(positionLocal.xy.mul(at.z.mul(6)).add(at.xy), 0.03),
      colorNode: mix(violet.mul(1.2), body, inside).mul(hot.mul(1.3).add(1)),
      opacityNode: max(inside, halo.mul(0.75)).mul(at.w).clamp(0, 1),
    }));
    heads.renderOrder = 1.2;

    // An outline: pale where there is room, amber where it is tight and red where they would touch. The ball has one too, and it is white
    const m = attribute('mark', 'vec4'), tone = attribute('tone', 'float'), o = uv().sub(0.5).mul(2).mul(m.z.add(0.12)), edge = length(o).sub(m.z.sub(0.02));
    const hue = mix(mix(vec3(1.1, 1.05, 1.5), vec3(2, 1.15, 0.2), smoothstep(0, 0.5, tone)), vec3(2.4, 0.3, 0.16), smoothstep(0.5, 1, tone));
    this.marks = new THREE.Mesh(quads(MARKS, { mark: this.mark, tone: this.tone }), material({
      positionNode: vec3(positionLocal.xy.mul(m.z.add(0.12).mul(2)).add(m.xy), 0.05),
      colorNode: hue,
      opacityNode: smoothstep(0.034, 0.014, abs(edge)).add(smoothstep(0, -0.1, edge).mul(tone.mul(0.22).add(0.05))).mul(m.w).clamp(0, 1),
    }));
    this.marks.renderOrder = 1.6;

    // A crackle of small bolts where they touch
    const c = uv().sub(0.5).mul(2), r = length(c), { snap } = this, spoke = atan(c.y, c.x).mul(1.1141), wild = noise(vec2(spoke.mul(0.16), r.mul(0.35).sub(snap.mul(1.9)))).g.sub(0.5).mul(2.6);
    const bolt = exp(abs(sin(spoke.mul(3).add(wild.mul(2.4)))).mul(r.mul(9).add(1.6)).negate()), fades = smoothstep(CRACKLE, 0.02, snap);
    this.crackle = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material({
      colorNode: mix(violet.mul(1.4), vec3(2, 1.9, 2.2), bolt),
      opacityNode: bolt.mul(smoothstep(1, 0.25, r)).add(exp(r.mul(-7)).mul(1.3)).mul(fades).clamp(0, 1),
    }, ADD));
    this.crackle.renderOrder = 2;

    this.all.add(this.orbit, this.strips, heads, this.marks, this.crackle);
    this.all.traverse((x) => (x.frustumCulled = false));
    this.all.visible = false;
    scene.add(this.all);
  }
  hide(): void {
    this.all.visible = false;
    this.atom = null;
    this.cheer = this.hit.age = 9;
    this.aimed = 0;
  }
  /** The ball got through. */
  pass(): void {
    this.cheer = 0;
  }
  zap(x: number, y: number, which: number): void {
    this.hit = { age: 0, which };
    this.crackle.position.set(x, y, 0.06);
    this.crackle.rotation.z = x * 7 + y * 3;
  }
  /** age: steps since the ring came up, with a fraction. slip: what the aimed shot would meet, if anything is aimed. */
  draw(b: Board | null, atom: Atom | null, how: Orbits, age: number, slip: Slip | null, size: number, calm: boolean, dt: number): void {
    this.all.visible = !!b && !!atom;
    if (!b || !atom) return void (this.atom = null);
    if (this.atom !== atom) {
      this.atom = atom;
      this.shown = 0;
      this.cheer = 9;
      this.hit.age = 9;
    }
    this.shown = Math.min(1, this.shown + dt * 4);
    this.cheer += dt;
    this.hit.age += dt;
    age = Math.max(0, age);
    this.aimed += ((slip ? 1 : 0) - this.aimed) * Math.min(1, dt * 14);
    const { tx, ty } = b, stay = Math.round(how.join * HZ), cycle = stay * how.pay.length, beat = age % cycle, count = countAt(how, age), into = (beat - (count - 1) * stay) / HZ;
    const joy = Math.exp(-this.cheer * 4), show = this.shown, way = atom.turn < 0 ? -1 : 1, speed = Math.abs(atom.turn) * HZ;
    this.reach.value = how.reach;
    this.orbit.position.set(tx, ty, -0.05);
    this.strips.position.set(tx, ty, 0);
    this.path.value = show * (0.34 + count * 0.05 + joy * 0.8);
    // A faster one draws a longer tail, but never as far as the next electron
    this.long.value = Math.min(0.06 + speed * 0.16, 0.7 / count);

    // While a shot is aimed the real ones step back, so the outlines stand out
    const dim = 1 - this.aimed * 0.38;
    const put = (i: number, x: number, y: number, r: number, alpha: number, hot: number) => {
      this.head.setXYZW(i, tx + x, ty + y, Math.max(0.0001, r), alpha);
      this.heat.setX(i, hot);
    };
    for (let k = 0; k < MOST; k++) {
      const here = k < count;
      if (!here) {
        put(k, 0, 0, 0, 0, 0);
        this.tail.setXYZW(k, 0, 1, 0, 0);
        continue;
      }
      const e = electronAt(atom, how, age, k), born = k === count - 1 && count > 1 ? Math.exp(-into * 7) : 0, struck = this.hit.which === k ? Math.exp(-this.hit.age * 5) : 0;
      put(k, e.x, e.y, how.size * show * (1 + (calm ? 0 : born * 0.35 + struck * 0.5)), dim * show, born * 0.9 + joy * 0.9 + struck * 1.6);
      this.tail.setXYZW(k, Math.atan2(e.y, e.x), way, dim * show * (k === count - 1 && count > 1 ? Math.min(1, into * 5) : 1), 0);
    }
    // The next one gathers out of thin air where it will join, so nobody is caught out
    const comes = count < how.pay.length ? 1 - (stay / HZ - into) / COMES : 0;
    if (comes > 0) {
      const e = around(atom.from + atom.turn * age + count / (count + 1));
      put(MOST, e.x * how.reach, e.y * how.reach, how.size * (1.9 - comes * 0.9), comes * 0.5 * dim * show, 0);
    } else put(MOST, 0, 0, 0, 0, 0);
    // After the last one has had its turn all but one fly off
    const gone = age >= cycle && beat < GOES * HZ ? beat / HZ / GOES : 1;
    for (let k = 1; k < MOST; k++) {
      if (gone >= 1) {
        put(MOST + k, 0, 0, 0, 0, 0);
        continue;
      }
      const e = electronAt(atom, how, age - beat - 0.001, k), fly = 1 + gone * 1.5, slide = gone * 1.1 * way;
      put(MOST + k, e.x * fly - e.y * slide, e.y * fly + e.x * slide, how.size * (1 - gone), (1 - gone) ** 2 * 0.6, 0);
    }
    this.head.needsUpdate = this.heat.needsUpdate = this.tail.needsUpdate = true;

    this.marks.visible = !!slip;
    if (slip) {
      const close = slip.passes.filter((p) => p.gap < NEAR).sort((p, q) => p.gap - q.gap).slice(0, MARKS - 1);
      for (let i = 0; i < MARKS - 1; i++) {
        const p = close[i];
        this.mark.setXYZW(i, p?.x ?? 0, p?.y ?? 0, how.size, p ? Math.min(1, 1.25 - Math.max(0, p.gap)) * 0.9 : 0);
        this.tone.setX(i, p ? (p.gap < 0 ? 1 : p.gap < 0.16 ? 0.5 * (1 - p.gap / 0.16) + 0.1 : 0) : 0);
      }
      this.mark.setXYZW(MARKS - 1, slip.x, slip.y, size, 0.95);
      this.tone.setX(MARKS - 1, slip.hit >= 0 ? 1 : 0);
      this.mark.needsUpdate = this.tone.needsUpdate = true;
    }
    this.snap.value = this.hit.age;
    this.crackle.visible = this.hit.age < CRACKLE;
    this.crackle.scale.setScalar(2.2 + this.hit.age * 2.5);
  }
}
