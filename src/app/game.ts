import { Aim, tuning, type Pull } from '../input/aim.ts';
import type { Audio } from '../audio/audio.ts';
import type { Stage } from '../render/stage.ts';
import { THEMES } from '../render/themes.ts';
import { BALLS } from '../sim/balls.ts';
import { bounceOffPanel } from '../sim/panel.ts';
import { AIM_SCALE, HZ, KNOT_REACH, STEP } from '../sim/constants.ts';
import { fly } from '../sim/flight.ts';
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
} as const;
/** These depend on what is on the court, so they come and go. After a few showings they stop. */
const PASSING: readonly string[] = ['knot', 'arc', 'bank', 'spin'];
const SHOWINGS = 3;
const newSeed = () => (Math.random() * 0xffffffff) >>> 0;

/** Runs the rounds and passes what happens to the picture, the sound and the screens. */
export class Game {
  private mode: Screen = 'title';
  private round: Round;
  private rival: Replay | null = null;
  challenge: Challenge | null = null;
  private readonly aim: Aim;
  private readonly demo = new Rng(newSeed());
  private demoWait = 0;
  private behind = 0;
  private last = 0;
  private slowFor = 0;
  private lastSecond = 99;
  private hinting: keyof typeof HINTS | null = null;
  private readonly shown: Record<string, number> = {};
  private snapRing = true;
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
        if (this.round.tap()) this.finishHint('tap');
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
  play(): void {
    const c = this.challenge;
    this.mode = 'play';
    this.begin(new Round(c?.seed ?? newSeed(), c?.ballId ?? this.saved.ball, { mode: c?.mode ?? this.saved.mode }));
    this.rival = c ? new Replay(c) : null;
    this.aim.enabled = true;
    this.lastSecond = 99;
    this.ui.playing(this.round, this.rival?.round.score ?? null);
    this.hint('pull');
    log('round', { mode: this.round.mode, ball: this.round.ballId, seed: this.round.seed, challenge: !!c });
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
  resume(): void {
    if (this.mode !== 'paused') return;
    this.mode = 'play';
    this.aim.enabled = true;
    this.behind = 0;
    this.audio.wake();
    this.ui.playing(this.round, this.rival?.round.score ?? null);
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
    this.ui.results(r, before, best, this.challenge, canShare(mine) ? mine : null);
    log('end', { score: r.score, ...r.stats, frames: this.stage.report(), replay: encode(mine) });
  }

  // ---- throwing
  private release(p: Pull): void {
    if (this.mode !== 'play') return;
    if (this.round.launch(p.x, p.y)) {
      this.finishHint('pull');
      this.audio.throwBall(p.power);
      if (this.round.ball.tap) this.hint('tap');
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
    if (this.shown[id]! >= SHOWINGS) return this.finishHint(id);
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
    const running = this.mode !== 'paused';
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
    court.drawStrings(over ? [] : r.strings, still, !!pull && r.phase === 'aim');
    court.drawRing(r.board, still, this.snapRing);
    court.drawPanel(over ? null : r.board.panel, still);
    court.drawKnot(!over && r.knot && !r.threaded && r.phase !== 'after' ? r.knot : null, r.ball.radius + KNOT_REACH, still);
    court.drawBall(x, y, r.phase === 'aim' ? 0 : r.body.vx, still, r.phase === 'fly' || r.phase === 'after', r.streak);
    if (pull && r.phase === 'aim') this.drawGuide(pull);
    court.setEmpty(over);
    court.finish(still);
    this.snapRing = false;
    this.ui.pull(this.mode === 'play' ? this.aim.pull : null);
    if (this.mode === 'play') this.clock();
    this.stage.render(now, still, ms, this.mode === 'title');
  }

  private drawGuide(p: Pull): void {
    const r = this.round, s = { x: r.board.ox, y: r.board.oy, vx: p.x / AIM_SCALE, vy: p.y / AIM_SCALE };
    this.guide.length = 0;
    for (let i = 0; i < Math.round(r.ball.guide * tuning.guide); i++) {
      for (let j = 0; j < 7; j++) {
        fly(s, r.ball, r.board, STEP);
        if (r.board.panel) bounceOffPanel(s, r.ball.radius, r.board.panel);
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
        if (round.board.panel) this.hint('bank');
        else if (round.board.spin) this.hint('spin');
        else if (round.knot) this.hint('knot');
        else if (round.strings.length) this.hint('cross');
        if (this.saved.hints.includes('cross')) this.hint('arc');
        break;
      case 'launch':
        court.burst(round.body.x, round.body.y, e.fast ? 26 : 6, e.fast ? 3.6 : 1.4);
        court.setHot(e.fast);
        if (e.fast) {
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
        if (live) audio.thud();
        buzz(6);
        break;
      case 'tap':
        court.burst(e.x, e.y, 18, 3);
        if (live) audio.throwBall(1);
        buzz(8);
        break;
      case 'pop':
        court.burst(e.x, e.y, 30, 3.2);
        if (live) audio.thud();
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
        stage.kick(round.body.vx * 0.006, clean ? -0.05 : -0.03);
        if (live) {
          audio.swish(e.note, e.grade === 'perfect');
          this.ui.score(round, e, stage.toScreen(e.x, e.y + 1.3));
          if (e.threaded) this.finishHint('knot');
          if (e.high || e.fast) this.finishHint('arc');
          if (e.banked) this.finishHint('bank');
          if (round.board.spin) this.finishHint('spin');
          log('score', { grade: e.grade, points: e.points, crossed: e.crossed, knot: e.threaded, high: e.high, fast: e.fast, bank: e.banked, ring: round.board.ring });
        }
        buzz(clean ? 14 : 8);
        break;
      }
      case 'miss':
        if (live) {
          audio.miss();
          this.ui.missed(round);
          log('miss', { ring: round.board.ring });
          if (round.mode === 'balls' && round.ballsLeft === 1) audio.tick(true);
        }
        break;
      case 'over':
        if (live) this.end();
        break;
    }
  }
}
