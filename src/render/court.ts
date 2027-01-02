import * as THREE from 'three/webgpu';
import type { Ball, Pattern } from '../sim/balls.ts';
import type { Board } from '../sim/board.ts';
import { MAX_STRINGS, RIM_THICKNESS, RING_RADIUS, STRING_PIECES } from '../sim/constants.ts';
import { PANEL_HALF, type Panel } from '../sim/panel.ts';
import { RINGS } from '../sim/rings.ts';
import { MOST_ROCKS, type Rock } from '../sim/rocks.ts';
import type { Moon } from '../sim/eclipse.ts';
import { RIVER, type Lay, type Spot } from '../sim/dam.ts';
import { SEESAW, type Slam } from '../sim/seesaw.ts';
import { PLANET_RADIUS, type Flyby, type Planet } from '../sim/planet.ts';
import { FUSE, SPARK, type Shell } from '../sim/shells.ts';
import type { HarpString } from '../sim/strings.ts';
import type { Star } from '../sim/stars.ts';
import { TOUCH, type Storm } from '../sim/storm.ts';
import { HOLE_REACH, type Hole, type Roll } from '../sim/table.ts';
import type { Atom, Slip } from '../sim/atom.ts';
import type { Gong } from '../sim/gong.ts';
import type { Column } from '../sim/hoops.ts';
import type { Dash } from '../sim/shoal.ts';
import { Belfry } from './belfry.ts';
import { Circus, type Aimed } from './circus.ts';
import { Hands, type Company } from './hands.ts';
import { Racetrack, type Race } from './racetrack.ts';
import { Meadow, type Play } from './meadow.ts';
import { Playground, type Load } from './playground.ts';
import { Shoal } from './shoal.ts';
import { Swarm } from './swarm.ts';
import { ADD, colour, handShape, lit, material, MIDDLE, noise, quads, solid, time, viewSize, type Rgb } from './shade.ts';
import { THEMES, type Theme, type Tint } from './themes.ts';
import { tsl } from './tsl.ts';

const { Fn, abs, atan, attribute, clamp, cos, dot, float, exp, floor, fract, length, max, min, mix, normalize, normalView, positionLocal, pow, sin, smoothstep, step, uniform, uniformArray, uv, vec2, vec3 } = tsl;

const GRAINS = 2400;
const SPRITES = 640;
/** Wisps that ride the wind. */
const MOTES = 30;
const COARSE = 36;
const PATTERNS: readonly Pattern[] = ['plain', 'seams', 'stripes', 'dots', 'halves', 'swirl', 'cracks', 'band', 'pig', 'puffer', 'puff', 'bowl', 'chevrons', 'eight', 'stone', 'bolt', 'starfish', 'eclipse', 'snow', 'satellite', 'beaver', 'sparkler', 'paw', 'shark', 'lion', 'hand', 'racer', 'mallet', 'atom'];
/** What a planet can look like: two colours of cloud. Which one is up to where it hangs. */
const WORLDS = [[[0.95, 0.5, 0.22], [1, 0.84, 0.6]], [[0.16, 0.5, 0.62], [0.72, 0.95, 0.88]], [[0.44, 0.26, 0.72], [1, 0.62, 0.72]], [[0.2, 0.34, 0.85], [0.82, 0.88, 1]]] as const;
/** The three rings around it, nearest first. */
const DARES = [[1.5, 0.16, 0.22], [1.25, 0.66, 0.06], [0.1, 0.5, 0.95]] as const;
/** The colours fireworks come in, one after another. */
const POWDERS: readonly Rgb[] = [[1, 0.2, 0.16], [1, 0.62, 0.1], [0.2, 0.95, 0.42], [0.2, 0.52, 1], [0.86, 0.24, 1]];
/** As many as can be in the sky at once: five about to go off, the next one, one fading, and one that only shows where the aimed shot would hang its own. Then how many can burst at once, and into how many sparks each. */
const ROCKETS = 9, BOOMS = 6, DARTS = 120;
/** The seconds between one ring of fireworks and the next that it sets off. */
const CHAIN = 0.13;
/** Where the sun hangs, how far one step of the moon is, and how much its way sags towards the start. */
const SUN = { x: 9.9, y: 7.05 }, MOON_STEP = 0.6, MOON_SAG = 0.0085;

/** Colours for small lights: sparks, guide dots, the trail, pieces of the ball itself, and gold. */
type Kind = 0 | 1 | 2 | 3 | 4 | 5;

interface RingLook {
  readonly ring: THREE.Mesh;
  readonly walls: Record<'lip' | 'soft' | 'hard', THREE.Mesh>;
  readonly colour: { value: THREE.Vector3 };
  readonly changed: { value: number };
  readonly at: { x: number; y: number; nx: number; ny: number };
}
/** Money is gold under every sky. */
const GOLD = [1, 0.56, 0.1] as const;
/** Between the lightest and the heaviest ball of a volley. */
const COPPER = '#c9501f';
/** The shape of a skipping stone, against a ball. */
const FLAT = new THREE.Vector3(1.16, 0.7, 1.16);
/** One ball of a volley, drawn with its own colour and its own trail. */
interface PackBall { readonly orb: THREE.Mesh; readonly trail: { x: number; y: number }[]; spin: number }
interface Shake { amp: number; age: number; x: number; y: number; fade: number; ice: number; glow: number; }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; size: number; kind: Kind }

const random = (a: number, b: number) => a + (b - a) * Math.random();
const vectors = (n: number) => Array.from({ length: n }, () => new THREE.Vector4());

/** How high the water stands in the bowl, where the bowl is 1 in radius. Even an empty one keeps a little for the fish. */
const waterLine = (drops: number, brim: number) => -0.6 + (drops / brim) * 1.3;

/** Everything on the court: strings, ball, ring, knot, guide and sparks. Built once and recoloured by the theme. */
export class Court {
  readonly scene = new THREE.Scene();
  private readonly tints = Object.fromEntries(Object.entries(THEMES[0]!.colours).map(([k, v]) => [k, colour(v)])) as Record<Tint, any>;
  private readonly skies = new Map<string, THREE.MeshBasicNodeMaterial>();
  private readonly sky: THREE.Mesh;

  // strings
  private readonly points = uniformArray(vectors(MAX_STRINGS * (COARSE + 1)), 'vec4');
  private readonly fades = uniformArray(vectors(MAX_STRINGS), 'vec4');
  /** For each string: how frozen it is, and how much it glows because the aimed shot would smash it. */
  private readonly ices = uniformArray(vectors(MAX_STRINGS), 'vec4');
  private readonly knocks = uniformArray(vectors(MAX_STRINGS), 'vec4');
  private readonly ribbon = new THREE.BufferGeometry();
  private readonly grains: THREE.InstancedBufferGeometry;
  private readonly shakes = new Map<number, Shake>();
  private dim = 1;

  // ball
  private readonly orb: THREE.Mesh;
  private readonly ballA = uniform(new THREE.Vector3(1, 1, 1));
  private readonly ballB = uniform(new THREE.Vector3(1, 1, 1));
  private readonly ballPattern = uniform(0);
  private readonly ballGlow = uniform(0.1);
  private spin = 0.4;
  private ballSize = 1;
  private born = 0;
  /** The size to grow to, and how much of a wobble the last swish left in a pig. */
  private sizeTo = 1;
  private gulp = 0;
  private readonly faces = { pig: new THREE.Group(), puffer: new THREE.Group(), puff: new THREE.Group(), satellite: new THREE.Group(), beaver: new THREE.Group(), shark: new THREE.Group(), lion: new THREE.Group() };
  /** The shark's lower jaw and tail fin, and how far its mouth is open. */
  private readonly jaw = new THREE.Group();
  private readonly rudder = new THREE.Group();
  private gape = 0;
  /** The way a satellite is heading. Its aerials trail behind. */
  private heading = 2.5;
  private gust = 0;
  private windy = false;
  private readonly motes = Array.from({ length: MOTES }, () => ({ x: random(-1, 17), y: random(0, 8), depth: random(0.6, 1.3), phase: random(0, 6.28) }));
  /** A glass bowl, built the first time it is needed. Water: its height, the height the aimed shot would bring, its slope, and 1 for full or -1 for a spill. */
  private bowl: THREE.Mesh | null = null;
  private readonly water = uniform(new THREE.Vector4(-0.7, -0.7, 0, 0));
  /** The goldfish: where it is, which way it faces, and how fast its tail goes. */
  private readonly fish = uniform(new THREE.Vector4(0, -0.4, 1, 8));
  private readonly tide = { height: -0.7, speed: 0, slope: 0, swing: 0, lastVx: 0, age: 0, leap: 9 };
  /** Curtains of light, one for each band of sky, built the first time they are needed. Each glow runs from 0 to 1, and the last number is the band being aimed at. */
  private curtains: THREE.Mesh | null = null;
  private readonly bandGlow = uniform(new THREE.Vector4(0, 0, 0, -1));
  private readonly bandFlash = uniform(new THREE.Vector4());
  /** Where the second and third curtains begin. */
  private readonly bandEdge = uniform(new THREE.Vector2());
  /** The wall of air a slam bounces off. It is drawn from the start but clear, so the first slam does not have to wait for it. */
  private pane: THREE.Mesh | null = null;
  /** The black hole, built the first time it is needed. Its light: 1 when the aimed shot would sink the ring, and more for a moment when it swallows one. */
  private pit: THREE.Mesh | null = null;
  private readonly pitLight = uniform(0);
  private pitAt: Hole | null = null;
  private pitAge = 0;
  /** A ring on its way across the table after a knock, and how big the ring is drawn: it shrinks into the hole, and a new one grows. */
  private rolling: { readonly way: readonly number[]; readonly long: number; readonly end: 'stop' | 'hole' | 'away'; readonly nx: number; readonly ny: number; age: number } | null = null;
  private ringSize = 1;
  private readonly paneLight = uniform(0);
  /** Built the first time a rocky sky is needed. */
  private stones: THREE.Mesh[] = [];
  private readonly jolts: { x: number; y: number }[] = Array.from({ length: MOST_ROCKS }, () => ({ x: 0, y: 0 }));
  private crumbled = false;
  private readonly wisps: THREE.Mesh;
  private readonly wispAt: THREE.InstancedBufferAttribute;
  private readonly seeds: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  private readonly spines: THREE.Mesh;
  /** A ball with a face starts each throw upright. */
  private upright = false;
  private flat = false;
  /** The stars where strings cross, built the first time they are needed. */
  private lights: ReturnType<Court['light']>[] = [];
  /** The sun, the moon and the steps between them, built the first time they are needed. */
  private heavens: ReturnType<Court['hangSun']> | null = null;
  private moonNo = -1;
  /** The moon is on its way: from, to, for how long, and how long it then stays. */
  private leap: { from: number; to: number; time: number; hold: number; covered: number; age: number } | null = null;
  /** The fireworks in the sky, built the first time they are needed. `due` counts down to the bang, and `gone` is how long one has been fading with its string. */
  private show: ReturnType<Court['rig']> | null = null;
  private rockets: { id: number; x: number; y: number; age: number; due: number | null; gone: number; glow: number; near: number }[] = [];
  private nextBoom = 0;
  /** How many have gone off in this chain. Each bursts wider than the last. */
  private bangs = 0;
  /** The grass and the puppy on it, built the first time they are needed. */
  private meadow: Meadow | null = null;
  private playground: Playground | null = null;
  /** How far behind everything else the ball flies. After a miss it passes behind the seesaw. */
  private depth = 0;
  /** The fish, and the burning hoops, built the first time they are needed. */
  private shoal: Shoal | null = null;
  private circus: Circus | null = null;
  /** The balls of earlier shots, built the first time they are needed. */
  private hands: Hands | null = null;
  /** The gong, built the first time it is needed. */
  private belfry: Belfry | null = null;
  /** The electrons of an atom. */
  private swarm: Swarm | null = null;
  /** The lanes, the racers and the tape, built the first time they are needed. */
  private track: Racetrack | null = null;
  /** The river under the rings and the logs in it, built the first time it is needed. */
  private river: ReturnType<Court['pourRiver']> | null = null;
  /** The planet and the rings around it, built the first time they are needed. */
  private world: ReturnType<Court['spinPlanet']> | null = null;
  /** The cloud, the mast and the lightning between them, built the first time they are needed. */
  private storm: ReturnType<Court['brew']> | null = null;
  private stormAt: Storm | null = null;
  private stormAge = 0;
  /** The last lightning, which stays in the sky for a moment. */
  private bolt: { way: readonly number[]; age: number; roll: number } | null = null;
  private splashes: { x: number; y: number; age: number }[] = [];
  /** Follows the real size exactly, for a ball whose size the player is timing. */
  private exact = true;
  /** Built the first time a ball that flies in a volley is picked. */
  private pack: PackBall[] = [];
  private readonly hammer = new THREE.Group();
  private readonly swing = { x: 0, y: 0, up: 0, age: 9 };

  // ring
  /** The ring in play, and the ghost of the other one when there is a pair. */
  private readonly solid: RingLook;
  private readonly ghost: RingLook;
  private readonly ripple: THREE.Mesh;
  private readonly rippleFade = uniform(0);
  private ringAge = 9;
  private ringForce = 0;
  private readonly flash = { x: 0, y: 0, age: 9 };
  private readonly facing = new THREE.Vector3();

  // panel
  private readonly panel: THREE.Mesh;
  private readonly panelFlash = uniform(0);
  private readonly basis = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  private readonly turned = new THREE.Matrix4();

  // knot
  private readonly star: THREE.Mesh;
  private readonly starFade = uniform(0);
  private starAge = 0;

  // guide, trail and sparks
  private readonly spriteAt: THREE.InstancedBufferAttribute;
  private readonly spriteKind: THREE.InstancedBufferAttribute;
  private readonly sprites: THREE.InstancedBufferGeometry;
  private readonly sparks: Spark[] = [];
  private readonly trail: { x: number; y: number }[] = [];
  private used = 0;
  private hot = false;
  /** The trail's colour: 2 is the theme's own, 3 is the ball's. */
  private tail: Kind = 2;

  constructor() {
    const { scene, tints } = this;
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => {
      const x = new THREE.Mesh(g, m);
      x.frustumCulled = false;
      x.renderOrder = order;
      scene.add(x);
      return x;
    };
    this.sky = mesh(new THREE.PlaneGeometry(2, 2), this.skyFor(THEMES[0]!), -10);

    // A thin thread of light, with thousands of grains drifting around it
    const pieces = STRING_PIECES + 1;
    for (const [name, size] of [['position', 3], ['across', 1], ['shine', 1], ['fade', 1], ['ice', 1]] as const) {
      this.ribbon.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MAX_STRINGS * pieces * 2 * size), size).setUsage(THREE.DynamicDrawUsage));
    }
    const index: number[] = [];
    for (let s = 0; s < MAX_STRINGS; s++) for (let i = 0; i < STRING_PIECES; i++) {
      const b = (s * pieces + i) * 2;
      index.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
    this.ribbon.setIndex(index);
    const across = abs(attribute('across', 'float')), shine = attribute('shine', 'float');
    const core = smoothstep(0.12, 0.042, across);
    // Ice: a thick glassy rod with facets and bright edges
    const ice = attribute('ice', 'float'), facet = noise(positionLocal.xy.mul(0.55)).a, rod = smoothstep(0.62, 0.5, across);
    const glass = rod.mul(facet.mul(facet).mul(1.5).add(0.12).add(smoothstep(0.2, 0.52, across).mul(0.5)).add(core.mul(0.5)));
    mesh(this.ribbon, material({
      colorNode: mix(mix(tints.threadGlow, tints.thread, core), vec3(0.62, 1, 1.4), ice).mul(shine.mul(3).add(1)),
      opacityNode: core.add(pow(across.oneMinus(), 3).mul(shine.mul(0.9).add(0.3))).mul(attribute('fade', 'float')).clamp(0, 1).mul(0.3).mul(ice.oneMinus()).add(glass.mul(ice).mul(attribute('fade', 'float').mul(0.6).add(0.3)).mul(0.62)),
    }, ADD), 0);

    const total = GRAINS * MAX_STRINGS;
    this.grains = quads(total, {
      grain: new THREE.InstancedBufferAttribute(new Float32Array(total * 4).map(Math.random), 4),
      owner: new THREE.InstancedBufferAttribute(new Float32Array(total).map((_, i) => i % MAX_STRINGS), 1),
    });
    {
      const s = attribute('owner', 'float').toInt(), r = attribute('grain', 'vec4'), knock = this.knocks.element(s);
      const at = r.x.mul(COARSE), first = s.mul(COARSE + 1).add(floor(at).toInt());
      const base = mix(this.points.element(first).xy, this.points.element(first.add(1)).xy, fract(at));
      const turn = r.y.mul(6.283).add(time.mul(r.z.sub(0.5)).mul(1.4));
      const frost = this.ices.element(s);
      const off = vec2(cos(turn), sin(turn)).mul(pow(r.w, 2.4).mul(0.3).add(0.012)).mul(frost.x.mul(-0.45).add(1));
      const from = base.add(off).sub(knock.xy);
      const push = exp(dot(from, from).mul(-0.55)).mul(knock.z).mul(exp(knock.z.mul(-1.9))).mul(r.z.mul(2.6).add(0.7));
      const place = base.add(off).add(normalize(from.add(off.mul(3))).mul(push));
      const edge = uv().sub(0.5).length().mul(2);
      mesh(this.grains, material({
        positionNode: vec3(positionLocal.xy.mul(r.z.mul(r.z).mul(0.05).add(0.022)).add(place), 0.01),
        colorNode: mix(mix(mix(tints.grain, tints.grainAlt, step(0.72, r.y)), tints.grainHot, clamp(push.mul(1.4), 0, 1)), vec3(1.9, 0.3, 0.05), this.fades.element(s).y).mul(clamp(this.fades.element(s).z.add(this.fades.element(s).w), 0, 1).mul(0.85).oneMinus())
          // Strings on the cloud glow blue, those on the mast gold
          .add(vec3(0.42, 0.95, 2.6).mul(this.fades.element(s).z)).add(vec3(2.3, 1.25, 0.16).mul(this.fades.element(s).w))
          // Frost glitters, and what the aimed shot would smash glows white
          .mul(frost.x.mul(-0.75).add(1)).add(vec3(0.75, 1.25, 1.75).mul(frost.x).mul(sin(time.mul(r.z.mul(3).add(1)).add(r.y.mul(40))).mul(0.5).add(0.75))).add(vec3(1.5, 1.9, 2.3).mul(frost.y)),
        opacityNode: pow(clamp(edge.oneMinus(), 0, 1), 1.3).mul(this.fades.element(s).x).mul(0.85),
      }, ADD), 0);
    }

    // One shader draws every ball: two colours, one of eight patterns, and a glow
    const skin = Fn(() => {
      const P = normalize(positionLocal), around = atan(P.z, P.x);
      const is = (k: number) => smoothstep(0.5, 0.4, abs(this.ballPattern.sub(k)));
      const stroke = (p: any, ax: number, ay: number, bx: number, by: number) => {
        const d = vec2(bx - ax, by - ay), f = p.xy.sub(vec2(ax, ay));
        return length(f.sub(d.mul(clamp(dot(f, d).div(dot(d, d)), 0, 1))));
      };
      const curve = (x: number) => abs(length(vec2(P.x.add(x), P.z)).sub(0.92));
      const marks = smoothstep(0.06, 0.028, min(min(abs(P.y), abs(P.x)), min(curve(1.3), curve(-1.3)))).mul(is(1))
        .add(smoothstep(-0.12, 0.12, sin(P.y.mul(11))).mul(is(2)))
        .add(smoothstep(0.36, 0.26, length(vec2(fract(around.mul(1.2732)), fract(P.y.mul(3.5))).sub(0.5))).mul(is(3)))
        .add(smoothstep(-0.03, 0.03, P.y).mul(is(4)))
        .add(smoothstep(-0.12, 0.12, sin(around.mul(3).add(P.y.mul(6)))).mul(is(5)))
        .add(smoothstep(0.55, 0.7, noise(P.xy.mul(0.3).add(P.z.mul(0.21))).b).mul(is(6)))
        .add(smoothstep(0.24, 0.2, abs(P.y)).mul(is(7)))
        .add(smoothstep(-0.12, -0.3, P.y).mul(is(9)))
        // Two arrowheads that point down
        .add(smoothstep(0.15, 0.1, min(abs(P.y.sub(abs(P.x).mul(0.85)).add(0.62)), abs(P.y.sub(abs(P.x).mul(0.85)).add(0.08)))).mul(is(12)))
        // An 8 made of two loops, on a round label
        .add(smoothstep(0.68, 0.63, length(P.xy)).mul(step(0, P.z)).mul(smoothstep(0.07, 0.11, min(abs(length(P.xy.sub(vec2(0, 0.2))).sub(0.15)), abs(length(P.xy.add(vec2(0, 0.17))).sub(0.2))))).mul(is(13)))
        // A pale vein through grey stone, and a few flecks
        .add(max(smoothstep(0.13, 0.07, abs(P.y.add(P.x.mul(0.35)).sub(0.16))), smoothstep(0.66, 0.74, noise(P.xz.mul(0.9).add(P.y)).b).mul(0.45)).mul(is(14)))
        // A flash of lightning in three strokes
        .add(smoothstep(0.11, 0.06, min(min(stroke(P, 0.2, 0.62, -0.22, 0.04), stroke(P, -0.22, 0.04, 0.24, 0.04)), stroke(P, 0.24, 0.04, -0.18, -0.62))).mul(step(0, P.z)).mul(is(15)))
        // Five soft arms, and a row of dots down each
        .add(smoothstep(0.05, -0.03, length(P.xy).sub(pow(abs(cos(atan(P.x, P.y).mul(2.5))), 1.7).mul(0.6).add(0.24))).mul(step(0, P.z)).mul(is(16)))
        // A dark face with a ring of light around it, and one bright bead
        .add(clamp(exp(abs(length(P.xy).sub(0.62)).mul(-15)).add(exp(length(P.xy.sub(vec2(0.44, 0.44))).mul(-8))), 0, 1).mul(step(0, P.z)).mul(is(17)))
        // A snowflake: one arm with a branch on each side, six times round
        .add(Fn(() => {
          const turn = atan(P.x, P.y), a = turn.sub(floor(turn.div(1.0472).add(0.5)).mul(1.0472)), l = length(P.xy), F = vec2(abs(sin(a)).mul(l), cos(a).mul(l));
          return smoothstep(0.075, 0.035, min(stroke(F, 0, 0, 0, 0.68), stroke(F, 0, 0.34, 0.17, 0.52)));
        })().mul(step(0, P.z)).mul(is(18)))
        // A painted belt with a seam beside it
        .add(max(smoothstep(0.17, 0.13, abs(P.x)), smoothstep(0.05, 0.02, abs(abs(P.x).sub(0.42)))).mul(is(19)))
        // Sparks fly out from the middle, every other one further, with a bead at the end of each
        .add(Fn(() => {
          const turn = atan(P.x, P.y).div(0.5236), n = floor(turn.add(0.5)), a = turn.sub(n).mul(0.5236), l = length(P.xy), F = vec2(sin(a).mul(l), cos(a).mul(l));
          const far = mix(float(0.7), float(0.46), abs(fract(n.mul(0.5))).mul(2));
          return max(smoothstep(0.05, 0.022, max(abs(F.x), max(F.y.sub(far), float(0.16).sub(F.y)))), smoothstep(0.075, 0.045, length(F.sub(vec2(0, far)))));
        })().mul(step(0, P.z)).mul(is(21)))
        // A paw print: one big pad and four toes
        .add(smoothstep(0.03, -0.03, min(min(length(P.xy.add(vec2(0, 0.2)).mul(vec2(1, 1.25))).sub(0.27), length(vec2(abs(P.x).sub(0.15), P.y.sub(0.37)).mul(vec2(1.25, 0.9))).sub(0.125)), length(vec2(abs(P.x).sub(0.4), P.y.sub(0.13)).mul(vec2(1.25, 0.9))).sub(0.115))).mul(step(0, P.z)).mul(is(22)))
        // A pale belly
        .add(smoothstep(0.02, -0.16, P.y.add(P.x.mul(0.1))).mul(is(23)))
        // An open hand
        .add(smoothstep(0.04, -0.03, handShape(P.xy.mul(1.12))).mul(step(0, P.z)).mul(is(25)))
        // Yarn wound round a mallet: three bundles, one over the other, with the thread between them
        .add(Fn(() => {
          const wind = (a: any, b: any) => smoothstep(0.35, 0.75, sin(a.mul(46)).mul(0.5).add(0.5)).mul(step(abs(b), 0.42));
          const first = wind(P.y.add(P.x.mul(0.35)), P.x.sub(P.y.mul(0.35))), second = wind(P.x.sub(P.y.mul(0.6)), P.y.add(P.x.mul(0.6)));
          return max(first.mul(0.62), second.mul(0.4));
        })().mul(is(27)))
        // Three orbits round a bright middle
        .add(Fn(() => {
          const path = (c: number, s: number) => abs(length(vec2(P.x.mul(c).add(P.y.mul(s)), P.y.mul(c).sub(P.x.mul(s)).mul(2.7))).sub(0.72));
          return max(smoothstep(0.1, 0.05, min(min(path(1, 0), path(0.5, 0.866)), path(0.5, -0.866))), smoothstep(0.24, 0.18, length(P.xy)));
        })().mul(step(0, P.z)).mul(is(28)))
        // The number one
        .add(smoothstep(0.15, 0.1, min(stroke(P, 0.06, 0.46, 0.06, -0.46), stroke(P, 0.06, 0.46, -0.24, 0.2))).mul(step(0, P.z)).mul(is(26)));
      return mix(this.ballA, this.ballB, marks);
    });
    this.orb = mesh(new THREE.SphereGeometry(1, 40, 28), solid(Fn(() => {
      const c = skin().toVar();
      return lit(c.mul(1.25), c.mul(0.16).add(tints.ballDark), tints.ballEdge, tints.light, 0.7, 60).add(c.mul(this.ballGlow));
    })()), 1);

    // Some balls have a face. The parts ride on the ball, so they grow and tumble with it.
    {
      const shaded = (c: any) => solid(lit(c.mul(1.25), c.mul(0.16).add(tints.ballDark), tints.ballEdge, tints.light, 0.7, 60).add(c.mul(this.ballGlow)));
      const main = shaded(this.ballA), second = shaded(this.ballB), dark = solid(vec3(0.004, 0.001, 0.002)), white = shaded(vec3(0.95, 0.95, 0.9));
      type Three = readonly [number, number, number];
      const add = (to: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material, at: Three, turn: Three = [0, 0, 0], size: Three = [1, 1, 1]) => {
        const p = new THREE.Mesh(g, m);
        p.position.set(...at);
        p.rotation.set(...turn);
        p.scale.set(...size);
        p.frustumCulled = false;
        p.renderOrder = 1;
        to.add(p);
        return p;
      };
      const bead = new THREE.SphereGeometry(1, 16, 12), ear = new THREE.ConeGeometry(0.27, 0.5, 4), leg = new THREE.CylinderGeometry(0.17, 0.14, 0.36, 12);
      const { pig, puffer, puff, satellite, beaver, shark, lion } = this.faces;
      add(pig, new THREE.CylinderGeometry(0.34, 0.38, 0.34, 24), second, [0, -0.08, 1.02], [Math.PI / 2, 0, 0]);
      add(pig, new THREE.BoxGeometry(0.12, 0.05, 0.5), dark, [0, 0.99, 0]);
      add(puffer, new THREE.TorusGeometry(0.13, 0.055, 10, 24), main, [0, -0.1, 1.02]);
      add(puffer, bead, dark, [0, -0.1, 0.99], [0, 0, 0], [0.11, 0.11, 0.05]);
      add(puffer, bead, main, [0, 0.02, -1.12], [0, 0, 0], [0.07, 0.36, 0.3]);
      add(puffer, bead, main, [0, 1.02, -0.25], [0.5, 0, 0], [0.06, 0.2, 0.3]);
      for (const side of [-1, 1]) {
        add(pig, bead, dark, [side * 0.13, -0.08, 1.19], [0, 0, 0], [0.065, 0.1, 0.03]);
        add(pig, bead, dark, [side * 0.4, 0.33, 0.88], [0, 0, 0], [0.1, 0.13, 0.08]);
        add(pig, ear, second, [side * 0.55, 0.86, 0.36], [0.45, side * 0.4, side * -0.5], [1, 1, 0.5]);
        for (const z of [0.45, -0.4]) add(pig, leg, main, [side * 0.42, -0.9, z]);
        add(puffer, bead, white, [side * 0.47, 0.34, 0.74], [0, 0, 0], [0.27, 0.29, 0.22]);
        add(puffer, bead, dark, [side * 0.49, 0.34, 0.93], [0, 0, 0], [0.13, 0.15, 0.06]);
        add(puffer, bead, main, [side * 1.06, -0.12, 0.12], [0, side * 0.5, side * 0.35], [0.3, 0.17, 0.06]);
      }
      // Spines all round, kept clear of the face. One shape, so one draw call.
      const place: number[] = [], facing: number[] = [];
      const cone = new THREE.ConeGeometry(0.075, 0.3, 6).toNonIndexed(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), aim = new THREE.Matrix4(), turn = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
      for (let i = 0, n = 46; i < n; i++) {
        const y = 1 - ((i + 0.5) / n) * 2, a = i * 2.39996, flat = Math.sqrt(1 - y * y);
        at.set(Math.cos(a) * flat, y, Math.sin(a) * flat);
        if (at.z > 0.62) continue;
        const g = cone.clone().applyMatrix4(aim.compose(at.clone().multiplyScalar(0.98), turn.setFromUnitVectors(up, at), one));
        place.push(...(g.getAttribute('position').array as Float32Array));
        facing.push(...(g.getAttribute('normal').array as Float32Array));
      }
      const spines = new THREE.BufferGeometry();
      spines.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
      spines.setAttribute('normal', new THREE.Float32BufferAttribute(facing, 3));
      this.spines = add(puffer, spines, second, [0, 0, 0]);
      // A seed head: little umbrellas all round, wide end out
      {
        const at = new THREE.Vector3(), aim = new THREE.Matrix4(), turn = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, -1, 0);
        const umbrella = new THREE.ConeGeometry(0.1, 0.3, 5).toNonIndexed(), place: number[] = [], facing: number[] = [];
        for (let i = 0, n = 110; i < n; i++) {
          const y = 1 - ((i + 0.5) / n) * 2, a = i * 2.39996, flat = Math.sqrt(1 - y * y);
          at.set(Math.cos(a) * flat, y, Math.sin(a) * flat);
          const g = umbrella.clone().applyMatrix4(aim.compose(at.clone().multiplyScalar(1.02), turn.setFromUnitVectors(up, at), one));
          place.push(...(g.getAttribute('position').array as Float32Array));
          facing.push(...(g.getAttribute('normal').array as Float32Array));
        }
        const head = new THREE.BufferGeometry();
        head.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
        head.setAttribute('normal', new THREE.Float32BufferAttribute(facing, 3));
        add(puff, head, second, [0, 0, 0]);
      }
      // Four aerials, swept back like those of the first satellite
      const rod = new THREE.CylinderGeometry(0.075, 0.05, 2.5, 6);
      for (const [y, z] of [[0.62, 0.3], [0.3, -0.62], [-0.62, -0.3], [-0.3, 0.62]] as const) {
        const way = new THREE.Vector3(-1, y * 0.62, z * 0.62).normalize(), turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way));
        add(satellite, rod, main, [-0.45 + way.x * 1.25, y + way.y * 1.25, z + way.z * 1.25], [turn.x, turn.y, turn.z]);
      }
      // Cheeks, a big nose, two teeth, round ears and a flat tail
      const fur = shaded(this.ballA.mul(0.42));
      add(beaver, bead, dark, [0, 0.1, 1.06], [0, 0, 0], [0.2, 0.14, 0.12]);
      add(beaver, bead, fur, [0, -0.42, -1.5], [-0.5, 0, 0], [0.42, 0.09, 0.72]);
      for (const side of [-1, 1]) {
        add(beaver, bead, second, [side * 0.21, -0.14, 0.86], [0, 0, 0], [0.29, 0.24, 0.24]);
        add(beaver, new THREE.BoxGeometry(0.17, 0.32, 0.07), white, [side * 0.095, -0.42, 0.94]);
        add(beaver, bead, dark, [side * 0.4, 0.38, 0.84], [0, 0, 0], [0.1, 0.13, 0.08]);
        add(beaver, bead, fur, [side * 0.68, 0.74, 0.12], [0, 0, 0], [0.23, 0.23, 0.12]);
      }
      // A shark swims towards -x: a blunt nose, a row of teeth, and fins
      const tooth = new THREE.ConeGeometry(0.075, 0.2, 4), blade = new THREE.ConeGeometry(0.42, 0.95, 16);
      add(shark, bead, main, [-0.62, 0.12, 0], [0, 0, 0.1], [0.82, 0.62, 0.72]);
      add(shark, bead, second, [-0.5, -0.14, 0], [0, 0, 0.05], [0.72, 0.5, 0.7]);
      add(shark, bead, dark, [-0.82, -0.2, 0], [0, 0, 0.12], [0.5, 0.2, 0.6]);
      add(shark, bead, main, [0.95, 0.04, 0], [0, 0, -0.06], [0.8, 0.42, 0.36]);
      add(shark, blade, main, [0.12, 1.2, 0], [0, 0, -0.5], [1, 1, 0.22]);
      add(this.rudder, blade, main, [0.36, 0.46, 0], [0, 0, -0.72], [0.62, 1.05, 0.2]);
      add(this.rudder, blade, main, [0.24, -0.34, 0], [0, 0, Math.PI + 0.8], [0.56, 0.75, 0.2]);
      this.rudder.position.set(1.62, 0.06, 0);
      add(this.jaw, bead, second, [-0.36, -0.1, 0], [0, 0, 0], [0.52, 0.15, 0.52]);
      this.jaw.position.set(-0.36, -0.3, 0);
      shark.add(this.rudder, this.jaw);
      for (const side of [-1, 1]) {
        add(shark, blade, main, [0.05, -0.55, side * 0.95], [side * 1.05, 0, -0.55], [0.7, 0.85, 0.2]);
        add(shark, bead, dark, [-0.74, 0.27, side * 0.6], [0, 0, 0], [0.12, 0.13, 0.08]);
        add(shark, bead, white, [-0.78, 0.32, side * 0.665], [0, 0, 0], [0.035, 0.04, 0.02]);
        for (let i = 0; i < 4; i++) {
          const a = 0.35 + i * 0.36, x = -Math.cos(a) * 0.5, z = side * Math.sin(a) * 0.56;
          add(shark, tooth, white, [-0.8 + x * 0.9, -0.16, z], [Math.PI, 0, 0]);
          add(this.jaw, tooth, white, [-0.4 + x * 0.86, 0.05, z * 0.86]);
        }
      }
      // A lion: a mane of thick locks, a broad muzzle, round ears and a tail with a tuft
      {
        const mane = new THREE.SphereGeometry(1, 130, 22).rotateX(Math.PI / 2), at = mane.getAttribute('position');
        for (let i = 0; i < at.count; i++) {
          // Locks that curl a little, longer below the chin
          const x = at.getX(i), y = at.getY(i), r = Math.hypot(x, y), a = Math.atan2(y, x) + r * 0.35, long = 1 + r * r * (0.2 * Math.abs(Math.sin(a * 6.5)) - 0.05 * Math.sin(a * 3) - 0.1 * Math.min(0, y));
          at.setXYZ(i, x * long, y * long, at.getZ(i));
        }
        mane.computeVertexNormals();
        add(lion, mane, second, [0, -0.02, -0.3], [0, 0, 0], [1.42, 1.42, 0.78]);
        const cream = shaded(vec3(0.95, 0.74, 0.45));
        add(lion, bead, main, [0, 0.14, 0.86], [0, 0, 0], [0.2, 0.36, 0.24]);
        add(lion, bead, dark, [0, -0.04, 1.15], [0, 0, 0], [0.19, 0.12, 0.09]);
        add(lion, bead, cream, [0, -0.52, 0.82], [0, 0, 0], [0.2, 0.17, 0.2]);
        add(lion, new THREE.CylinderGeometry(0.07, 0.07, 1.3, 8), main, [1.2, -0.62, -0.9], [0, 0, -1.15]);
        add(lion, bead, second, [1.86, -0.3, -0.9], [0, 0, -0.7], [0.2, 0.32, 0.2]);
        for (const side of [-1, 1]) {
          add(lion, bead, cream, [side * 0.2, -0.24, 0.96], [0, 0, 0], [0.27, 0.22, 0.2]);
          add(lion, bead, dark, [side * 0.4, 0.27, 0.87], [0, 0, 0], [0.13, 0.18, 0.09]);
          add(lion, bead, white, [side * 0.4 - 0.04, 0.35, 0.95], [0, 0, 0], [0.042, 0.048, 0.02]);
          add(lion, bead, main, [side * 0.76, 0.88, 0.36], [0, 0, 0], [0.33, 0.33, 0.16]);
          add(lion, bead, cream, [side * 0.75, 0.85, 0.48], [0, 0, 0], [0.19, 0.19, 0.08]);
        }
      }
      for (const g of [pig, puffer, puff, satellite, beaver, shark, lion]) {
        g.visible = false;
        this.orb.add(g);
      }
    }
    // A golden hammer, the same gold as the coins and the marks on the rim
    {
      const metal = vec3(...GOLD), gold = solid(lit(metal.mul(1.1), metal.mul(0.3), metal.mul(0.8), tints.light, 0.9, 40).add(metal.mul(0.22))), wood = solid(lit(vec3(0.5, 0.3, 0.17), vec3(0.09, 0.05, 0.03), tints.ballEdge, tints.light, 0.4, 30));
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.56, 20), gold), handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.86, 10), wood);
      head.rotation.z = Math.PI / 2;
      head.position.y = 0.86;
      handle.position.y = 0.4;
      for (const m of [head, handle]) {
        m.frustumCulled = false;
        m.renderOrder = 2;
        this.hammer.add(m);
      }
      this.hammer.visible = false;
      scene.add(this.hammer);
    }

    // The ring. Changed rings differ in shape as well as colour.
    const r = RING_RADIUS + 0.07;
    const plain = lit(tints.ring, tints.ringDark, tints.ringEdge, tints.light, 2, 40);
    this.ripple = mesh(new THREE.TorusGeometry(r, 0.03, 8, 80), material({ colorNode: tints.ripple, opacityNode: this.rippleFade }), 2);
    const teeth = new THREE.BufferGeometry();
    const p: number[] = [];
    for (let i = 0, n = 30; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, c = (a + b) / 2;
      p.push(r * Math.cos(a), r * Math.sin(a), 0, r * Math.cos(b), r * Math.sin(b), 0, (r + 0.1) * Math.cos(c), (r + 0.1) * Math.sin(c), 0.27);
    }
    teeth.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    teeth.computeVertexNormals();
    const look = (ghost: boolean): RingLook => {
      const colour = uniform(new THREE.Vector3(1, 1, 1)), changed = uniform(0);
      const paint = mix(plain, colour.mul(dot(plain, vec3(0.33)).mul(0.9).add(0.2)), changed), edge = pow(abs(normalize(normalView).z).oneMinus(), 1.4);
      const glass = material({ colorNode: colour.mul(1.15), opacityNode: edge.mul(0.75).add(0.2).mul(ghost ? 0.16 : 1) });
      const wall = (lean: number, height: number) => {
        const g = new THREE.CylinderGeometry(r + lean, r, height, 80, 1, true);
        g.rotateX(Math.PI / 2);
        g.translate(0, 0, height / 2);
        return mesh(g, glass, 2);
      };
      // The ghost is dashed as well as dim, so its shape says it is not really there
      const dashes = smoothstep(0.17, 0.21, abs(fract(uv().x.mul(16)).sub(0.5)));
      const skin = ghost ? material({ colorNode: paint.mul(changed.mul(-0.42).add(1)), opacityNode: edge.mul(0.35).add(0.35).mul(dashes) }) : solid(paint);
      const spikes = colour.mul(1.1);
      const made: RingLook = {
        ring: mesh(new THREE.TorusGeometry(r, RIM_THICKNESS * (ghost ? 0.7 : 1), 14, 80), skin, 1), colour, changed, at: { x: 0, y: 0, nx: 0, ny: 1 },
        walls: { lip: wall(0, 0.5), soft: wall(0.38, 0.4), hard: mesh(teeth, ghost ? material({ colorNode: spikes, opacityNode: edge.mul(0.2).add(0.22) }) : material({ colorNode: spikes }, { transparent: false, depthWrite: true }), 2) },
      };
      if (ghost) for (const m of [made.ring, ...Object.values(made.walls)]) m.visible = false;
      return made;
    };
    this.solid = look(false);
    this.ghost = look(true);

    // The panel is a sounding board: a glass plate strung like a harp, which shakes when struck
    {
      const DEPTH = 1.3;
      const p = positionLocal.xy.div(vec2(PANEL_HALF, DEPTH / 2)), a = abs(p);
      const frame = smoothstep(0.84, 0.94, max(a.x, a.y));
      const shake = sin(p.x.mul(9).add(time.mul(70))).mul(this.panelFlash).mul(0.16);
      const wires = smoothstep(0.12, 0.04, abs(fract(p.y.mul(2.5).add(shake)).sub(0.5)));
      this.panel = mesh(new THREE.BoxGeometry(PANEL_HALF * 2, DEPTH, 0.08), material({
        colorNode: tints.knot.mul(this.panelFlash.mul(1.6).add(0.85)),
        opacityNode: frame.mul(0.9).add(wires.mul(0.5)).add(this.panelFlash.mul(0.5)).add(0.13).clamp(0, 1),
      }), 2);
    }

    // The lit knot: a slow four-pointed star inside a breathing circle that shows how close is close enough
    {
      const q = uv().sub(0.5).mul(2), d = length(q);
      const turn = time.mul(0.35), c = cos(turn), s = sin(turn);
      const w = abs(vec2(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c))));
      const rays = pow(clamp(d.oneMinus(), 0, 1), 2).mul(exp(min(w.x, w.y).mul(-26)));
      const circle = smoothstep(0.05, 0, abs(d.sub(sin(time.mul(3.2)).mul(0.035).add(0.55)))).mul(0.8);
      this.star = mesh(new THREE.PlaneGeometry(1, 1), material({ colorNode: tints.knot, opacityNode: rays.mul(1.5).add(circle).add(exp(d.mul(d).mul(-26))).mul(this.starFade).clamp(0, 1) }, ADD), 2);
    }

    // Wind: thin wisps, bright at the head and fading along a gently curled tail
    this.wispAt = new THREE.InstancedBufferAttribute(new Float32Array(MOTES * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    {
      const w = attribute('wisp', 'vec4'), along = uv().x, reach = positionLocal.x.sub(0.5).mul(w.z);
      const curl = sin(along.mul(4.2).add(w.x.mul(0.7)).add(w.y.mul(2))).mul(0.07);
      const across = clamp(abs(uv().y.sub(0.5)).mul(2).oneMinus(), 0, 1), taper = pow(along, 1.6).mul(smoothstep(1, 0.93, along));
      this.wisps = mesh(quads(MOTES, { wisp: this.wispAt }), material({
        positionNode: vec3(w.x.add(reach), w.y.add(curl).add(positionLocal.y.mul(0.085)), -0.02),
        colorNode: mix(tints.trail, vec3(1, 1, 1), 0.55),
        opacityNode: pow(across, 1.7).mul(taper).mul(w.w),
      }, ADD), 0);
      this.wisps.visible = false;
    }

    this.spriteAt = new THREE.InstancedBufferAttribute(new Float32Array(SPRITES * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.spriteKind = new THREE.InstancedBufferAttribute(new Float32Array(SPRITES), 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.sprites = quads(SPRITES, { place: this.spriteAt, kind: this.spriteKind });
    const place = attribute('place', 'vec4'), kind = attribute('kind', 'float');
    mesh(this.sprites, material({
      positionNode: vec3(positionLocal.xy.mul(place.z).add(place.xy), 0.02),
      colorNode: mix(mix(tints.spark, mix(tints.guide, tints.trail, step(1.5, kind)), step(0.5, kind)), mix(this.ballA.mul(1.3), vec3(...GOLD).mul(1.7), step(3.5, kind)).mul(step(4.5, kind).oneMinus()).add(vec3(0.9, 1.7, 3.2).mul(step(4.5, kind))), step(2.5, kind)),
      opacityNode: pow(clamp(uv().sub(0.5).length().mul(2).oneMinus(), 0, 1), 1.6).mul(place.w),
    }, ADD), 3);
  }

  private skyFor(t: Theme): THREE.MeshBasicNodeMaterial {
    let m = this.skies.get(t.id);
    if (!m) {
      m = material({ vertexNode: tsl.vec4(tsl.positionGeometry.xy, 0, 1), colorNode: t.sky() }, { transparent: false, depthTest: false });
      this.skies.set(t.id, m);
    }
    return m;
  }
  setTheme(t: Theme): void {
    this.sky.material = this.skyFor(t);
    for (const [k, v] of Object.entries(t.colours)) this.tints[k as Tint].value.set(...v);
  }
  /** Fewer grains on slower phones. They are shared evenly between strings, so no string disappears. */
  setGrains(share: number): void {
    this.grains.instanceCount = Math.floor(GRAINS * share) * MAX_STRINGS;
  }
  setBall(b: Ball): void {
    const c = new THREE.Color(b.look.a), d = new THREE.Color(b.look.b);
    this.ballA.value.set(c.r, c.g, c.b);
    this.ballB.value.set(d.r, d.g, d.b);
    this.ballPattern.value = PATTERNS.indexOf(b.look.pattern);
    this.tail = b.rush || b.straight ? 3 : 2;
    this.ballGlow.value = b.look.glow;
    this.ballSize = this.sizeTo = b.radius;
    for (const [id, f] of Object.entries(this.faces)) f.visible = b.look.pattern === id;
    this.flat = b.look.pattern === 'stone';
    this.upright = b.look.pattern in this.faces || b.look.pattern === 'eight' || b.look.pattern === 'bolt' || b.look.pattern === 'starfish' || b.look.pattern === 'eclipse' || b.look.pattern === 'snow' || b.look.pattern === 'sparkler' || b.look.pattern === 'paw' || b.look.pattern === 'hand' || b.look.pattern === 'racer' || b.look.pattern === 'atom';
    if (b.stars && !this.lights.length) this.lights = Array.from({ length: 3 }, () => this.light());
    for (const l of this.lights) [l.mesh.visible, l.star, l.show.value.w] = [false, null, 0];
    if (b.shells && !this.show) this.show = this.rig();
    if (this.show) this.show.rockets.visible = this.show.bursts.visible = false;
    this.rockets = [];
    if (b.eclipse && !this.heavens) this.heavens = this.hangSun();
    if (this.heavens) this.clearSky();
    if (b.flyby && !this.world) this.world = this.spinPlanet(b.flyby);
    if (this.world) this.world.all.visible = false;
    if (b.leaps && !this.meadow) this.meadow = new Meadow(this.scene, this.tints);
    this.meadow?.hide();
    if (b.launches && !this.playground) this.playground = new Playground(this.scene, this.tints, b.look.a, b.look.b, b.look.glow, b.radius);
    this.playground?.hide();
    if (b.shoal && !this.shoal) this.shoal = new Shoal(this.scene, b.shoal.length - 1);
    this.shoal?.hide();
    if (b.hoops && !this.circus) this.circus = new Circus(this.scene, this.tints, b.hoops);
    this.circus?.hide();
    if (b.claps && !this.hands) this.hands = new Hands(this.scene, b.maxStrings, b.radius);
    this.hands?.hide();
    if (b.races && !this.track) this.track = new Racetrack(this.scene);
    this.track?.hide();
    if (b.gong && !this.belfry) this.belfry = new Belfry(this.scene, this.tints);
    this.belfry?.hide();
    if (b.orbits && !this.swarm) this.swarm = new Swarm(this.scene);
    this.swarm?.hide();
    if (b.logs && !this.river) this.river = this.pourRiver();
    if (this.river) this.river.sheet.visible = false;
    if (b.current && !this.storm) this.storm = this.brew();
    if (this.storm) this.storm.all.visible = false;
    this.stormAt = this.bolt = null;
    if (b.knocks && !this.pit) this.pit = this.digPit();
    if (this.pit) this.pit.visible = !!b.knocks;
    this.rolling = this.pitAt = null;
    this.ringSize = 1;
    this.exact = !b.fattens;
    if (b.brim && !this.bowl) this.bowl = this.blowGlass(b);
    if (this.bowl) this.bowl.visible = !!b.brim;
    if (b.bands && !this.curtains) this.curtains = this.hang(b.bands[0]! - 1.3);
    if (this.curtains) this.curtains.visible = false;
    if (b.tap === 'slam' && !this.pane) this.pane = this.hardAir();
    if (this.pane) this.pane.visible = b.tap === 'slam';
    this.paneLight.value = 0;
    if (b.rocky && !this.stones.length) this.stones = this.carve();
    for (const m of this.stones) m.visible = false;
    this.wisps.visible = this.windy = !!b.windy;
    this.gust = 0;
    this.seeds.length = 0;
    if (b.volley && !this.pack.length) this.pack = b.volley.map((_, i) => this.packBall(b, i, b.volley!.length));
    for (const p of this.pack) {
      p.orb.visible = !!b.volley;
      p.trail.length = 0;
    }
    this.gulp = 0;
    Object.assign(this.swing, { up: 0, age: 9 });
  }

  // ---- things that happen
  /** A fast shot burns a longer, brighter trail. */
  setHot(hot: boolean): void {
    this.hot = hot;
  }
  newBoard(): void {
    // A new pig starts thin, but a pig that ate well keeps its size
    this.ballSize = Math.min(this.ballSize, this.sizeTo);
    if (this.upright) this.spin = 0;
    this.born = 0;
    this.starAge = 0;
    this.crumbled = false;
    for (const j of this.jolts) j.x = j.y = 0;
    this.trail.length = 0;
    for (const p of this.pack) p.trail.length = 0;
  }
  clear(): void {
    this.shakes.clear();
    for (const p of this.pack) p.orb.visible = false;
    this.sparks.length = this.trail.length = 0;
    this.flash.age = 9;
    this.ringAge = 9;
    this.rolling = this.pitAt = null;
    this.ringSize = 1;
  }
  knock(id: number, x: number, y: number): void {
    const s = this.shakes.get(id);
    if (s) Object.assign(s, { amp: 0.3, age: 0, x, y });
  }
  ringOut(force: number): void {
    this.ringAge = 0;
    this.ringForce = force;
  }
  burst(x: number, y: number, count: number, power: number, kind: Kind = 0): void {
    for (let i = 0; i < count && this.sparks.length < 420; i++) {
      const a = random(0, 6.283), v = random(0.2, 1) * power;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + power * 0.2, life: 1, size: random(0.05, 0.13), kind });
    }
  }

  /** The pig swallows a shot and swells. */
  feed(size: number): void {
    this.sizeTo = size;
    this.gulp = 1;
  }
  /** The pig breaks: pieces of china, then as much gold as it held. */
  smash(x: number, y: number, gold: number, struck: boolean, calm: boolean): void {
    if (struck && !calm) Object.assign(this.flash, { x, y, age: 0 });
    if (struck) Object.assign(this.swing, { x, y, age: 0 });
    this.trail.length = 0;
    this.burst(x, y, 60, 5, 3);
    this.burst(x, y, Math.round(gold * 0.6), 7, 4);
    this.burst(x, y, Math.round(gold * 0.4), 3, 4);
    this.sizeTo = 0;
  }

  /** A burst of light and sparks, with embers falling from each string it burnt. */
  blast(x: number, y: number, burnt: readonly HarpString[], calm: boolean): void {
    if (!calm) Object.assign(this.flash, { x, y, age: 0 });
    this.trail.length = 0;
    this.burst(x, y, 70, 8);
    this.burst(x, y, 40, 3.4);
    for (const h of burnt) for (let i = 0; i < h.points.length; i += 6) this.burst(h.points[i]!, h.points[i + 1]!, 2, 1.1);
  }

  /** Snapped strings fall apart along their whole length. */
  snap(strings: readonly HarpString[]): void {
    for (const h of strings) for (let i = 0; i < h.points.length; i += 6) this.burst(h.points[i]!, h.points[i + 1]!, 2, 1.6);
  }

  /** At the end of a round only the sky stays, behind the picture. */
  setEmpty(empty: boolean, gone: boolean): void {
    this.solid.ring.visible = !empty;
    this.orb.visible = !empty && !gone;
    if (empty && this.bowl) this.bowl.visible = false;
    if (empty) for (const p of this.pack) p.orb.visible = false;
    if (empty) for (const w of Object.values(this.solid.walls)) w.visible = false;
  }

  // ---- drawing
  private sprite(x: number, y: number, size: number, alpha: number, kind: Kind): void {
    if (this.used >= SPRITES) return;
    this.spriteAt.setXYZW(this.used, x, y, size, alpha);
    this.spriteKind.setX(this.used++, kind);
  }

  /** Strings that a blast would burn glow like embers. */
  drawStrings(strings: readonly HarpString[], dt: number, aiming: boolean, atRisk: (h: HarpString) => boolean, sides: readonly number[] | null = null, ice: ((h: HarpString) => { frozen: boolean; glow: number }) | null = null): void {
    this.dim += ((aiming ? 0.42 : 1) - this.dim) * Math.min(1, dt * 11);
    const pieces = STRING_PIECES + 1;
    const position = this.ribbon.getAttribute('position').array as Float32Array;
    const across = this.ribbon.getAttribute('across').array as Float32Array;
    const shine = this.ribbon.getAttribute('shine').array as Float32Array;
    const fade = this.ribbon.getAttribute('fade').array as Float32Array;
    const rime = this.ribbon.getAttribute('ice').array as Float32Array;
    for (const id of this.shakes.keys()) if (!strings.some((h) => h.id === id)) this.shakes.delete(id);
    for (let s = 0; s < MAX_STRINGS; s++) {
      const h = strings[s];
      const start = s * pieces * 2;
      if (!h) {
        fade.fill(0, start, start + pieces * 2);
        this.fades.array[s].set(0, 0, 0, 0);
        continue;
      }
      const p = h.points;
      let k = this.shakes.get(h.id);
      if (!k) this.shakes.set(h.id, (k = { amp: 0.34, age: 0, x: p[STRING_PIECES * 2]!, y: p[STRING_PIECES * 2 + 1]!, fade: 0, ice: 0, glow: 0 }));
      k.age += dt;
      k.amp *= Math.exp(-2.1 * dt);
      k.fade = Math.min(1, k.fade + dt * 4);
      // Older strings are fainter, so players can see which one goes next
      const alpha = (0.4 + (0.6 * (s + 1)) / strings.length) * k.fade * this.dim;
      this.fades.array[s].x = alpha;
      this.fades.array[s].y = atRisk(h) ? 0.8 + 0.2 * Math.sin(k.age * 9 + s) : 0;
      const side = sides?.[s] ?? 0, now = this.fades.array[s], ease = Math.min(1, dt * 7);
      now.z += ((side & 1) - now.z) * ease;
      now.w += ((side >> 1) - now.w) * ease;
      this.knocks.array[s].set(k.x, k.y, k.age, 0);
      // Frost creeps along the string from where the ball crossed it
      const cold = ice?.(h);
      k.ice = cold?.frozen ? Math.min(1, k.ice + dt * 1.7) : 0;
      k.glow += ((cold?.glow ?? 0) - k.glow) * Math.min(1, dt * 14);
      this.ices.array[s].set(k.ice, k.glow * (cold?.frozen ? 0.75 + 0.25 * Math.sin(k.age * 11) : 0.35), 0, 0);
      for (let i = 0; i <= COARSE; i++) this.points.array[s * (COARSE + 1) + i].set(p[i * 4]!, p[i * 4 + 1]!, 0, 0);
      for (let i = 0; i < pieces; i++) {
        const u = i / STRING_PIECES, a = Math.max(0, i - 1) * 2, b = Math.min(STRING_PIECES, i + 1) * 2;
        const dx = p[b]! - p[a]!, dy = p[b + 1]! - p[a + 1]!, m = Math.hypot(dx, dy) || 1, nx = -dy / m, ny = dx / m;
        const wave = k.amp * Math.sin(Math.PI * 3 * u) * Math.cos(k.age * 40);
        const x = p[i * 2]! + nx * wave, y = p[i * 2 + 1]! + ny * wave;
        const soft = alpha * Math.min(1, u * 14, (1 - u) * 14 + 0.25);
        for (let e = 0; e < 2; e++) {
          const j = start + i * 2 + e, side = e * 2 - 1;
          position[j * 3] = x + nx * side * 0.17;
          position[j * 3 + 1] = y + ny * side * 0.17;
          across[j] = side;
          shine[j] = Math.min(1, k.amp * 3 + (k.ice ? k.glow * 0.45 : 0));
          rime[j] = k.ice ? Math.max(0, Math.min(1, (k.ice * 15 - Math.hypot(x - k.x, y - k.y)) * 0.8)) : 0;
          fade[j] = soft;
        }
      }
    }
    for (const name of ['position', 'across', 'shine', 'fade', 'ice']) this.ribbon.getAttribute(name).needsUpdate = true;
  }

  /** The ball hits a frozen string. It only cracks, because a miss leaves it hanging. */
  crack(id: number, x: number, y: number): void {
    this.knock(id, x, y);
    this.burst(x, y, 14, 2.6, 5);
  }
  /** The ball is in, so the ice it hit bursts from end to end. */
  shatter(smashed: readonly HarpString[], calm: boolean): void {
    for (const h of smashed) for (let i = 0; i < h.points.length; i += 3 + (i % 2)) this.burst(h.points[i & ~1]!, h.points[(i & ~1) + 1]!, 2, 1.9, i % 4 ? 5 : 0);
    const p = smashed[smashed.length - 1]?.points;
    if (p && smashed.length > 1 && !calm) Object.assign(this.flash, { x: p[p.length >> 2 << 1]!, y: p[(p.length >> 2 << 1) + 1]!, age: 0 });
  }

  /** Moves a ring to where it belongs and gives it the right shape and colour. Returns its size. */
  private place(look: RingLook, b: Board, dt: number, snap: boolean, hum: number): number {
    const to = look.at, k = snap ? 1 : Math.min(1, dt * 22);
    to.x += (b.tx - to.x) * k;
    to.y += (b.ty - to.y) * k;
    // A spinning ring is drawn exactly where it is, because the player is timing it
    const follow = b.spin && this.born > 0.2 ? 1 : k;
    to.nx += (b.nx - to.nx) * follow;
    to.ny += (b.ny - to.ny) * follow;
    const ring = RINGS[b.ring], grow = 1 - (1 - Math.min(1, this.born / 0.25)) ** 3, size = 1 + (ring.size - 1) * grow;
    this.facing.set(to.nx * 0.93, to.ny * 0.93, 0.37).normalize();
    look.ring.position.set(to.x, to.y, 0);
    look.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.facing);
    look.ring.scale.set(size * hum, size * hum, 1);
    look.changed.value = ring.name ? grow * 0.85 : 0;
    if (ring.helps) look.colour.value.set(1.7, 1.02, 0.2);
    else look.colour.value.set(1.8, 0.16, 0.09);
    for (const [id, w] of Object.entries(look.walls)) {
      w.visible = b.ring === id;
      w.position.copy(look.ring.position);
      w.quaternion.copy(look.ring.quaternion);
      w.scale.set(1, 1, Math.max(0.01, grow));
    }
    return size;
  }

  drawRing(b: Board, dt: number, snap: boolean): void {
    this.ringAge += dt;
    if (this.rolling) b = this.roll(this.rolling, b, dt);
    else this.ringSize = Math.min(1, this.ringSize + dt * 4.5);
    const pop = this.ringSize * (1 + 0.5 * Math.sin(this.ringSize * Math.PI) * (this.rolling ? 0 : 1)), hum = Math.max(0.001, pop) * (1 + this.ringForce * Math.exp(-5 * this.ringAge) * 0.07 * Math.sin(this.ringAge * 45));
    const size = this.place(this.solid, b, dt, snap || !!this.rolling, hum);
    if (pop !== 1) for (const w of Object.values(this.solid.walls)) w.scale.multiplyScalar(Math.max(0.001, pop));
    const spread = size * (1 + this.ringAge * 1.5);
    this.rippleFade.value = Math.max(0, 1 - this.ringAge * 1.6) * this.ringForce;
    this.ripple.visible = this.rippleFade.value > 0;
    this.ripple.position.copy(this.solid.ring.position);
    this.ripple.quaternion.copy(this.solid.ring.quaternion);
    this.ripple.scale.set(spread, spread, 1);
  }

  /** Sends the ring rolling after a knock. It slows down like a ball on a table, unless the hole has it. */
  rollRing(r: Roll, past: boolean): void {
    let long = 0;
    for (let i = 2; i < r.way.length; i += 2) long += Math.hypot(r.way[i]! - r.way[i - 2]!, r.way[i + 1]! - r.way[i - 1]!);
    this.rolling = { way: r.way, long, end: r.potted ? 'hole' : past ? 'away' : 'stop', nx: this.solid.at.nx, ny: this.solid.at.ny, age: 0 };
  }
  /** Where the rolling ring is by now, as the board to draw. */
  private roll(r: NonNullable<Court['rolling']>, b: Board, dt: number): Board {
    r.age += dt;
    const u = Math.min(1, r.age / 0.42), gone = r.end === 'hole' ? u ** 1.35 : 1 - (1 - u) ** 2.4;
    let left = gone * r.long, x = r.way[0]!, y = r.way[1]!;
    for (let i = 2; i < r.way.length && left > 0; i += 2) {
      const dx = r.way[i]! - r.way[i - 2]!, dy = r.way[i + 1]! - r.way[i - 1]!, d = Math.hypot(dx, dy) || 1e-6, k = Math.min(1, left / d);
      x = r.way[i - 2]! + dx * k;
      y = r.way[i - 1]! + dy * k;
      left -= d;
    }
    // It tumbles as it rolls
    const turn = (gone * r.long) / RING_RADIUS, c = Math.cos(turn), s = Math.sin(turn);
    if (r.end !== 'stop') this.ringSize = Math.max(0, r.end === 'hole' ? 1 - Math.max(0, r.age - 0.24) / 0.3 : 1 - Math.max(0, r.age - 0.36) / 0.22);
    if (r.end === 'stop' ? u >= 1 : this.ringSize <= 0) {
      this.rolling = null;
      if (r.end === 'hole') {
        this.pitLight.value = 3;
        this.burst(x, y, 90, 7, 4);
        this.burst(x, y, 40, 3);
      } else if (r.end === 'away') this.burst(x, y, 40, 3);
      // What comes next is a new ring in a new place
      if (r.end !== 'stop') Object.assign(this.solid.at, { x: b.tx, y: b.ty, nx: b.nx, ny: b.ny });
    }
    return { ...b, tx: x, ty: y, nx: r.nx * c - r.ny * s, ny: r.nx * s + r.ny * c };
  }
  /** A ring on the water where a stone skips, or would skip. */
  drawRipple(x: number, y: number, wide: number, strength: number, kind: Kind = 4): void {
    for (let i = 0, n = 10 + Math.round(wide * 14); i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.sprite(x + Math.cos(a) * wide, y + Math.sin(a) * wide * 0.28, kind === 4 ? 0.19 : 0.13, strength, kind);
    }
  }
  /** Rings that spread out from here after a skip. */
  hop(x: number, y: number): void {
    this.splashes.push({ x, y, age: 0 });
    this.burst(x, y, 26, 3.4);
  }
  /** Where a knock would send the ring: a line of lights along its way. */
  drawRoll(r: Roll): void {
    const kind: Kind = r.potted ? 4 : 1;
    let rest = 0.3;
    for (let i = 2; i < r.way.length; i += 2) {
      const x = r.way[i - 2]!, y = r.way[i - 1]!, dx = r.way[i]! - x, dy = r.way[i + 1]! - y, d = Math.hypot(dx, dy);
      for (; rest < d; rest += 0.24) this.sprite(x + (dx * rest) / d, y + (dy * rest) / d, r.potted ? 0.3 : 0.2, 0.95, kind);
      rest -= d;
    }
  }
  /** One star, drawn as a target: a bright middle the ball has to cover, a circle the guide has to pass through, and an arm of light along each string outside it. */
  private light() {
    const WIDE = 3.2, arms = uniformArray(vectors(5), 'vec4'), show = uniform(new THREE.Vector4());
    const q = uv().sub(0.5).mul(WIDE), d = length(q), size = show.x, long = size.mul(0.24).add(0.36);
    let rays: any = float(0);
    for (let k = 0; k < 5; k++) {
      const a = arms.element(k), along = abs(dot(q, a.xy)), off = abs(dot(q, vec2(a.y.negate(), a.x)));
      rays = rays.add(pow(clamp(along.div(long).oneMinus(), 0, 1), 1.6).mul(exp(off.mul(-19).div(along.mul(-0.6).add(1).max(0.4)))).mul(a.z));
    }
    // Two strings glow coral, three amber, four gold, and a full star burns white
    const hue = mix(mix(vec3(2.1, 0.62, 0.3), vec3(2.5, 1.45, 0.3), smoothstep(2, 3.6, size)), vec3(2.1, 2.05, 1.95), smoothstep(3.8, 5, size));
    const beat = sin(time.mul(3.4)).mul(0.1).add(0.9);
    const heart = exp(d.mul(d).mul(-110)), circle = smoothstep(0.034, 0, abs(d.sub(0.3))).mul(show.y.mul(0.7).add(0.6));
    const power = show.y.mul(0.7).add(size.mul(0.12)).add(0.35).add(show.z.mul(2));
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, WIDE), material({ colorNode: hue, opacityNode: rays.mul(0.75).mul(smoothstep(0.26, 0.44, d)).add(heart.mul(0.9)).mul(power).mul(beat).add(circle).mul(show.w).clamp(0, 1.3) }, ADD));
    mesh.renderOrder = 2;
    mesh.frustumCulled = mesh.visible = false;
    this.scene.add(mesh);
    return { mesh, arms, show, star: null as Star | null, age: 0 };
  }
  /** aimed: the star the aimed shot would fly through. near: a bigger one it would only brush past. taken: the one the ball has just flown through. fading: the string that goes with the next basket, whose arms are dim. */
  drawStars(stars: readonly Star[], aimed: Star | null, near: Star | null, taken: Star | null, fading: HarpString | null, dt: number): void {
    this.lights.forEach((l, i) => {
      const star = stars[i] ?? null, v = l.show.value, ease = Math.min(1, dt * 12);
      if (star && (star !== l.star)) {
        // The same star may have moved up the list or grown an arm, so it only bursts open if it is somewhere new
        if (!l.star || Math.hypot(star.x - l.star.x, star.y - l.star.y) > 0.3) l.age = v.w = 0;
        l.star = star;
        l.mesh.position.set(star.x, star.y, 0.035);
        for (let k = 0; k < 5; k++) {
          const h = star.strings[k], a = l.arms.array[k] as THREE.Vector4;
          if (!h) a.set(1, 0, 0, 0);
          else {
            const p = h.points;
            let near = 2, least = Infinity;
            for (let j = 2; j + 3 < p.length; j += 2) {
              const m = Math.hypot(p[j]! - star.x, p[j + 1]! - star.y);
              if (m < least) [least, near] = [m, j];
            }
            const dx = p[near + 2]! - p[near - 2]!, dy = p[near + 3]! - p[near - 1]!, m = Math.hypot(dx, dy) || 1;
            a.set(dx / m, dy / m, h === fading ? 0.3 : 1, 0);
          }
        }
      }
      l.age += dt;
      v.x += ((l.star?.strings.length ?? 2) - v.x) * ease;
      v.y += ((star && star === aimed ? 1 : star && star === near ? 0.4 : 0) - v.y) * ease;
      v.z = star && star === taken ? Math.max(v.z, 1) * Math.exp(-dt * 2.2) : v.z * Math.exp(-dt * 6);
      v.w += ((star ? 1 : 0) - v.w) * ease;
      l.mesh.visible = v.w > 0.01;
      l.mesh.scale.setScalar(1 + 1.2 * Math.exp(-l.age * 8) + v.z * 0.35);
    });
  }
  /** The ball flies through a star. */
  starBurst(x: number, y: number, size: number, calm: boolean): void {
    this.burst(x, y, 10 + size * 9, 1.6 + size * 0.8);
    this.burst(x, y, size * 6, 1 + size * 0.5, 4);
    if (size > 3 && !calm) Object.assign(this.flash, { x, y, age: 0 });
  }
  /** Paper rockets that hang from the strings, and the sparks they burst into. */
  private rig() {
    const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = order;
      mesh.frustumCulled = mesh.visible = false;
      this.scene.add(mesh);
      return mesh;
    };
    const slots = (n: number, each: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * each).map((_, i) => Math.floor(i / each)), 1);
    const slot = attribute('slot', 'float').add(0.1).toInt();

    // pod: where it hangs, its size, and how brightly it glows. paint: its colour, and 1 for one that is only a plan
    // pose: how far it leans, how clearly the circle shows that the ball has to come into, and how much of it all shows
    const WIDE = 1.24, pods = uniformArray(vectors(ROCKETS), 'vec4'), paints = uniformArray(vectors(ROCKETS), 'vec4'), poses = uniformArray(vectors(ROCKETS), 'vec4');
    const pod = pods.element(slot), paint = paints.element(slot), pose = poses.element(slot), hue = paint.xyz;
    const p = uv().sub(0.5).mul(WIDE), c = cos(pose.x), s = sin(pose.x), q = vec2(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c))).div(1.22), x = abs(q.x);
    const tube = max(x.sub(0.098), abs(q.y.add(0.02)).sub(0.155)), cap = max(x.sub(q.y.mul(-0.68).add(0.245)), q.y.mul(-1).add(0.135)), stick = max(x.sub(0.017), abs(q.y.add(0.33)).sub(0.17));
    const edge = min(min(tube, cap), stick), inside = smoothstep(0.009, -0.009, edge);
    // Striped paper round a tube, with a gold band at each end
    const bend = pow(max(q.x.div(0.1).mul(q.x.div(0.1)).oneMinus(), 0), 0.5).mul(0.7).add(0.34).add(smoothstep(0.03, 0, abs(q.x.add(0.035))).mul(0.3));
    const paper = mix(mix(hue.mul(0.95), vec3(1, 0.93, 0.8), smoothstep(-0.12, 0.12, sin(q.y.add(q.x.mul(0.7)).mul(44)))), vec3(1, 0.68, 0.2), smoothstep(0.118, 0.128, abs(q.y.add(0.02)))).mul(0.72);
    const skin = mix(mix(vec3(0.5, 0.33, 0.17), paper.mul(bend), step(tube, 0.003)), hue.mul(q.x.mul(-3).add(0.72)), step(cap, 0.003));
    const halo = exp(max(edge, 0).mul(-13)).mul(pod.w).mul(0.36).mul(smoothstep(0.62, 0.4, length(p))), circle = smoothstep(0.02, 0.004, abs(length(p).sub(FUSE))).mul(pose.y);
    const plan = smoothstep(0.02, 0.006, abs(edge)).mul(0.75).add(inside.mul(0.12));
    const rockets = add(quads(ROCKETS, { slot: slots(ROCKETS, 1) }), material({
      positionNode: vec3(positionLocal.xy.mul(pod.z.mul(WIDE)).add(pod.xy), 0.03),
      colorNode: mix(mix(hue.mul(1.5).add(0.4), skin.mul(pod.w.mul(0.55).add(0.9)), inside), vec3(0.85, 0.95, 1.2), paint.w),
      opacityNode: mix(max(max(inside, halo), circle), plan, paint.w).mul(pose.z).clamp(0, 1),
    }), 1);

    // boom: where, how long ago, and how wide. tone: its colour, and how much light it throws on the sky around it
    // Every spark is a streak that slows down in the air and then falls. The first of each burst is its glow
    const booms = uniformArray(vectors(BOOMS), 'vec4'), tones = uniformArray(vectors(BOOMS), 'vec4');
    const darts = new Float32Array(BOOMS * DARTS * 4);
    for (let i = 0; i < BOOMS * DARTS; i++) {
      const a = random(0, 6.283), up = random(-1, 1), flat = Math.sqrt(1 - up * up), core = Math.random() < 0.3;
      darts.set([Math.cos(a) * flat, Math.sin(a) * flat, core ? random(0.4, 0.55) : random(0.86, 1), i % DARTS ? random(0.05, 1) : 0], i * 4);
    }
    const boom = booms.element(slot), tone = tones.element(slot), dart = attribute('dart', 'vec4'), t = boom.z, slow = exp(t.mul(-3.3)), pace = boom.w.mul(dart.z), glow = step(dart.w, 0.001);
    const head = boom.xy.add(dart.xy.mul(pace).mul(slow.oneMinus())).sub(vec2(0, t.mul(t).mul(0.42)));
    const v = dart.xy.mul(pace).mul(slow.mul(3.3)).sub(vec2(0, t.mul(0.84))), speed = max(length(v), 0.001), way = v.div(speed);
    const streak = head.add(way.mul(positionLocal.x.sub(0.5).mul(min(speed.mul(0.13), 0.9).add(0.07)))).add(vec2(way.y.mul(-1), way.x).mul(positionLocal.y.mul(0.07)));
    const late = t.mul(dart.w.mul(0.5).add(0.75)), across = clamp(abs(uv().y.sub(0.5)).mul(2).oneMinus(), 0, 1);
    const flicker = mix(float(1), step(0.45, fract(dart.w.mul(91.7).add(t.mul(8)))), smoothstep(0.45, 0.8, late));
    const spark = pow(across, 1.4).mul(pow(uv().x, 1.7)).mul(1.6).mul(smoothstep(1.25, 0.55, late)).mul(flicker);
    const light = pow(clamp(length(uv().sub(0.5)).mul(2).oneMinus(), 0, 1), 2).mul(pow(clamp(t.div(0.45).oneMinus(), 0, 1), 2)).mul(tone.w);
    const bursts = add(quads(BOOMS * DARTS, { slot: slots(BOOMS, DARTS), dart: new THREE.InstancedBufferAttribute(darts, 4) }), material({
      // One that has burnt out shrinks to a point, so it costs nothing to draw
      positionNode: vec3(mix(boom.xy, mix(streak, boom.xy.add(positionLocal.xy.mul(boom.w.mul(2.8))), glow), step(t, 1.7)), 0.04),
      colorNode: mix(vec3(2.6, 2.4, 2.1), mix(vec3(2.1, 1.3, 0.5), tone.xyz.mul(2.3), step(0.7, dart.z)), smoothstep(0.02, 0.2, t.add(glow))),
      opacityNode: mix(spark, light, glow).clamp(0, 1),
    }, ADD), 3);
    for (const b of booms.array as THREE.Vector4[]) b.z = 9;
    return { rockets, bursts, pods: pods.array as THREE.Vector4[], paints: paints.array as THREE.Vector4[], poses: poses.array as THREE.Vector4[], booms: booms.array as THREE.Vector4[], tones: tones.array as THREE.Vector4[] };
  }
  /** These go off, ring after ring. Gives the seconds until each bang. */
  setOff(waves: readonly (readonly Shell[])[]): number[] {
    const at: number[] = [];
    waves.forEach((wave, i) => wave.forEach((s, j) => {
      const due = 0.03 + i * CHAIN + j * 0.045, rocket = this.rockets.find((r) => r.id === s.id);
      at.push(due);
      if (rocket) rocket.due = due;
    }));
    this.bangs = 0;
    return at;
  }
  /** plan: what the aimed shot would set off, and where it would hang its own. lit: those the ball in the air has touched. */
  drawFireworks(shells: readonly Shell[] | null, plan: { waves: readonly (readonly Shell[])[]; top: { x: number; y: number } } | null, lit: readonly Shell[], calm: boolean, dt: number): void {
    const { show } = this;
    if (!show) return;
    if (!shells) this.rockets = [];
    // A new one waits until the last bang is over
    const busy = Math.max(0, ...this.rockets.map((r) => r.due ?? 0));
    for (const s of shells ?? []) if (!this.rockets.some((r) => r.id === s.id)) this.rockets.push({ id: s.id, x: s.x, y: s.y, age: busy ? -busy - 0.1 : 0, due: null, gone: 0, glow: 0, near: 0 });
    this.rockets = this.rockets.filter((r) => {
      r.age += dt;
      if (r.due === null) r.gone += shells!.some((s) => s.id === r.id) ? 0 : dt;
      else if ((r.due -= dt) <= 0) {
        const n = this.nextBoom++ % BOOMS, hue = POWDERS[r.id % POWDERS.length]!;
        show.booms[n]!.set(r.x, r.y, 0, 1.15 + this.bangs++ * 0.24);
        show.tones[n]!.set(...hue, calm ? 0 : 0.55);
        return false;
      }
      return r.gone < 0.35;
    });
    const goes = new Set(plan?.waves.flat().map((s) => s.id)), ease = Math.min(1, dt * 14);
    for (let i = 0; i < ROCKETS - 1; i++) {
      const r = this.rockets[i], pose = show.poses[i]!;
      if (!r || r.age < 0) {
        pose.z = 0;
        show.pods[i]!.z = 0;
        continue;
      }
      const burning = r.due !== null || lit.some((s) => s.id === r.id), first = !!plan?.waves[0]?.some((s) => s.id === r.id);
      if (burning && Math.random() < dt * 80) this.burst(r.x, r.y - 0.22, 1, 1.6, 4);
      r.glow += ((burning ? 1.3 : goes.has(r.id) ? 1 : 0.16) - r.glow) * ease;
      r.near += ((plan ? (first ? 0.95 : 0.26) : 0) - r.near) * ease;
      const pop = Math.min(1, r.age / 0.22);
      show.pods[i]!.set(r.x, r.y - r.gone * 1.4, pop * (1 + 0.4 * Math.sin(pop * Math.PI)), r.glow);
      show.paints[i]!.set(...POWDERS[r.id % POWDERS.length]!, 0);
      pose.set((((r.id * 37) % 11) / 10 - 0.5) * 0.5 + (burning ? random(-0.06, 0.06) : 0), r.near, 1 - r.gone / 0.35, 0);
    }
    // A cord joins those that go off together, and burns where the aimed shot would light it
    const up = this.rockets.filter((r) => r.due === null && r.age >= 0 && !r.gone);
    up.forEach((a, i) => up.slice(i + 1).forEach((b) => this.cord(a, b, goes.has(a.id) && goes.has(b.id))));
    const n = ROCKETS - 1;
    if (plan) {
      show.pods[n]!.set(plan.top.x, plan.top.y, 1, 0);
      show.paints[n]!.set(1, 1, 1, 1);
      show.poses[n]!.set(0, 0, 0.85, 0);
      for (const r of up) if (!goes.has(r.id)) this.cord(plan.top, r, false);
    } else show.pods[n]!.z = show.poses[n]!.z = 0;
    show.rockets.visible = !!plan || this.rockets.length > 0;
    for (const b of show.booms) b.z += dt;
    show.bursts.visible = show.booms.some((b) => b.z < 1.7);
  }
  private cord(a: { x: number; y: number }, b: { x: number; y: number }, burns: boolean): void {
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d >= SPARK) return;
    for (let s = 0.12; s < d - 0.08; s += 0.11) {
      const u = s / d, sag = Math.sin(u * Math.PI) * 0.14 * d;
      this.sprite(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - sag, burns ? 0.2 : 0.16, burns ? 0.85 + 0.45 * Math.sin(s * 14 - time.value * 16) : 0.7, 4);
    }
  }
  /** Sparks that fly off the edge of a ball. */
  fizz(x: number, y: number, radius: number): void {
    if (this.sparks.length > 380) return;
    const a = random(0, 6.283), v = random(0.8, 2.2), c = Math.cos(a), s = Math.sin(a);
    this.sparks.push({ x: x + c * radius, y: y + s * radius, vx: c * v, vy: s * v, life: random(0.35, 0.7), size: random(0.05, 0.1), kind: 4 });
  }
  /** The sun, the moon and the steps between them, all on one sheet. Places on it are counted from the middle of the sun. */
  private hangSun() {
    const W = 8.2, H = 2.5, R = 0.36, r = 0.38, all = new THREE.Group();
    // moon: how many steps it is from the sun, how much of it shows, how total the eclipse is, and how much of the whole picture shows
    // plan: where the aimed shot would take it, and how clearly that shows
    const moon = uniform(new THREE.Vector4(8, 0, 0, 0)), plan = uniform(new THREE.Vector2(8, 0)), hue = uniform(new THREE.Vector3(1, 1, 1));
    const spot = (k: any) => vec2(k.mul(-MOON_STEP), k.mul(k).mul(-MOON_SAG));
    const q = uv().sub(0.5).mul(vec2(W, H)).add(vec2(-1.2, -0.12)), d = length(q), out = max(d.sub(R), 0);
    const disc = smoothstep(R + 0.014, R - 0.014, d), limb = clamp(d.div(R), 0, 1);
    // The corona only shows once the moon covers the sun
    const rays = pow(clamp(noise(q.div(d.max(0.05)).mul(0.21).add(vec2(time.mul(0.008), 0.4))).r.sub(0.22).mul(1.7), 0, 1.2), 2.2);
    const corona = exp(out.mul(-13)).mul(0.9).add(exp(out.mul(-2.7)).mul(rays).mul(0.75)).mul(moon.z), warm = exp(out.mul(-5.5)).mul(moon.z.mul(-0.9).add(1)).mul(0.5);
    const glow = clamp(warm.add(corona), 0, 1).mul(smoothstep(1.08, 0.55, d));
    const sun = mix(vec3(1.75, 1, 0.3), vec3(1.35, 0.5, 0.1), limb.mul(limb)), shine = mix(vec3(1.7, 0.85, 0.22), vec3(1.25, 1.12, 1), moon.z);
    const at = spot(moon.x), p = q.sub(at), n = p.div(r), nn = dot(n, n), nz = pow(max(nn.oneMinus(), 0), 0.5);
    const rock = noise(p.mul(0.36).add(0.3)).a, near = smoothstep(0.25, 1, abs(moon.x));
    // Lit from the side the sun is on, and faintly by the sky all round
    const lit = clamp(dot(n, at.negate().add(vec2(0.001, 0)).normalize()).sub(nz.mul(0.18)), 0, 1).mul(near);
    const face = vec3(0.075, 0.09, 0.15).mul(rock.mul(0.9).add(0.55)).add(vec3(0.1, 0.13, 0.22).mul(nn.mul(nn))).add(vec3(1.25, 1.08, 0.82).mul(lit).mul(rock.mul(0.6).add(0.65))).mul(moon.z.mul(-0.85).add(1));
    const body = smoothstep(r + 0.014, r - 0.014, length(p)).mul(moon.y);
    // One dot for each step still to go. The ones the aimed shot would take light up
    const k = clamp(floor(q.x.div(-MOON_STEP).add(0.5)), 1, 8), dots = smoothstep(0.062, 0.03, length(q.sub(spot(k)))).mul(step(k, moon.x.sub(0.6))).mul(moon.y);
    const taken = step(plan.x.sub(0.3), k).mul(plan.y), ring = smoothstep(0.036, 0, abs(length(q.sub(spot(plan.x))).sub(r))).mul(plan.y);
    const marks = max(dots.mul(taken.mul(0.55).add(0.4)), ring), ink = mix(mix(vec3(0.75, 0.85, 1), hue, taken), hue, step(0.02, ring));
    const under = mix(mix(shine, sun, disc), face, body), cover = mix(max(glow, disc), 1, body);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(W, H), material({ colorNode: mix(under, ink, marks), opacityNode: max(cover, marks).mul(moon.w) }));
    sheet.position.set(SUN.x - 1.2, SUN.y - 0.12, 0);
    sheet.renderOrder = -0.45;
    // The whole sky darkens for a moment
    const dusk = new THREE.Mesh(new THREE.PlaneGeometry(60, 36), material({ colorNode: vec3(0.004, 0.006, 0.018), opacityNode: moon.z.mul(0.6) }));
    dusk.position.set(MIDDLE.x, MIDDLE.y, -0.02);
    dusk.renderOrder = -0.9;
    all.add(dusk, sheet);
    all.traverse((o) => (o.frustumCulled = false));
    all.visible = false;
    this.scene.add(all);
    return { all, dusk, moon, plan, hue };
  }
  drawMeadow(play: Play | null, calm: boolean, dt: number): void {
    this.meadow?.draw(play, (x, y, size, alpha, kind) => this.sprite(x, y, size, alpha, kind), calm, dt);
  }
  /** The puppy has the ball, or snapped at air. Returns where its nose is. */
  fetched(x: number, far: number, caught: boolean): { x: number; y: number } {
    const at = this.meadow?.nose ?? { x, y: RIVER.level + 0.4 };
    if (!caught) this.burst(x, RIVER.level + 0.15, 7, 1.4, 1);
    else this.burst(at.x, at.y, 8 + far * 9, 1.6 + far * 0.75, far > 2 ? 4 : 3);
    if (far > 3) for (let i = -2; i < 3; i++) this.burst(at.x + i * 0.7, RIVER.level + 0.2, 7, 2.6, i % 2 ? 4 : 0);
    return at;
  }
  /** load: what lies on the seesaw and what the aimed shot would do. passing: how far a missed ball has come down behind it, from 0 to 1. */
  drawSeesaw(load: Load | null, passing: number, calm: boolean, dt: number): void {
    this.playground?.draw(load, (x, y, size, alpha, kind) => this.sprite(x, y, size, alpha, kind), calm, dt);
    this.depth = load ? passing : 0;
  }
  /** How low a falling ball gets before it stands on what lies here. */
  standsOn(place: number, balls: readonly number[]): number {
    return this.playground?.standsOn(place, balls) ?? 0;
  }
  /** A ball slams down on the seesaw and throws up those on the other side. */
  tip(x: number, y: number, s: Slam, before: readonly number[], calm: boolean): void {
    this.playground?.slam(s, before, calm);
    this.burst(x, y, 10 + s.flown.length * 7, 1.8 + s.flown.length * 0.6, s.flown.length > 3 ? 4 : 0);
    s.flown.forEach((place) => this.burst(place + 0.5, SEESAW.level + 0.4, 6, 3.2, s.flown.length > 3 ? 4 : 3));
  }
  drawShoal(fish: readonly number[] | null, aimed: Dash | null, calm: boolean, dt: number, faint: readonly boolean[] = []): void {
    this.shoal?.draw(fish, aimed, (x, y, size, alpha, kind) => this.sprite(x, y, size, alpha, kind), calm, dt, faint);
  }
  /** The shark flies past. Every fish it hits leaves a splash of light. */
  scare(dash: Dash, x: number, y: number): void {
    this.shoal?.pass(dash, y);
    if (dash.hit) this.burst(x, y, 8 + dash.hit * 12, 1.8 + dash.hit * 0.6, dash.hit > 2 ? 4 : 0);
  }
  /** Where the fish go once the shot is over. back is null after a miss: then they return. */
  settle(dash: Dash | null, back: readonly number[]): void {
    if (dash) this.shoal?.settle(dash, back);
    else this.shoal?.calm();
  }
  drawHoops(column: Column | null, aimed: Aimed | null, open: readonly number[], calm: boolean, dt: number): void {
    this.circus?.draw(column, aimed, open, calm, dt);
  }
  /** Through a burning hoop: 0 is the widest. */
  leapt(which: number, x: number, y: number): void {
    this.circus?.through(which);
    this.burst(x, y, 16 + which * 16, 2.2 + which * 0.9, which === 1 ? 4 : 0);
    this.setHot(true);
  }
  drawHands(company: Company | null, calm: boolean, dt: number): void {
    this.hands?.draw(company, (x, y, size, alpha, kind) => this.sprite(x, y, size, alpha, kind), calm, dt);
  }
  /** Two balls slap hands in the air. Each one in a row throws more light. */
  clap(id: number, x: number, y: number, count: number, all: boolean, calm: boolean): void {
    this.hands?.clap(id, x, y);
    this.burst(x, y, 8 + count * 3, 2.2 + count * 0.5);
    if (all && !calm) Object.assign(this.flash, { x, y, age: 0 });
  }
  drawGong(g: Gong | null, ahead: number, aimed: number | null, calm: boolean, dt: number): void {
    this.belfry?.draw(g, ahead, aimed, calm, dt);
  }
  /** age: steps since the ring came up. slip: how the aimed shot would get past the electrons. */
  drawAtom(b: Board | null, atom: Atom | null, age: number, slip: Slip | null, ball: Ball, calm: boolean, dt: number): void {
    this.swarm?.draw(b, atom, ball.orbits!, age, slip, ball.radius, calm, dt);
  }
  /** The ball slips between the electrons. The more there were, the more light. */
  slipIn(x: number, y: number, count: number, calm: boolean): void {
    this.swarm?.pass();
    this.burst(x, y, 6 + count * 6, 1.6 + count * 0.5, 5);
    if (count > 4 && !calm) Object.assign(this.flash, { x, y, age: 0 });
  }
  /** It touches one, and is thrown away. */
  zap(x: number, y: number, which: number): void {
    this.swarm?.zap(x, y, which);
    this.burst(x, y, 30, 4.4, 5);
  }
  /** The ball bangs it. Gold throws more sparks than bronze. */
  bang(x: number, y: number, metal: number, calm: boolean): void {
    this.belfry?.bang();
    this.burst(x, y, 14 + metal * 14, 2.4 + metal * 1.3, metal === 1 ? 5 : 4);
    if (metal !== 2) return;
    this.burst(x, y, 34, 6.5, 4);
    if (!calm) Object.assign(this.flash, { x, y, age: 0 });
  }
  drawRace(race: Race | null, calm: boolean, dt: number): void {
    this.track?.draw(race, calm, dt);
  }
  /** Somebody flies through the ring. The first one tears the tape. */
  cross(x: number, y: number, place: number, player: boolean, photo: boolean, calm: boolean): void {
    if (place === 1) this.track?.tear(player);
    if (photo && !calm) Object.assign(this.flash, { x, y, age: 0 });
    if (!player) this.burst(x, y, place === 1 ? 12 : 5, 1.8, 1);
    else if (place === 1) {
      this.ringOut(1.9);
      this.burst(x, y, 60, 6, 4);
      this.burst(x, y, 30, 3.2);
    } else if (place === 2) this.burst(x, y, 20, 3.4, 4);
  }
  /** The oldest echo goes home: its string comes apart softly. */
  hush(strings: readonly HarpString[]): void {
    for (const h of strings) for (let i = 0; i < h.points.length; i += 8) this.burst(h.points[i]!, h.points[i + 1]!, 1, 0.7, 1);
  }
  /** It hit the edge of one. */
  singe(x: number, y: number, vx: number, vy: number, speed: number): void {
    this.circus?.hit(-vx * 0.012, -vy * 0.012);
    this.burst(x, y, 16 + Math.round(speed * 2), 1.5 + speed * 0.2);
  }
  /** A river between two banks at the lower left, and the logs that float in it. All on one sheet. */
  private pourRiver() {
    const W = 10.4, H = 2.9, X = -2.4, Y = -0.85, { logs, level } = RIVER, R = 0.17;
    // For each place: how far up its log floats, how much it glows, how clearly the aimed shot shows there, and a jolt. One spare at each end
    const places = uniformArray(vectors(logs + 2), 'vec4'), cracks = uniformArray(vectors(logs), 'vec4'), omen = uniform(new THREE.Vector3(1, 1, 1)), surge = uniform(new THREE.Vector2(-9, 0)), show = uniform(0), wreck = uniform(new THREE.Vector2(-9, 1));
    const at = uv().mul(vec2(W, H)).add(vec2(X, Y)), x = at.x, y = at.y;
    const wave = sin(x.mul(2.1).add(time.mul(1.3))).mul(0.018).add(sin(x.mul(4.7).sub(time.mul(1.9))).mul(0.011));
    // When the dam goes, a wall of water runs down the river
    const front = x.sub(surge.x), wall = exp(front.mul(front).mul(-2.2)).mul(surge.y), top = wave.add(level).add(wall.mul(0.5));
    const side = abs(x.sub(logs / 2)), rough = noise(vec2(x.mul(0.21), 0.3)).r.sub(0.5);
    const ground = smoothstep(2.86, 3.2, side).mul(1.42).add(rough.mul(0.35)).add(0.2).sub(smoothstep(3.5, 5, side).mul(2.3));
    const land = smoothstep(0.02, -0.02, y.sub(ground)), inside = step(side, logs / 2 + 0.25);
    const wet = smoothstep(0.014, -0.014, y.sub(top)).mul(inside).mul(land.oneMinus());
    const deep = clamp(top.sub(y), 0, 1.4), drift = noise(vec2(x.mul(0.13).add(time.mul(0.016)), y.mul(0.5).sub(time.mul(0.008)))).r, fleck = pow(noise(vec2(x.mul(0.6).add(time.mul(0.05)), y.mul(1.9))).b, 6);
    const water = mix(vec3(0.03, 0.34, 0.42), vec3(0.004, 0.05, 0.09), smoothstep(0, 0.95, deep)).mul(drift.mul(0.9).add(0.5)).add(vec3(0.25, 0.85, 0.95).mul(fleck).mul(0.3)).add(vec3(0.7, 1.25, 1.3).mul(exp(deep.mul(-30))).mul(0.75)).add(vec3(0.9, 1.2, 1.25).mul(wall).mul(exp(deep.mul(-3))).mul(0.9));
    const earth = vec3(0.045, 0.036, 0.042).mul(noise(at.mul(0.4)).g.mul(1.2).add(0.4)).add(this.tints.ballEdge.mul(exp(ground.sub(y).max(0).mul(-22))).mul(0.16));
    // Which place this spot belongs to
    const k = clamp(floor(x), 0, logs - 1), A = places.element(k.toInt().add(1)), before = places.element(k.toInt()), after = places.element(k.toInt().add(2));
    const fx = x.sub(k).sub(0.5), lift = sin(x.mul(0.5).add(time.mul(1.4))).mul(0.016).add(A.x.oneMinus().mul(-0.62)).add(A.w), crack = cracks.element(k.toInt()).x, p = vec2(fx, y.sub(level).sub(lift).add(abs(fx).sub(0.42).mul(crack).mul(-0.2)));
    const shape = (h: any) => length(max(abs(vec2(fx, h)).sub(vec2(0.42, R - 0.065)), 0)).sub(0.065);
    const d = shape(p.y), log = smoothstep(0.012, -0.012, d).mul(step(0.02, A.x));
    const ny = clamp(p.y.div(R), -1, 1), N = vec3(0, ny, pow(ny.mul(ny).oneMinus().max(0), 0.5)), day = clamp(dot(N, normalize(this.tints.light)), 0, 1);
    const grain = noise(vec2(x.mul(0.05).add(k.mul(0.31)), p.y.mul(1.5).add(k.mul(0.17)))).r, bark = noise(vec2(x.mul(0.5), p.y.mul(2.2).add(k.mul(0.4)))).g;
    const wood = mix(vec3(0.2, 0.085, 0.032), vec3(0.62, 0.33, 0.15), smoothstep(0.3, 0.75, grain.mul(0.7).add(bark.mul(0.4))));
    // A pale sawn end where nothing is joined on, and a rope where something is
    const e = length(vec2(fx.sub(0.425).div(0.052), p.y.div(R * 0.94))), sawn = smoothstep(1.05, 0.95, e).mul(after.x.oneMinus()), rings = sin(e.mul(15)).mul(0.12).add(0.88);
    const tied = max(step(0.4, fx).mul(after.x), step(fx, -0.4).mul(before.x)), rope = vec3(1.05, 0.72, 0.3).mul(sin(p.y.mul(70).add(fx.mul(60))).mul(0.3).add(0.7));
    // A crack: the log sags in the middle, with a dark gash and torn pale wood on both sides of it
    const torn = abs(fx.add(sin(p.y.mul(41)).mul(0.024)).add(sin(p.y.mul(17)).mul(0.03))), gash = smoothstep(0.03, 0.016, torn).mul(crack), fray = smoothstep(0.1, 0.045, torn.add(sin(p.y.mul(90)).mul(0.014))).mul(crack);
    const paint = mix(mix(mix(mix(wood, vec3(1.05, 0.72, 0.42).mul(rings), sawn), rope, tied), vec3(1.15, 0.8, 0.48), fray), vec3(0.03, 0.012, 0.005), gash);
    const lit = paint.mul(day.mul(1.35).add(0.16)).add(vec3(1.5, 0.72, 0.16).mul(A.y).mul(pow(N.z.oneMinus(), 1.4).mul(0.9).add(0.2)));
    const afloat = mix(lit, water, smoothstep(0.01, -0.05, y.sub(top)).mul(0.62));
    // A broken log: two halves that tip towards the break and go under. wreck: its place, and how far gone it is
    const gone = wreck.y, reach = abs(fx), tip = reach.sub(0.44).mul(gone.mul(2.4)), hy = y.sub(level).add(gone.mul(gone).mul(0.7)).sub(tip), split = reach.sub(gone.mul(0.05)).add(sin(hy.mul(48)).mul(0.016));
    const half = length(max(abs(vec2(split.sub(0.225), hy)).sub(vec2(0.135, R - 0.065)), 0)).sub(0.065), broken = smoothstep(0.012, -0.012, half).mul(step(abs(k.sub(wreck.x)), 0.5)).mul(smoothstep(1, 0.75, gone));
    const chip = mix(wood.mul(1.1), vec3(1.05, 0.72, 0.42), smoothstep(0.13, 0.07, split)).mul(clamp(hy.div(R).mul(0.45).add(0.7), 0.2, 1.2)), sinking = mix(chip, water, smoothstep(0.01, -0.05, y.sub(top)).mul(0.62));
    // The aimed shot: an outline where its log would lie
    const g = shape(y.sub(level)), ghost = exp(abs(g).mul(-34)).mul(1.1).add(smoothstep(0.01, -0.01, g).mul(0.22)).mul(A.z).clamp(0, 1);
    const scene = mix(mix(mix(water, earth, land), afloat, log), sinking, broken), cover = max(max(max(land.mul(0.97), wet.mul(0.9)), log), broken);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(W, H).translate(X + W / 2, Y + H / 2, -0.5), material({ colorNode: mix(scene, omen, ghost), opacityNode: max(cover, ghost).mul(show) }));
    sheet.frustumCulled = sheet.visible = false;
    sheet.renderOrder = -0.6;
    this.scene.add(sheet);
    return { sheet, places: places.array as THREE.Vector4[], cracks: cracks.array as THREE.Vector4[], omen, surge, show, wreck, sweep: 9 };
  }
  /** logs: what floats in the river now. aimed: what the aimed shot would do there. */
  drawRiver(logs: readonly Spot[] | null, aimed: Lay | null, dt: number): void {
    const w = this.river;
    if (!w) return;
    w.show.value += ((logs ? 1 : 0) - w.show.value) * Math.min(1, dt * 12);
    w.sheet.visible = w.show.value > 0.01;
    w.sweep += dt;
    w.wreck.value.y = Math.min(1, w.wreck.value.y + dt * 1.1);
    const S = w.surge.value, run = w.sweep * 13 - 0.6;
    S.set(run, w.sweep < 0.7 ? 1 - (w.sweep / 0.7) ** 3 : 0);
    if (!logs) return;
    if (aimed) {
      const n = aimed.long / RIVER.logs;
      if (aimed.long) w.omen.value.set(0.75 + n * 0.8, 1.25 - n * 0.2, 1.3 - n * 1.05);
      else if (aimed.breaks) w.omen.value.set(1.6, 0.14, 0.12);
      // Orange, far enough from the gold of a long row
      else w.omen.value.set(1.6, 0.4, 0.1);
    }
    logs.forEach((there, i) => {
      const A = w.places[i + 1]!, swept = w.sweep < 1 && run < i;
      A.x += ((there || swept ? 1 : 0) - A.x) * Math.min(1, dt * (there ? 9 : 16));
      A.w *= Math.exp(-dt * 6);
      const c = w.cracks[i]!;
      c.x += ((there === 2 ? 1 : 0) - c.x) * Math.min(1, dt * 26);
      const joins = !!aimed && aimed.long > 0 && i >= aimed.from && i < aimed.from + aimed.long, hit = aimed?.place === i;
      A.y += ((joins && there ? 0.16 + aimed.long * 0.065 : 0) - A.y) * Math.min(1, dt * 14);
      A.z += ((hit ? 1 : 0) - A.z) * Math.min(1, dt * 20);
    });
  }
  /** A new log bobs up and nudges its neighbours. One it hits ducks and cracks, or breaks in two and goes under. A full dam is swept away. */
  layLog(x: number, l: Lay): void {
    const w = this.river;
    if (!w) return;
    const y = RIVER.level;
    this.splashes.push({ x, y, age: 0 });
    this.burst(x, y + 0.1, 16, 2.6, 5);
    if (!l.long) this.burst(l.place + 0.5, y, 8, 2, 3);
    if (l.breaks) w.wreck.value.set(l.place, 0);
    if (l.long || l.breaks) w.places[l.place + 1]!.x = 0;
    else w.places[l.place + 1]!.w = -0.26;
    for (let i = l.from; i < l.from + l.long; i++) if (i !== l.place) w.places[i + 1]!.w = -0.07;
    if (l.long > 1) for (let i = l.from; i < l.from + l.long; i++) this.burst(i + 0.5, y + 0.2, 3 + l.long * 2, 1.6 + l.long * 0.35, 4);
    if (!l.full) return;
    w.sweep = 0;
    for (let i = 0; i < RIVER.logs; i++) this.burst(i + 0.5, y + 0.2, 16, 5.5, i % 2 ? 5 : 3);
  }
  /** A small planet, and around it the rings a pass has to reach. Each one lights up when the aimed shot would touch it. */
  private spinPlanet(how: Flyby) {
    const SIZE = 5, R = PLANET_RADIUS, all = new THREE.Group();
    // lit: how brightly each ring glows, nearest first, and how much of the whole picture shows. danger: the aimed shot would crash
    const lights = uniform(new THREE.Vector4()), danger = uniform(0), cloud = uniform(new THREE.Vector3()), haze = uniform(new THREE.Vector3());
    const q = uv().sub(0.5).mul(SIZE), d = length(q), turn = atan(q.y, q.x).add(d.mul(1.9)).add(time.mul(0.16));
    // Dust circles in, so the pull can be seen. It is read off a circle in the noise, which has no seam
    const dust = noise(vec2(cos(turn), sin(turn)).mul(0.3).add(d.mul(0.05).add(time.mul(0.01)))).r.sub(0.45).max(0).mul(smoothstep(2.3, 1.1, d)).mul(smoothstep(0.7, 1.15, d)).mul(0.5);
    let glow: any = mix(haze, vec3(0.6, 0.85, 1), 0.5).mul(dust).add(haze.mul(exp(d.sub(R).max(0).mul(-16))).mul(0.3)).add(vec3(1.3, 0.05, 0.02).mul(exp(d.sub(R).max(0).mul(-4.5))).mul(danger));
    const edges = [R, ...how.bands.map(([gap]) => R + gap)];
    DARES.forEach((c, i) => {
      const on = [lights.x, lights.y, lights.z][i]!, inner = edges[i]!, outer = edges[i + 1]!;
      const fill = smoothstep(inner - 0.008, inner + 0.008, d).mul(smoothstep(outer + 0.008, outer - 0.008, d)), line = smoothstep(0.024, 0.006, abs(d.sub(outer)));
      // When one of them is lit or a crash looms, the others step back
      const back = max(max(max(lights.x, lights.y), lights.z), danger).clamp(0, 1).mul(on.clamp(0, 1).oneMinus()).mul(-0.7).add(1);
      glow = glow.add(vec3(...c).mul(fill.mul(on.mul(0.5).add(0.035)).add(line.mul(on.mul(0.6).add(0.32)))).mul(back));
    });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), material({ colorNode: glow.mul(lights.w) }, ADD));
    halo.position.z = -0.4;
    halo.renderOrder = -0.4;
    // The sky behind it is darker, or the rings would be lost over a bright cloud
    const shade = new THREE.Mesh(halo.geometry, material({ colorNode: vec3(0.004, 0.008, 0.018), opacityNode: smoothstep(2.1, 0.75, d).mul(0.72).mul(lights.w) }));
    shade.position.z = -0.5;
    shade.renderOrder = -0.5;
    // Bands of cloud that drift round a ball lit from one side
    const p = uv().sub(0.5).mul(2.2), nn = dot(p, p), nz = pow(max(nn.oneMinus(), 0), 0.5), N = vec3(p, nz);
    const lat = p.y.mul(0.93).sub(p.x.mul(0.36)), lon = atan(p.x.mul(0.93).add(p.y.mul(0.36)), nz.add(0.001));
    const swirl = noise(vec2(lon.mul(0.11).add(time.mul(0.012)), lat.mul(0.34))).r.sub(0.5), fine = noise(vec2(lon.mul(0.2).add(time.mul(0.012)), lat.mul(0.9).add(swirl.mul(0.2)))).g;
    const base = mix(cloud, haze, smoothstep(-0.5, 0.6, sin(lat.mul(8.5).add(swirl.mul(7))))).mul(fine.mul(0.8).add(0.55));
    const day = clamp(dot(N, normalize(this.tints.light)), 0, 1), rim = pow(nz.oneMinus(), 2.5);
    const face = base.mul(day.mul(1.05).add(0.03)).add(haze.mul(rim).mul(day.mul(0.5).add(0.08))).add(vec3(1.6, 0.08, 0.03).mul(danger).mul(rim.mul(0.9).add(0.12)));
    const body = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.2, R * 2.2), material({ colorNode: face, opacityNode: smoothstep(1.015, 0.985, pow(nn, 0.5)).mul(lights.w) }));
    body.position.z = -0.3;
    body.renderOrder = 0.4;
    all.add(shade, halo, body);
    all.traverse((o) => (o.frustumCulled = false));
    all.visible = false;
    this.scene.add(all);
    return { all, body, lights, danger, cloud, haze, flash: [0, 0, 0], jolt: { x: 0, y: 0 } };
  }
  /** dare: which ring the aimed shot would reach, nearest first. 3 is none, -1 a crash, and null means nobody is aiming. */
  drawPlanet(p: Planet | null, dare: number | null, dt: number): void {
    const w = this.world;
    if (!w) return;
    const L = w.lights.value, pop = Math.min(1, this.born / 0.3);
    if (p && this.born <= dt * 2) L.w = 0;
    L.w += ((p ? 1 : 0) - L.w) * Math.min(1, dt * (p ? 14 : 8));
    w.all.visible = L.w > 0.01;
    for (const [i, k] of (['x', 'y', 'z'] as const).entries()) {
      w.flash[i]! *= Math.exp(-dt * 3.4);
      L[k] = Math.max(w.flash[i]!, L[k] + ((dare === i ? 1 : 0) - L[k]) * Math.min(1, dt * 20));
    }
    w.danger.value += ((dare === -1 ? 0.75 + Math.sin(this.born * 11) * 0.25 : 0) - w.danger.value) * Math.min(1, dt * 16);
    if (!p) return;
    const [a, b] = WORLDS[Math.floor(p.x * 97 + p.y * 53) % WORLDS.length]!, { jolt } = w;
    w.cloud.value.set(...a);
    w.haze.value.set(...b);
    jolt.x *= Math.exp(-dt * 7);
    jolt.y *= Math.exp(-dt * 7);
    w.all.position.set(p.x + jolt.x, p.y + jolt.y, 0);
    w.body.scale.setScalar(0.7 + 0.3 * pop);
  }
  /** The ball has come close enough for this ring. */
  graze(ring: number, x: number, y: number): void {
    if (!this.world) return;
    this.world.flash[ring] = 1.7;
    this.burst(x, y, 10 + (2 - ring) * 10, 1.6 + (2 - ring) * 0.7, ring === 1 ? 4 : 0);
  }
  /** The ball hits the planet, and dust flies up. */
  crashInto(x: number, y: number, speed: number): void {
    const w = this.world;
    if (!w) return;
    const dx = w.all.position.x - x, dy = w.all.position.y - y, d = Math.hypot(dx, dy) || 1, push = Math.min(0.12, speed * 0.012);
    Object.assign(w.jolt, { x: (dx / d) * push, y: (dy / d) * push });
    w.danger.value = 1.6;
    this.burst(x, y, 20 + Math.round(speed * 2), 1.6 + speed * 0.22);
  }
  private clearSky(): void {
    const h = this.heavens!;
    h.all.visible = false;
    h.moon.value.set(8, 0, 0, 0);
    h.plan.value.set(8, 0);
    this.moonNo = -1;
    this.leap = null;
  }
  /** Where the moon hangs with this many steps to go, in court units. */
  moonSpot(left: number): { x: number; y: number } {
    return { x: SUN.x - left * MOON_STEP, y: SUN.y - left * left * MOON_SAG };
  }
  /** The moon that counts now is the one in the sky, and not still an old one on its way out. */
  moonUp(moon: Moon): boolean {
    return !this.leap && this.moonNo === moon.no;
  }
  /** The moon moves on. Covering the sun stops it there for a moment. */
  moveMoon(from: number, to: number, covered: 0 | 1 | 2): void {
    if (!this.heavens || from === to) return;
    this.leap = { from, to, time: 0.22 + (from - to) * 0.07, hold: covered === 2 ? 0.8 : covered ? 0.3 : 0, covered, age: 0 };
    if (covered) this.burst(SUN.x, SUN.y, covered === 2 ? 26 + (from - to) * 10 : 14, covered === 2 ? 3.2 : 1.8, covered === 2 ? 4 : 0);
  }
  /** steps: how far the aimed shot would move it, or 0. covered: how well it would then cover the sun. aiming: the next pull has begun, so the last eclipse makes way. */
  drawMoon(moon: Moon | null, steps: number, covered: 0 | 1 | 2, aiming: boolean, dt: number): void {
    const h = this.heavens;
    if (!h) return;
    const M = h.moon.value, P = h.plan.value, ease = Math.min(1, dt * 12), { leap } = this;
    M.w += ((moon ? 1 : 0) - M.w) * ease;
    h.all.visible = M.w > 0.01;
    if (!moon) return;
    if (leap) {
      leap.age += dt;
      const k = Math.min(1, leap.age / leap.time), done = k === 1;
      M.x = leap.from + (leap.to - leap.from) * k * k * (3 - 2 * k);
      M.y += (1 - M.y) * ease;
      if (done && leap.covered === 2) M.z += (1 - M.z) * Math.min(1, dt * 14);
      if (done && (aiming || leap.age > leap.time + leap.hold)) this.leap = null;
    } else {
      M.z *= Math.exp(-dt * 5);
      if (moon.no !== this.moonNo) {
        // The old moon fades before the new one rises
        M.y = this.moonNo < 0 ? 0 : M.y - dt * 5;
        if (M.y <= 0) [this.moonNo, M.x, M.y] = [moon.no, moon.left, 0];
      } else {
        M.x += (moon.left - M.x) * ease;
        M.y += (1 - M.y) * ease;
      }
    }
    h.dusk.visible = M.z > 0.01;
    const shown = steps > 0 && !this.leap;
    if (shown) {
      const to = moon.left - steps;
      P.x = P.y < 0.05 ? to : P.x + (to - P.x) * Math.min(1, dt * 24);
      if (covered === 2) h.hue.value.set(2.3, 1.9, 1.1);
      else if (covered) h.hue.value.set(1.9, 1.05, 0.3);
      else if (to < 0) h.hue.value.set(1.7, 0.36, 0.26);
      else h.hue.value.set(0.75, 0.95, 1.3);
    }
    P.y += ((shown ? 1 : 0) - P.y) * Math.min(1, dt * 16);
  }
  private brew() {
    const light = uniform(new THREE.Vector4()), charged = uniform(0), all = new THREE.Group(), W = 3.4, H = 2.3;
    const q = uv().sub(0.5).mul(vec2(W, H)), drift = time.mul(0.012);
    const puff = (x: number, y: number, r: number) => length(q.sub(vec2(x, y)).mul(vec2(1, 1.12))).div(r).oneMinus();
    const rough = noise(q.mul(0.17).add(vec2(drift, 0))).r.sub(0.5), fine = noise(q.mul(0.5).sub(vec2(drift.mul(1.7), 0.3))).r.sub(0.5);
    const body = max(max(max(puff(-0.62, -0.1, 0.52), puff(0.05, 0.16, 0.72)), max(puff(0.66, -0.06, 0.55), puff(0.28, -0.2, 0.5))), puff(-0.28, -0.2, 0.52)).add(rough.mul(0.8)).add(fine.mul(0.34));
    const cover = smoothstep(0.02, 0.3, body), top = smoothstep(-0.45, 0.75, q.y.add(rough.mul(1.1)).add(fine.mul(0.8)));
    // It flickers inside on its own, and glows when the aimed string would touch it
    const flick = pow(noise(vec2(time.mul(0.31), 0.37)).g, 7).mul(9).add(pow(noise(vec2(time.mul(0.23), 0.81)).b, 7).mul(9));
    const inside = exp(length(q.sub(vec2(fine.mul(1.4), -0.12))).mul(-1.9)).mul(flick.mul(charged.mul(0.45).add(0.35)).add(charged.mul(0.1)).add(light.x.mul(0.4)).add(light.z.mul(3)));
    const tone = mix(vec3(0.012, 0.018, 0.04), vec3(0.3, 0.37, 0.52), top).add(vec3(0.45, 0.95, 2.4).mul(inside));
    const cloud = new THREE.Mesh(new THREE.PlaneGeometry(W, H), material({ colorNode: tone, opacityNode: cover.mul(0.96).mul(light.w) }));
    const steel = solid(lit(vec3(0.4, 0.42, 0.46), vec3(0.05, 0.055, 0.07), this.tints.ballEdge, this.tints.light, 0.9, 50)), mast = new THREE.Group();
    const tip = solid(vec3(0.5, 0.34, 0.12).add(vec3(2.6, 1.4, 0.2).mul(light.y.mul(0.8).add(light.z).add(charged.mul(sin(time.mul(7)).mul(0.25).add(0.55))).add(0.12))));
    const put = (g: THREE.BufferGeometry, m: THREE.Material, y: number) => {
      const p = new THREE.Mesh(g, m);
      p.position.y = y;
      mast.add(p);
    };
    put(new THREE.CylinderGeometry(0.03, 0.075, 5, 12), steel, -2.55);
    for (const [i, y] of [-0.34, -0.5, -0.66].entries()) put(new THREE.CylinderGeometry(0.1 + i * 0.018, 0.1 + i * 0.018, 0.045, 20), steel, y);
    put(new THREE.SphereGeometry(0.115, 20, 14), tip, 0);
    // The circles show how close a string has to come
    const reach = (glow: any, hue: any) => new THREE.Mesh(new THREE.TorusGeometry(TOUCH, 0.014, 6, 72), material({ colorNode: hue, opacityNode: glow.mul(0.75).add(0.2).mul(light.w) }, ADD));
    const rings = [reach(light.x, vec3(0.5, 1, 2.4)), reach(light.y, vec3(2.2, 1.25, 0.25))];
    // The bolt is one ribbon, bright in the middle
    const N = 150, g = new THREE.BufferGeometry(), index: number[] = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('across', new THREE.BufferAttribute(new Float32Array(N * 2).map((_, i) => (i % 2) * 2 - 1), 1));
    for (let i = 0; i + 1 < N; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(index);
    const volts = uniform(0), across = abs(attribute('across', 'float'));
    const ribbon = new THREE.Mesh(g, material({ colorNode: mix(vec3(0.25, 0.6, 2.2), vec3(2.6, 3, 3.6), smoothstep(0.28, 0.06, across)), opacityNode: exp(across.mul(-5)).add(smoothstep(0.2, 0.08, across)).mul(across.oneMinus()).mul(volts), side: THREE.DoubleSide }, ADD));
    all.add(mast, cloud, ...rings);
    for (const m of [cloud, ribbon, ...rings, ...(mast.children as THREE.Mesh[])]) m.frustumCulled = false;
    cloud.renderOrder = -0.4;
    ribbon.renderOrder = 3;
    ribbon.visible = false;
    this.scene.add(all, ribbon);
    return { all, cloud, mast, rings, ribbon, light, charged, volts, points: N };
  }
  /** Lays the bolt along a way through the sky, with a fresh shake each time. */
  private lay(way: readonly number[], shake: number, wide: number): void {
    const { ribbon, points } = this.storm!, place = ribbon.geometry.getAttribute('position'), far = [0];
    for (let i = 2; i < way.length; i += 2) far.push(far[far.length - 1]! + Math.hypot(way[i]! - way[i - 2]!, way[i + 1]! - way[i - 1]!));
    const long = far[far.length - 1]!, at: number[] = [];
    let bend = 0;
    for (let i = 0, k = 0; i < points; i++) {
      const d = (i / (points - 1)) * long;
      while (k + 2 < far.length && far[k + 1]! < d) k++;
      const u = (d - far[k]!) / (far[k + 1]! - far[k]! || 1), x = way[k * 2]!, y = way[k * 2 + 1]!, dx = way[k * 2 + 2]! - x, dy = way[k * 2 + 3]! - y, m = Math.hypot(dx, dy) || 1;
      bend = bend * 0.55 + (Math.random() - 0.5) * shake;
      const off = i && i < points - 1 ? bend : 0;
      at.push(x + dx * u - (dy / m) * off, y + dy * u + (dx / m) * off);
    }
    for (let i = 0; i < points; i++) {
      const a = Math.max(0, i - 1) * 2, c = i * 2, b = Math.min(points - 1, i + 1) * 2;
      // Where the bolt turns back on itself, the way in decides, or the corner would stick out like a spike
      const back = i > 0 && (at[c]! - at[a]!) * (at[b]! - at[c]!) + (at[c + 1]! - at[a + 1]!) * (at[b + 1]! - at[c + 1]!) < 0, to = back ? c : b;
      const dx = at[to]! - at[a]!, dy = at[to + 1]! - at[a + 1]!, m = Math.hypot(dx, dy) || 1;
      for (let e = 0; e < 2; e++) place.setXYZ(i * 2 + e, at[i * 2]! - (dy / m) * wide * (e * 2 - 1), at[i * 2 + 1]! + (dx / m) * wide * (e * 2 - 1), 0.05);
    }
    place.needsUpdate = true;
  }
  /** Lightning strikes along this way, and the strings it ran through burn. */
  strike(way: readonly number[], burnt: readonly HarpString[], calm: boolean): void {
    this.bolt = { way, age: 0, roll: 0 };
    const x = way[way.length - 2]!, y = way[way.length - 1]!;
    if (!calm) Object.assign(this.flash, { x, y, age: 0 });
    this.burst(x, y, 60, 6, 5);
    this.burst(way[0]!, way[1]!, 40, 4, 5);
    for (const h of burnt) for (let i = 0; i < h.points.length; i += 6) this.burst(h.points[i]!, h.points[i + 1]!, 3, 2.2, i % 4 ? 0 : 5);
  }
  /** side: what the aimed string would touch, 1 for the cloud and 2 for the mast. way: the lightning it would set off. near: some arc would set one off. */
  drawStorm(storm: Storm | null, side: number, way: readonly number[] | null, near: boolean, dt: number): void {
    const s = this.storm;
    if (!s) return;
    const b = this.bolt;
    if (b && (b.age += dt) > 0.62) this.bolt = null;
    // The old storm stays until its lightning is over
    if (storm !== this.stormAt && !this.bolt) [this.stormAt, this.stormAge] = [storm, 0];
    s.all.visible = !!storm && !!this.stormAt;
    s.ribbon.visible = s.all.visible && (!!this.bolt || !!way);
    if (!storm || !this.stormAt) return;
    this.stormAge += dt;
    const { cloud, mast } = this.stormAt, L = s.light.value, ease = Math.min(1, dt * 12), come = 1 - (1 - Math.min(1, this.stormAge / 0.5)) ** 3;
    L.x += ((side & 1) - L.x) * ease;
    L.y += ((side >> 1) - L.y) * ease;
    L.z = this.bolt ? Math.max(0, 1 - this.bolt.age / 0.5) : 0;
    L.w = come;
    s.charged.value += ((near ? 1 : 0) - s.charged.value) * Math.min(1, dt * 6);
    // Small sparks jump off both ends while a bolt is within reach
    if (near && Math.random() < dt * 5) {
      const at = Math.random() < 0.5 ? { x: cloud.x + random(-0.6, 0.6), y: cloud.y - 0.35 } : mast;
      this.burst(at.x, at.y, 3, 1.3, 5);
    }
    s.cloud.position.set(cloud.x + (1 - come) * 0.8, cloud.y, -0.04);
    s.mast.position.set(mast.x, mast.y - (1 - come) * 2.5, -0.06);
    s.rings[0]!.position.set(cloud.x, cloud.y, 0);
    s.rings[1]!.position.set(mast.x, mast.y, 0);
    const show = this.bolt ? { way: this.bolt.way, roll: this.bolt.age } : way && { way, roll: this.stormAge };
    if (!show) return;
    // A new shape about twenty times a second, as real lightning flickers
    const roll = Math.floor(show.roll * 20);
    if (this.bolt) {
      if (roll !== this.bolt.roll || !this.bolt.age) this.lay(show.way, 0.3, 0.62);
      this.bolt.roll = roll;
      s.volts.value = Math.max(0, 1 - this.bolt.age / 0.62) * (roll % 3 === 1 ? 0.55 : 1.3);
    } else {
      // Only a thread while aiming, so the dots and the strings stay easy to read
      this.lay(show.way, 0.07, 0.16);
      s.volts.value = 0.13 + 0.05 * Math.random();
    }
  }
  private digPit(): THREE.Mesh {
    const HALF = 1.9, q = uv().sub(0.5).mul(HALF * 2), far = length(q), L = this.pitLight as any, lit = clamp(L, 0, 1);
    // A disc of light seen almost from the side, leaning a little. Its near half crosses in front of the dark
    const lean = vec2(q.x.mul(0.96).add(q.y.mul(0.28)), q.y.mul(0.96).sub(q.x.mul(0.28))), flat = vec2(lean.x, lean.y.mul(3.4)), out = length(flat);
    const streaks = noise(vec2(atan(flat.y, flat.x).mul(0.15915).sub(time.mul(0.09)), out.mul(0.32).sub(time.mul(0.02)))).r.mul(1.9);
    const disc = smoothstep(0.56, 0.72, out).mul(smoothstep(1.75, 0.8, out)).mul(streaks), near = smoothstep(0.06, -0.06, lean.y);
    const dark = smoothstep(HOLE_REACH - 0.1, HOLE_REACH - 0.15, far), halo = exp(abs(far.sub(HOLE_REACH - 0.06)).mul(-15)).mul(1.1).add(exp(abs(far.sub(HOLE_REACH)).mul(-4.5)).mul(0.3));
    const light = disc.mul(max(near, dark.oneMinus())).add(halo.mul(max(near.mul(disc), 0).oneMinus())).mul(L.mul(0.3).add(1)).mul(dark.mul(near.mul(disc).oneMinus()).mul(0.6).oneMinus());
    const hue = mix(mix(vec3(0.5, 0.2, 1.3), vec3(1, 0.8, 1.35), clamp(light.mul(0.7), 0, 1)), vec3(1.25, 0.66, 0.13), lit), cover = clamp(max(max(dark, smoothstep(1.5, 0.4, far).mul(0.6)), light), 0, 1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), material({ colorNode: hue.mul(light).div(max(cover, 0.05)), opacityNode: cover.mul(smoothstep(HALF, HALF * 0.75, far)) }));
    m.frustumCulled = false;
    m.renderOrder = -0.5;
    this.scene.add(m);
    return m;
  }
  /** lit: the shot being aimed would sink the ring. The old hole stays until it has swallowed its ring. */
  drawPit(hole: Hole | null, lit: boolean, dt: number): void {
    if (!this.pit) return;
    if (hole !== this.pitAt && !this.rolling) [this.pitAt, this.pitAge] = [hole, 0];
    this.pit.visible = !!this.pitAt && !!hole;
    this.pitAge += dt;
    this.pitLight.value += ((lit ? 1 : 0) - this.pitLight.value) * Math.min(1, dt * (this.pitLight.value > 1 ? 4 : 12));
    if (!this.pitAt || !hole) return;
    const open = 1 - (1 - Math.min(1, this.pitAge / 0.45)) ** 3;
    this.pit.position.set(this.pitAt.x, this.pitAt.y, -0.05);
    this.pit.scale.setScalar(Math.max(0.001, open * (1 + 0.03 * Math.sin(this.starAge * 2.1) + this.pitLight.value * 0.07)));
  }

  /** The ring a tap would switch to. The ball passes straight through it, so it has to look like it. */
  drawGhost(b: Board | null, dt: number, snap: boolean): void {
    const appears = !this.ghost.ring.visible;
    this.ghost.ring.visible = !!b;
    if (b) this.place(this.ghost, b, dt, snap || appears, 1);
    else for (const w of Object.values(this.ghost.walls)) w.visible = false;
  }

  hitPanel(): void {
    this.panelFlash.value = 1;
  }
  drawPanel(p: Panel | null, dt: number): void {
    this.panelFlash.value *= Math.exp(-dt * 5);
    this.panel.visible = !!p;
    if (!p) return;
    const [along, up, face] = this.basis;
    along.set(p.ny, -p.nx, 0);
    face.set(p.nx * 0.9, p.ny * 0.9, 0.44).normalize();
    up.crossVectors(face, along);
    this.panel.quaternion.setFromRotationMatrix(this.turned.makeBasis(along, up, face));
    this.panel.position.set(p.x, p.y, 0);
    this.panel.scale.setScalar(Math.max(0.01, 1 - (1 - Math.min(1, this.born / 0.3)) ** 3));
  }

  /** Hangs over the pig, follows it through the air, and comes down when it hits the rim. */
  drawHammer(x: number, y: number, up: boolean, dt: number): void {
    const s = this.swing;
    s.age += dt;
    s.up += ((up ? 1 : 0) - s.up) * Math.min(1, dt * 12);
    const striking = s.age < 0.34;
    this.hammer.visible = striking || s.up > 0.03;
    if (!this.hammer.visible) return;
    if (striking) {
      const k = Math.min(1, s.age / 0.09);
      this.hammer.position.set(s.x + 0.62, s.y + 0.18, 0.7);
      this.hammer.rotation.set(0, 0, -0.55 + k * k * 1.75);
      this.hammer.scale.setScalar(1.15 * Math.min(1, (0.34 - s.age) / 0.12));
      return;
    }
    const bob = Math.sin(this.starAge * 5) * 0.05;
    this.hammer.position.set(x + this.ballSize * 0.7 + 0.24, y + this.ballSize * 0.6 + 0.05 + bob, 0.7);
    this.hammer.rotation.set(0, 0, -0.6 + bob * 1.6);
    this.hammer.scale.setScalar(s.up);
  }
  /** Marks the two places where the rim can be hit. */
  drawTargets(b: Board): void {
    const reach = (RING_RADIUS + 0.07) * RINGS[b.ring].size, beat = 1 + Math.sin(this.starAge * 7) * 0.16;
    for (const side of [-1, 1]) for (const size of [1.25, 0.6]) this.sprite(b.tx + b.ny * side * reach, b.ty - b.nx * side * reach, size * beat, 1, 4);
  }

  drawBall(x: number, y: number, vx: number, dt: number, flying: boolean, streak: number, radius: number, swollen: number): void {
    this.born += dt;
    if (this.sizeTo > 0 || this.born < dt * 2) this.sizeTo = radius;
    this.spines.scale.setScalar(0.8 + swollen * 0.28);
    this.ballSize = this.exact || this.ballSize > this.sizeTo ? this.sizeTo : this.ballSize + (this.sizeTo - this.ballSize) * Math.min(1, dt * 9);
    this.gulp *= Math.exp(-dt * 6);
    if (flying) {
      if (!this.faces.shark.visible && !this.faces.lion.visible) this.spin += vx * dt * 0.9;
      // Fill the gaps when the ball covers a lot of ground between two frames
      const last = this.trail[this.trail.length - 1], gaps = last ? Math.min(4, Math.floor(Math.hypot(x - last.x, y - last.y) / 0.3)) : 0;
      for (let i = 1; last && i <= gaps; i++) this.trail.push({ x: last.x + ((x - last.x) * i) / (gaps + 1), y: last.y + ((y - last.y) * i) / (gaps + 1) });
      this.trail.push({ x, y });
      while (this.trail.length > (this.hot ? 34 : 18)) this.trail.shift();
      // Above the screen, a light on the top edge shows where the ball will come back
      const edge = MIDDLE.y + viewSize.value.y / 2;
      const above = y - this.ballSize - edge;
      if (above > 0) this.sprite(x, edge - 0.28, 0.75 / (1 + above * 0.35), 1, 1);
    } else this.trail.shift();
    const pop = Math.min(1, this.born / 0.16), size = this.ballSize * (flying ? 1 : pop * (1 + 0.25 * Math.sin(pop * Math.PI)));
    this.orb.position.set(x, y, -this.depth);
    const squash = this.gulp * 0.22 * Math.sin(this.gulp * 14);
    this.orb.scale.set(Math.max(0.001, size * (1 + squash)), Math.max(0.001, size * (1 - squash)), Math.max(0.001, size));
    // A stone is flat, and spins about its own middle like one thrown over water
    if (this.flat) {
      this.orb.scale.multiply(FLAT);
      this.orb.rotation.set(0.34, this.spin * 2.4, 0.1, 'ZXY');
    } else if (this.faces.satellite.visible) {
      const [a, c] = this.trail.slice(-2);
      if (!flying) this.heading += (2.5 - this.heading) * Math.min(1, dt * 10);
      else if (a && c && a.x !== c.x) this.heading = Math.atan2(c.y - a.y, c.x - a.x);
      this.orb.rotation.set(this.spin * 0.7, 0, this.heading, 'ZYX');
    } else if (this.faces.shark.visible || this.faces.lion.visible) {
      // Both look where they are going. The shark opens its mouth for the fish
      const [a, c] = this.trail.slice(-2), shark = this.faces.shark.visible, t = time.value, to = flying && a && c && a.x > c.x ? Math.atan2(a.y - c.y, a.x - c.x) : flying ? this.spin : 0;
      this.spin += (to - this.spin) * Math.min(1, dt * (flying ? 16 : 10));
      const near = shark && flying && x < 10.6 && x > 7.8 ? 1 : 0;
      this.gape += (near - this.gape) * Math.min(1, dt * (near ? 9 : 24));
      this.jaw.rotation.z = 0.06 + this.gape * 0.62;
      this.rudder.rotation.y = Math.sin(t * (flying ? 26 : 5)) * (flying ? 0.5 : 0.32);
      if (shark) this.orb.rotation.set(Math.sin(t * 2.1) * 0.05, 0.42 + Math.sin(t * (flying ? 26 : 5) + 1.4) * 0.06, this.spin + (flying ? 0 : Math.sin(t * 1.6) * 0.05), 'ZYX');
      else this.orb.rotation.set(0.08, flying ? -0.62 : -0.42 + Math.sin(t * 0.9) * 0.1, flying ? this.spin * 0.8 : Math.sin(t * 1.3) * 0.05, 'ZXY');
    } else if (this.upright) this.orb.rotation.set(0.12, -0.5, this.spin, 'ZXY');
    else this.orb.rotation.set(0.45, 0.5, this.spin, 'ZXY');
    const heat = 1 + Math.min(streak, 6) * 0.35, wide = this.ballSize / 0.3;
    const n = this.trail.length;
    this.trail.forEach((p, i) => {
      const near = Math.max(0, 18 - (n - i) * (this.hot ? 0.53 : 1));
      this.sprite(p.x, p.y, (0.2 + near * 0.024) * wide, (near / 70) * heat * (this.hot ? 1.8 : 1), this.tail);
    });
  }

  /** Darker and with more stripes as they get heavier, so the weight can be read at a glance. */
  private packBall(b: Ball, index: number, count: number): PackBall {
    const light = new THREE.Color(b.look.a), dark = new THREE.Color(b.look.b), c = index === 0 ? light : index === count - 1 ? dark : new THREE.Color(COPPER);
    const stripes = index + 1, base = vec3(c.r, c.g, c.b), mark = index ? vec3(light.r, light.g, light.b) : vec3(dark.r, dark.g, dark.b);
    const y = normalize(positionLocal).y.mul(2.6), off = stripes % 2 ? 0 : 0.5;
    const line = smoothstep(0.25, 0.19, abs(fract(y.add(off).add(0.5)).sub(0.5))).mul(step(abs(y), stripes / 2));
    const paint = mix(base, mark, line);
    const orb = new THREE.Mesh(this.orb.geometry, solid(lit(paint.mul(1.25), paint.mul(0.16).add(this.tints.ballDark), this.tints.ballEdge, this.tints.light, 0.7, 60).add(paint.mul(b.look.glow))));
    orb.frustumCulled = false;
    orb.renderOrder = 1;
    this.scene.add(orb);
    return { orb, trail: [], spin: 0.4 };
  }
  /** Draws a whole volley. size is a share of the real size: balls that wait are drawn small. */
  drawVolley(balls: readonly { x: number; y: number; vx: number; size: number; flying: boolean; prize?: boolean }[], dt: number, streak: number, radius: number): void {
    this.born += dt;
    this.orb.visible = false;
    const pop = Math.min(1, this.born / 0.16), heat = 1 + Math.min(streak, 6) * 0.35, edge = MIDDLE.y + viewSize.value.y / 2;
    this.pack.forEach((p, i) => {
      const b = balls[i]!;
      p.orb.visible = true;
      if (b.flying) {
        p.spin += b.vx * dt * 0.9;
        const last = p.trail[p.trail.length - 1], gaps = last ? Math.min(4, Math.floor(Math.hypot(b.x - last.x, b.y - last.y) / 0.3)) : 0;
        for (let k = 1; last && k <= gaps; k++) p.trail.push({ x: last.x + ((b.x - last.x) * k) / (gaps + 1), y: last.y + ((b.y - last.y) * k) / (gaps + 1) });
        p.trail.push({ x: b.x, y: b.y });
        while (p.trail.length > 18) p.trail.shift();
        const above = b.y - radius - edge;
        if (above > 0) this.sprite(b.x, edge - 0.28, 0.75 / (1 + above * 0.35), 1, 1);
      } else p.trail.shift();
      p.orb.position.set(b.x, b.y, 0);
      p.orb.scale.setScalar(Math.max(0.001, radius * b.size * (b.flying ? 1 : pop * (1 + 0.25 * Math.sin(pop * Math.PI)))));
      p.orb.rotation.set(0.45, 0.5, p.spin, 'ZXY');
      const n = p.trail.length;
      p.trail.forEach((t, k) => {
        const near = Math.max(0, 18 - (n - k));
        this.sprite(t.x, t.y, (0.2 + near * 0.024) * (b.prize ? 1.35 : 1), (near / 70) * heat * (b.prize ? 1.8 : 1), b.prize ? 4 : 2);
      });
    });
  }

  drawKnot(at: { x: number; y: number } | null, reach: number, dt: number): void {
    this.starAge += dt;
    this.starFade.value += ((at ? 1 : 0) - this.starFade.value) * Math.min(1, dt * 14);
    this.star.visible = this.starFade.value > 0.01;
    if (at) this.star.position.set(at.x, at.y, 0.03);
    // The circle sits at 0.55 of the half-width, and marks the distance that counts
    const arrive = 1 + 1.6 * Math.exp(-this.starAge * 9);
    this.star.scale.setScalar(((reach * 2) / 0.55) * arrive);
  }

  /**
   * The wind over this sky, from -3 to 3: lights stream across the court, and the ball sheds seeds that fly with them.
   * Direction, speed and length all say the same thing, so a glance is enough.
   */
  drawWind(wind: number, dt: number, from: { x: number; y: number } | null): void {
    if (!this.windy) return;
    this.gust += (wind - this.gust) * Math.min(1, dt * 3);
    const g = this.gust, wide = viewSize.value.x / 2 + 1, left = MIDDLE.x - wide, right = MIDDLE.x + wide, force = Math.abs(g);
    this.motes.forEach((m, i) => {
      m.phase += dt * 1.7;
      m.x += g * 3.1 * m.depth * dt;
      m.y += Math.sin(m.phase) * 0.16 * dt;
      if (m.x < left) m.x += wide * 2;
      else if (m.x > right) m.x -= wide * 2;
      // In still air they shrink to nothing. A negative length points the other way
      this.wispAt.setXYZW(i, m.x, m.y, (Math.sign(g) || 1) * (0.15 + force * 0.95) * m.depth, Math.min(1, force * 1.2) * (0.2 + force * 0.07) * m.depth);
    });
    this.wispAt.needsUpdate = true;
    if (from && Math.random() < dt * (3 + Math.abs(g) * 8) && this.seeds.length < 60) {
      const a = random(0, 6.283);
      this.seeds.push({ x: from.x + Math.cos(a) * 0.3, y: from.y + Math.sin(a) * 0.3, vx: Math.cos(a) * 0.3, vy: Math.sin(a) * 0.3 + 0.15, life: 1 });
    }
    for (let i = this.seeds.length; i--; ) {
      const s = this.seeds[i]!;
      s.vx += (g * 1.9 - s.vx) * Math.min(1, dt * 2.4);
      s.vy += (Math.sin(s.life * 12) * 0.25 - 0.05 - s.vy) * Math.min(1, dt * 2);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt * 0.5;
      if (s.life <= 0) this.seeds.splice(i, 1);
      else {
        const fade = Math.min(1, s.life * 2);
        this.sprite(s.x, s.y, 0.17, fade, 1);
        for (let k = 1; k < 4; k++) this.sprite(s.x - s.vx * 0.022 * k, s.y - 0.045 * k, 0.05, fade * 0.7, 2);
      }
    }
    // The trail blows away too
    for (const t of this.trail) t.x += g * 0.9 * dt;
  }

  /** The bowl is one sphere. Water, fish and marks are painted on the side that faces the player. */
  private blowGlass(b: Ball): THREE.Mesh {
    const q = positionLocal.xy, W = this.water as any, F = this.fish as any, pale = vec3(0.45, 0.85, 1), gold = vec3(...GOLD);
    const slope = q.x.mul(W.z), surface = W.x.add(slope).add(sin(q.x.mul(8).add(time.mul(5))).mul(0.022));
    const wet = smoothstep(0.03, -0.03, q.y.sub(surface)), ahead = smoothstep(0.03, -0.03, q.y.sub(W.y.add(slope))).mul(wet.oneMinus());
    const deep = mix(vec3(0.0, 0.1, 0.24), vec3(0.03, 0.42, 0.62), q.y.mul(0.5).add(0.6)), soon = mix(mix(pale.mul(0.55), gold.mul(1.1), clamp(W.w, 0, 1)), vec3(1, 0.16, 0.1), clamp(W.w.negate(), 0, 1));
    // The fish: an oval, a tail that wags, and an eye
    const d = vec2(q.x.sub(F.x).mul(F.z), q.y.sub(F.y)), back = clamp(d.x.add(0.24).negate().div(0.34), 0, 1);
    const body = smoothstep(1.05, 0.9, length(d.div(vec2(0.35, 0.22)))), tail = smoothstep(0.03, 0, abs(d.y.sub(sin(time.mul(F.w)).mul(back).mul(0.14))).sub(back.mul(0.2).add(0.03))).mul(step(d.x, -0.22)).mul(step(-0.6, d.x));
    const eye = smoothstep(0.065, 0.045, length(d.sub(vec2(0.18, 0.05)))), scales = mix(vec3(1, 0.4, 0.08), vec3(1, 0.1, 0.005), smoothstep(-0.16, 0.12, d.y)), fish = max(body, tail);
    const N = normalize(normalView), edge = pow(clamp(N.z, 0, 1).oneMinus(), 2), line = smoothstep(0.06, 0, abs(q.y.sub(surface))), lip = smoothstep(0.05, 0.015, abs(q.y.sub(0.84)));
    const glint = pow(clamp(dot(N, normalize(vec3(-0.5, 0.55, 0.75))), 0, 1), 60);
    // A mark on the glass for every drop. The last is gold
    let marks: any = 0, top: any = 0;
    const left = q.x.add(q.y.mul(q.y).oneMinus().max(0).sqrt());
    for (let i = 1; i <= b.brim!; i++) {
      const mark = smoothstep(0.035, 0.015, abs(q.y.sub(waterLine(i, b.brim!)))).mul(smoothstep(0.34, 0.3, left));
      if (i === b.brim) top = mark;
      else marks = mark.add(marks);
    }
    let colour = mix(pale.mul(0.12), deep, wet);
    colour = mix(colour, soon, ahead.mul(sin(time.mul(7)).mul(0.12).add(0.75)));
    colour = colour.add(pale.mul(line).mul(0.55));
    colour = mix(colour, mix(scales, vec3(0.01, 0.005, 0.01), eye), fish);
    colour = mix(colour, vec3(0.75, 0.95, 1), marks.mul(0.7)).add(gold.mul(top)).add(vec3(0.6, 0.85, 0.95).mul(edge.mul(0.9).add(lip.mul(0.6)))).add(vec3(1, 1, 1).mul(glint).mul(0.9));
    const cover = max(max(max(mix(0.16, 0.9, wet), ahead.mul(0.8)), max(fish, line)), max(max(edge, lip), max(marks, max(top, glint))));
    const m = new THREE.Mesh(this.orb.geometry, material({ colorNode: colour, opacityNode: cover.mul(smoothstep(0.88, 0.86, q.y)) }, { side: THREE.FrontSide }));
    m.frustumCulled = false;
    m.renderOrder = 2;
    this.scene.add(m);
    return m;
  }
  /** aimed is how many drops the shot being aimed would add, or null when nothing is aimed. */
  drawBowl(x: number, y: number, vx: number, level: number, brim: number, aimed: number | null, dt: number): void {
    const { bowl, tide } = this, W = this.water.value, F = this.fish.value;
    if (!bowl) return;
    bowl.visible = true;
    bowl.position.set(x, y, 0);
    bowl.scale.copy(this.orb.scale);
    bowl.rotation.z = Math.max(-0.35, Math.min(0.35, -vx * 0.03));
    // The water settles like a spring, and is thrown about when the bowl speeds up or stops
    const to = waterLine(level, brim);
    tide.speed += ((to - tide.height) * 90 - tide.speed * 9) * dt;
    tide.height += tide.speed * dt;
    tide.swing += (vx - tide.lastVx) * 0.22 + (-tide.slope * 120 - tide.swing * 4) * dt;
    tide.slope = Math.max(-0.6, Math.min(0.6, tide.slope + tide.swing * dt));
    tide.lastVx = vx;
    tide.age += dt;
    tide.leap += dt;
    const total = level + (aimed ?? 0);
    W.set(tide.height, waterLine(Math.min(brim + 0.55, total), brim), tide.slope - Math.tan(bowl.rotation.z), aimed === null ? 0 : total === brim ? 1 : total > brim ? -1 : 0);
    // The fish keeps to the water it has. A full bowl makes it jump
    const middle = Math.min(0.1, (tide.height - 0.95) / 2 + 0.06), wide = Math.max(0.05, Math.sqrt(Math.max(0, 1 - middle * middle)) - 0.55), jump = tide.leap < 0.55 ? Math.sin((tide.leap / 0.55) * Math.PI) * 0.75 : 0;
    const at = tide.age * (Math.abs(vx) > 1 ? 2.6 : 0.9);
    F.set(Math.sin(at) * wide, middle + Math.sin(at * 1.7) * 0.05 + jump, Math.cos(at) >= 0 ? 1 : -1, Math.abs(vx) > 1 ? 24 : 9);
  }
  /** Drops land in the bowl, fill it to the brim, or go over the side. */
  splash(x: number, y: number, drops: number, how: 'more' | 'full' | 'spilt'): void {
    this.tide.speed += drops * 0.8;
    this.tide.swing += random(-3, 3);
    if (how === 'full') this.tide.leap = 0;
    this.burst(x, y + 0.2, how === 'more' ? drops * 8 : 60, how === 'more' ? 2.4 : 5, 3);
    if (how === 'full') this.burst(x, y, 90, 6.5, 4);
  }
  pour(x: number, y: number, level: number): void {
    for (let i = 0; i < level * 9; i++) this.burst(x + random(-0.35, 0.35), y - random(0, 0.5), 1, 1.2, 3);
    this.tide.swing += 4;
  }

  private hardAir(): THREE.Mesh {
    const p = positionLocal.xy.div(vec2(0.95, 0.5)), far = length(p), L = this.paneLight as any;
    // Brightest where the ball struck, with a ring that runs outwards
    const ring = smoothstep(0.12, 0, abs(far.sub(L.oneMinus().mul(1.1)))), edge = smoothstep(0.86, 0.95, max(abs(p.x), abs(p.y)));
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1, 0.05), material({
      colorNode: mix(this.ballA, vec3(1, 1, 1), 0.35).mul(L.mul(1.5).add(0.3)),
      opacityNode: clamp(smoothstep(1, 0.1, far).mul(0.55).add(ring.mul(0.9)).add(edge.mul(0.5)), 0, 1).mul(L),
    }));
    m.frustumCulled = false;
    m.renderOrder = 3;
    this.scene.add(m);
    return m;
  }
  /** The ball hits a wall of air that leans at 45 degrees, up and to the left of it. */
  slam(x: number, y: number, radius: number): void {
    if (!this.pane) return;
    const lean = Math.SQRT1_2, [along, up, face] = this.basis;
    along.set(lean, lean, 0);
    face.set(lean * 0.86, -lean * 0.86, 0.5).normalize();
    up.crossVectors(face, along);
    this.pane.quaternion.setFromRotationMatrix(this.turned.makeBasis(along, up, face));
    this.pane.position.set(x - lean * (radius + 0.06), y + lean * (radius + 0.06), 0);
    this.paneLight.value = 1;
    this.burst(x - lean * radius, y + lean * radius, 26, 4.4);
  }

  /** An aurora: rays of light over a bright, slowly waving hem. The hems are where one band ends and the next begins. */
  private hang(floor: number): THREE.Mesh {
    const x = positionLocal.x, y = positionLocal.y, G = this.bandGlow as any, B = this.bandFlash as any, E = this.bandEdge as any, hues = [vec3(0.1, 1, 0.42), vec3(0.3, 0.45, 1), vec3(1, 0.26, 0.7)];
    let light: any = vec3(0, 0, 0);
    hues.forEach((hue, i) => {
      const low = [float(floor), E.x, E.y][i]!, high = [E.x, E.y, float(8.3)][i]!, glow = [G.x, G.y, G.z][i], flash = [B.x, B.y, B.z][i];
      const aimed = smoothstep(0.5, 0.4, abs(G.w.sub(i)));
      const hem = sin(x.mul(0.55).add(time.mul(0.35)).add(i * 2)).mul(0.025).add(sin(x.mul(1.3).sub(time.mul(0.22)).add(i)).mul(0.015)).add(low);
      const v = y.sub(hem).div(high.sub(low)), drift = noise(vec2(x.mul(0.05).add(time.mul(0.006)), i * 0.31 + 0.1)).r.sub(0.5);
      // Rays lean and sway, and some reach higher than others
      const lean = x.add(clamp(v, 0, 1).mul(sin(x.mul(0.45).add(time.mul(0.18)).add(i * 1.7))).mul(0.55));
      const rays = noise(vec2(lean.mul(0.11).add(drift.mul(0.35)), time.mul(0.01).add(i * 0.27).add(v.mul(0.03)))).r.mul(noise(vec2(lean.mul(0.33).add(drift), v.mul(0.05).add(i * 0.43).sub(time.mul(0.012)))).g).mul(3.6);
      const body = smoothstep(-0.02, 0.06, v).mul(pow(clamp(v.div(clamp(rays.mul(0.6).add(0.45), 0.5, 1)).oneMinus(), 0, 1), 1.1)).mul(clamp(rays, 0.15, 1.6));
      const edge = smoothstep(0.09, 0, abs(v)), strength = pow(glow, 1.2).mul(aimed.mul(0.45).add(1)).add(flash.mul(1.3));
      light = light.add(mix(hue, vec3(0.45, 0.2, 1), clamp(v, 0, 1).mul(0.5)).mul(body.mul(strength).mul(0.62).add(edge.mul(strength.mul(0.3).add(0.05).add(aimed.mul(0.16))))));
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 5).translate(8, 6.4, -0.6), material({ colorNode: light }, ADD));
    m.frustumCulled = false;
    m.renderOrder = -1;
    this.scene.add(m);
    return m;
  }
  /** aimed is the band the shot being aimed would peak in, or -1. */
  drawBands(glow: readonly number[] | null, edges: readonly number[], most: number, aimed: number, dt: number): void {
    if (!this.curtains) return;
    this.curtains.visible = !!glow;
    if (!glow) return;
    const G = this.bandGlow.value, B = this.bandFlash.value, k = Math.min(1, dt * 5);
    G.set(G.x + (glow[0]! / most - G.x) * k, G.y + (glow[1]! / most - G.y) * k, G.z + (glow[2]! / most - G.z) * k, aimed);
    B.multiplyScalar(Math.exp(-dt * 3.2));
    const E = this.bandEdge.value, slide = E.x ? k : 1;
    E.set(E.x + (edges[0]! - E.x) * slide, E.y + (edges[1]! - E.y) * slide);
  }
  /** The band just used flares up, then goes dark. */
  flare(band: number, share: number): void {
    this.bandFlash.value.setComponent(band, 0.25 + share);
  }

  /** Three shapes of rock, dented all over, each as wide as the circle a ball bounces off. */
  private carve(): THREE.Mesh[] {
    const { tints } = this, stone = vec3(0.17, 0.145, 0.165), pit = smoothstep(0.76, 0.99, positionLocal.length()).mul(0.75).add(0.25), speck = noise(positionLocal.xy.mul(0.35).add(positionLocal.z.mul(0.23))).r;
    const paint = stone.mul(speck.mul(1.5).add(0.45)).mul(pit), skin = solid(lit(paint.mul(1.7), paint.mul(0.2), vec3(0.3, 0.5, 0.56), tints.light, 0.05, 8));
    const shapes = [3, 11, 29].map((s) => {
      const g = new THREE.SphereGeometry(1, 52, 36), p = g.getAttribute('position'), v = new THREE.Vector3();
      const dents = Array.from({ length: 15 }, (_, i) => new THREE.Vector3(Math.sin(s * (i + 1) * 1.7), Math.cos(s * (i + 2) * 2.3), Math.sin(s + i * 4.1)).normalize());
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        let r = 0.97 + 0.07 * Math.sin(v.x * 3.1 + s) * Math.cos(v.y * 2.7 - s) + 0.025 * Math.sin(v.z * 7.3 + v.x * 5 + s) + 0.014 * Math.sin(v.x * 17 + s) * Math.sin(v.y * 15 - v.z * 13);
        dents.forEach((d, k) => {
          const near = v.distanceTo(d) / (0.2 + (k % 4) * 0.1);
          if (near < 1) r -= (0.07 + (k % 4) * 0.025) * (1 - near ** 4);
          else if (near < 1.35) r += 0.04 * (1 - (near - 1) / 0.35);
        });
        v.multiplyScalar(r);
        p.setXYZ(i, v.x, v.y, v.z);
      }
      g.computeVertexNormals();
      return g;
    });
    return Array.from({ length: MOST_ROCKS }, (_, i) => {
      const m = new THREE.Mesh(shapes[i % 3]!, skin);
      m.frustumCulled = m.visible = false;
      m.renderOrder = 1;
      this.scene.add(m);
      return m;
    });
  }
  /** Rocks tumble slowly, arrive one after another, and jolt when struck. */
  drawRocks(rocks: readonly Rock[], dt: number): void {
    this.stones.forEach((m, i) => {
      const k = rocks[i], jolt = this.jolts[i]!, since = this.born - i * 0.025;
      m.visible = !!k && !this.crumbled && since > 0;
      if (!k || !m.visible) return;
      const pop = Math.min(1, since / 0.22), size = k.r * pop * (1 + 0.18 * Math.sin(pop * Math.PI));
      jolt.x *= Math.exp(-dt * 7);
      jolt.y *= Math.exp(-dt * 7);
      m.position.set(k.x + jolt.x, k.y + jolt.y, 0);
      m.scale.setScalar(Math.max(0.001, size));
      m.rotation.x += dt * (0.12 + (i % 4) * 0.05);
      m.rotation.y += dt * (i % 2 ? 0.2 : -0.16);
      m.rotation.z = i * 1.3;
    });
  }
  hitRock(index: number, x: number, y: number, speed: number): void {
    const m = this.stones[index], jolt = this.jolts[index];
    if (!m || !jolt) return;
    const dx = m.position.x - x, dy = m.position.y - y, d = Math.hypot(dx, dy) || 1, push = Math.min(0.14, speed * 0.014);
    jolt.x += (dx / d) * push;
    jolt.y += (dy / d) * push;
    this.burst(x, y, 12 + Math.round(speed * 1.6), 1.2 + speed * 0.22);
  }
  /** The way is found, so the whole field falls to dust. */
  crumble(rocks: readonly Rock[]): void {
    if (this.crumbled) return;
    this.crumbled = true;
    for (const k of rocks) for (let i = 0; i < 12; i++) this.burst(k.x + random(-0.7, 0.7) * k.r, k.y + random(-0.7, 0.7) * k.r, 1, 1.5);
  }

  /** This ball's own shot clock: a circle of dots that empties as time runs out. */
  drawShotClock(x: number, y: number, left: number): void {
    const n = 28, on = Math.ceil(left * n), urgent = left < 0.3;
    for (let i = 0; i < on; i++) {
      const a = Math.PI / 2 + (i / n) * Math.PI * 2;
      this.sprite(x + Math.cos(a) * 0.72, y + Math.sin(a) * 0.72, urgent ? 0.3 : 0.2, 1, urgent ? 2 : 1);
    }
  }
  /** A faint dotted line across the court: the floor, or a height to beat. */
  drawLine(y: number, strength: number): void {
    for (let x = 0.4; x < 16; x += 0.4) this.sprite(x, y, 0.13, strength, 1);
  }

  /** The walls a straight ball bounces off, as rows of small lights. */
  drawEdges(e: { left: number; right: number; top: number; bottom: number }, strength: number): void {
    for (let x = e.left; x <= e.right + 0.01; x += 0.5) for (const y of [e.top, e.bottom]) this.sprite(x, y, 0.13, strength, 3);
    for (let y = e.bottom + 0.5; y < e.top; y += 0.5) for (const x of [e.left, e.right]) this.sprite(x, y, 0.13, strength, 3);
  }

  drawGuide(points: readonly number[], strength = 1): void {
    const n = points.length / 2;
    for (let i = 0; i < n; i++) {
      const f = ((i + 1) * 11) / Math.max(11, n);
      this.sprite(points[i * 2]!, points[i * 2 + 1]!, (0.34 - f * 0.012) * (0.7 + strength * 0.3), (1 - f * 0.05) * strength, 1);
    }
  }

  finish(dt: number): void {
    this.paneLight.value *= Math.exp(-dt * 6.5);
    const f = this.flash;
    f.age += dt;
    this.splashes = this.splashes.filter((s) => (s.age += dt) < 0.7);
    for (const s of this.splashes) for (const late of [0, 0.14]) if (s.age > late) this.drawRipple(s.x, s.y, 0.15 + (s.age - late) * 2.4, 0.8 * (1 - s.age / 0.7), 1);
    if (f.age < 0.3) this.sprite(f.x, f.y, 1.4 + f.age * 11, (1 - f.age / 0.3) ** 2, 2);
    for (let i = this.sparks.length; i--; ) {
      const p = this.sparks[i]!;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= 5 * dt;
      p.vx *= 1 - 1.4 * dt;
      p.life -= 1.3 * dt;
      if (p.life <= 0) this.sparks.splice(i, 1);
      else this.sprite(p.x, p.y, p.size * 1.5, Math.min(1, p.life * 1.4), p.kind);
    }
    this.sprites.instanceCount = Math.max(1, this.used);
    if (!this.used) this.spriteAt.setXYZW(0, 0, -99, 0, 0);
    this.spriteAt.needsUpdate = this.spriteKind.needsUpdate = true;
    this.used = 0;
  }
}
