import * as THREE from 'three/webgpu';
import { echoAt, SWING, type Echo } from '../sim/echo.ts';
import type { Meeting } from '../sim/round.ts';
import type { HarpString } from '../sim/strings.ts';
import { handShape, material, quads, time } from './shade.ts';
import { tsl } from './tsl.ts';

const { abs, atan, attribute, cos, exp, floor, length, max, mix, positionLocal, pow, sin, smoothstep, step, uniform, uv, vec2, vec3 } = tsl;

/** A hand as tall as this shows where an echo can be met, in court units. */
const TALL = 0.46;
/** A slap is over after this many seconds. */
const SLAP = 0.42;

/** What the player sees of the earlier shots. spots: where each can be met. met: the ones the aimed or flying shot meets. step: how far the echoes have flown, or -1 before the throw. */
export interface Company { readonly strings: readonly HarpString[]; readonly echoes: readonly Echo[]; readonly spots: readonly Meeting[]; readonly met: readonly Meeting[] | null; readonly step: number }

/** One echo: its ball, and the hand that marks where it can be met. */
interface Friend { id: number; h: HarpString | null; ticks: number; shown: number; warm: number; x: number; y: number; mark: number; bright: number; slap: number; sx: number; sy: number; turn: number; readonly beat: number }
type Dot = (x: number, y: number, size: number, alpha: number, kind: 1 | 4) => void;

/** The balls of earlier shots, flying again, and glowing hands where they can be met. */
export class Hands {
  private readonly all = new THREE.Group();
  private readonly friends: Friend[] = [];
  private readonly ballAt: THREE.InstancedBufferAttribute;
  private readonly ballLook: THREE.InstancedBufferAttribute;
  private readonly handAt: THREE.InstancedBufferAttribute;
  private readonly handLook: THREE.InstancedBufferAttribute;
  private readonly show = uniform(0);
  private readonly size: number;
  private step = -1;

  constructor(scene: THREE.Scene, count: number, radius: number) {
    this.size = radius;
    for (let i = 0; i < count; i++) this.friends.push({ id: -1, h: null, ticks: 1, shown: 0, warm: 0, x: 0, y: 0, mark: 0, bright: 0, slap: 9, sx: 0, sy: 0, turn: 0, beat: i * 1.9 });
    const numbers = () => new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    [this.ballAt, this.ballLook, this.handAt, this.handLook] = [numbers(), numbers(), numbers(), numbers()];
    const at = attribute('at', 'vec4'), look = attribute('look', 'vec4'), c = cos(at.w), s = sin(at.w), flat = positionLocal.xy.mul(at.z);
    const place = vec2(flat.x.mul(c).sub(flat.y.mul(s)), flat.x.mul(s).add(flat.y.mul(c))).add(at.xy);

    // A ball of thin glass with a hand on it. Gold light gathers at its edge, and it warms up once it has been met
    const q = uv().sub(0.5).mul(2.6), d = length(q), face = pow(max(d.mul(d).oneMinus(), 0.0001), 0.5), inside = smoothstep(1.02, 0.96, d), edge = pow(face.oneMinus(), 2.2);
    const palm = smoothstep(0.05, -0.03, handShape(q.mul(1.32))).mul(inside), gleam = smoothstep(0.24, 0.05, length(q.sub(vec2(-0.36, 0.42))));
    const glass = mix(vec3(0.16, 0.12, 0.5), vec3(0.62, 0.36, 0.1), look.y), light = mix(vec3(1, 0.78, 0.34), vec3(1.5, 1.15, 0.5), look.y);
    const halo = exp(d.sub(0.95).max(0).mul(-7)).sub(0.08).max(0).mul(inside.oneMinus()).mul(look.y.mul(0.5).add(0.22));
    const balls = new THREE.Mesh(quads(count, { at: this.ballAt, look: this.ballLook }), material({
      positionNode: vec3(place, 0.02), colorNode: mix(light, glass.add(light.mul(edge.mul(0.9).add(palm.mul(0.72)))).add(vec3(1).mul(gleam.mul(0.6))), inside),
      opacityNode: inside.mul(edge.mul(0.7).add(palm.mul(0.5)).add(look.z.mul(0.34).add(0.34)).add(gleam.mul(0.3))).clamp(0, 1).add(halo).mul(look.x).mul(this.show),
    }));
    balls.renderOrder = 0.7;

    // The hand in the sky, on a dark disc so that it stands out from the strings. It turns to gold once the aim meets it, and lines fly off when it is slapped
    const p = uv().sub(0.5).mul(4), hand = handShape(p.mul(1.12)), bright = look.x, slap = look.y, seen = look.z, hit = slap.oneMinus().mul(step(0.001, slap));
    const r = length(p), fill = smoothstep(0.05, -0.04, hand), disc = smoothstep(1.12, 1.02, r), rim = smoothstep(0.1, 0.03, abs(r.sub(1.04))), glow = exp(r.sub(1.06).max(0).mul(-5)).sub(0.03).max(0).mul(disc.oneMinus());
    const pale = vec3(0.92, 0.94, 1.3), gold = vec3(1.25, 0.84, 0.2), ink = mix(pale, gold, bright), deep = mix(vec3(0.02, 0.015, 0.07), vec3(0.16, 0.06, 0.01), bright);
    const ray = atan(p.y, p.x).div(0.5236), off = abs(ray.sub(floor(ray.add(0.5)))), far = slap.mul(0.65).add(1.08);
    const strokes = smoothstep(0.13, 0.05, off.mul(r).mul(0.6)).mul(smoothstep(far.sub(0.05), far, r)).mul(smoothstep(far.add(0.3), far.add(0.18), r)).mul(hit);
    const beat = sin(time.mul(3.2).add(look.w)).mul(0.08).add(0.92), print = max(fill, rim.mul(bright.mul(0.4).add(0.6)));
    const marks = new THREE.Mesh(quads(count, { at: this.handAt, look: this.handLook }), material({
      positionNode: vec3(place, 0.06), colorNode: mix(mix(deep, ink, print), vec3(1.5, 1.3, 0.8), max(strokes, hit.mul(print).mul(0.8))),
      opacityNode: max(print.mul(beat), disc.mul(0.78)).add(glow.mul(bright).mul(0.55)).mul(seen).add(strokes).clamp(0, 1).mul(this.show),
    }));
    marks.renderOrder = 1.8;
    this.all.add(balls, marks);
    this.all.traverse((o) => (o.frustumCulled = false));
    this.all.visible = false;
    scene.add(this.all);
  }
  hide(): void {
    this.all.visible = false;
    this.show.value = 0;
    this.step = -1;
    for (const f of this.friends) Object.assign(f, { id: -1, h: null, shown: 0, mark: 0, warm: 0, slap: 9 });
  }
  /** Two balls slap in the air. */
  clap(id: number, x: number, y: number): void {
    const f = this.friends.find((k) => k.id === id);
    if (f) Object.assign(f, { slap: 0, sx: x, sy: y, warm: 1 });
  }
  draw(c: Company | null, dot: Dot, still: boolean, dt: number): void {
    this.show.value += ((c ? 1 : 0) - this.show.value) * Math.min(1, dt * 9);
    this.all.visible = this.show.value > 0.02;
    if (!c) return;
    const flying = c.step >= 0;
    // A new sky: everyone is back in the hand. While a shot is in the air nobody joins or leaves
    if (!flying || this.step < 0) {
      for (const f of this.friends) if (f.id >= 0 && !c.echoes.some((e) => e.id === f.id)) Object.assign(f, { id: -1, h: null, shown: 0, mark: 0 });
      for (const e of c.echoes) {
        if (this.friends.some((f) => f.id === e.id)) continue;
        const f = this.friends.find((k) => k.id < 0);
        if (f) Object.assign(f, { id: e.id, h: c.strings.find((h) => h.id === e.id) ?? null, ticks: e.ticks, shown: 0, mark: 0, warm: 0, slap: 9 });
      }
    }
    if (!flying && this.step >= 0) for (const f of this.friends) f.shown = f.warm = 0;
    this.step = c.step;
    const oldest = c.echoes[0]?.id;
    this.friends.forEach((f, i) => {
      const h = f.h;
      if (!h || f.id < 0) {
        this.ballAt.setXYZW(i, 0, -99, 0, 0);
        this.handAt.setXYZW(i, 0, -99, 0, 0);
        return;
      }
      // The ball. In the first moments after the throw it is only a shimmer, because nobody claps that early
      const now = echoAt(h, f.ticks, Math.max(0, c.step)), end = echoAt(h, f.ticks, f.ticks)!, { x, y } = now ?? end, awake = Math.min(1, Math.max(0.3, (c.step - SWING * 0.35) / (SWING * 0.65)));
      const want = !flying ? (f.id === oldest ? 0.42 : 0.62) : now ? awake : 0;
      f.shown += (want - f.shown) * Math.min(1, dt * (flying ? 16 : 7));
      f.warm *= Math.exp(-dt * 0.8);
      f.turn = flying ? f.turn - dt * 1.6 : f.turn * Math.exp(-dt * 8);
      this.ballAt.setXYZW(i, x, y + (still || flying ? 0 : Math.sin(time.value * 1.8 + f.beat) * 0.035), this.size * 2.6 * (1 + f.warm * 0.12), f.turn);
      this.ballLook.setXYZW(i, f.shown, f.warm, flying ? 1 : 0, 0);
      if (flying && now) for (let k = 1; k < 7; k++) {
        const past = c.step - k * 3.2, old = past > 0 ? echoAt(h, f.ticks, past) : null;
        if (old) dot(old.x, old.y, 0.32 - k * 0.032, f.shown * (0.5 - k * 0.065) * (1 + f.warm), f.warm > 0.3 ? 4 : 1);
      }
      // The hand. It slides along the string to where this very aim would meet the ball
      const met = c.met?.find((m) => m.id === f.id), spot = c.spots.find((m) => m.id === f.id), to = met ?? spot ?? null, slapped = f.slap < SLAP;
      const seen = to && !(flying && (!met || f.slap < 9)) ? (met ? 1 : c.met ? 0.5 : 0.95) : 0;
      if (to && f.mark < 0.05) [f.x, f.y] = [to.x, to.y];
      if (to) {
        f.x += (to.x - f.x) * Math.min(1, dt * 22);
        f.y += (to.y - f.y) * Math.min(1, dt * 22);
      }
      f.mark += (seen - f.mark) * Math.min(1, dt * (flying ? 20 : 13));
      f.bright += ((met ? 1 : 0) - f.bright) * Math.min(1, dt * 18);
      f.slap += dt;
      const u = slapped ? Math.max(0.002, f.slap / SLAP) : 0;
      if (slapped) this.handAt.setXYZW(i, f.sx, f.sy, TALL * 2 * (1.25 + (still ? 0 : (1 - (1 - u) ** 3) * 0.45)), 0);
      else this.handAt.setXYZW(i, f.x, f.y, TALL * 2 * (1 + f.bright * 0.14), still ? 0 : Math.sin(time.value * 2.4 + f.beat) * 0.07);
      this.handLook.setXYZW(i, slapped ? 1 : f.bright, u, slapped ? (1 - u) ** 1.6 * 1.5 : f.mark, f.beat);
    });
    for (const a of [this.ballAt, this.ballLook, this.handAt, this.handLook]) a.needsUpdate = true;
  }
}
