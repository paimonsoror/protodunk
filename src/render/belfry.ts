import * as THREE from 'three/webgpu';
import { BEATS, later, ROPE, type Gong } from '../sim/gong.ts';
import { ADD, lit, material, noise, solid, type Rgb } from './shade.ts';
import { tsl } from './tsl.ts';

const { abs, atan, cos, exp, fract, length, max, mix, positionLocal, pow, sin, smoothstep, uniform, uv, vec3 } = tsl;

/** Bronze, silver and gold, each in the light and in the shade. */
const METALS: readonly (readonly [Rgb, Rgb])[] = [[[0.5, 0.15, 0.035], [0.06, 0.016, 0.008]], [[0.46, 0.56, 0.74], [0.04, 0.055, 0.1]], [[1, 0.47, 0.035], [0.2, 0.06, 0.004]]];
/** How much harder a saucer, a plate and a door swing for a moment when they are hit, and where the sky ends. */
const SWINGS = [0.3, 0.2, 0.12] as const, SKY = 9.4;
/** How long the sound of a gong can be seen, and how far it travels. */
const WAVES = 1.1, FAR = 3;

/** The gong beside the ring: a hammered plate of metal on two cords from the sky, and the rings of sound that leave it. */
export class Belfry {
  private readonly all = new THREE.Group();
  private readonly plate: THREE.Mesh;
  private readonly cords: THREE.Mesh[];
  private readonly halo: THREE.Mesh;
  private readonly waves: THREE.Mesh;
  /** The rim of the gong as it will hang when the ball gets there. */
  private readonly ghost: THREE.Mesh;
  private readonly metal = uniform(new THREE.Vector3(...METALS[2]![0]));
  private readonly shade = uniform(new THREE.Vector3(...METALS[2]![1]));
  private readonly glow = uniform(0);
  /** Which way the sheen on the metal lies. It wanders as the gong swings. */
  private readonly sheen = uniform(0);
  private readonly faint = uniform(0);
  private readonly spread = uniform(9);
  private readonly basis = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  private readonly turned = new THREE.Matrix4();
  /** Where the gong would hang still. It stays the same one while the gong rocks. */
  private home: unknown = null;
  private age = 0;
  /** Seconds since it was hit. */
  private rung = 9;
  private lit = 0;

  constructor(scene: THREE.Scene, tints: { readonly light: unknown; readonly ballEdge: unknown }) {
    const { metal, shade, glow } = this;
    // Seen from the middle outwards: a boss to hit, a flat face and a rim that is folded back. 1 in radius, so its edge is where the ball can hit it
    const rim = [[0, 0.2], [0.1, 0.19], [0.19, 0.13], [0.24, 0.04], [0.28, 0.02], [0.7, 0], [0.82, 0.03], [0.93, 0.045], [1, -0.02], [1, -0.16], [0.95, -0.17], [0.9, -0.05], [0.6, -0.06], [0, -0.06]];
    const shape = new THREE.LatheGeometry(rim.map(([x, y]) => new THREE.Vector2(Math.max(0.0001, x!), y!)), 56).rotateX(Math.PI / 2);
    const out = length(positionLocal.xy), dents = noise(positionLocal.xy.mul(0.62)).b, worn = noise(positionLocal.xy.mul(0.21).add(0.37)).r;
    // Hammer marks all over, and a few rings turned into the face
    const turns = smoothstep(0.5, 0.2, abs(fract(out.mul(9)).sub(0.5))).mul(smoothstep(0.3, 0.36, out)).mul(smoothstep(0.84, 0.78, out));
    const tone = dents.sub(0.62).mul(0.9).add(worn.sub(0.5).mul(0.5)).add(0.5).sub(turns.mul(0.17)).sub(smoothstep(0.08, 0, abs(out.sub(0.26))).mul(0.25)).add(smoothstep(0.84, 0.95, out).mul(0.3)).max(0.08);
    // Metal that was turned on a lathe shines in two fans
    const round = atan(positionLocal.y, positionLocal.x).sub(this.sheen), fans = pow(abs(cos(round)), 16).mul(0.75).add(pow(abs(cos(round.sub(1.1))), 34).mul(0.4)).mul(smoothstep(0.16, 0.5, out)).mul(dents.mul(0.8).add(0.3));
    this.plate = new THREE.Mesh(shape, solid(lit(metal.mul(tone), shade.mul(tone.add(0.3)), metal.mul(0.4), tints.light, 0.3, 30).add(mix(metal, vec3(1), 0.22).mul(fans).mul(0.62)).add(metal.mul(glow).mul(tone.add(0.25)))));
    this.plate.renderOrder = 1;

    const cord = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), thread = material({ colorNode: mix(metal, vec3(1), 0.35).mul(glow.mul(0.6).add(0.75)), opacityNode: smoothstep(1, 0.15, uv().y).mul(0.55) });
    this.cords = [0, 1].map(() => new THREE.Mesh(cord, thread));

    const q = uv().sub(0.5).mul(2), d = length(q);
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material({ colorNode: metal, opacityNode: exp(d.mul(d).mul(-4.5)).sub(0.011).max(0).mul(glow.mul(0.5).add(0.16)).clamp(0, 1) }, ADD));
    this.halo.renderOrder = 0.2;

    // Three rings that leave it one after the other and tremble on their way
    const age = this.spread, ring = (late: number) => {
      const t = max(age.sub(late), 0), r = t.div(WAVES).mul(1.15);
      return exp(abs(d.sub(r)).mul(-38)).mul(smoothstep(0, 0.04, t)).mul(smoothstep(WAVES - 0.2, 0.1, t));
    };
    this.waves = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material({
      colorNode: mix(metal, vec3(1), 0.25).mul(1.2),
      opacityNode: ring(0).add(ring(0.13).mul(0.7)).add(ring(0.26).mul(0.45)).mul(sin(d.mul(60).sub(age.mul(70))).mul(0.2).add(0.8)).mul(smoothstep(1, 0.75, d)).clamp(0, 1),
    }, ADD));
    this.waves.renderOrder = 2;

    this.ghost = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 56), material({ colorNode: mix(metal, vec3(1), 0.55), opacityNode: this.faint }));
    this.ghost.renderOrder = 1.5;

    this.all.add(this.halo, this.plate, ...this.cords, this.ghost, this.waves);
    this.all.traverse((o) => (o.frustumCulled = false));
    this.all.visible = false;
    scene.add(this.all);
  }
  hide(): void {
    this.all.visible = false;
    this.home = null;
    this.rung = this.spread.value = 9;
    this.lit = this.glow.value = this.faint.value = 0;
  }
  /** Something hit it. */
  bang(): void {
    this.rung = 0;
  }
  /** Turns something flat into the plane of a gong. The side that gets hit faces the player a little, or it would be nothing but a line. */
  private hang(m: THREE.Mesh, nx: number, ny: number): void {
    const [along, up, face] = this.basis;
    along.set(ny, -nx, 0);
    face.set(nx * 0.8, ny * 0.8, 0.6).normalize();
    up.crossVectors(face, along);
    m.quaternion.setFromRotationMatrix(this.turned.makeBasis(along, up, face));
  }
  /**
   * ahead: how far the picture is from the last step of the rules, in steps, so it rocks as smoothly as the ball flies.
   * aimed: the steps until the shot the player is aiming would hit it, or null if it would not.
   */
  draw(g: Gong | null, ahead: number, aimed: number | null, calm: boolean, dt: number): void {
    this.all.visible = !!g;
    if (!g) return void (this.home = null);
    const home = g.rock?.home ?? g;
    if (this.home !== home) {
      this.home = home;
      this.age = 0;
      this.rung = 9;
      this.metal.value.set(...METALS[g.metal]![0]);
      this.shade.value.set(...METALS[g.metal]![1]);
    }
    this.age += dt;
    this.rung += dt;
    this.spread.value = calm && this.rung > 0.12 ? 9 : this.rung;
    this.lit += ((aimed === null ? 0 : 1) - this.lit) * Math.min(1, dt * 16);
    this.glow.value = this.lit * 0.45 + 1.5 * Math.exp(-this.rung * 3.2);

    // It rocks just as the rules say. A ball that hits it makes it swing harder for a moment, away from the ball
    const rocks = g.rock ? 2 * Math.atan(g.rock.far * Math.sin(((g.rock.beat + ahead) / BEATS[g.metal]!) * 2 * Math.PI)) : 0;
    const swing = rocks - (calm ? 0 : SWINGS[g.size]! * Math.exp(-this.rung * 1.7) * Math.sin(Math.min(this.rung, 8) * 8.5)), pop = 1 - (1 - Math.min(1, this.age / 0.3)) ** 3;
    this.sheen.value = 0.75 + swing * 3;
    const x = home.x + ROPE * Math.sin(swing), y = home.y + ROPE * (1 - Math.cos(swing)), c = Math.cos(swing), s = Math.sin(swing);
    const nx = home.nx * c - home.ny * s, ny = home.nx * s + home.ny * c, [along, up] = this.basis;
    // By the time the ball gets there it has moved on, and that is where the dots lead
    this.faint.value += ((aimed !== null && g.rock ? 0.5 : 0) - this.faint.value) * Math.min(1, dt * 14);
    this.ghost.visible = this.faint.value > 0.01;
    if (aimed !== null) {
      const then = later(g, aimed);
      this.hang(this.ghost, then.nx, then.ny);
      this.ghost.position.set(then.x, then.y, 0.03);
      this.ghost.scale.setScalar(g.half);
    }
    this.hang(this.plate, nx, ny);
    this.plate.position.set(x, y, 0);
    this.plate.scale.setScalar(Math.max(0.001, g.half * pop));
    this.waves.quaternion.copy(this.plate.quaternion);
    this.waves.position.set(x, y, 0.02);
    this.waves.scale.setScalar(g.half * 2 + FAR);
    this.waves.visible = this.spread.value < WAVES + 0.3;
    this.halo.position.set(x, y, -0.1);
    this.halo.scale.setScalar(g.half * 2.6 + 0.9);
    // The cords are tied to the rim, to the left and right of its highest point
    const top = Math.atan2(up.y, along.y), wide = g.size === 2 ? 0.95 : 0.8;
    this.cords.forEach((m, i) => {
      const a = top + (i ? wide : -wide), cx = x + (along.x * Math.cos(a) + up.x * Math.sin(a)) * g.half * 0.94, cy = y + (along.y * Math.cos(a) + up.y * Math.sin(a)) * g.half * 0.94;
      m.position.set(cx, cy, -0.03);
      m.scale.set(0.022, Math.max(0.01, (SKY - cy) * pop), 1);
      m.rotation.z = swing * 0.3;
    });
  }
}
