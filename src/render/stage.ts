import * as THREE from 'three/webgpu';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { COURT_H, COURT_W } from '../sim/constants.ts';
import { Court } from './court.ts';
import { MIDDLE, sway, time, viewSize } from './shade.ts';
import type { Theme } from './themes.ts';
import { tsl } from './tsl.ts';
import { measure, view } from '../ui/view.ts';
import { QualityGuard, type QualityChange } from './quality.ts';

const { Fn, clamp, dot, fract, max, pass, screenCoordinate, screenUV, sqrt, vec2, vec3, vec4 } = tsl;

/** From sharpest to fastest. The game moves down a step when a phone cannot keep up. */
const QUALITY = [
  { pixels: 2, grains: 1 },
  { pixels: 1.6, grains: 1 },
  { pixels: 1.3, grains: 0.75 },
  { pixels: 1, grains: 0.6 },
  { pixels: 0.75, grains: 0.45 },
] as const;
/** On the title screen, prepare one hidden thing every this many frames. */
const WARM_EVERY = 4;

export interface FrameReport { engine: string; fps: number; p95: number; quality: number; pixels: number }

/** The renderer, camera, glow and quality control. */
export class Stage {
  readonly court = new Court();
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly renderer: THREE.WebGPURenderer;
  private readonly camera = new THREE.PerspectiveCamera(28, 2, 1, 80);
  private readonly pipeline: THREE.RenderPipeline;
  private readonly glow: ReturnType<typeof bloom>;
  private width = 1;
  private height = 1;
  private wide = COURT_W;
  private tall = COURT_H;
  private readonly quality = new QualityGuard(1, QUALITY.length);
  /** Told whenever the picture quality changes. */
  onQuality: (c: QualityChange) => void = () => {};
  /** Nothing is flying, so a small hitch would go unnoticed. */
  quiet = true;
  /** Things not drawn yet, whose shaders would otherwise be prepared in the middle of a round. */
  private cold: THREE.Mesh[] | null = null;
  private warmIn = WARM_EVERY;
  private settle = 30;
  private aside = 1;
  private kickX = 0;
  private kickY = 0;
  private readonly frames = new Float32Array(600);
  private frameCount = 0;

  private constructor(canvas: HTMLCanvasElement, forceWebGL: boolean) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.pipeline = new THREE.RenderPipeline(this.renderer);
    const picture = (pass(this.court.scene, this.camera) as any).getTextureNode();
    this.glow = bloom(picture, 0.7, 0.5, 0.55);
    this.pipeline.outputNode = Fn(() => {
      const c = picture.rgb.mul(0.86).add((this.glow as any).rgb).toVar();
      const d = screenUV.sub(0.5);
      c.mulAssign(dot(d, d).mul(0.75).oneMinus());
      c.assign(clamp(c.mul(c.mul(2.51).add(0.03)).div(c.mul(c.mul(2.43).add(0.59)).add(0.14)), 0, 1));
      // A trace of grain hides banding in the dark parts of the sky
      const speck = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189));
      c.addAssign(speck.sub(0.5).mul(sqrt(max(c, vec3(0))).mul(0.0075).add(0.0004)));
      return vec4(c, 1);
    })();
  }

  static async create(canvas: HTMLCanvasElement, forceWebGL: boolean): Promise<Stage> {
    const s = new Stage(canvas, forceWebGL);
    await s.renderer.init();
    measure();
    s.resize();
    const fit = () => {
      if (measure()) s.resize();
    };
    addEventListener('resize', fit);
    // Safari can report a turn before the page has its new size
    new ResizeObserver(fit).observe(document.body);
    return s;
  }

  setTheme(t: Theme): void {
    this.court.setTheme(t);
    const [strength, radius, threshold] = t.bloom;
    this.glow.strength.value = strength;
    this.glow.radius.value = radius;
    this.glow.threshold.value = threshold;
    this.settle = 30;
  }

  /** The whole court is always visible. Wider or taller screens only show more sky. */
  resize(): void {
    this.width = view.width;
    this.height = view.height;
    const shape = this.width / this.height;
    this.tall = Math.max(COURT_H, COURT_W / shape);
    this.wide = this.tall * shape;
    viewSize.value.set(this.wide, this.tall);
    const q = QUALITY[this.quality.level]!;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.pixels));
    this.renderer.setSize(this.width, this.height, false);
    this.court.setGrains(q.grains);
    this.camera.aspect = shape;
    this.camera.position.z = this.tall / 2 / Math.tan((this.camera.fov * Math.PI) / 360);
    this.camera.updateProjectionMatrix();
    this.settle = 20;
  }

  /** Where a point on the court is on the screen, in CSS pixels. */
  toScreen(x: number, y: number): { x: number; y: number } {
    return { x: ((x - MIDDLE.x) / this.wide + 0.5) * this.width, y: (0.5 - (y - MIDDLE.y) / this.tall) * this.height };
  }

  kick(x: number, y: number): void {
    if (this.calm) return;
    this.kickX += x;
    this.kickY += y;
  }

  /** On the title screen the court slides right, clear of the words. */
  render(now: number, dt: number, frameMs: number, title: boolean): void {
    const beside = title && this.width > this.height ? 1 : 0;
    this.aside += (beside - this.aside) * (this.calm ? 1 : Math.min(1, frameMs * 0.006));
    const shift = this.aside * -3.4;
    if (!this.calm) time.value += dt;
    const x = this.calm ? 0 : Math.sin(now * 0.00021) * 0.22;
    const y = this.calm ? 0 : Math.sin(now * 0.00017) * 0.08;
    sway.value.set(x, y);
    const fade = Math.exp(-dt * 12);
    this.kickX *= fade;
    this.kickY *= fade;
    this.camera.position.x = MIDDLE.x + shift + x * 1.6 + this.kickX;
    this.camera.position.y = MIDDLE.y + y + this.kickY;
    this.camera.position.z = (this.tall / 2 / Math.tan((this.camera.fov * Math.PI) / 360)) * (1 + this.aside * 0.12);
    this.camera.lookAt(MIDDLE.x + shift + this.kickX * 0.7, MIDDLE.y + this.kickY * 0.7, 0);
    const putBack = title ? this.warm() : null;
    this.pipeline.render();
    putBack?.();
    this.watch(frameMs);
  }

  /** Draws one hidden thing far off to the side, so that its shader is ready before a round needs it. Returns how to put it back. */
  private warm(): (() => void) | null {
    if (--this.warmIn > 0) return null;
    this.warmIn = WARM_EVERY;
    if (!this.cold) {
      const seen = new Set<unknown>(), hidden: THREE.Mesh[] = [];
      const look = (o: THREE.Object3D, shown: boolean) => {
        const mesh = o as THREE.Mesh, visible = shown && o.visible;
        if (mesh.material) visible ? seen.add(mesh.material) : hidden.push(mesh);
        for (const c of o.children) look(c, visible);
      };
      look(this.court.scene, true);
      this.cold = hidden.filter((m) => !seen.has(m.material) && seen.add(m.material));
    }
    const mesh = this.cold.pop();
    if (!mesh) {
      this.warmIn = Infinity;
      return null;
    }
    // Whatever hides it is moved aside too, so nothing else of it shows
    const hiding: THREE.Object3D[] = [];
    for (let o: THREE.Object3D | null = mesh; o; o = o.parent) if (!o.visible) hiding.push(o);
    const top = hiding[hiding.length - 1], culled = mesh.frustumCulled;
    if (!top) return null;
    for (const o of hiding) o.visible = true;
    mesh.frustumCulled = false;
    top.position.x += 1000;
    this.settle = Math.max(this.settle, 3);
    return () => {
      for (const o of hiding) o.visible = false;
      mesh.frustumCulled = culled;
      top.position.x -= 1000;
    };
  }
  private watch(ms: number): void {
    if (ms > 250) return;
    if (this.settle > 0) {
      this.settle--;
      return;
    }
    this.frames[this.frameCount++ % this.frames.length] = ms;
    const change = this.quality.frame(ms, this.quiet);
    if (!change) return;
    this.onQuality(change);
    this.resize();
  }

  report(): FrameReport {
    const n = Math.min(this.frameCount, this.frames.length);
    const sorted = this.frames.slice(0, n).sort();
    const mean = sorted.reduce((a, b) => a + b, 0) / (n || 1);
    return {
      engine: (this.renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL 2',
      fps: n ? Math.round(1000 / mean) : 0,
      p95: n ? Math.round(sorted[Math.floor(n * 0.95)]! * 10) / 10 : 0,
      quality: this.quality.level,
      pixels: this.renderer.getPixelRatio(),
    };
  }
}
