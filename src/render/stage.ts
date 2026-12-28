import * as THREE from 'three/webgpu';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { COURT_H, COURT_W } from '../sim/constants.ts';
import { Court } from './court.ts';
import { MIDDLE, sway, time, viewSize } from './shade.ts';
import type { Theme } from './themes.ts';
import { tsl } from './tsl.ts';
import { measure, view } from '../ui/view.ts';

const { Fn, clamp, dot, fract, max, pass, screenCoordinate, screenUV, sqrt, vec2, vec3, vec4 } = tsl;

/** From sharpest to fastest. The game moves down a step when a phone cannot keep up. */
const QUALITY = [
  { pixels: 2, grains: 1 },
  { pixels: 1.6, grains: 1 },
  { pixels: 1.3, grains: 0.75 },
  { pixels: 1, grains: 0.6 },
  { pixels: 0.75, grains: 0.45 },
] as const;
const SLOW_FRAME = 20;
/** Look at this many frames at a time. Two poor spells in a row lower the quality, so one hiccup does not. */
const SPELL = 240;
const POOR_SHARE = 0.04;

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
  private quality = 1;
  private slow = 0;
  private spell = 0;
  private poorSpells = 0;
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
    const q = QUALITY[this.quality]!;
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
    this.pipeline.render();
    this.watch(frameMs);
  }

  private watch(ms: number): void {
    if (ms > 250) return;
    if (this.settle > 0) {
      this.settle--;
      return;
    }
    this.frames[this.frameCount++ % this.frames.length] = ms;
    if (ms > SLOW_FRAME) this.slow++;
    if (++this.spell < SPELL) return;
    this.poorSpells = this.slow > SPELL * POOR_SHARE ? this.poorSpells + 1 : 0;
    this.slow = this.spell = 0;
    if (this.poorSpells < 2 || this.quality >= QUALITY.length - 1) return;
    this.poorSpells = 0;
    this.quality++;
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
      quality: this.quality,
      pixels: this.renderer.getPixelRatio(),
    };
  }
}
