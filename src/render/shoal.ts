import * as THREE from 'three/webgpu';
import { AIR, heightOf } from '../sim/midair.ts';
import type { Dash } from '../sim/shoal.ts';
import { ADD, material, noise, quads, time } from './shade.ts';
import { tsl } from './tsl.ts';

const { abs, attribute, clamp, cos, exp, float, length, max, mix, positionLocal, pow, sin, smoothstep, step, uniform, uv, vec2, vec3 } = tsl;

/** As long as a fish is, in court units. */
const LONG = 0.66;
/** The strip of sky the fish keep to. */
const STRIP = { x: 5.7, w: 4.6 } as const;

/** One fish. lane is where it lives by the rules, and to is where it swims right now. */
interface Fish { lane: number; to: number; x: number; y: number; vx: number; vy: number; scare: number; glow: number; tilt: number; face: number; readonly beat: number }
type Dot = (x: number, y: number, size: number, alpha: number, kind: 1 | 4) => void;

/** Fish that swim in five places, one above the other, half way to the ring. */
export class Shoal {
  private readonly all = new THREE.Group();
  private readonly fish: Fish[] = [];
  private readonly at: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly show = uniform(0);
  /** The height of the place the aimed shot flies through, and how clearly that shows. */
  private readonly aim = uniform(new THREE.Vector2(5, 0));
  private clock = 0;

  constructor(scene: THREE.Scene, count: number) {
    for (let i = 0; i < count; i++) this.fish.push({ lane: -1, to: -1, x: AIR.x, y: 5, vx: 0, vy: 0, scare: 0, glow: 0, tilt: 0, face: 1, beat: 8 + i * 1.7 });
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);

    // A slow current in every place, so an empty one can be seen as well. The one being aimed at turns gold
    const low = AIR.low - 0.1, high = AIR.step * AIR.lanes + 0.2, p = uv().mul(vec2(STRIP.w, high)).add(vec2(STRIP.x, low)), row = p.y.sub(AIR.low).div(AIR.step);
    const inside = smoothstep(0, 1.3, p.x.sub(STRIP.x)).mul(smoothstep(0, 1.3, float(STRIP.x + STRIP.w).sub(p.x))), middle = abs(row.fract().sub(0.5));
    const flow = smoothstep(0.56, 0.8, noise(vec2(p.x.mul(0.055).add(time.mul(0.022)).add(row.floor().mul(0.37)), p.y.mul(0.62))).b).mul(smoothstep(0.5, 0.3, middle));
    const here = smoothstep(AIR.step * 0.54, AIR.step * 0.44, abs(p.y.sub(this.aim.x))).mul(this.aim.y), line = smoothstep(0.045, 0.012, abs(abs(p.y.sub(this.aim.x)).sub(AIR.step * 0.47))).mul(this.aim.y);
    const current = new THREE.Mesh(new THREE.PlaneGeometry(STRIP.w, high).translate(STRIP.x + STRIP.w / 2, low + high / 2, -0.3), material({
      colorNode: vec3(0.1, 0.4, 0.5).mul(flow.mul(0.27).add(0.035)).add(vec3(1, 0.6, 0.16).mul(here.mul(flow.mul(0.3).add(0.1)).add(line.mul(0.32)))).mul(inside).mul(this.show),
    }, ADD));
    current.renderOrder = -0.4;
    // The sky behind them is darker, or they would be lost over a bright cloud
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(STRIP.w * 1.5, high * 1.5).translate(STRIP.x + STRIP.w / 2, low + high / 2, -0.4), material({
      colorNode: vec3(0.004, 0.012, 0.02), opacityNode: smoothstep(1, 0.42, length(uv().sub(0.5).mul(2).mul(vec2(1, 1)))).mul(0.68).mul(this.show),
    }));
    shade.renderOrder = -0.5;

    const at = attribute('at', 'vec4'), look = attribute('look', 'vec4'), glow = look.x, beat = look.y, c = cos(at.w), s = sin(at.w);
    const flat = vec2(positionLocal.x.mul(look.z), positionLocal.y).mul(at.z), place = vec2(flat.x.mul(c).sub(flat.y.mul(s)), flat.x.mul(s).add(flat.y.mul(c))).add(at.xy);
    // Its nose points left. The body bends more towards the tail
    const q = uv().sub(0.5).mul(2.5), x = q.x, y = q.y.sub(sin(time.mul(beat).add(x.mul(2.4))).mul(smoothstep(-0.7, 1, x)).mul(0.17));
    const round = x.add(0.2).div(0.66).pow(2).oneMinus(), half = pow(max(round, 0.0001), 0.5).mul(0.37), belly = abs(y).sub(half);
    const body = smoothstep(0.035, -0.02, belly).mul(step(0.001, round));
    const spread = x.sub(0.34).div(0.56), tail = smoothstep(0.035, -0.02, abs(y).sub(spread.mul(0.36).add(0.07))).mul(step(0.34, x)).mul(smoothstep(0, 0.05, float(0.9).sub(clamp(abs(y).div(0.4), 0, 1).oneMinus().mul(0.2)).sub(x)));
    const fin = smoothstep(0.03, -0.02, y.sub(half.add(x.add(0.06).div(0.36).pow(2).oneMinus().mul(0.2)))).mul(step(0, y)).mul(smoothstep(0.36, 0.3, abs(x.add(0.06))));
    const on = max(max(body, tail), fin);
    const band = max(smoothstep(0.085, 0.06, abs(x.add(0.26).add(y.mul(y).mul(0.5)))), smoothstep(0.075, 0.05, abs(x.sub(0.16)))).mul(body), edge = max(smoothstep(0.135, 0.11, abs(x.add(0.26).add(y.mul(y).mul(0.5)))), smoothstep(0.12, 0.095, abs(x.sub(0.16)))).mul(body);
    const skin = mix(vec3(0.66, 0.1, 0.03), vec3(1, 0.42, 0.1), smoothstep(-0.32, 0.26, y)).mul(tail.mul(body.oneMinus()).mul(-0.2).add(1));
    const eye = length(vec2(x.add(0.58), y.sub(0.07))), white = smoothstep(0.1, 0.08, eye), pupil = smoothstep(0.062, 0.045, eye.add(0.004));
    const painted = mix(mix(mix(mix(skin, vec3(0.03, 0.02, 0.03), edge.mul(0.85)), vec3(0.86, 0.88, 0.84), band), vec3(0.9), white), vec3(0.01), pupil).mul(smoothstep(-0.12, 0.02, belly).mul(body).mul(-0.45).add(1));
    // The ones the shot would hit shine like gold, and a light surrounds them
    const gold = painted.mul(glow.mul(0.12).add(1)).add(vec3(0.42, 0.22, 0.02).mul(glow).mul(smoothstep(-0.4, 0.3, y).mul(0.6).add(0.3)).mul(band.mul(-0.7).add(1)));
    const halo = exp(length(vec2(x.mul(0.72), y)).sub(0.3).max(0).mul(-4.6)).sub(0.05).max(0).mul(glow).mul(0.5);
    const swimmers = new THREE.Mesh(quads(count, { at: this.at, look: this.look }), material({
      positionNode: vec3(place, -0.12), colorNode: mix(vec3(1.15, 0.7, 0.16), gold, on), opacityNode: max(on, halo).mul(look.w).mul(this.show),
    }));
    swimmers.renderOrder = 0.6;
    this.all.add(shade, current, swimmers);
    this.all.traverse((o) => (o.frustumCulled = false));
    this.all.visible = false;
    scene.add(this.all);
  }
  hide(): void {
    this.all.visible = false;
    this.show.value = 0;
    for (const f of this.fish) f.lane = f.to = -1;
  }
  /** The ball flies past. Those it hits dart off in a fright and the ones beside it make room, long before anyone knows whether the shot goes in. */
  pass(dash: Dash, y: number): void {
    for (const f of this.fish) {
      if (f.lane === dash.lane) {
        const a = Math.random() * Math.PI * 2, v = 4.2 + Math.random() * 2.6;
        Object.assign(f, { vx: Math.cos(a) * v - 1.4, vy: Math.sin(a) * v * 0.8 + (f.y - y) * 3, scare: 0.42 + Math.random() * 0.14 });
      } else {
        const swim = dash.flee.find((s) => s.from === f.lane);
        if (swim) Object.assign(f, { to: swim.to, vy: Math.sign(swim.to - f.lane) * 2.4 });
      }
    }
  }
  /** It went in, so now they stay where they fled to, and those it hit go to new places. */
  settle(dash: Dash, back: readonly number[]): void {
    let n = 0;
    for (const f of this.fish) f.lane = f.to = f.lane === dash.lane ? back[n++]! : (dash.flee.find((s) => s.from === f.lane)?.to ?? f.lane);
  }
  /** It missed, and they swim back to where they were. */
  calm(): void {
    for (const f of this.fish) f.to = f.lane;
  }
  draw(counts: readonly number[] | null, aimed: Dash | null, dot: Dot, still: boolean, dt: number, faint: readonly boolean[] = []): void {
    this.show.value += ((counts ? 1 : 0) - this.show.value) * Math.min(1, dt * 9);
    this.all.visible = this.show.value > 0.02;
    if (!counts) return;
    this.clock += dt;
    // The rules decide. If the picture and the rules ever differ, the picture gives in
    if (counts.some((n, lane) => this.fish.filter((f) => f.lane === lane).length !== n)) {
      let i = 0;
      counts.forEach((n, lane) => {
        for (let k = 0; k < n && i < this.fish.length; k++) Object.assign(this.fish[i++]!, { lane, to: lane, x: AIR.x + (k - (n - 1) / 2) * 0.5, y: heightOf(lane), vx: 0, vy: 0, scare: 0 });
      });
    }
    const A = this.aim.value, inSky = aimed && aimed.lane >= 0 && aimed.lane < AIR.lanes, most = Math.max(...counts.filter((_, i) => !faint[i]), 0);
    if (inSky && A.y < 0.2) A.x = heightOf(aimed.lane);
    if (inSky) A.x += (heightOf(aimed.lane) - A.x) * Math.min(1, dt * 26);
    A.y += ((inSky ? 1 : 0) - A.y) * Math.min(1, dt * 16);
    const places = Array.from({ length: AIR.lanes }, (_, lane) => this.fish.filter((f) => f.to === lane).sort((a, b) => a.x - b.x));
    this.fish.forEach((f, i) => {
      const mates = places[f.to]!, k = mates.indexOf(f), slip = aimed?.flee.find((s) => s.from === f.lane && f.to === f.lane);
      // Those that would flee already lean the way they would go
      const lean = slip ? Math.sign(slip.to - f.lane) * (Math.abs(slip.to - f.lane) > 1 ? -0.09 : 0.17) : 0;
      const x = AIR.x + (k - (mates.length - 1) / 2) * 0.5 + (still ? 0 : Math.sin(this.clock * 0.9 + f.beat * 2) * 0.09), y = heightOf(f.to) + (mates.length > 1 ? (k % 2 ? -0.09 : 0.09) : 0) + (still ? 0 : Math.sin(this.clock * 1.7 + f.beat) * 0.03) + lean;
      if (f.scare > 0) {
        f.scare -= dt;
        f.vx *= Math.exp(-dt * 3.2);
        f.vy *= Math.exp(-dt * 3.2);
      } else {
        f.vx += ((x - f.x) * 30 - f.vx * 9) * dt;
        f.vy += ((y - f.y) * 30 - f.vy * 9) * dt;
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      const fast = Math.hypot(f.vx, f.vy);
      if (Math.abs(f.vx) > 0.9) f.face = f.vx < 0 ? 1 : -1;
      else if (fast < 0.35) f.face = 1;
      const want = slip ? -Math.sign(slip.to - f.lane) * 0.5 : fast > 0.4 ? -Math.atan2(f.vy, Math.abs(f.vx) + 0.7) * f.face : 0;
      f.tilt += (want - f.tilt) * Math.min(1, dt * 11);
      const hit = inSky && f.to === aimed.lane, prize = !aimed && most > 2 && counts[f.lane] === most && !faint[f.lane];
      f.glow += ((hit ? 1 : prize ? 0.42 + (still ? 0 : Math.sin(this.clock * 3.4) * 0.16) : 0) - f.glow) * Math.min(1, dt * 15);
      this.at.setXYZW(i, f.x, f.y, LONG * 1.25 * (1 + f.glow * 0.09), f.tilt);
      this.look.setXYZW(i, f.glow, f.beat + (f.scare > 0 ? 16 : 0), f.face, 1);
    });
    this.at.needsUpdate = this.look.needsUpdate = true;
    // Dots run the way the others would flee
    for (const { from, to } of aimed?.flee ?? []) {
      const a = heightOf(from), b = heightOf(to), wide = 0.35 + places[from]!.length * 0.25, past = Math.abs(to - from) > 1;
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
        const u = still ? (i + 0.5) / 4 : (this.clock * 1.5 + i / 4) % 1;
        dot(AIR.x + side * (wide + (past ? Math.sin(u * Math.PI) * 0.55 + 0.2 : 0)), a + (b - a) * (0.12 + u * 0.88), 0.15, Math.sin(u * Math.PI), 1);
      }
    }
  }
}
