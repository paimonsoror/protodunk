import { Aim, tuning, type Pull } from '../input/aim.ts';
import type { Audio } from '../audio/audio.ts';
import type { Stage } from '../render/stage.ts';
import { THEMES } from '../render/themes.ts';
import { BALLS } from '../sim/balls.ts';
import { countAt, type Slip } from '../sim/atom.ts';
import { later } from '../sim/gong.ts';
import { bounceOffPanel } from '../sim/panel.ts';
import { BRAVE_BONUS, AIM_SCALE, EDGES, GRAVITY, HIGH_ARC, HIGH_BONUS, HZ, KNOT_REACH, STEP, FLOOR } from '../sim/constants.ts';
import { marks, type Mark } from '../sim/marks.ts';
import { cover } from '../sim/eclipse.ts';
import type { Lay } from '../sim/dam.ts';
import { FEW_WAYS, leaps, waysOn, type Column, type Leap as Jump } from '../sim/hoops.ts';
import { AIR, heightOf } from '../sim/midair.ts';
import { dash, type Dash } from '../sim/shoal.ts';
import { LAWN, leap, type Leap, type Pup } from '../sim/puppy.ts';
import { gapAt } from '../sim/planet.ts';
import { burst, SPARK, type Shell } from '../sim/shells.ts';
import type { Star } from '../sim/stars.ts';
import { sides, strikePay, wire } from '../sim/storm.ts';
import { beamOut, bounceOffFloor, fly, glance } from '../sim/flight.ts';
import { choose, options, slamMoment, throwPlan, type Plan } from '../sim/player.ts';
import { canShare, encode, Replay, toChallenge, type Challenge } from '../sim/replay.ts';
import { Rng } from '../sim/rng.ts';
import { ALL_IN, BRIGHTEST, RIPPLE, Round, type Meeting, type Mode, type SimEvent } from '../sim/round.ts';
import { leanOf, SEESAW, slam, type Slam } from '../sim/seesaw.ts';
import { photo, PLACES, RACERS } from '../sim/race.ts';
import { NO_WAY, waysTo } from '../sim/reach.ts';
import { isPast, type Roll } from '../sim/table.ts';
import type { Ui } from '../ui/ui.ts';
import { log } from './log.ts';
import { bestKey, save, type Saved } from './store.ts';

type Screen = 'title' | 'play' | 'paused' | 'results';
const HINTS = {
  pull: 'Pull back anywhere, then let go',
  bowl: 'Each string adds a drop. Fill the bowl exactly',
  pour: 'Every arc would spill. Tap to pour it out',
  bands: 'Peak in a bright band of sky. Using it turns it dark',
  rocks: 'One arc gets through the rocks. Find it',
  wind: 'The wind will push it. Aim off to allow for it',
  volley: 'Pull once for each ball. Each one is heavier',
  spread: 'Matching arcs collide. Mix high and low',
  kept: 'One in is enough to keep your ball',
  two: 'From now on, two must go in',
  all: 'From now on, all three must go in',
  cross: 'Your shot left a string. Cross it with the next one',
  knot: 'Thread the bright knot for extra points',
  tap: 'Tap once while the ball is in the air',
  slam: 'Thrown too far? Tap just before the ring to slam it down',
  arc: 'Lob it high or fire it flat for extra points',
  bank: 'Bank off the glowing panel to double your shot',
  spin: 'This ring spins. Time your throw',
  blast: 'Red strings can burn if you clip the rim',
  call: 'Tap in flight if you think it will swish',
  buzzer: 'Wait for more points, but beat the shot clock',
  climb: 'Peak above the dotted line to build your score',
  bounce: 'Aim down to bounce it in off the floor',
  straight: 'It flies straight. More bounces pay more',
  size: 'Big pays more. Match its size to the ring',
  pair: 'Tap to switch rings. The marked one pays more',
  hammer: 'Tap to raise the hammer, then hit the rim to get paid',
  rim: 'Hit the gold rim. A swish pays nothing',
  wire: 'Link the cloud to the mast with your strings',
  ice: 'Cross a string to freeze it, and again to smash it',
  moon: 'Strings move the moon. Land it on the sun',
  spark: 'Fly through a firework to light all near it',
  star: 'Fly through a star. More strings in it pay more',
  dam: 'Join logs for a bonus. Hit one and it cracks',
  puppy: 'A longer leap pays more, but stay within its reach',
  shoal: 'Fish flee up and down. Herd them together, then charge',
  hoops: 'Leap through a burning hoop. The smallest pays most',
  embers: 'A hoop that burns low leads past the ring',
  claps: 'Your old shots fly again. Meet their hands in the air',
  seesaw: 'Slam one end to launch the other',
  lob: 'Throw higher to land further right',
  race: 'Fly under a rival to beat it to the ring',
  rock: 'The gong rocks. Time your throw and bang it on the way in',
  atom: 'Slip between the electrons. Each one doubles the shot',
  outline: 'Outlines show where they will be when the ball arrives',
  planet: 'Skim past the planet. Closer pays more, but do not hit it',
  higher: 'The cloud needs a string too. Throw higher',
  lower: 'The mast needs a string too. Throw lower',
  skip: 'Skip off your strings. Each skip doubles the shot',
  pot: 'Each shot knocks the ring. Roll it down the hole',
} as const;
/** A bolt only counts as within reach if the arc for it has at least this much room in the ring. */
const EASY_ROOM = 0.2;
/** These depend on what is on the court, so they come and go. After a few showings they stop. */
const PASSING: readonly string[] = ['atom', 'outline', 'rock', 'knot', 'arc', 'bank', 'spin', 'blast', 'buzzer', 'climb', 'bounce', 'straight', 'size', 'pair', 'hammer', 'rim', 'spread', 'kept', 'two', 'all', 'wind', 'rocks', 'bowl', 'pour', 'bands', 'slam', 'skip', 'star', 'moon', 'planet', 'dam', 'ice', 'wire', 'higher', 'lower', 'pot', 'spark', 'puppy', 'shoal', 'hoops', 'embers', 'claps', 'seesaw', 'lob', 'race'];
const SHOWINGS = 3;
const WINDS = ['Calm', 'Breeze', 'Wind', 'Gale'] as const;
const strings = (n: number) => `${n} ${n === 1 ? 'string' : 'strings'}`;
const newSeed = () => (Math.random() * 0xffffffff) >>> 0;

export interface Versus {
  run: Challenge;
  /** Null for a friend's run, or the name of the ball the player used before. */
  ball: string | null;
}

/** Runs the rounds and passes what happens to the picture, the sound and the screens. */
export class Game {
  private mode: Screen = 'title';
  private round: Round;
  private rival: Replay | null = null;
  /** The run being raced: a friend's, or the player's own last run with another ball. */
  private versus: Versus | null = null;
  private lastRun: Challenge | null = null;
  challenge: Challenge | null = null;
  private readonly aim: Aim;
  private readonly demo = new Rng(newSeed());
  private demoWait = 0;
  private behind = 0;
  private last = 0;
  private slowFor = 0;
  /** Counts screens started. While `waiting`, the phone is still turning and nothing moves. */
  private turns = 0;
  private waiting = false;
  private mayTap = false;
  private lastSecond = 99;
  private hinting: keyof typeof HINTS | null = null;
  private readonly shown: Record<string, number> = {};
  private snapRing = true;
  private shownPay = 0;
  /** Fishbowl: no way into this ring would leave the water in the bowl. */
  private tooFull = false;
  /** Slam: the best step to tap on for the ball in the air, if it can be saved. */
  private slamAt: number | null = null;
  /** Aurora: the bands some arc into this ring can peak in. */
  private inReach = new Set<number>();
  /** Puppy, Shark and Seesaw: how many ways lead to each place that pays, in this sky. And the last place on the seesaw. */
  private leads: readonly number[] = [];
  private slammed: Slam | null = null;
  private readonly guide: number[] = [];
  /** The skips the aimed throw would make, and the pull they were worked out for. */
  private skipsAhead: Mark[] = [];
  private skipsAt = '';
  /** What the aimed shot would do to the ice. */
  private cold: { smash: number; freeze: number; past: number } | null = null;
  /** What the puppy would do about the aimed shot, and a basket whose words wait until it has the ball. */
  private hop: Leap | null = null;
  /** What the fish would do about the aimed shot, and which burning hoop it leads through. */
  private dive: Dash | null = null;
  private jump: ReturnType<Round['leapThrough']> | null = null;
  /** How many ways lead through each burning hoop into the ring, lowest hoop first, and what that was worked out for. */
  private ways: { on: readonly number[]; column: Column | null; tick: number; all: readonly Jump[] } = { on: [], column: null, tick: 0, all: [] };
  /** High five: where the earlier shots can be met in this sky, the ones the aimed or flying shot meets, and how far they have flown since the throw. */
  private spots: { board: number; strings: readonly unknown[]; at: readonly Meeting[] } = { board: -1, strings: [], at: [] };
  private met: readonly Meeting[] | null = null;
  private flown = -1;
  /** Racer: how the aimed or flying shot would do, and whether time has slowed down for it. */
  private lane: ReturnType<Round['racing']> = null;
  /** Where the aimed shot would bang the gong. */
  private strikes: ReturnType<Round['bangs']> = null;
  /** How the aimed shot would get past the electrons, and how many there were a moment ago. */
  private slip: Slip | null = null;
  private electrons = 0;
  private photographed = false;
  /** The puppy as the player last saw it sit. While a ball falls the grass still shows what it paid before. */
  private sits: Pup | null = null;
  /** What the aimed shot would do on the seesaw. */
  private blow: Slam | null = null;
  private owed: Extract<SimEvent, { type: 'score' }> | null = null;
  /** What the aimed shot would do in the river. */
  private lay: Lay | null = null;
  /** What the last log did, and for how many more seconds the river says so. */
  private landed: { lay: Lay; left: number } | null = null;
  /** Which ring around the planet the aimed shot would reach. See readPass. */
  private dare: number | null = null;
  /** How many steps the aimed shot would move the moon. */
  private leap = 0;
  /** The star the aimed shot would fly through. */
  private starAimed: Star | null = null;
  /** A bigger star it would only brush past. */
  private starNear: Star | null = null;
  /** Arcs still to be tried for a bolt, one a frame so no frame has to wait, and whether one was found. */
  private scout: Plan[] = [];
  private boltNear = false;
  /** The biggest star and the most ice that a fair arc could take from here. Known once the scout is done. */
  private starReach: Star | null = null;
  private iceReach = 0;
  /** What the aimed shot would do to the fireworks, and the most a fair arc could set off with the first one it would light. */
  private bang: ReturnType<Round['sparks']> | null = null;
  private bangReach: { count: number; at: Shell } | null = null;
  private charge: { key: string; side: number; way: number[] | null; times: number } | null = null;
  private wired: { key: string; sides: readonly number[]; newest: number } = { key: '', sides: [], newest: -1 };
  private readonly stage: Stage;
  private readonly ui: Ui;
  private readonly audio: Audio;
  private readonly saved: Saved;

  constructor(stage: Stage, ui: Ui, audio: Audio, saved: Saved, surface: HTMLElement) {
    this.stage = stage;
    this.ui = ui;
    this.audio = audio;
    this.saved = saved;
    if (!BALLS.some((b) => b.id === saved.ball)) saved.ball = 'reed';
    this.round = new Round(newSeed(), saved.ball, { endless: true });
    this.aim = new Aim(surface, () => this.round.maxSpeed, {
      down: () => {
        audio.wake();
        if (this.round.tap()) this.finishHint(this.round.called ? 'call' : 'tap');
        this.mayTap = this.round.phase !== 'fly';
      },
      tap: () => {
        if (this.mode === 'play' && this.mayTap && this.round.raise()) this.finishHint(this.round.other ? 'pair' : this.round.ball.brim ? 'pour' : 'hammer');
      },
      release: (p) => this.release(p),
    });
    this.setTheme(saved.theme);
    this.toTitle();
  }

  // ---- screens
  toTitle(): void {
    this.mode = 'title';
    this.rival = null;
    this.begin(new Round(newSeed(), this.challenge?.ballId ?? this.saved.ball, { endless: true }));
    this.aim.enabled = false;
    this.ui.title(this.round.ball, this.saved, this.challenge);
  }
  /** The round holds still until the screen has settled, so a turning phone never costs a throw. */
  play(settled?: Promise<void>): void {
    this.start(this.challenge ? { run: this.challenge, ball: null } : null, undefined, settled);
  }
  /** The same rings again with another ball, racing the run just finished. */
  rematch(ballId: string, settled?: Promise<void>): void {
    const run = this.lastRun;
    if (!run || this.mode !== 'results') return;
    this.challenge = null;
    this.saved.ball = ballId;
    save(this.saved);
    this.start({ run, ball: BALLS.find((b) => b.id === run.ballId)!.name }, ballId, settled);
  }
  private start(versus: Versus | null, ballId?: string, settled?: Promise<void>): void {
    const c = versus?.run;
    this.versus = versus;
    this.mode = 'play';
    this.begin(new Round(c?.seed ?? newSeed(), ballId ?? c?.ballId ?? this.saved.ball, { mode: c?.mode ?? this.saved.mode }));
    this.rival = c ? new Replay(c) : null;
    this.lastSecond = 99;
    this.ui.playing(this.round, this.rival?.round.score ?? null, this.versus?.ball ?? 'Friend');
    this.hint('pull');
    this.settle(settled, () => log('round', { mode: this.round.mode, ball: this.round.ballId, seed: this.round.seed, challenge: !!c && !versus.ball, rematch: versus?.ball ?? null, screen: `${innerWidth}x${innerHeight}` }));
  }
  /** Holds the round still until the screen is ready. */
  private settle(settled: Promise<void> | undefined, then?: () => void): void {
    const turn = ++this.turns;
    this.waiting = !!settled;
    this.aim.enabled = !settled;
    if (!settled) return then?.();
    void settled.finally(() => {
      if (turn !== this.turns) return;
      this.waiting = false;
      if (this.mode === 'play') this.aim.enabled = true;
      then?.();
    });
  }
  pause(): void {
    if (this.mode !== 'play') return;
    this.mode = 'paused';
    this.aim.cancel();
    this.aim.enabled = false;
    this.audio.sleep();
    this.ui.paused();
    log('pause');
  }
  resume(settled?: Promise<void>): void {
    if (this.mode !== 'paused') return;
    this.mode = 'play';
    this.settle(settled);
    this.behind = 0;
    this.audio.wake();
    this.ui.playing(this.round, this.rival?.round.score ?? null, this.versus?.ball ?? 'Friend');
  }
  dropChallenge(): void {
    this.challenge = null;
  }
  setBall(id: string): void {
    this.saved.ball = id;
    save(this.saved);
    if (this.mode === 'title') this.toTitle();
    log('ball', { ball: id });
  }
  setMode(mode: Mode): void {
    this.saved.mode = mode;
    save(this.saved);
    if (this.mode === 'title') this.ui.title(this.round.ball, this.saved, this.challenge);
    log('mode', { mode });
  }
  setTheme(id: string): void {
    const t = THEMES.find((x) => x.id === id) ?? THEMES[0]!;
    this.saved.theme = t.id;
    save(this.saved);
    this.stage.setTheme(t);
    this.ui.theme(t);
  }
  setSound(on: boolean): void {
    this.saved.sound = this.audio.on = on;
    save(this.saved);
    if (on) this.audio.wake();
    else this.audio.sleep();
  }
  get current(): Round {
    return this.round;
  }
  get state(): Screen {
    return this.mode;
  }

  private begin(r: Round): void {
    this.round = r;
    this.aim.cancel();
    this.stage.court.clear();
    this.stage.court.setBall(r.ball);
    this.snapRing = true;
    this.behind = this.demoWait = this.slowFor = 0;
    this.slammed = null;
    this.hinting = this.landed = null;
    this.ui.hint(null);
  }
  private end(): void {
    const r = this.round;
    this.mode = 'results';
    this.aim.cancel();
    this.aim.enabled = false;
    const key = bestKey(r.ballId, r.mode);
    const before = this.saved.best[key] ?? 0;
    const best = r.score > before;
    if (best) this.saved.best[key] = r.score;
    this.saved.rounds++;
    save(this.saved);
    this.ui.hint(null);
    this.ui.tag('', null);
    this.ui.signs(null);
    const mine = toChallenge(r);
    this.lastRun = mine;
    this.ui.results(r, before, best, this.versus, canShare(mine) ? mine : null);
    log('end', { score: r.score, ...r.stats, frames: this.stage.report(), replay: encode(mine) });
  }

  // ---- throwing
  private release(p: Pull): void {
    if (this.mode !== 'play') return;
    if (this.round.launch(p.x, p.y)) {
      this.finishHint('pull');
      if (this.round.ball.volley) {
        if (this.round.phase === 'fly') this.finishHint('volley');
        else this.hint('volley');
      }
      this.audio.throwBall(p.power);
      if (this.round.ball.tap && this.round.ball.tap !== 'slam') this.hint(this.round.ball.tap === 'call' ? 'call' : 'tap');
    }
  }
  private hint(id: keyof typeof HINTS): void {
    if (this.mode !== 'play' || this.hinting || this.saved.hints.includes(id)) return;
    this.hinting = id;
    this.ui.hint(HINTS[id]);
  }
  private passHint(): void {
    const id = this.hinting;
    if (!id || !PASSING.includes(id)) return;
    this.shown[id] = (this.shown[id] ?? 0) + 1;
    // These taps are the whole point of their balls, so the hints stay until they have been used
    if (this.shown[id]! >= SHOWINGS && id !== 'hammer' && id !== 'rim' && id !== 'pair' && id !== 'slam' && id !== 'pot') return this.finishHint(id);
    this.hinting = null;
    this.ui.hint(null);
  }
  private finishHint(id: keyof typeof HINTS): void {
    if (this.hinting !== id) return;
    this.hinting = null;
    this.ui.hint(null);
    this.saved.hints.push(id);
    save(this.saved);
  }

  // ---- every frame
  frame(now: number): void {
    const ms = now - this.last;
    this.last = now;
    const dt = Math.min(0.05, Math.max(0, ms / 1000) || 0);
    const court = this.stage.court;
    const running = this.mode !== 'paused' && !(this.mode === 'play' && this.waiting);
    // A knot stretches time for a moment. The clock stretches with it, so nobody gains or loses.
    this.slowFor = Math.max(0, this.slowFor - dt);
    if (running) this.behind += dt * (this.slowFor > 0 ? 0.3 : 1);
    while (this.behind >= STEP) {
      this.behind -= STEP;
      if (this.mode === 'title') this.playDemo();
      this.rival?.step();
      this.round.step();
      for (const e of this.round.takeEvents()) this.happened(e);
    }
    const r = this.round, k = r.phase === 'fly' || r.phase === 'after' ? this.behind / STEP : 1;
    const x = r.prev.x + (r.body.x - r.prev.x) * k, sinks = r.prev.y + (r.body.y - r.prev.y) * k;
    // On the seesaw it comes to rest on the balls that lie there
    const y = r.dropping && !r.sunken ? Math.max(sinks, court.standsOn(r.dropping.event.slam.place, r.dropping.event.before)) : sinks;
    const pull = this.aim.pull?.live ? this.aim.pull : null;
    const still = running ? dt : 0;
    const over = this.mode === 'results';
    const charge = pull && r.phase === 'aim' && r.storm ? this.readCharge(pull) : null;
    this.lookAround();
    court.drawStorm(over ? null : r.storm, charge?.side ?? 0, charge?.way ?? null, this.boltNear && r.phase === 'aim', still);
    // The bowl shows what the aimed shot would add, the sky which band it would peak in, and strings whether they would freeze or break, so nobody has to guess
    const ahead = (r.ball.brim || r.ball.bands || r.stars.length || r.moon || r.ball.frosts) && pull && r.phase === 'aim' ? r.foresee(pull.x, pull.y) : null, adds = ahead && ahead.crossed;
    this.cold = r.ball.frosts && ahead ? { smash: [...ahead.seen].filter((h) => r.ice.includes(h.id)).length, freeze: [...ahead.seen].filter((h) => !r.ice.includes(h.id)).length, past: ahead.brushed.length } : null;
    // Dim while aiming, and for High five in flight as well, or its glass balls would be lost over them
    court.drawStrings(over ? [] : r.strings, still, (!!pull && r.phase === 'aim') || (!!r.ball.claps && r.phase === 'fly'), (h) => r.atRisk(h), this.readSides(), r.ball.frosts ? (h) => ({ frozen: r.ice.includes(h.id), glow: ahead?.seen.has(h) ? 1 : ahead?.brushed.includes(h) ? 0.35 : 0 }) : null);
    court.drawRing(r.board, still, this.snapRing);
    // The ring's own way and where it would stop, so the leave can be planned. It is drawn wherever the shot is aimed, in or out
    const knock = pull && r.phase === 'aim' ? r.knock(pull.x, pull.y) : null;
    court.drawPit(over ? null : r.hole, !!knock?.potted, still);
    if (knock) court.drawRoll(knock);
    court.drawGhost(over ? null : knock && !knock.potted ? { ...r.board, tx: knock.x, ty: knock.y, spin: 0 } : r.other, still, this.snapRing);
    this.strikes = pull && r.phase === 'aim' && r.gong ? r.bangs(pull.x, pull.y) : null;
    if (r.ball.gong) court.drawGong(over ? null : r.gong, this.behind / STEP - 1, this.strikes && !this.strikes.rim ? this.strikes.steps : null, this.stage.calm, still);
    this.slip = pull && r.phase === 'aim' && r.atom ? r.slips(pull.x, pull.y) : null;
    if (r.ball.orbits) this.drawAtom(over, still);
    court.drawPanel(over || r.gong ? null : r.board.panel, still);
    court.drawKnot(!over && r.knot && (r.volley.length ? !r.volley.every((f) => f.threaded || f.state === 'in' || f.state === 'out') : !r.threaded) && r.phase !== 'after' ? r.knot : null, r.ball.radius + KNOT_REACH, still);
    this.blow = pull && r.phase === 'aim' ? r.tips(pull.x, pull.y) : null;
    court.drawSeesaw(over || !r.ball.launches ? null : { balls: this.lying, aimed: this.blow }, r.phase === 'fly' && r.body.vy < 0 ? Math.max(0, Math.min(1, r.board.ty - 0.4 - y)) : 0, this.stage.calm, still);
    const flying = (r.phase === 'fly' || r.phase === 'after') && !r.gone;
    if (r.ball.volley && !over) this.drawVolley(pull, still, k);
    else court.drawBall(x, y, r.phase === 'aim' ? 0 : r.body.vx, still, flying, r.streak, r.ball.radius, r.swollen);
    court.drawStars(over ? [] : r.stars, ahead?.star ?? null, ahead?.near ?? null, r.taken, r.strings.length >= r.ball.maxStrings ? r.strings[0]! : null, still);
    this.bang = r.ball.shells && pull && r.phase === 'aim' ? r.sparks(pull.x, pull.y) : null;
    court.drawFireworks(over || !r.ball.shells ? null : r.shells, this.bang, r.phase === 'fly' ? r.lit : [], this.stage.calm, still);
    this.starAimed = ahead?.star ?? null;
    this.starNear = ahead?.near ?? null;
    this.leap = r.moon ? (adds ?? 0) : 0;
    court.drawMoon(over ? null : r.moon, this.leap, r.moon ? cover(r.moon, this.leap) : 0, !!pull && r.phase === 'aim', still);
    this.dare = pull && r.phase === 'aim' && r.board.planet ? this.readPass(pull) : null;
    this.lay = pull && r.phase === 'aim' ? r.splash(pull.x, pull.y) : null;
    if (this.landed && (this.lay || (this.landed.left -= still) <= 0)) this.landed = null;
    // The river stays as it was until the log lands
    court.drawRiver(over || !r.ball.logs ? null : r.falling && !r.sunken ? r.falling.before : r.logs, this.lay, still);
    this.hop = pull && r.phase === 'aim' ? r.fetch(pull.x, pull.y) : null;
    const { leaping } = r;
    court.drawMeadow(over || !r.pup ? null : { pup: r.pup, pays: r.ball.leaps!, aimed: this.hop, fall: leaping && { leap: leaping.leap, x: leaping.x, done: Math.min(1, r.fallen + (r.fallen < 1 ? this.behind / STEP / leaping.steps : 0)) }, ball: { x, y }, flying: r.phase === 'fly' }, this.stage.calm, still);
    this.dive = pull && r.phase === 'aim' ? r.dashAt(pull.x, pull.y) : null;
    court.drawShoal(over || !r.fish.length ? null : r.fish, this.dive, this.stage.calm, still, this.leads.map((n) => n < NO_WAY));
    this.jump = pull && r.phase === 'aim' && r.column ? r.leapThrough(pull.x, pull.y) : null;
    court.drawHoops(over ? null : r.column, this.jump, this.waysOn().map((n) => Math.max(0, Math.min(1, (n - 1) / 6))), this.stage.calm, still);
    if (r.ball.claps) this.meetAgain(pull, over, still);
    if (r.ball.races) this.drawRace(pull, over, still);
    court.drawPlanet(over ? null : (r.board.planet ?? null), this.dare, still);
    const band = r.ball.bands && ahead ? r.band(ahead.top) : -1;
    court.drawBands(r.ball.bands && !over ? r.glow : null, r.bandEdges, BRIGHTEST, band, still);
    this.ui.bands(r.ball.bands && this.mode === 'play' ? r.glow : null, this.inReach, band, (i) => this.stage.toScreen(12.1, [5, 6.2, 7.35][i]!));
    if (r.ball.brim && !over) court.drawBowl(x, y, r.phase === 'fly' ? r.body.vx : 0, r.level, r.ball.brim, adds, still);
    court.drawHammer(x, y, r.hammer && !r.gone && !over, still);
    if (r.hammer && !over && !r.gone && r.phase !== 'after') court.drawTargets(r.board);
    // A lit fuse
    if (r.ball.blast && !over && !r.gone && Math.random() < still * (flying ? 70 : 18)) court.burst(x, y + r.ball.radius * 0.8, 1, 1.3);
    if (r.ball.shells && !over && !r.gone && Math.random() < still * (flying ? 90 : 30)) court.fizz(x, y, r.ball.radius);
    if (pull && r.phase === 'aim' && r.ball.skims) this.drawSkips(pull);
    else this.skipsAt = '';
    if (pull && r.phase === 'aim') this.drawGuide(pull.x / AIM_SCALE, pull.y / AIM_SCALE);
    // In wind the arc you aimed stays faintly in the sky, so you can see how far the ball drifts from it
    else if (r.ball.windy && r.phase === 'fly' && r.sent) this.drawGuide(r.sent.vx, r.sent.vy, r.ball, 0.6);
    court.drawRocks(over ? [] : r.rocks, still);
    court.drawWind(over ? 0 : r.wind, still, !over && !r.gone && r.phase !== 'after' ? { x, y } : null);
    if (!over) this.drawExtras(x, y, adds, band, !!ahead && ahead.top >= HIGH_ARC, knock);
    court.setEmpty(over, r.gone || r.sunken || !!r.ball.volley || !!r.ball.brim);
    court.finish(still);
    this.snapRing = false;
    this.ui.pull(this.mode === 'play' ? this.aim.pull : null);
    if (this.mode === 'play') this.clock();
    this.stage.quiet = r.phase !== 'fly';
    this.stage.render(now, still, ms, this.mode === 'title');
  }

  /** The balls on the seesaw as the player sees them: until the next one is down, nothing moves. */
  private get lying(): readonly number[] {
    const r = this.round;
    return r.dropping && !r.sunken ? r.dropping.event.before : r.piles;
  }
  /** The earlier shots fly again, and hands mark where the ball meets them. What the shot in the air meets was known when it left. */
  private meetAgain(pull: Pull | null, over: boolean, still: number): void {
    const { round: r, spots } = this;
    if (r.phase === 'aim') {
      this.flown = -1;
      this.met = pull ? r.meets(pull.x, pull.y) : null;
      if (spots.board !== r.boardIndex || spots.strings !== r.strings) this.spots = { board: r.boardIndex, strings: r.strings, at: r.meetingSpots() };
    } else this.flyOn(still);
    this.stage.court.drawHands(over ? null : { strings: r.strings, echoes: r.echoes, spots: this.spots.at, met: this.met, step: this.flown }, this.stage.calm, still);
  }

  /** The electrons, and a small bell for each one that joins. */
  private drawAtom(over: boolean, still: number): void {
    const r = this.round, { orbits } = r.ball, count = countAt(orbits!, r.age);
    this.stage.court.drawAtom(over ? null : r.board, r.atom, r.age + this.behind / STEP - 1, this.slip, r.ball, this.stage.calm, still);
    if (count === this.electrons) return;
    if (this.mode === 'play' && r.phase !== 'after' && r.age > 12) {
      if (count > this.electrons) this.audio.electron(count);
      else this.audio.scatter();
    }
    this.electrons = count;
  }

  /** Whatever left the hand with the ball flies on when the ball has landed. */
  private flyOn(still: number): void {
    const { round: r } = this;
    this.flown = r.phase === 'fly' ? r.flightTicks + this.behind / STEP : this.flown + still * HZ * (this.slowFor > 0 ? 0.3 : 1);
  }
  /** The racers, and the place the shot would take. How the one in the air will do was known when it left. */
  private drawRace(pull: Pull | null, over: boolean, still: number): void {
    const { round: r, flown: was, lane } = this, { court, calm } = this.stage;
    if (r.phase === 'aim') {
      this.flown = -1;
      this.lane = pull ? r.racing(pull.x, pull.y) : null;
    } else {
      this.flyOn(still);
      r.racers.forEach((q, i) => {
        if (was >= q.steps || this.flown < q.steps) return;
        // The player's own ball may have been here before it
        const place = i + 1 + (r.finish && r.finish.place <= i + 1 ? 1 : 0);
        court.cross(r.board.tx, r.board.ty, place, false, false, calm);
        if (this.mode === 'play') this.audio.passes(i);
      });
      // Neck and neck for the win: time slows down just before the line, whether it goes in or not
      if (lane && photo(lane) && lane.near && !calm && !this.photographed && r.phase === 'fly' && !r.rattled && this.flown > lane.steps - 15) {
        this.photographed = true;
        this.slowFor = 0.5;
      }
    }
    court.drawRace(over ? null : { board: r.board, racers: r.racers, place: this.lane?.place ?? 0, step: this.flown, size: r.ball.radius }, calm, still);
  }

  /** Puppy's spots, Shark's currents or Seesaw's places: how many ways lead to each. */
  private waysToPlaces(): readonly number[] {
    const { round: r } = this;
    if (r.ball.launches) return waysTo(r, r.piles.length, (x, y) => r.tips(x, y)?.place);
    if (r.pup) return waysTo(r, LAWN.spots, (x, y) => r.fetch(x, y)?.to);
    return r.fish.length ? waysTo(r, r.fish.length, (x, y) => r.dashAt(x, y)?.lane) : [];
  }
  /** Does a place further right than the last one pay far more, with a way to it? */
  private worthHigher(): boolean {
    const { piles, ball } = this.round, { slammed: last } = this;
    return !!last && piles.some((_, i) => i > last.place && this.leads[i]! >= NO_WAY && slam(piles, i, ball.launches!).pay >= Math.max(8, last.pay * 4));
  }
  /** The ways through the burning hoops and on into the ring, for a throw let go now. A turning ring changes them all the time. */
  private waysOn(): readonly number[] {
    const { round: r, ways } = this, c = r.column;
    if (!c) return [];
    if (ways.column === c && (!r.board.spin || r.phase !== 'aim' || Math.abs(r.tick - ways.tick) < HZ / 15)) return ways.on;
    // Which throws clear the hoops stays the same while the ring turns
    const all = ways.column === c ? ways.all : leaps(r.board, c, r.ball.radius);
    this.ways = { on: waysOn(r.board, c, r.ball.radius, all), column: c, tick: r.tick, all };
    return this.ways.on;
  }

  /** What some balls need the player to see: the floor, a height to beat, or a shot clock. */
  /** Is the bowl so full that no way into the ring would fit? */
  private everyArcSpills(): boolean {
    const r = this.round, left = (r.ball.brim ?? 0) - r.level;
    if (!r.ball.brim || !r.level || r.strings.length <= left) return false;
    const ways = options(r, 14);
    return ways.length > 0 && ways.every((p) => r.foresee(Math.round(p.vx * AIM_SCALE), Math.round(p.vy * AIM_SCALE)).crossed > left);
  }

  private drawExtras(x: number, y: number, adds: number | null, band: number, high: boolean, knock: Roll | null): void {
    const r = this.round, { court } = this.stage, live = this.mode === 'play';
    if (!r.leaping || r.fallen >= 1) this.sits = r.pup;
    const { sits } = this;
    // A ball that comes down out of reach pays nothing extra, so nothing stands there
    if (sits && live) this.ui.signs(Array.from({ length: LAWN.spots }, (_, to) => { const l = leap(sits, to, r.ball.leaps!); return l.caught ? l.pay : 0; }), this.hop?.to, 20, (i) => this.stage.toScreen(i + 0.5, 0.95), this.leads.map((n) => n < NO_WAY));
    else if (r.fish.length && live) this.ui.signs(r.fish.map((n) => (n ? r.ball.shoal![n]! : 0)), this.dive?.lane, 16, (i) => this.stage.toScreen(AIR.x + 1.95, heightOf(i)), this.leads.map((n) => n < NO_WAY));
    else if (r.column && live) {
      const { x, edges, which } = r.column, { sizes, pay } = r.ball.hoops!;
      this.ui.signs(which.map((w) => pay[w]!), this.jump ? which.indexOf(this.jump.which) : -1, 8, (i) => this.stage.toScreen(x - sizes[which[i]!]! * 0.36 - 0.5, (edges[i]! + edges[i + 1]!) / 2), this.waysOn().map((n) => n < FEW_WAYS));
    } else if (r.ball.launches && live) {
      const balls = this.lying, lean = leanOf(balls);
      this.ui.signs(balls.map((_, i) => slam(balls, i, r.ball.launches!).pay), this.blow?.place, 16, (i) => this.stage.toScreen(i + 0.5 + (i === 2 ? -0.1 : i === 3 ? 0.1 : 0), SEESAW.level + lean * (i + 0.5 - SEESAW.x) - 0.52), this.leads.map((n) => n < NO_WAY));
    } else if (r.racers.length && live && r.phase === 'aim') {
      // Under the top of the fastest lane, because the way to win leads below it
      const q = r.racers[0]!, top = q.vy / GRAVITY;
      this.ui.signs([r.ball.races![RACERS]!], this.lane?.place === 1 ? 0 : -1, 15, () => this.stage.toScreen(r.board.ox + q.vx * top, q.top - 0.42));
    } else if (r.gong && live && r.phase === 'aim') {
      // On the metal: dark on silver and gold, light on bronze. A saucer is too small for that, so there it stands behind, clear of the score
      const { gong: g } = r, home = g.rock?.home ?? g, side = home.x - home.nx * 0.62, high = home.y - home.ny * 0.62, corner = (side < 3.4 && high > 6.1) || high > 7.5;
      this.ui.signs([r.ball.gong!.pay[g.metal]!], this.strikes && !this.strikes.rim ? 0 : -1, r.ball.gong!.pay[2], () => (g.size ? this.stage.toScreen(g.x, g.y) : corner ? this.stage.toScreen(g.x - 0.2, g.y - 0.6) : this.stage.toScreen(g.x - home.nx * 0.62, g.y - home.ny * 0.62)), [], g.size > 0 && g.metal > 0);
    } else if (r.atom && live && r.phase === 'aim') {
      // In the middle, under the ring. While a shot is aimed it is what will be there when the ball arrives
      const { orbits: how } = r.ball, { tx, ty, nx, ny } = r.board;
      this.ui.signs([how!.pay[(this.slip?.count ?? countAt(how!, r.age)) - 1]!], this.slip ? 0 : -1, 16, () => this.stage.toScreen(tx - nx * 0.5, ty - ny * 0.5));
    } else this.ui.signs(null);
    if (r.ball.dribble) court.drawLine(FLOOR, 0.4);
    if (r.ball.straight) court.drawEdges(EDGES, 0.5);
    if (r.ball.climbs && r.flag && !r.summit) court.drawLine(r.flag, 0.5);
    const { buzzer } = r.ball;
    const clock = !!buzzer && live && r.phase === 'aim';
    if (clock) {
      court.drawShotClock(x, y, 1 - r.held / (buzzer * HZ));
      const second = Math.floor(r.held / HZ);
      if (second > this.shownPay) this.audio.tick(second === buzzer - 1);
      this.shownPay = second;
    }
    if (clock) this.ui.tag(`×${r.buzzerPay.toFixed(1)}`, this.stage.toScreen(x, y + 1.2), 0.8 + r.buzzerPay * 0.14);
    else if (r.ball.puffs && live && r.phase === 'aim') this.ui.tag(`×${r.puffPay.toFixed(1)}`, this.stage.toScreen(x, y + r.ball.puffs[0] + 0.6), 0.85 + r.swollen * 0.6);
    else if (r.pot && live && r.phase === 'aim') this.ui.tag(`${r.hammer ? 'Rim pays' : 'Saved'} ${r.pot.toLocaleString('en')}`, this.stage.toScreen(x, y - r.ball.radius - 0.5), r.hammer ? 1.15 : 1);
    else if (r.other && live && r.phase === 'aim') {
      const { tx, ty } = r.board.brave ? r.board : r.other;
      this.ui.tag(`×${BRAVE_BONUS[r.mode]}`, this.stage.toScreen(tx, ty + 1.25), 1.15);
    } else if (r.ball.windy && live && r.phase === 'aim') {
      const push = r.wind < 0 ? '‹'.repeat(-r.wind) : '›'.repeat(r.wind), name = WINDS[Math.abs(r.wind)]!;
      this.ui.tag(r.wind ? `${r.wind < 0 ? `${push} ` : ''}${name} ×${r.windPay}${r.wind > 0 ? ` ${push}` : ''}` : name, this.stage.toScreen(x, y - 0.95), 0.9 + Math.abs(r.wind) * 0.08);
    } else if (r.ball.brim && live && r.phase === 'aim') {
      const left = r.ball.brim - r.level, after = left - (adds ?? 0);
      this.ui.tag(after < 0 ? (this.tooFull ? 'Every shot spills, tap to pour' : 'Spills') : !after ? `Fills it ×${r.ball.brimPay}` : adds ? `+${adds}, ${after} to go` : this.tooFull ? 'Too full, tap to pour' : `${left} to fill`, this.stage.toScreen(x, y - r.ball.radius - 0.5), !after ? 1.25 : this.tooFull ? 1.2 : 1);
    } else if (band >= 0 && live) {
      this.ui.tag(!r.glow[band] ? 'Dark, pays nothing' : `×${r.glow[band]}${high ? `, high ×${HIGH_BONUS}` : ''}`, this.stage.toScreen(x, y - r.ball.radius - 0.55), 1 + r.glow[band]! * 0.07);
    } else if (r.hole && live && r.phase === 'aim') {
      const { x: hx, y: hy } = r.hole, past = !!knock && !knock.potted && isPast(knock, r.hole);
      this.ui.tag(knock?.potted ? `Down the hole ×${r.ball.potPay}` : past ? 'Past it, new ring' : `×${r.ball.potPay}`, this.stage.toScreen(hx, r.board.ty > hy ? hy - 1.15 : hy + 1.15), knock?.potted ? 1.25 : past ? 1 : 0.85);
    } else if (r.shells.length && live && r.phase === 'aim') {
      // The first firework the aimed shot lights, else what its own would join, else the most that is in reach
      const pays = r.ball.shells!, { waves, top } = this.bang ?? { waves: [], top: null }, goes = waves.flat().length;
      const joins = top && !goes ? burst(r.shells, r.shells.filter((s) => Math.hypot(s.x - top.x, s.y - top.y) < SPARK)).flat().length : 0;
      const reach = top || this.scout.length ? null : this.bangReach, group = goes ? waves.flat() : joins ? [top!] : reach ? [reach.at] : [], high = Math.max(...group.map((s) => s.y)), low = Math.min(...group.map((s) => s.y));
      const mid = group.reduce((sum, s) => sum + s.x / group.length, 0);
      // Above all it is about, or below if there is no room
      if (group.length) this.ui.tag(goes ? `Lights ${goes} ×${pays[goes]}` : joins ? `Grows to ×${pays[Math.min(5, joins + 1)]}` : `×${pays[reach!.count]} in reach`, this.stage.toScreen(mid, high > 6.3 ? low - 0.95 : high + 0.75), goes ? 0.9 + goes * 0.09 : 0.85);
      else this.ui.tag('', null);
    } else if (r.stars.length && live && r.phase === 'aim') {
      // The star an aimed shot takes, else one it only just misses, else the biggest in reach, else the biggest there is
      const reach = this.scout.length ? null : this.starReach, star = this.starAimed ?? this.starNear ?? reach ?? r.stars[0]!, pay = r.ball.stars![star.strings.length]!;
      this.ui.tag(`${this.starAimed ? 'Star ' : this.starNear ? 'Just past ' : ''}×${pay}${star === reach && !this.starAimed && !this.starNear ? ' in reach' : ''}`, this.stage.toScreen(star.x, star.y > 6.7 ? star.y - 0.8 : star.y + 0.8), this.starAimed ? 1 + pay / 40 : 0.85);
    } else if (r.ball.frosts && live && r.phase === 'aim' && (r.ice.length || this.cold?.freeze)) {
      const c = this.cold, times = c?.smash ? r.ball.frosts ** c.smash : 1;
      this.ui.tag(c?.smash ? `Smash ${c.smash} ×${times}` : c?.freeze ? `Freeze ${c.freeze}${c.past ? ', just past ice' : ''}` : c?.past ? 'Just past the ice' : this.iceReach && !this.scout.length ? `×${r.ball.frosts ** this.iceReach} in reach` : `${r.ice.length} frozen`, this.stage.toScreen(x, y - r.ball.radius - 0.55), c?.smash ? 1 + Math.min(0.4, c.smash * 0.12) : 0.9);
    } else if (r.moon && live && r.phase === 'aim' && court.moonUp(r.moon)) {
      // Under the sun when the shot would reach it, else under where it would leave the moon
      const steps = this.leap, covers = cover(r.moon, steps), to = r.moon.left - steps, at = court.moonSpot(covers ? 0 : Math.max(0, to)), { edge, leap } = r.ball.eclipse!;
      this.ui.tag(covers === 2 ? `Eclipse ×${leap[steps]}` : covers ? `Edge ×${edge}` : to < 0 ? 'Too far, new moon' : `${to} to go`, this.stage.toScreen(at.x, at.y - 0.72), covers === 2 ? 1 + leap[steps]! / 30 : covers ? 1 : 0.85);
    } else if (this.dive && live && !this.dive.hit) {
      // An empty place can still be the best one: the fish beside it join others
      const { lane } = this.dive, most = Math.max(...this.dive.fish), herds = most > Math.max(...r.fish);
      this.ui.tag(herds ? `Herds ${most} together` : lane < 0 || lane >= AIR.lanes ? 'Past the fish' : 'No fish here', this.stage.toScreen(AIR.x, lane < 0 ? AIR.low - 0.35 : lane >= AIR.lanes ? heightOf(AIR.lanes) : heightOf(lane)), 0.85, herds ? '' : 'warn');
    } else if (r.ball.claps && live && (r.phase === 'fly' ? r.clapped.length : this.met && r.echoes.length && r.phase === 'aim')) {
      // Before the throw it counts the hands this aim meets, and in the air the ones that have clapped
      const n = r.phase === 'fly' ? r.clapped.length : this.met!.length;
      // Below the ball, and below any ball of an earlier shot that waits there
      const under = r.phase === 'aim' ? r.strings.filter((h) => Math.abs(h.points[0]! - x) < 1.5 && h.points[1]! < y && h.points[1]! > y - 1.4).map((h) => h.points[1]!) : [];
      this.ui.tag(n ? `${n} ${n === 1 ? 'clap' : 'claps'} ×${r.ball.claps[n]}` : 'Meets nobody', this.stage.toScreen(x, Math.max(0.35, Math.min(y, ...under) - r.ball.radius - 0.55)), n ? 0.9 + n * 0.09 : 0.85, n ? '' : 'warn');
    } else if (r.racers.length && live && r.phase === 'aim' && this.lane) {
      const { place, times } = this.lane;
      this.ui.tag(`${PLACES[place - 1]} ×${times}`, this.stage.toScreen(x, y - 1.2), 1.3 - place * 0.08);
    } else if (this.jump?.hit && live) {
      this.ui.tag('Hits the hoop', this.stage.toScreen(this.jump.hit.x + 1.35, this.jump.hit.y), 0.85, 'warn');
    } else if (this.hop && live) {
      // What a leap pays stands in the stone below the grass
      this.ui.tag(this.hop.caught ? '' : 'Out of reach', this.stage.toScreen(Math.max(1.4, this.hop.to + 0.5), 0.95), 0.85, 'warn');
    } else if ((this.lay || this.landed) && live) {
      // Before the shot it says what would happen, and once the log is down what did
      const { from, long, full, place, breaks } = this.lay ?? this.landed!.lay, logs = r.ball.logs!, pays = logs[long]!;
      const says = full ? `Dam ×${pays}` : long > 1 ? `${long} joined ×${pays}` : this.lay ? (long ? 'New log' : `${breaks ? 'Breaks' : 'Cracks'} it, no bonus`) : long ? `Land beside it for ×${logs[2]}` : `Log ${breaks ? 'broken' : 'cracked'}, no bonus`;
      this.ui.tag(says, this.stage.toScreen(Math.min(4.2, Math.max(says.length > 12 ? 2.5 : 1.8, long ? from + long / 2 : place + 0.5)), 0.72), long > 1 ? 0.9 + long * 0.08 : 0.85, breaks ? 'bad' : long ? '' : 'warn');
    } else if (r.board.planet && live && r.phase === 'aim' && this.dare !== null) {
      const { x: px, y: py } = r.board.planet, pays = r.ball.flyby!.bands[this.dare]?.[1];
      this.ui.tag(this.dare < 0 ? 'Crash' : pays ? `Skim ×${pays}` : 'Too far to pay', this.stage.toScreen(px, py > 2.6 ? py - 1.35 : py + 1.35), pays ? 0.95 + pays / 20 : 0.85);
    } else if (r.storm && live && r.phase === 'aim' && (this.boltNear || (this.charge?.way && this.aim.pull?.live))) {
      const aimed = this.aim.pull?.live && this.charge?.way ? this.charge.times : 0;
      const { cloud } = r.storm, { tx, ty } = r.board, under = Math.abs(tx - cloud.x) < 2.2 && cloud.y - ty < 2.7;
      // Beside the cloud if the ring hangs right below it, on the side away from the score or the clock
      this.ui.tag(aimed ? `Lightning ×${aimed}` : 'Bolt in reach', under ? this.stage.toScreen(cloud.x + (cloud.x > 7.6 ? -2.7 : 2.7), cloud.y - 0.1) : this.stage.toScreen(cloud.x, cloud.y - 1.15), aimed ? 1 + Math.min(0.5, aimed / 60) : 0.8);
    } else if (r.ball.skims && live && this.skipsAt && this.skipsAhead.length) {
      const last = this.skipsAhead[this.skipsAhead.length - 1]!, { pay } = r.ball.skims;
      this.ui.tag(`×${pay[Math.min(this.skipsAhead.length, pay.length - 1)]}`, this.stage.toScreen(last.x, last.y - 0.55), 0.9 + this.skipsAhead.length * 0.15);
    } else if (r.lastOne && live) {
      // Two are in, so this one brings the prize
      const { x: bx, y: by } = r.lastOne.body;
      this.ui.tag(`+${ALL_IN}`, this.stage.toScreen(bx, Math.min(7.4, by + 0.85)), 1.3);
    } else this.ui.tag('', null);
  }

  /** Balls already set are drawn back like a sling, each on the line it will take. The ones still to come wait below. */
  private drawVolley(pull: Pull | null, still: number, k: number): void {
    const r = this.round, { ox, oy } = r.board, set = r.volley, count = r.ball.volley!.length, last = r.lastOne;
    const balls = Array.from({ length: count }, (_, i) => {
      const f = set[i];
      if (!f) {
        const next = i - set.length;
        return next ? { x: ox - 0.15 - next * 0.42, y: oy - 0.62, vx: 0, size: 0.5, flying: false } : { x: ox, y: oy, vx: 0, size: 1, flying: false };
      }
      const back = (0.75 + i * 0.5) / Math.hypot(f.startX, f.startY), rest = { x: ox - f.startX * back, y: oy - f.startY * back };
      if (f.state === 'wait') return { ...rest, vx: 0, size: 0.62, flying: false };
      // Springs from where it was held onto its real path
      const since = Math.max(0, r.sinceRelease - i * RIPPLE) / 12, held = since < 1 ? (1 - since) ** 2 : 0;
      const x = f.prev.x + (f.body.x - f.prev.x) * k, y = f.prev.y + (f.body.y - f.prev.y) * k;
      return { x: x + (rest.x - ox) * held, y: y + (rest.y - oy) * held, vx: f.body.vx, size: 1 - held * 0.38, flying: true, prize: f === last };
    });
    this.stage.court.drawVolley(balls, still, r.streak, r.ball.radius);
    if (r.phase === 'aim') for (const f of set) this.drawGuide(f.body.vx, f.body.vy, f.ball, pull ? 0.6 : 0.8);
  }

  private drawGuide(vx: number, vy: number, ball = this.round.ball, strength = 1): void {
    const r = this.round, s = { x: r.board.ox, y: r.board.oy, vx, vy };
    // The first volley shows whole arcs, so the difference in weight can be seen. So does the first throw among rocks
    const whole = !!ball.windy || (!!ball.rocky && !r.throws.length) || (!!ball.volley && r.throws.length === r.volley.length);
    // The guide knows nothing about the wind. Reading that is up to the player
    if (ball.breeze) ball = { ...ball, breeze: 0 };
    this.guide.length = 0;
    if (ball.straight) Object.assign(s, beamOut(s.vx, s.vy));
    let floor = 0, crashed = false;
    // Among burning hoops it leads up to them, and no further
    // To a gong it leads all the way, and shows which way the ball comes off it. It stops at the ring if that is in the way
    // Round an atom it leads up to the electrons, and stops where it would come in between them or hit one
    const dots = Math.round(ball.guide * tuning.guide), { strikes, slip } = this, hoops = r.column?.x ?? null, hit = this.jump?.hit;
    for (let i = 0; i < (whole || hoops !== null || strikes || slip ? 40 : dots); i++) {
      if (slip && (i + 1) * 7 >= slip.steps) break;
      if (strikes && (i + 1) * 7 >= strikes.steps) break;
      if (hoops !== null && (i >= dots ? s.x < hoops + 0.3 : !!hit && s.x < hit.x + 0.3)) break;
      for (let j = 0; j < 7; j++) {
        fly(s, ball, r.board, STEP);
        if (r.board.panel) bounceOffPanel(s, ball.radius, r.gong ? later(r.gong, i * 7 + j + 1) : r.board.panel);
        if (bounceOffFloor(s, ball, floor)) floor++;
        if (ball.straight) glance(s, ball.radius);
        // It goes no further than the planet it would hit
        if (ball.flyby && r.board.planet && gapAt(r.board.planet, s.x, s.y, ball.radius) < 0) crashed = true;
      }
      if (crashed) break;
      if ((whole && s.vy < 0 && s.y < r.board.ty) || (this.skipsAt && (i + 1) * 7 > (this.skipsAhead[0]?.after ?? 999))) break;
      this.guide.push(s.x, s.y);
    }
    if (strikes) this.guide.push(strikes.x, strikes.y, ...strikes.way);
    this.stage.court.drawGuide(this.guide, strength);
  }
  /** Is there a fair arc that would set off lightning, and what is the most that stars or ice could pay? The player is told that there is one, never which. */
  private lookAround(): void {
    const { round } = this;
    if (round.phase !== 'aim') return;
    // A few arcs a frame, so the answer is there in a fifth of a second and no frame is late
    for (const p of this.scout.splice(round.storm ? -1 : -3)) {
      const x = Math.round(p.vx * AIM_SCALE), y = Math.round(p.vy * AIM_SCALE);
      if (round.storm) {
        if (round.charge(x, y)?.route) this.foundBolt();
        continue;
      }
      if (round.shells.length) {
        const waves = round.sparks(x, y).waves, count = waves.flat().length;
        if (count > (this.bangReach?.count ?? 0)) this.bangReach = { count, at: waves[0]![0]! };
        continue;
      }
      const { star, seen } = round.foresee(x, y);
      if (star && star.strings.length > (this.starReach?.strings.length ?? 0)) this.starReach = star;
      this.iceReach = Math.max(this.iceReach, [...seen].filter((h) => round.ice.includes(h.id)).length);
    }
  }
  private foundBolt(): void {
    this.scout = [];
    this.boltNear = true;
    this.audio.crackle();
  }
  /** With several strings up and all of them on one side, the other side is what is missing. */
  private hintStorm(): void {
    const all = this.readSides() ?? [], cloud = all.some((s) => s & 1), mast = all.some((s) => s & 2);
    this.hint(all.length < 2 || cloud === mast ? 'wire' : cloud ? 'lower' : 'higher');
  }
  /** Which ring around the planet the aimed shot would reach, nearest first. 3 is none and -1 a crash. */
  private readPass(pull: Pull): number {
    const r = this.round, times = r.passing(pull.x, pull.y), { bands } = r.ball.flyby!;
    return !times ? -1 : times === 1 ? bands.length : bands.findIndex(([, pays]) => pays === times);
  }
  /** What the aimed string would do to the storm. Worked out again only when the aim moves. */
  private readCharge(pull: Pull): NonNullable<Game['charge']> {
    const r = this.round, key = `${pull.x} ${pull.y} ${r.throws.length}`;
    if (this.charge?.key === key) return this.charge;
    const c = r.charge(pull.x, pull.y), route = c?.route ?? null;
    return (this.charge = { key, side: route ? 3 : c?.side ?? 0, way: route && wire(route, r.storm!), times: route ? strikePay(r.ball.current!, route.length) : 1 });
  }
  /** Which side of the storm each string hangs on. A new string that joins it buzzes. */
  private readSides(): readonly number[] | null {
    const { storm, strings } = this.round;
    if (!storm) return null;
    const newest = strings[strings.length - 1], key = `${strings.map((h) => h.id).join()} ${storm.cloud.x} ${storm.mast.x}`;
    if (this.wired.key !== key) {
      const all = sides(strings, storm);
      if (newest && newest.id > this.wired.newest && all[all.length - 1] && this.mode === 'play') this.audio.zap(all[all.length - 1]!);
      this.wired = { key, sides: all, newest: newest?.id ?? this.wired.newest };
    }
    return this.wired.sides;
  }
  /** Marks where the stone would skip, and the start of each hop. */
  private drawSkips(pull: Pull): void {
    const r = this.round, { court } = this.stage, key = `${pull.x} ${pull.y} ${r.throws.length}`;
    if (key !== this.skipsAt) {
      this.skipsAt = key;
      this.skipsAhead = marks(r, pull.x, pull.y);
    }
    for (const s of this.skipsAhead) {
      court.drawRipple(s.x, s.y, 0.46, 1);
      court.drawGuide(s.hop, 0.6);
    }
  }
  private playDemo(): void {
    const r = this.round;
    if (r.phase === 'aim' && ++this.demoWait > 0.9 * HZ) {
      this.demoWait = 0;
      // The title screen shows off a slam by throwing some of them too far
      throwPlan(r, choose(r, 'read', this.demo), r.ball.tap === 'slam' ? 1.1 : 0.12, this.demo);
    } else if (r.phase === 'fly' && r.ball.tap === 'slam' && r.flightTicks === this.slamAt) r.tap();
  }
  private clock(): void {
    if (this.round.mode === 'balls') {
      const second = Math.floor(this.round.tick / HZ);
      if (this.rival && second !== this.lastSecond) this.ui.rival(this.rival.round.score);
      this.lastSecond = second;
      return;
    }
    const left = Math.ceil(this.round.secondsLeft);
    this.ui.clock(this.round.secondsLeft);
    if (left !== this.lastSecond) {
      this.lastSecond = left;
      if (this.rival) this.ui.rival(this.rival.round.score);
      if (left <= 5 && left > 0) this.audio.tick(left === 1);
    }
  }

  private happened(e: SimEvent): void {
    const { stage, audio, round } = this;
    const court = stage.court, live = this.mode === 'play';
    const buzz = (pattern: number | number[]) => {
      if (live) navigator.vibrate?.(pattern);
    };
    switch (e.type) {
      case 'board':
        court.newBoard();
        if (live) this.ui.ringName(round, stage.toScreen(round.board.tx, round.board.ty - 1.35));
        if (live && round.wind) audio.gust(Math.abs(round.wind));
        this.passHint();
        this.shownPay = 0;
        const rose = live && this.ui.need(round);
        if (rose) audio.rise();
        this.tooFull = this.everyArcSpills();
        this.boltNear = false;
        this.starReach = null;
        this.iceReach = 0;
        this.bangReach = null;
        // What a turning ring lets through changes all the time, so there the game promises nothing
        this.scout = live && !round.board.spin && (round.storm || round.stars.length || round.shells.length || round.ice.length) ? options(round, round.storm ? 14 : 24).filter((p) => p.room > EASY_ROOM) : [];
        if (round.ball.bands) this.inReach = new Set(options(round, 24).map((p) => round.band(p.top)));
        this.leads = live ? this.waysToPlaces() : [];
        if (round.pot) this.hint(round.hammer ? 'rim' : 'hammer');
        else if (round.other) this.hint('pair');
        else if (rose) this.hint(round.need > 2 ? 'all' : 'two');
        else if (round.ball.volley && round.throws.length) this.hint(round.mode === 'balls' && round.need < 2 && this.saved.hints.includes('spread') ? 'kept' : 'spread');
        else if (round.ball.brim && round.strings.length) this.hint(this.tooFull ? 'pour' : 'bowl');
        else if (round.ball.bands) this.hint('bands');
        else if (round.ball.tap === 'slam') this.hint('slam');
        else if (round.shells.length) this.hint('spark');
        else if (round.stars.length) this.hint('star');
        else if (round.ball.logs) this.hint('dam');
        else if (round.pup) this.hint('puppy');
        else if (round.fish.length) this.hint('shoal');
        else if (round.echoes.length) this.hint('claps');
        else if (round.ball.launches) this.hint(this.saved.hints.includes('seesaw') && this.worthHigher() ? 'lob' : 'seesaw');
        else if (round.racers.length) this.hint('race');
        else if (round.gong) this.hint('rock');
        else if (round.atom) this.hint(this.saved.hints.includes('atom') ? 'outline' : 'atom');
        else if (round.column) this.hint(this.saved.hints.includes('hoops') && !round.board.spin && this.waysOn().some((n) => n < FEW_WAYS) ? 'embers' : 'hoops');
        else if (round.board.planet) this.hint('planet');
        else if (round.moon && round.strings.length) this.hint('moon');
        else if (round.ball.frosts && round.strings.length) this.hint('ice');
        else if (round.storm) this.hintStorm();
        else if (round.ball.skims && round.strings.length) this.hint('skip');
        else if (round.hole) this.hint('pot');
        else if (round.rocks.length) this.hint('rocks');
        else if (round.wind) this.hint('wind');
        else if (round.ball.buzzer) this.hint('buzzer');
        else if (round.ball.puffs) this.hint('size');
        else if (round.ball.climbs && round.flag && !round.summit) this.hint('climb');
        else if (round.ball.dribble) this.hint('bounce');
        else if (round.ball.straight) this.hint('straight');
        else if (round.strings.some((h) => round.atRisk(h))) this.hint('blast');
        else if (round.board.panel) this.hint('bank');
        else if (round.board.spin) this.hint('spin');
        else if (round.knot) this.hint('knot');
        else if (round.strings.length) this.hint('cross');
        if (this.saved.hints.includes('cross')) this.hint('arc');
        break;
      case 'launch':
        if (round.ball.races) {
          const { x, y } = round.throws[round.throws.length - 1]!;
          this.lane = round.racing(x, y);
          this.photographed = false;
          if (live) audio.away();
        }
        this.slamAt = round.ball.tap === 'slam' ? (slamMoment(round)?.at ?? null) : null;
        court.burst(round.body.x, round.body.y, e.fast ? 26 : 6, e.fast ? 3.6 : 1.4);
        court.setHot(e.fast || !!round.ball.rush);
        if (e.fast || round.ball.rush) {
          stage.kick(-0.08, 0);
          if (live) audio.rush();
        }
        break;
      case 'band':
        court.flare(e.band, e.glow / BRIGHTEST);
        if (live) {
          audio.shimmer(e.band, e.glow);
          if (e.glow > 2) this.finishHint('bands');
          log('band', { band: e.band, glow: e.glow });
        }
        break;
      case 'pour':
        this.tooFull = false;
        court.pour(round.body.x, round.body.y, e.level);
        if (live) {
          audio.pour(e.level);
          log('pour', { level: e.level });
        }
        buzz([6, 14, 6]);
        break;
      case 'fill':
        court.splash(e.x, e.y, e.drops, e.how);
        if (e.how === 'full') court.ringOut(1.8);
        if (live) {
          if (e.how === 'full') audio.allIn();
          if (e.how === 'spilt') audio.spill();
          else audio.drops(e.drops, e.how === 'full' ? round.ball.brim! : e.level);
          if (e.how === 'full') this.finishHint('bowl');
          log('fill', { level: e.level, drops: e.drops, how: e.how });
        }
        buzz(e.how === 'full' ? [20, 20, 50] : e.how === 'spilt' ? [30, 20, 30] : 6);
        break;
      case 'rock':
        court.hitRock(e.index, e.x, e.y, e.speed);
        stage.kick(0, -Math.min(0.08, e.speed * 0.008));
        if (live) audio.rock(e.speed);
        buzz(10);
        break;
      case 'load':
        court.burst(round.board.ox, round.board.oy, 8, 1.6);
        if (live) audio.load(e.count - 1);
        buzz(6);
        break;
      case 'leave':
        court.burst(round.board.ox, round.board.oy, 12, 2.4);
        if (live) audio.leave(e.index);
        buzz(8);
        break;
      case 'bump':
        court.burst(e.x, e.y, 34, 4);
        stage.kick(0.05, -0.06);
        if (live) {
          audio.bump();
          this.ui.say('Crash', '', stage.toScreen(e.x, Math.max(1.6, e.y + 1)));
          log('bump');
        }
        buzz([12, 18, 26]);
        break;
      case 'gong': {
        const { metal, size } = e.gong;
        court.bang(e.x, e.y, metal, stage.calm);
        stage.kick(-0.04 - metal * 0.03, -0.02 - metal * 0.03);
        // Will it drop in? For gold, time holds its breath
        if (metal && !stage.calm) this.slowFor = [0, 0.16, 0.45][metal]!;
        if (live) {
          audio.gong(metal, size);
          log('gong', { metal: ['bronze', 'silver', 'gold'][metal]!, size: ['saucer', 'plate', 'door'][size]! });
          this.finishHint('rock');
        }
        buzz(metal === 2 ? [40, 30, 70] : 14 + metal * 10);
        break;
      }
      case 'hum':
        if (live) this.ui.hum(round, e.points, stage.toScreen(e.x, e.y > 3.2 ? e.y - 1.2 : e.y + 1.2));
        break;
      case 'slip':
        court.slipIn(e.x, e.y, e.count, stage.calm);
        // Past the thickest swarm. Will it drop in?
        if (e.count > 4 && !stage.calm) this.slowFor = e.count > 5 ? 0.45 : 0.25;
        if (live) {
          audio.slipped(e.count);
          log('slip', { electrons: e.count });
          if (e.count > 1) this.finishHint(this.saved.hints.includes('atom') ? 'outline' : 'atom');
        }
        buzz(6 + e.count * 4);
        break;
      case 'zap':
        court.zap(e.x, e.y, e.which);
        stage.kick(0.06, -0.08);
        if (live) {
          audio.shock();
          log('zap', { electrons: e.count });
        }
        buzz([24, 14, 24, 14, 24]);
        break;
      case 'loose':
        if (live) this.ui.loose(round, e.points, stage.toScreen(Math.max(1.5, Math.min(14, e.x)), Math.max(2, e.y + 1.2)));
        break;
      case 'bank':
        court.burst(e.x, e.y, 26, 3.2);
        court.hitPanel();
        stage.kick(-0.05, 0);
        if (live) audio.bank();
        buzz(12);
        break;
      case 'high':
        court.burst(e.x, e.y, 16, 2);
        if (live) audio.rise();
        buzz(5);
        break;
      case 'rim':
        court.burst(e.x, e.y, 8, 1.8);
        stage.kick(0, -Math.min(0.12, e.speed * 0.012));
        if (live) audio.rim(e.speed);
        buzz(6);
        break;
      case 'bounce':
        court.burst(e.x, e.y, 14, 2.2);
        if (live && round.ball.straight) {
          audio.glance(round.glances);
          if (round.trick > 1) this.ui.say(`×${round.trick}`, '', stage.toScreen(Math.max(1, Math.min(15, e.x)), e.y > 4 ? e.y - 0.9 : e.y + 2));
        } else if (live) audio.thud();
        buzz(6);
        break;
      case 'tap':
        if (round.slammed) {
          court.slam(e.x, e.y, round.ball.radius);
          stage.kick(-0.1, -0.22);
          if (live) {
            audio.slam();
            // How far off real taps are, in milliseconds. Above 0 is late
            log('slam', { late: this.slamAt === null ? null : Math.round(((round.flightTicks - this.slamAt) / HZ) * 1000) });
          }
          buzz(24);
          break;
        }
        court.burst(e.x, e.y, 18, 3);
        if (live && round.called) {
          audio.rise();
          this.ui.say(`Called it ×${round.trick.toFixed(1)}`, '', stage.toScreen(e.x, e.y - 0.9));
          log('call', { pays: Math.round(round.trick * 100) / 100 });
        } else if (live) audio.throwBall(1);
        buzz(8);
        break;
      case 'pop':
        court.burst(e.x, e.y, 30, 3.2);
        if (live) audio.thud();
        break;
      case 'blast': {
        const b = round.board;
        court.blast(e.x, e.y, e.burnt, stage.calm);
        if (Math.hypot(e.x - b.tx, e.y - b.ty) < 2) court.ringOut(1.6);
        stage.kick(0.12, -0.2);
        if (live) {
          audio.blast();
          this.ui.say('Boom', e.burnt.length ? `${strings(e.burnt.length)} burnt` : '', stage.toScreen(e.x, e.y + 1.3));
        }
        buzz([45, 25, 80]);
        break;
      }
      case 'hammer':
        court.burst(round.body.x + 0.5, round.body.y + 0.7, e.up ? 14 : 5, 2, 4);
        if (live) {
          audio.hammer(e.up);
          log('hammer', { up: e.up, saved: round.pot });
          this.passHint();
          if (e.up) this.hint('rim');
        }
        buzz(e.up ? [8, 20, 14] : 6);
        break;
      case 'swap':
        court.burst(round.board.tx, round.board.ty, 12, 2);
        if (live) {
          audio.swap(round.swapped);
          this.ui.ringName(round, stage.toScreen(round.board.tx, round.board.ty - 1.35));
          log('swap', { ring: round.board.ring });
        }
        buzz(8);
        break;
      case 'smash': {
        const struck = e.how === 'planned';
        court.smash(e.x, e.y, struck ? 40 + Math.min(150, Math.sqrt(e.points) * 2.2) : e.how === 'accident' ? 24 : 0, struck, stage.calm);
        if (e.how !== 'lost') court.ringOut(struck ? 1.6 : 0.6);
        stage.kick(struck ? 0.12 : 0.04, struck ? -0.2 : -0.06);
        if (live) {
          audio.smash(struck ? 6 + Math.min(12, Math.round(Math.sqrt(e.points) / 12)) : e.how === 'accident' ? 2 : 0);
          // Below the ring if there is room, so the words never cover the smash
          this.ui.smash(round, e, stage.toScreen(e.x, e.y > 3 ? e.y - 1.7 : e.y + 2));
          log('smash', { how: e.how, points: e.points, saved: e.saved });
          if (struck) this.finishHint('rim');
        }
        buzz(struck ? [40, 20, 60, 20, 30] : [25, 20, 25]);
        break;
      }
      case 'late':
        this.aim.cancel();
        court.burst(round.body.x, round.body.y, 24, 2.6);
        if (live) {
          this.ui.say('Too late', '', stage.toScreen(round.body.x, round.body.y + 1.2));
          log('late');
        }
        break;
      case 'wrong':
        court.snap(e.snapped);
        stage.kick(0.05, -0.08);
        if (live) {
          audio.snap();
          this.ui.say('Wrong call', e.snapped.length ? `${strings(e.snapped.length)} snapped` : '', stage.toScreen(e.x, Math.max(1.6, e.y + 1.3)));
        }
        buzz([20, 20, 20, 20, 40]);
        break;
      case 'cross':
        court.knock(e.id, e.x, e.y);
        court.burst(e.x, e.y, 10, 2.4);
        if (live) audio.pluck(e.note, 0.14 + e.count * 0.015);
        buzz(5);
        this.finishHint('cross');
        break;
      case 'knot':
        court.burst(e.x, e.y, 46, 4.6);
        if (live) {
          audio.chord(...e.notes);
          this.slowFor = stage.calm ? 0 : 0.16;
        }
        buzz([10, 30, 22]);
        break;
      case 'score': {
        const clean = e.grade !== 'rim';
        court.burst(e.x, e.y, clean ? 40 : 14, clean ? 4.2 : 2.4);
        court.ringOut(round.slammed && clean ? 2 : clean ? 1 : 0.5);
        if (round.slammed && clean) {
          stage.kick(0, -0.3);
          court.burst(e.x, e.y, 60, 6);
        }
        if (e.saved && e.points) court.feed(round.ball.radius);
        if (round.rocks.length) {
          court.crumble(round.rocks);
          if (live) audio.crumble();
        }
        stage.kick(round.body.vx * 0.006, clean ? -0.05 : -0.03);
        // Time slows down for the longest leaps, or they would be over in a third of a second
        if (round.leaping?.leap.caught && round.leaping.leap.far > 3 && !stage.calm) this.slowFor = (round.leaping.steps * STEP * (round.leaping.leap.far > 4 ? 0.9 : 0.55)) / 0.3;
        // Nor for the balls that are about to fly
        if (round.dropping && e.trick >= 16 && !stage.calm) this.slowFor = (round.dropping.steps * STEP * 0.6) / 0.3;
        if (live) {
          audio.swish(e.note, e.grade === 'perfect');
          if (round.jumped === 2) audio.roar();
          if (round.slammed && clean) {
            audio.dunk();
            this.finishHint('slam');
          }
          if (round.lastOne) audio.rise();
          if (e.saved && e.points) audio.coin(Math.min(1, (round.ball.radius - 0.26) * 3));
          // Below the ring while more of a volley is on its way or fireworks go off, so the words never cover them
          const low = (round.volley.some((v) => v.state === 'fly') || (!!round.ball.shells && e.trick > round.ball.shells[2]!)) && e.y > 3;
          // The rivals come in from above and fall on to the left, so after a race the words stand below on the right
          const raced = round.finish && e.y > 2.6 ? 2.7 : 0;
          // The puppy still has to catch it
          if (round.leaping || round.dropping) this.owed = e;
          else this.ui.score(round, e, e.points || e.saved || round.ball.brim || round.ball.bands ? stage.toScreen(e.x + raced, low || raced ? e.y - 1.3 : e.y + 1.3) : null);
          if (e.threaded) this.finishHint('knot');
          if (round.clapped.length > 1) this.finishHint('claps');
          if (e.high || e.fast) this.finishHint('arc');
          if (e.banked) this.finishHint('bank');
          if (round.board.spin) this.finishHint('spin');
          if (e.prize) {
            this.finishHint('spread');
            audio.allIn();
            court.burst(e.x, e.y, 90, 6.5);
            court.ringOut(1.8);
          }
          log('score', { grade: e.grade, points: e.points, crossed: e.crossed, knot: e.threaded, high: e.high, fast: e.fast, bank: e.banked, trick: Math.round(e.trick * 100) / 100, ...(e.prize && { prize: e.prize }), ring: round.board.ring });
        }
        buzz(e.prize ? [20, 40, 20, 40, 90] : round.slammed && clean ? [30, 20, 60] : clean ? 14 : 8);
        break;
      }
      case 'fuse':
        court.burst(e.x, e.y, 14, 2.2, 4);
        if (live) audio.fuse();
        buzz(8);
        break;
      case 'burst': {
        const at = court.setOff(e.waves);
        if (e.count > 1) stage.kick(0.02 * e.count, -0.05 * e.count);
        if (live) {
          audio.fireworks(at);
          log('burst', { count: e.count });
        }
        buzz(Array.from({ length: e.count * 2 - 1 }, (_, i) => (i % 2 ? 60 : 20 + i * 8)));
        if (e.count > 1) this.finishHint('spark');
        break;
      }
      case 'star':
        court.starBurst(e.x, e.y, e.size, stage.calm);
        if (live) {
          audio.star(round.taken!.strings.map((h) => h.note));
          log('star', { size: e.size });
        }
        buzz(6 + e.size * 5);
        this.finishHint('star');
        break;
      case 'crack':
        court.crack(e.id, e.x, e.y);
        if (live) audio.crack(e.count);
        buzz(12);
        break;
      case 'ice':
        if (e.smashed.length) {
          court.shatter(e.smashed, stage.calm);
          stage.kick(0.04 * e.smashed.length, -0.06 * e.smashed.length);
          buzz([16, 24, 20 + e.smashed.length * 22]);
          this.finishHint('ice');
        }
        if (live) {
          if (e.smashed.length) audio.shatter(e.smashed.length);
          if (e.frozen) audio.frost(e.frozen);
          log('ice', { frozen: e.frozen, smashed: e.smashed.length });
        }
        break;
      case 'leap': {
        const { far, caught, pay } = e.leap, at = court.fetched(e.x, far, caught);
        if (far > 3 && caught) stage.kick(0, -0.05 * far);
        if (live) {
          if (caught) audio.bark(far);
          else audio.whimper();
          if (this.owed) this.ui.score(round, this.owed, stage.toScreen(Math.max(far > 3 && caught ? 2.7 : 2.3, at.x), at.y + 1.75));
          log('leap', { far, pay, caught });
        }
        this.owed = null;
        buzz(!caught ? 22 : far > 3 ? [24, 30, 40, 30, 20 + far * 14] : 8 + far * 8);
        if (caught && far > 1) this.finishHint('puppy');
        break;
      }
      case 'seesaw': {
        const { flown, place, pay } = e.slam, n = flown.length;
        // Landing further right than last time is what the hint asks for
        if (live && this.slammed && place > this.slammed.place && pay >= 8) this.finishHint('lob');
        if (live) this.slammed = e.slam;
        court.tip(e.x, e.y, e.slam, e.before, stage.calm);
        stage.kick(0, -0.07 - n * 0.045);
        if (live) {
          audio.launch(n);
          if (this.owed) this.ui.score(round, this.owed, stage.toScreen(3, 4.1));
          log('seesaw', { place: place + 1, flew: n, pay });
        }
        this.owed = null;
        buzz(n > 3 ? [40, 30, 24, 24, 24, 24, 60] : 16 + n * 10);
        if (n > 2) this.finishHint('seesaw');
        break;
      }
      case 'finish': {
        const { place, ahead, behind } = e.finish, close = photo(e.finish);
        court.cross(e.x, e.y, place, true, close, stage.calm);
        if (place === 1) stage.kick(-0.05, -0.16);
        if (live) {
          if (close) audio.shutter();
          if (place < 3) audio.podium(place);
          log('finish', { place, ...(ahead && { ahead: Math.round((ahead / HZ) * 1000) }), ...(behind && { behind: Math.round((behind / HZ) * 1000) }) });
        }
        buzz(place === 1 ? [20, 30, 30, 30, 90] : 26 - place * 3);
        if (place < 3) this.finishHint('race');
        break;
      }
      case 'log': {
        const { long, full, breaks } = e.lay;
        court.layLog(e.x, e.lay);
        if (full) {
          court.ringOut(1.8);
          stage.kick(0.14, -0.1);
        }
        if (live) {
          if (full) audio.flood();
          else if (long) audio.log(long);
          else audio.breakLog(breaks);
          log('log', { place: e.lay.place + 1, joined: long, ...(!long && { hit: breaks ? 'broke' : 'cracked' }) });
          this.landed = { lay: e.lay, left: 1.8 };
        }
        buzz(full ? [30, 30, 60, 30, 110] : long ? 8 + long * 7 : breaks ? [18, 16, 26] : 22);
        if (long > 2) this.finishHint('dam');
        break;
      }
      case 'pass': {
        const { bands } = round.ball.flyby!, ring = bands.findIndex(([, pays]) => pays === e.times);
        court.graze(ring, e.x, e.y);
        if (live) {
          audio.skim(ring);
          log('pass', { times: e.times });
        }
        buzz(8 + (bands.length - 1 - ring) * 10);
        if (ring < bands.length - 1) this.finishHint('planet');
        break;
      }
      case 'pass by': {
        const bite = dash(round.fish, e.lane, round.ball.shoal!);
        court.scare(bite, e.x, e.y);
        // Time slows down as it charges through a big shoal
        if (bite.hit > 2 && !stage.calm) this.slowFor = 0.2 + bite.hit * 0.06;
        if (live && bite.hit) audio.bite(bite.hit);
        if (bite.hit) buzz(Array.from({ length: bite.hit * 2 - 1 }, (_, i) => (i % 2 ? 22 : 10 + i * 5)));
        break;
      }
      case 'shoal':
        court.settle(e.dash, e.back);
        if (live) log('bite', { fish: e.dash.hit, pay: e.dash.pay });
        if (e.dash.hit > 1) this.finishHint('shoal');
        break;
      case 'hoop':
        court.leapt(e.which, e.x, e.y);
        if (e.which > 1 && !stage.calm) this.slowFor = 0.24;
        if (live) {
          audio.blaze(e.which);
          log('hoop', { times: e.times });
        }
        buzz(12 + e.which * 14);
        this.finishHint('hoops');
        break;
      case 'clap': {
        const all = e.count === round.ball.maxStrings, more = this.met?.length ?? 0;
        court.clap(e.id, e.x, e.y, e.count, all, stage.calm);
        // Several claps are over in a quarter of a second, so time slows down for them
        if (more > 2 && !stage.calm) this.slowFor = e.count < more ? 0.3 : 0.12;
        if (live) {
          audio.clap(e.count, all);
          log('clap', { count: e.count });
        }
        buzz(10 + e.count * 5);
        break;
      }
      case 'hush':
        court.hush(e.gone);
        if (live) audio.hush();
        break;
      case 'singe':
        court.singe(e.x, e.y, round.body.vx, round.body.vy, e.speed);
        stage.kick(0.03, -Math.min(0.1, e.speed * 0.01));
        if (live) {
          audio.clang(e.speed * 0.7);
          audio.sizzle();
          this.ui.say('Hit the hoop', 'no bonus', stage.toScreen(e.x + 2.5, Math.max(1.5, e.y)));
          log('singe');
        }
        buzz([20, 18, 30]);
        break;
      case 'crash':
        court.crashInto(e.x, e.y, e.speed);
        stage.kick(0.04, -Math.min(0.14, e.speed * 0.012));
        if (live) {
          audio.clang(e.speed);
          this.ui.say('Crash', '', stage.toScreen(e.x, e.y > 3 ? e.y - 1.2 : e.y + 1.5));
          log('crash');
        }
        buzz([24, 20, 40]);
        break;
      case 'moon':
        court.moveMoon(e.from, e.from - e.steps, e.covered);
        if (e.covered === 2) stage.kick(0, -0.06 * e.steps);
        if (live && e.steps) {
          audio.moon(e.steps, e.covered);
          log('moon', { from: e.from, steps: e.steps, covered: e.covered });
        }
        if (e.covered === 2) {
          buzz([20, 40, 40 + e.steps * 20]);
          this.finishHint('moon');
        }
        break;
      case 'lightning': {
        const n = e.burnt.length;
        court.strike(e.bolt, e.burnt, stage.calm);
        stage.kick(0.1, -0.24);
        if (live) {
          audio.thunder(n);
          this.slowFor = stage.calm ? 0 : 0.2;
          log('lightning', { strings: n });
        }
        buzz([30, 30, 50 + n * 20]);
        this.finishHint('wire');
        break;
      }
      case 'skip':
        court.hop(e.x, e.y);
        if (live) {
          audio.skip(e.note, e.count);
          log('skip', { count: e.count });
        }
        buzz([10 + e.count * 5]);
        this.finishHint('skip');
        break;
      case 'knock':
        court.rollRing(e.roll, e.past);
        if (live) {
          audio.clack();
          if (e.roll.potted) {
            audio.pot();
            this.finishHint('pot');
          }
          const { x, y } = round.hole!;
          log('knock', { potted: e.roll.potted, past: e.past, gap: Math.round(Math.hypot(e.roll.x - x, e.roll.y - y) * 100) / 100 });
        }
        // The ring reaches the hole a moment after the ball goes in
        buzz(e.roll.potted ? [14, 330, 40, 25, 80] : [12, 20, 8]);
        break;
      case 'miss':
        court.settle(null, []);
        if (live) {
          if (!round.ball.blast && !round.gone) audio.miss();
          this.ui.missed(round);
          log('miss', { ring: round.board.ring, blast: !!round.ball.blast, ...(round.mode === 'balls' && { lost: e.lost }) });
          if (e.lost && round.mode === 'balls' && round.ballsLeft === 1) audio.tick(true);
        }
        break;
      case 'over':
        if (live) this.end();
        break;
    }
  }
}
