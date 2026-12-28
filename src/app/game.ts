import { Aim, tuning, type Pull } from '../input/aim.ts';
import type { Audio } from '../audio/audio.ts';
import type { Stage } from '../render/stage.ts';
import { THEMES } from '../render/themes.ts';
import { BALLS } from '../sim/balls.ts';
import { bounceOffPanel } from '../sim/panel.ts';
import { BRAVE_BONUS, AIM_SCALE, EDGES, HZ, KNOT_REACH, STEP, FLOOR } from '../sim/constants.ts';
import { beamOut, bounceOffFloor, fly, glance } from '../sim/flight.ts';
import { choose, throwPlan } from '../sim/player.ts';
import { canShare, encode, Replay, toChallenge, type Challenge } from '../sim/replay.ts';
import { Rng } from '../sim/rng.ts';
import { Round, type Mode, type SimEvent } from '../sim/round.ts';
import type { Ui } from '../ui/ui.ts';
import { log } from './log.ts';
import { bestKey, save, type Saved } from './store.ts';

type Screen = 'title' | 'play' | 'paused' | 'results';
const HINTS = {
  pull: 'Pull back anywhere, then let go',
  cross: 'Your shot left a string. Cross it with the next one',
  knot: 'Thread the bright knot to double your shot',
  tap: 'Tap once while the ball is in the air',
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
} as const;
/** These depend on what is on the court, so they come and go. After a few showings they stop. */
const PASSING: readonly string[] = ['knot', 'arc', 'bank', 'spin', 'blast', 'buzzer', 'climb', 'bounce', 'straight', 'size', 'pair', 'hammer', 'rim'];
const SHOWINGS = 3;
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
  private readonly guide: number[] = [];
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
        if (this.mode === 'play' && this.mayTap && this.round.raise()) this.finishHint(this.round.other ? 'pair' : 'hammer');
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
    this.hinting = null;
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
      this.audio.throwBall(p.power);
      if (this.round.ball.tap) this.hint(this.round.ball.tap === 'call' ? 'call' : 'tap');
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
    if (this.shown[id]! >= SHOWINGS && id !== 'hammer' && id !== 'rim' && id !== 'pair') return this.finishHint(id);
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
    const x = r.prev.x + (r.body.x - r.prev.x) * k, y = r.prev.y + (r.body.y - r.prev.y) * k;
    const pull = this.aim.pull?.live ? this.aim.pull : null;
    const still = running ? dt : 0;
    const over = this.mode === 'results';
    court.drawStrings(over ? [] : r.strings, still, !!pull && r.phase === 'aim', (h) => r.atRisk(h));
    court.drawRing(r.board, still, this.snapRing);
    court.drawGhost(over ? null : r.other, still, this.snapRing);
    court.drawPanel(over ? null : r.board.panel, still);
    court.drawKnot(!over && r.knot && !r.threaded && r.phase !== 'after' ? r.knot : null, r.ball.radius + KNOT_REACH, still);
    const flying = (r.phase === 'fly' || r.phase === 'after') && !r.gone;
    court.drawBall(x, y, r.phase === 'aim' ? 0 : r.body.vx, still, flying, r.streak, r.ball.radius, r.swollen);
    court.drawHammer(x, y, r.hammer && !r.gone && !over, still);
    if (r.hammer && !over && !r.gone && r.phase !== 'after') court.drawTargets(r.board);
    // A lit fuse
    if (r.ball.blast && !over && !r.gone && Math.random() < still * (flying ? 70 : 18)) court.burst(x, y + r.ball.radius * 0.8, 1, 1.3);
    if (pull && r.phase === 'aim') this.drawGuide(pull);
    if (!over) this.drawExtras(x, y);
    court.setEmpty(over, r.gone);
    court.finish(still);
    this.snapRing = false;
    this.ui.pull(this.mode === 'play' ? this.aim.pull : null);
    if (this.mode === 'play') this.clock();
    this.stage.render(now, still, ms, this.mode === 'title');
  }

  /** What some balls need the player to see: the floor, a height to beat, or a shot clock. */
  private drawExtras(x: number, y: number): void {
    const r = this.round, { court } = this.stage, live = this.mode === 'play';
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
    } else this.ui.tag('', null);
  }

  private drawGuide(p: Pull): void {
    const r = this.round, s = { x: r.board.ox, y: r.board.oy, vx: p.x / AIM_SCALE, vy: p.y / AIM_SCALE };
    this.guide.length = 0;
    if (r.ball.straight) Object.assign(s, beamOut(s.vx, s.vy));
    let floor = 0;
    for (let i = 0; i < Math.round(r.ball.guide * tuning.guide); i++) {
      for (let j = 0; j < 7; j++) {
        fly(s, r.ball, r.board, STEP);
        if (r.board.panel) bounceOffPanel(s, r.ball.radius, r.board.panel);
        if (bounceOffFloor(s, r.ball, floor)) floor++;
        if (r.ball.straight) glance(s, r.ball.radius);
      }
      this.guide.push(s.x, s.y);
    }
    this.stage.court.drawGuide(this.guide);
  }
  private playDemo(): void {
    const r = this.round;
    if (r.phase === 'aim' && ++this.demoWait > 0.9 * HZ) {
      this.demoWait = 0;
      throwPlan(r, choose(r, 'read', this.demo), 0.12, this.demo);
    }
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
        this.passHint();
        this.shownPay = 0;
        if (round.pot) this.hint(round.hammer ? 'rim' : 'hammer');
        else if (round.other) this.hint('pair');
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
        court.burst(round.body.x, round.body.y, e.fast ? 26 : 6, e.fast ? 3.6 : 1.4);
        court.setHot(e.fast || !!round.ball.rush);
        if (e.fast || round.ball.rush) {
          stage.kick(-0.08, 0);
          if (live) audio.rush();
        }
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
        court.ringOut(clean ? 1 : 0.5);
        if (e.saved && e.points) court.feed(round.ball.radius);
        stage.kick(round.body.vx * 0.006, clean ? -0.05 : -0.03);
        if (live) {
          audio.swish(e.note, e.grade === 'perfect');
          if (e.saved && e.points) audio.coin(Math.min(1, (round.ball.radius - 0.26) * 3));
          this.ui.score(round, e, e.points || e.saved ? stage.toScreen(e.x, e.y + 1.3) : null);
          if (e.threaded) this.finishHint('knot');
          if (e.high || e.fast) this.finishHint('arc');
          if (e.banked) this.finishHint('bank');
          if (round.board.spin) this.finishHint('spin');
          log('score', { grade: e.grade, points: e.points, crossed: e.crossed, knot: e.threaded, high: e.high, fast: e.fast, bank: e.banked, trick: Math.round(e.trick * 100) / 100, ring: round.board.ring });
        }
        buzz(clean ? 14 : 8);
        break;
      }
      case 'miss':
        if (live) {
          if (!round.ball.blast && !round.gone) audio.miss();
          this.ui.missed(round);
          log('miss', { ring: round.board.ring, blast: !!round.ball.blast });
          if (round.mode === 'balls' && round.ballsLeft === 1) audio.tick(true);
        }
        break;
      case 'over':
        if (live) this.end();
        break;
    }
  }
}
