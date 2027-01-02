import type { Pull } from '../input/aim.ts';
import type { Theme } from '../render/themes.ts';
import { THEMES } from '../render/themes.ts';
import { BALLS, type Ball } from '../sim/balls.ts';
import { AIM_SCALE, BANK_BONUS, BRAVE_BONUS, KNOT_BONUS, FAST_BONUS, FIVE_BALLS, HIGH_BONUS, HZ, ROUND_SECONDS } from '../sim/constants.ts';
import { photo, PLACES } from '../sim/race.ts';
import { RINGS } from '../sim/rings.ts';
import { encode, type Challenge } from '../sim/replay.ts';
import type { Mode, Round, SimEvent } from '../sim/round.ts';
import type { FrameReport } from '../render/stage.ts';
import type { Versus } from '../app/game.ts';
import { bestKey, type Saved } from '../app/store.ts';
import type { HarpString } from '../sim/strings.ts';
import { view } from './view.ts';

const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
const number = new Intl.NumberFormat('en');
type Screen = 'title' | 'play' | 'pause' | 'results' | 'balls';
export interface Actions {
  play(): void;
  pause(): void;
  resume(): void;
  title(): void;
  ball(id: string): void;
  rematch(id: string): void;
  mode(m: Mode): void;
  theme(id: string): void;
  sound(on: boolean): void;
  dropChallenge(): void;
  report(): FrameReport;
  log(): string;
}
const MODES: Record<Mode, string> = { time: '75 seconds', balls: '5 balls' };
const GRADES = { miss: '', rim: 'Rim', swish: 'Swish', perfect: 'Perfect swish' } as const;

/** A small CSS picture of a ball, using the same colours and pattern as the real one. */
function swatch(b: Ball): string {
  const { a, b: c, pattern } = b.look;
  const line = (deg: number) => `linear-gradient(${deg}deg,#0000 47%,${c} 47% 53%,#0000 53%)`;
  const fill = {
    plain: a,
    seams: `${line(90)},${line(0)},${a}`,
    stripes: `repeating-linear-gradient(0deg,${a} 0 5px,${c} 5px 10px)`,
    dots: `radial-gradient(${c} 34%,#0000 38%) 0 0/9px 9px,${a}`,
    halves: `linear-gradient(${c} 50%,${a} 50%)`,
    swirl: `repeating-conic-gradient(${a} 0 30deg,${c} 30deg 60deg)`,
    cracks: `linear-gradient(115deg,#0000 44%,${c} 46% 54%,#0000 56%),linear-gradient(35deg,#0000 60%,${c} 62% 68%,#0000 70%),${a}`,
    band: `linear-gradient(${a} 38%,${c} 38% 62%,${a} 62%)`,
    chevrons: `linear-gradient(45deg,#0000 38%,${c} 38% 47%,#0000 47% 55%,${c} 55% 64%,#0000 64%) 0 0/50% 100% no-repeat,linear-gradient(-45deg,#0000 38%,${c} 38% 47%,#0000 47% 55%,${c} 55% 64%,#0000 64%) 100% 0/50% 100% no-repeat,${a}`,
    eight: `radial-gradient(circle at 50% 41%,#0000 4%,${a} 6% 10.5%,#0000 12.5%),radial-gradient(circle at 50% 60%,#0000 6%,${a} 8% 13.5%,#0000 15.5%),radial-gradient(circle at 50% 51%,${c} 39%,#0000 42%),${a}`,
    snow: `url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100"><g fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round">${Array.from({ length: 6 }, (_, i) => `<path transform="rotate(${i * 60})" d="M0 0V-36M-10 -29L0 -19L10 -29"/>`).join('')}</g></svg>`)}') center/100% 100%,${a}`,
    paw: `url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100"><g fill="${c}"><ellipse cy="11" rx="15" ry="12"/>${[[-21, -6], [-8, -19], [8, -19], [21, -6]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5.6" ry="7.6"/>`).join('')}</g></svg>`)}') center/100% 100%,${a}`,
    shark: `url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100"><path d="M-50 14Q0 -2 50 14V50H-50Z" fill="${c}"/><circle cx="-23" cy="-7" r="5" fill="#10161c"/><path d="M-40 14L-33 25L-26 13L-18 24L-10 12L-2 23L6 12" fill="#fff" stroke="#10161c" stroke-width="3" stroke-linejoin="round"/><path d="M4 -22L30 -44L27 -14Z" fill="#5c6d7e"/></svg>`)}') center/100% 100%,${a}`,
    lion: `url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100"><circle r="29" fill="${a}"/><g fill="#170a05"><ellipse cx="-11" cy="-6" rx="3.6" ry="4.6"/><ellipse cx="11" cy="-6" rx="3.6" ry="4.6"/><path d="M-6 4H6L0 11Z"/></g><path d="M0 10V15M0 15Q-6 20 -10 15M0 15Q6 20 10 15" fill="none" stroke="#170a05" stroke-width="2.4" stroke-linecap="round"/></svg>`)}') center/100% 100%,repeating-conic-gradient(${c} 0 14deg,#7a3010 14deg 28deg)`,
    mallet: `repeating-linear-gradient(20deg,#0000 0 3px,${c} 3px 4px) 50% 50%/46% 100% no-repeat,repeating-linear-gradient(-62deg,#0000 0 3px,${c} 3px 4px) 50% 50%/100% 46% no-repeat,${a}`,
    atom: `url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100"><g fill="none" stroke="${c}" stroke-width="4.5">${[0, 60, 120].map((n) => `<ellipse rx="36" ry="13" transform="rotate(${n})"/>`).join('')}</g><circle r="8" fill="${c}"/></svg>`)}') center/100% 100%,${a}`,
    racer: `url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100"><path d="M-11 -10L3 -21V21" fill="none" stroke="${c}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>`)}') center/100% 100%,${a}`,
    hand: `url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100"><g stroke="${c}" stroke-linecap="round" stroke-width="7.6" fill="${c}"><path d="M8 4L11 -17M2 4L3 -25M-5 4L-6 -23M-11 7L-14 -13M7 17L22 1"/><rect x="-14" y="2" width="26" height="24" rx="8" stroke="none"/></g></svg>`)}') center/100% 100%,${a}`,
    sparkler: `url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100"><g stroke="${c}" fill="${c}" stroke-width="3.4" stroke-linecap="round">${Array.from({ length: 12 }, (_, i) => `<g transform="rotate(${i * 30})"><path d="M0 -7V-${i % 2 ? 22 : 34}"/><circle cy="-${i % 2 ? 26 : 38}" r="3.6" stroke="none"/></g>`).join('')}</g></svg>`)}') center/100% 100%,${a}`,
    beaver: `radial-gradient(circle at 34% 34%,#150802 5%,#0000 7%),radial-gradient(circle at 66% 34%,#150802 5%,#0000 7%),radial-gradient(ellipse 14% 9% at 50% 47%,#150802 95%,#0000),linear-gradient(90deg,#fffaf0 47%,#8a6a4a 47% 53%,#fffaf0 53%) 50% 82%/24% 20% no-repeat,radial-gradient(ellipse 19% 15% at 37% 59%,${c} 96%,#0000),radial-gradient(ellipse 19% 15% at 63% 59%,${c} 96%,#0000),${a}`,
    satellite: `linear-gradient(112deg,#0000 30%,${c} 31% 33%,#0000 34% 43%,${c} 44% 56%,#0000 57% 66%,${c} 67% 69%,#0000 70%),${a}`,
    eclipse: `radial-gradient(circle at 69% 30%,#fff3d6 5%,#0000 18%),radial-gradient(circle,#0000 38%,${c} 46% 51%,#0000 66%),${a}`,
    starfish: `url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100"><path d="M${Array.from({ length: 10 }, (_, i) => { const t = (i * Math.PI) / 5, m = i % 2 ? 14 : 36; return `${(Math.sin(t) * m).toFixed(1)} ${(-Math.cos(t) * m).toFixed(1)}`; }).join('L')}Z" fill="${c}" stroke="${c}" stroke-width="7" stroke-linejoin="round"/></svg>`)}') center/100% 100%,${a}`,
    bolt: `linear-gradient(118deg,#0000 45%,${c} 46% 55%,#0000 56%) 50% 24%/52% 42% no-repeat,linear-gradient(118deg,#0000 45%,${c} 46% 55%,#0000 56%) 50% 76%/52% 42% no-repeat,linear-gradient(${c},${c}) 52% 50%/38% 8% no-repeat,${a}`,
    stone: `linear-gradient(-14deg,#0000 46%,${c} 49% 57%,#0000 60%),${a}`,
    bowl: `radial-gradient(ellipse 25% 15% at 48% 66%,${c} 94%,#0000),radial-gradient(ellipse 12% 13% at 25% 66%,${c} 92%,#0000),linear-gradient(#26515f 42%,${a} 43% 47%,#0d6a92 48%)`,
    puff: `radial-gradient(circle,#0000 58%,#0d2127 72%),repeating-conic-gradient(${c} 0 7deg,#c9b98a 7deg 15deg)`,
    puffer: `radial-gradient(circle at 34% 40%,#0a0204 6%,#fff 7% 14%,#0000 16%),radial-gradient(circle at 68% 40%,#0a0204 6%,#fff 7% 14%,#0000 16%),radial-gradient(circle at 51% 60%,#7a3a08 5%,#0000 7%),linear-gradient(${a} 60%,${c} 76%)`,
    pig: `radial-gradient(circle at 44% 58%,#3a0d1c 4%,#0000 6%),radial-gradient(circle at 58% 58%,#3a0d1c 4%,#0000 6%),radial-gradient(ellipse 22% 17% at 51% 58%,${c} 96%,#0000),radial-gradient(circle at 34% 38%,#3a0d1c 5%,#0000 7%),radial-gradient(circle at 68% 38%,#3a0d1c 5%,#0000 7%),${a}`,
  }[pattern];
  const size = Math.round(20 + b.radius * 60);
  return `width:${size}px;height:${pattern === 'stone' ? Math.round(size * 0.72) : size}px;background:radial-gradient(circle at 32% 26%,#fffa,#fff0 34%,#0000 60%,#0008),${fill}`;
}

export class Ui {
  private screen: Screen = 'title';
  private back: Screen = 'title';
  private readonly act: Actions;
  private link = '';
  private popTimer = 0;
  /** Counts score changes, so a new one stops the last from rolling. */
  private rolling = 0;
  private picture: { strings: readonly HarpString[]; started: number } | null = null;
  private themeNow: Theme = THEMES[0]!;
  private shownClock = '';
  private rivalName = 'Friend';
  private modeNow: Mode = 'time';

  private saved: Saved;

  constructor(act: Actions, saved: Saved, everyBall: boolean) {
    this.act = act;
    this.saved = saved;
    const click = (id: string, run: () => void) => $(id).addEventListener('click', run);
    click('play', () => act.play());
    click('again', () => act.play());
    click('pause', () => act.pause());
    click('resume', () => act.resume());
    click('quit', () => act.title());
    click('home', () => act.title());
    click('balls-open', () => this.openBalls());
    click('balls-open-2', () => this.openBalls());
    click('balls-close', () => this.show(this.back));
    click('drop', () => {
      act.dropChallenge();
      act.title();
    });
    click('mode', () => act.mode(this.modeNow === 'time' ? 'balls' : 'time'));
    click('sky', () => act.theme(THEMES[(THEMES.indexOf(this.themeNow) + 1) % THEMES.length]!.id));
    click('sound', () => {
      const on = $('sound').getAttribute('aria-pressed') !== 'true';
      this.sound(on);
      act.sound(on);
    });
    click('share', () => void this.share());
    click('copy-log', () => void this.copy(act.log(), $('copy-log')));
    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (this.screen === 'play') act.pause();
      else if (this.screen === 'pause') act.resume();
      else if (this.screen === 'balls') this.show(this.back);
    });
    this.sound(saved.sound);
    $('ball-list').innerHTML = BALLS.filter((b) => everyBall || b.stage === 'prototype')
      .sort((a, b) => Number(b.id === 'reed') - Number(a.id === 'reed'))
      .map((b) => `<button class="ball" data-ball="${b.id}"><i style="${swatch(b)}"></i><b>${b.name}</b><span class="plus">${b.strength}</span><span class="minus">${b.weakness}</span><span class="best" data-best="${b.id}"></span></button>`)
      .join('');
    $('ball-list').addEventListener('click', (e) => {
      const id = (e.target as Element).closest<HTMLElement>('[data-ball]')?.dataset.ball;
      if (!id) return;
      if (this.back === 'results') return act.rematch(id);
      act.dropChallenge();
      act.ball(id);
      act.title();
    });
  }

  private show(s: Screen): void {
    if (s !== 'balls') this.back = s;
    this.screen = s;
    document.body.dataset.screen = s;
    if (s !== 'results') this.picture = null;
  }
  private openBalls(): void {
    this.back = this.screen;
    const again = this.back === 'results';
    $('balls-title').textContent = again ? 'Same rings, another ball' : 'Choose a ball';
    $('balls-note').textContent = again ? `You get the same rings in the same order. Beat your ${$('final').textContent}.` : '';
    $('ball-list').scrollTop = 0;
    this.show('balls');
  }
  private sound(on: boolean): void {
    $('sound').setAttribute('aria-pressed', String(on));
    $('sound').textContent = on ? 'Sound on' : 'Sound off';
  }
  theme(t: Theme): void {
    this.themeNow = t;
    document.documentElement.style.setProperty('--ink', t.ink);
    document.documentElement.style.setProperty('--deep', t.deep);
    $('sky').textContent = `Sky: ${t.name}`;
  }

  title(ball: Ball, saved: Saved, c: Challenge | null): void {
    this.modeNow = saved.mode;
    const best = saved.best[bestKey(ball.id, saved.mode)];
    $('balls-open').textContent = `Ball: ${ball.name}`;
    $('mode').textContent = `Mode: ${MODES[saved.mode]}`;
    $('mode').hidden = !!c;
    $('about').textContent = c
      ? `A friend scored ${number.format(c.score)} with ${ball.name} in ${MODES[c.mode]}. Same rings. Can you beat it?`
      : best
        ? `Your best with ${ball.name} in ${MODES[saved.mode]}: ${number.format(best)}`
        : saved.mode === 'balls'
          ? 'No clock. Your fifth miss ends it, and the rings get tougher.'
          : 'Every shot leaves a string in the sky. Play them.';
    $('play').textContent = c ? 'Take the challenge' : 'Play';
    $('drop').hidden = !c;
    $('balls-open').hidden = !!c;
    this.saved = saved;
    this.markBalls(ball.id, saved.mode);
    this.show('title');
  }
  /** Shows which ball is in use, and the best score with each in this mode. */
  private markBalls(current: string, mode: Mode): void {
    for (const b of document.querySelectorAll<HTMLElement>('[data-ball]')) b.setAttribute('aria-pressed', String(b.dataset.ball === current));
    for (const b of document.querySelectorAll<HTMLElement>('[data-best]')) {
      const score = this.saved.best[bestKey(b.dataset.best!, mode)];
      b.textContent = score ? `Best ${number.format(score)}` : 'Not tried yet';
    }
  }
  playing(r: Round, rival: number | null, name: string): void {
    // A river or a meadow fills the lower left, so the hint moves over
    document.body.classList.toggle('river', !!r.ball.logs || !!r.pup || !!r.ball.launches);
    this.rivalName = name;
    this.rolling++;
    $('score').textContent = number.format(r.score);
    this.streak(r);
    $('rival').hidden = rival === null;
    if (rival !== null) this.rival(rival);
    document.body.dataset.mode = r.mode;
    this.lives(r);
    this.need(r);
    this.show('play');
  }
  paused(): void {
    this.show('pause');
  }
  rival(score: number): void {
    $('rival').textContent = `${this.rivalName} ${number.format(score)}`;
  }
  hint(text: string | null): void {
    $('hint').textContent = text ?? '';
    $('hint').classList.toggle('on', !!text);
  }
  clock(seconds: number): void {
    const text = String(Math.ceil(seconds));
    if (text !== this.shownClock) {
      this.shownClock = text;
      $('seconds').textContent = text;
      document.body.classList.toggle('ending', seconds <= 10);
    }
    $('time-left').style.transform = `scaleX(${seconds / ROUND_SECONDS})`;
  }
  private lives(r: Round): void {
    if (r.mode !== 'balls') return;
    const left = Math.max(0, r.ballsLeft);
    $('lives').style.setProperty('--ball', r.ball.look.a);
    $('lives').innerHTML = Array.from({ length: FIVE_BALLS }, (_, i) => `<i class="${i < left ? '' : i === left ? 'lost now' : 'lost'}"></i>`).join('');
    $('lives').setAttribute('aria-label', `${left} ${left === 1 ? 'ball' : 'balls'} left`);
    document.body.classList.toggle('ending', left === 1);
  }
  /** In 5 balls, how many of a volley must go in to keep the ball. Returns whether that has just gone up. */
  need(r: Round): boolean {
    const n = r.mode === 'balls' && r.ball.volley ? r.need : 0, el = $('need'), rose = n > 1 && n > Number(el.dataset.n);
    el.textContent = ['', 'One in to keep a ball', 'Two in to keep a ball', 'All three to keep a ball'][n]!;
    el.dataset.n = String(n);
    el.classList.toggle('rose', rose);
    return rose;
  }
  private streak(r: Round): void {
    $('streak').textContent = !r.streak ? '' : r.summit ? 'Top of the climb. Start again from low' : r.ball.climbs ? `Climbing: beat the line for ×${r.multiplier}` : `${r.streak} in a row, next ×${r.multiplier}`;
  }
  score(r: Round, e: Extract<SimEvent, { type: 'score' }>, at: { x: number; y: number } | null): void {
    this.rolling++;
    $('score').textContent = number.format(r.score);
    this.streak(r);
    if (!at) return;
    if (e.saved && !e.points) return this.say('Too clean', 'No points. Hit the rim to smash', at);
    const ring = RINGS[r.board.ring];
    const { ball } = r;
    if (ball.bands && !e.trick) return this.say('Dark sky', 'No points. You just used that band', at);
    if (ball.brim && !e.trick) return this.say('Spilt', 'No points. Too many drops', at);
    const flew = r.dropping?.event.slam.flown.length ?? 0;
    const race = r.finish, seconds = (steps: number) => `${(steps / HZ).toFixed(2)} s`;
    const gong = r.gong && e.banked ? r.gong.metal : -1;
    const trick = ball.orbits ? `${r.slipped} electrons` : gong >= 0 ? `${['bronze', 'silver', 'golden'][gong]} gong` : race ? (race.place === 1 ? `first by ${seconds(race.ahead)}` : race.ahead ? `${PLACES[race.place - 1]}, ${race.behind ? `${seconds(race.behind)} behind` : 'by a hair'}` : 'last') : ball.launches ? `${flew} ${flew === 1 ? 'ball' : 'balls'} sent flying` : ball.claps ? `${r.clapped.length} ${r.clapped.length === 1 ? 'clap' : 'claps'}` : ball.shoal ? `${ball.shoal.indexOf(e.trick)} fish` : ball.hoops ? `${['wide', 'middle', 'small'][r.jumped]} hoop` : ball.leaps ? `leap of ${r.leaping?.leap.far}` : ball.dribble ? 'off the floor' : ball.buzzer ? 'shot clock' : ball.puffs ? 'size' : ball.windy ? 'wind' : ball.brim ? 'full bowl' : ball.bands ? 'aurora' : ball.flyby ? 'close pass' : ball.logs ? `${r.falling?.lay.long} logs joined` : ball.frosts ? `${r.smashed} frozen ${r.smashed === 1 ? 'string' : 'strings'} smashed` : ball.eclipse ? (r.leapt?.covered === 2 ? `leap of ${r.leapt.steps} onto the sun` : 'edge of the sun') : ball.shells ? `${ball.shells.indexOf(e.trick)} ${e.trick > ball.shells[1]! ? 'fireworks' : 'firework'}` : ball.stars ? `${ball.stars.indexOf(e.trick)} strings in the star` : ball.current ? `${ball.current.indexOf(e.trick) + 1} ${e.trick > 3 ? 'strings' : 'string'} in the bolt` : ball.knocks ? 'black hole' : ball.skims ? (r.skips.length > 1 ? `${r.skips.length} skips` : 'one skip') : ball.straight ? `${r.glances} bounces` : 'called it';
    const lost = ball.brim ? e.crossed - r.drops : 0;
    // The way the guide showed is only kept by a clean shot
    const veered = !!ball.knocks && e.grade === 'rim' && !!r.sent && !r.roll?.potted && !!r.knock(Math.round(r.sent.vx * AIM_SCALE), Math.round(r.sent.vy * AIM_SCALE))?.potted;
    const extra = [ball.shoal && e.trick === 1 ? 'no fish' : '', ball.claps && e.trick === 1 ? 'met nobody' : '', ball.launches && !flew ? 'nobody to launch' : '', ball.hoops && e.trick === 1 ? 'no hoop' : '', r.leaping && !r.leaping.leap.caught ? 'too far for the puppy' : '', ball.logs && r.falling && !r.falling.lay.long ? 'no log bonus' : '', veered ? 'the rim knocked the ring off course' : '', r.slammed && e.grade !== 'rim' && r.streak ? 'streak saved' : '', lost > 0 ? `${lost} ${lost === 1 ? 'drop' : 'drops'} lost off the rim` : '', ball.puffs && e.grade === 'rim' && r.trick > 1.5 ? 'off the rim, no size bonus' : '', e.prize ? `bonus +${number.format(e.prize)}` : '', e.trick > 1 ? `${trick} ×${Math.round(e.trick * 100) / 100}` : '', e.banked && gong < 0 ? `bank ×${BANK_BONUS}` : '', e.high ? `high arc ×${HIGH_BONUS}` : '', e.fast ? `fast ×${FAST_BONUS}` : '', e.threaded ? `knot ×${KNOT_BONUS}` : '', e.crossed && !ball.claps ? `${e.crossed} ${e.crossed === 1 ? 'string' : 'strings'}` : '', r.board.brave ? `harder ring ×${BRAVE_BONUS[r.mode]}` : '', ring.bonus > 1 ? `${ring.name.toLowerCase()} ×${ring.bonus}` : ''].filter(Boolean).join(', ');
    // A volley lands in quick succession, so the words count it up
    const landed = r.volley.filter((f) => f.state === 'in').length;
    const title = ball.orbits && e.trick >= ball.orbits.pay[4]! ? `${e.trick > ball.orbits.pay[4]! ? 'Split the atom!' : 'Electric!'} ${number.format(e.points)}` : gong === 2 ? `Bong! ${number.format(e.points)}` : e.prize ? `All three! ${number.format(r.haul)}` : landed > 1 ? `Two in ${number.format(r.haul)}` : `${e.buzzer ? 'Buzzer beater' : r.slammed && e.grade !== 'rim' ? 'Slam dunk' : r.roll?.potted ? 'Potted!' : ball.current && e.trick > 1 ? 'Lightning!' : r.leapt?.covered === 2 ? 'Eclipse!' : r.smashed > 1 ? 'Shattered!' : ball.flyby && e.trick >= ball.flyby.bands[0]![1] ? 'Skimmed!' : r.falling?.lay.full ? 'Dam!' : r.leaping?.leap.caught && r.leaping.leap.far > 3 ? (r.leaping.leap.far > 4 ? 'Super dog!' : 'Good dog!') : ball.shoal && e.trick >= ball.shoal[3]! ? (e.trick >= ball.shoal[4]! ? 'Feeding frenzy!' : 'Big bite!') : ball.claps && r.clapped.length > 3 ? (r.clapped.length > 4 ? 'High five!' : 'Four hands!') : race && race.place === 1 ? (photo(race) ? 'Photo finish!' : 'First!') : race && photo(race) ? 'So close!' : flew > 3 ? (flew > 4 ? 'Lift-off!' : 'Big slam!') : ball.hoops && r.jumped === 2 ? 'Through the fire!' : ball.shells && e.trick >= ball.shells[3]! ? (e.trick >= ball.shells[5]! ? 'Grand finale!' : 'Fireworks!') : ball.stars && e.trick >= ball.stars[ball.stars.length - 1]! ? 'Full star!' : GRADES[e.grade]} ${number.format(e.points)}${e.saved ? ' saved' : ''}`;
    this.say(title, extra, at);
  }
  /** The gong rang, but the ball missed the ring. */
  hum(r: Round, points: number, at: { x: number; y: number }): void {
    this.rolling++;
    $('score').textContent = number.format(r.score);
    this.say(`+${number.format(points)}`, 'You hit the gong, but not the ring', at);
  }
  /** An electron was knocked loose, but the ball missed the ring. */
  loose(r: Round, points: number, at: { x: number; y: number }): void {
    this.rolling++;
    $('score').textContent = number.format(r.score);
    this.say('Zapped', `+${number.format(points)} for the electron`, at);
  }
  /** A label that stays by the ball: what a shot is worth right now, or what the pig is holding. A warning is orange and bad news is red. */
  tag(text: string, at: { x: number; y: number } | null, size = 1, news: '' | 'warn' | 'bad' = ''): void {
    const e = $('pay'), now = at ? text : '';
    // It moves with what it belongs to, even when the words stay the same
    const place = at ? `${Math.round(at.x)} ${Math.round(at.y)} ${size}` : '';
    if (e.textContent === now && e.dataset.at === place) return;
    e.dataset.at = place;
    e.textContent = now;
    e.className = news;
    if (at) Object.assign(e.style, { left: `${Math.min(view.width - Math.max(84, text.length * 6 + 10), at.x)}px`, top: `${Math.min(view.height - 20, at.y)}px`, scale: String(size) });
  }
  /** What each band of the sky pays, written in the sky itself. The one being aimed at stands out. */
  bands(glow: readonly number[] | null, inReach: ReadonlySet<number>, aimed: number, at: (band: number) => { x: number; y: number }): void {
    const box = $('bands'), key = glow ? `${glow.join()} ${[...inReach].join()} ${aimed} ${view.width} ${view.height}` : '';
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.replaceChildren(...(glow ?? []).map((g, i) => {
      const e = document.createElement('b'), { x, y } = at(i);
      e.textContent = g ? `×${g}` : 'Dark';
      e.className = i === aimed ? 'on' : `${g ? '' : 'dark'} ${inReach.has(i) ? '' : 'far'}`;
      Object.assign(e.style, { left: `${x}px`, top: `${y}px` });
      return e;
    }));
  }
  /** What each place in the sky or on the grass pays, for the player to see before aiming. The biggest are gold and the one being aimed at grows. Those this sky has next to no way to are faint. Nothing stands where there is nothing to win. */
  signs(pays: readonly number[] | null, aimed = -1, big = 0, at: (place: number) => { x: number; y: number } = () => ({ x: 0, y: 0 }), faint: readonly boolean[] = [], stamped = false): void {
    const box = $('signs'), first = at(0), key = pays ? `${pays.join()} ${view.width} ${view.height}` : '', where = pays ? `${key} ${first.x.toFixed(1)} ${first.y.toFixed(1)}` : '';
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.dataset.aimed = '';
      box.replaceChildren(...(pays ?? []).map((n) => {
        const e = document.createElement('b');
        e.textContent = n ? `×${n}` : '';
        return e;
      }));
    }
    // Some of them ride on something that moves
    if (box.dataset.at !== where) {
      box.dataset.at = where;
      ([...box.children] as HTMLElement[]).forEach((e, i) => {
        const { x, y } = at(i);
        // The narrowest screens cut off the far left of the court
        Object.assign(e.style, { left: `${Math.max(26, x)}px`, top: `${y}px` });
      });
    }
    const look = `${aimed} ${faint.map(Number).join('')} ${stamped}`;
    if (!pays || box.dataset.aimed === look) return;
    box.dataset.aimed = look;
    [...box.children].forEach((e, i) => (e.className = `${faint[i] ? 'faint' : pays[i]! >= big ? 'big' : ''} ${i === aimed ? 'on' : ''} ${stamped ? 'stamped' : ''}`));
  }
  /** The pig broke. The score rolls up to what it paid. */
  smash(r: Round, e: Extract<SimEvent, { type: 'smash' }>, at: { x: number; y: number }): void {
    const paid = number.format(e.points), saved = number.format(e.saved);
    if (e.how === 'planned') this.say(`Smashed! ${paid}`, 'every point paid', at);
    else if (e.how === 'accident') this.say('Broken', `${paid} of ${saved} left`, at);
    else this.say('All lost', `${saved} gone`, at);
    this.streak(r);
    this.lives(r);
    const from = performance.now(), before = r.score - e.points, over = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 520, roll = ++this.rolling;
    const step = () => {
      if (roll !== this.rolling) return;
      const k = Math.min(1, (performance.now() - from) / over);
      $('score').textContent = number.format(Math.round(before + e.points * (1 - (1 - k) ** 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    step();
  }
  /** Big words at a place on the court. */
  say(title: string, detail: string, at: { x: number; y: number }): void {
    const pop = $('pop');
    pop.innerHTML = `<b>${title}</b>${detail ? `<span>${detail}</span>` : ''}`;
    // Long lines stay on the screen, whole
    const half = Math.max(130, pop.offsetWidth / 2 + 14);
    pop.style.left = `${Math.max(half, Math.min(view.width - half, at.x))}px`;
    // Near the left edge, stay below the score and streak
    pop.style.top = `${Math.max(at.x < 330 ? 128 : 64, at.y)}px`;
    pop.classList.remove('on');
    void pop.offsetWidth;
    pop.classList.add('on');
    clearTimeout(this.popTimer);
    this.popTimer = window.setTimeout(() => pop.classList.remove('on'), 1200);
  }
  /** Names a changed ring as it arrives, just below it. */
  ringName(r: Round, at: { x: number; y: number }): void {
    const e = $('ring-name'), ring = RINGS[r.board.ring];
    e.classList.remove('on');
    if (!ring.name) return;
    e.textContent = ring.bonus > 1 ? `${ring.name} ×${ring.bonus}` : ring.name;
    e.style.left = `${Math.max(80, Math.min(view.width - 80, at.x))}px`;
    e.style.top = `${at.y}px`;
    void e.offsetWidth;
    e.classList.add('on');
  }
  missed(r: Round): void {
    this.streak(r);
    this.lives(r);
  }
  pull(p: Pull | null): void {
    const g = $<SVGGElement>('pull');
    g.style.opacity = p?.live ? '1' : '0';
    if (!p) return;
    $('pull-line').setAttribute('d', `M${p.fromX} ${p.fromY}L${p.toX} ${p.toY}`);
    for (const [id, x, y] of [['pull-from', p.fromX, p.fromY], ['pull-to', p.toX, p.toY]] as const) {
      $(id).setAttribute('cx', String(x));
      $(id).setAttribute('cy', String(y));
    }
    $('pull-from').setAttribute('r', String(8 + p.power * 10));
  }

  results(r: Round, before: number, best: boolean, versus: Versus | null, mine: Challenge | null): void {
    const s = r.stats;
    const gap = r.score - (versus?.run.score ?? 0), by = number.format(Math.abs(gap));
    const [mineName, theirs] = [r.ball.name, versus?.ball];
    this.markBalls(r.ball.id, r.mode);
    $('final').textContent = number.format(r.score);
    $('verdict').textContent = theirs
      ? theirs === mineName ? (gap > 0 ? `${by} better than last time, on the same rings` : gap ? `${by} short of last time, on the same rings` : 'Exactly the same score as last time')
        : gap > 0 ? `${mineName} beat ${theirs} by ${by} on the same rings` : gap ? `${theirs} still leads by ${by} on these rings` : `${mineName} and ${theirs} tie on these rings`
      : versus
      ? gap > 0 ? `You beat your friend by ${by}` : gap ? `${by} short of your friend` : 'A dead heat with your friend'
      : !r.score ? 'No makes this time' : best ? (before ? `New best with ${r.ball.name}, up from ${number.format(before)}` : `Your first score with ${r.ball.name} in this mode`) : `Best with ${r.ball.name} in ${MODES[r.mode]}: ${number.format(before)}`;
    // Time ran out with savings inside
    if (r.pot) $('verdict').textContent += `. ${number.format(r.pot)} was still in the pig`;
    const rows: [string, string][] = [
      ['Made', `${s.makes} of ${s.throws}`],
      ['Swishes', String(s.swishes)],
      ['Best streak', String(s.bestStreak)],
      ['Knots', String(s.knots)],
      r.ball.tap === 'slam' ? ['Slams', String(s.slams)] : r.ball.shoal ? ['Biggest bite', `${s.shoal} fish`] : r.ball.hoops ? ['Small hoops', String(s.smallest)] : r.ball.claps ? ['Most claps', String(s.claps)] : r.ball.launches ? ['Most launched', String(s.launched)] : r.ball.races ? ['Races won', String(s.wins)] : r.ball.orbits ? ['Most electrons', String(s.electrons)] : r.ball.gong ? ['Gongs', s.golds ? `${s.gongs}, ${s.golds} gold` : String(s.gongs)] : r.ball.fattens ? ['Smashed', String(s.smashes)] : r.ball.knocks ? ['Potted', String(s.potted)] : r.ball.current ? ['Lightning', String(s.strikes)] : r.ball.shells ? ['Biggest bang', String(s.bang)] : r.ball.stars ? ['Stars', String(s.starred)] : r.ball.eclipse ? ['Eclipses', String(s.eclipses)] : r.ball.logs ? ['Longest row', String(s.dam)] : r.ball.leaps ? ['Longest leap', String(s.farthest)] : r.ball.flyby ? ['Close passes', String(s.passes)] : r.ball.frosts ? ['Ice smashed', String(s.shattered)] : r.ball.skims ? ['Skips', String(s.skips)] : ['Bank shots', String(s.banks)],
      ['High arcs', String(s.highs)],
      ['Fast shots', String(s.fasts)],
      ['Most strings', String(s.mostCrossed)],
    ];
    $('stats').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const f = this.act.report();
    $('frames').textContent = `${f.engine}, ${f.fps} fps, slowest 5% at ${f.p95} ms, quality ${f.quality}`;
    this.link = `${location.origin}${location.pathname}${mine ? `#c=${encode(mine)}` : ''}`;
    $('share').textContent = mine ? 'Challenge a friend' : 'Share';
    this.picture = { strings: [...r.drawing], started: performance.now() };
    this.show('results');
    this.drawPicture();
  }

  /** Draws the strings of the whole round, one after another. */
  private drawPicture(): void {
    const p = this.picture;
    if (!p) return;
    const canvas = $<HTMLCanvasElement>('picture'), dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(canvas.offsetWidth * dpr), h = Math.round(canvas.offsetHeight * dpr);
    if (w && h && (canvas.width !== w || canvas.height !== h)) {
      canvas.width = w;
      canvas.height = h;
    }
    const g = canvas.getContext('2d');
    if (!g || !w) return;
    // Fit the strings to the frame, whatever shape the round made
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const { points } of p.strings) for (let i = 0; i < points.length; i += 2) {
      x0 = Math.min(x0, points[i]!); x1 = Math.max(x1, points[i]!);
      y0 = Math.min(y0, points[i + 1]!); y1 = Math.max(y1, points[i + 1]!);
    }
    const k = Math.min((w * 0.94) / (x1 - x0), (h * 0.8) / (y1 - y0));
    const left = (w - (x0 + x1) * k) / 2, base = (h + (y0 + y1) * k) / 2;
    const age = (performance.now() - p.started) / 1000, each = Math.min(0.12, 2.4 / Math.max(1, p.strings.length));
    g.clearRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = g.lineJoin = 'round';
    const [r1, g1, b1] = this.themeNow.colours.grain, [r2, g2, b2] = this.themeNow.colours.grainAlt;
    p.strings.forEach((s, i) => {
      const shown = Math.max(0, Math.min(1, (age - i * each) / 0.5));
      if (!shown) return;
      const n = Math.max(2, Math.round((s.points.length / 2) * shown)), t = s.note / 9;
      const tint = [r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t].map((v) => Math.round(Math.min(1, v) ** 0.4545 * 255)).join(' ');
      g.beginPath();
      for (let j = 0; j < n; j++) g.lineTo(left + s.points[j * 2]! * k, base - s.points[j * 2 + 1]! * k);
      for (const [width, alpha] of [[10, 0.05], [4, 0.13], [1.3, 0.55]] as const) {
        g.strokeStyle = `rgb(${tint} / ${alpha})`;
        g.lineWidth = width * dpr;
        g.stroke();
      }
    });
    if (age < p.strings.length * each + 0.6) requestAnimationFrame(() => this.drawPicture());
  }
  redraw(): void {
    this.drawPicture();
  }

  private async share(): Promise<void> {
    const text = `I scored ${$('final').textContent} in Skyharp. Same rings, same ball. Beat me.`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: 'Skyharp', text, url: this.link });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    await this.copy(this.link, $('share'));
  }
  private async copy(text: string, button: HTMLElement): Promise<void> {
    const was = button.textContent;
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Could not copy';
    }
    setTimeout(() => (button.textContent = was), 1600);
  }
}
