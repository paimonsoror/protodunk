import '@fontsource-variable/familjen-grotesk';
import './ui/style.css';
import { Audio } from './audio/audio.ts';
import { Game } from './app/game.ts';
import { log, readLog } from './app/log.ts';
import { load } from './app/store.ts';
import { tuning } from './input/aim.ts';
import { Stage } from './render/stage.ts';
import { decode, verify } from './sim/replay.ts';
import { Ui } from './ui/ui.ts';

const flags = new URLSearchParams(location.search);

/** Phones only: hide the browser bars and hold the screen sideways, where the browser allows it. */
async function fillScreen(): Promise<void> {
  if (!matchMedia('(pointer: coarse)').matches || document.fullscreenElement || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) return;
  // iPhones and iPads allow neither. There the page turns itself, and fits inside the browser bars
  const { classList } = document.documentElement;
  if (classList.contains('turns')) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await (screen.orientation as ScreenOrientation & { lock?(o: string): Promise<void> }).lock?.('landscape');
  } catch {
    // Refused, as some browsers inside other apps do
    classList.add('turns');
    dispatchEvent(new Event('resize'));
    return;
  }
  // The lock is granted before the picture has turned. Wait for that, but never for long
  const flat = matchMedia('(orientation: landscape)');
  for (let i = 0; i < 12 && !flat.matches; i++) await new Promise((r) => setTimeout(r, 100));
  await new Promise((r) => setTimeout(r, 150));
}

/** Add ?tune to the address to adjust the feel on a real phone. Nothing here is saved. */
function showTuning(stage: Stage): void {
  const panel = document.createElement('form');
  panel.id = 'tuning';
  const slider = (label: string, key: keyof typeof tuning, min: number, max: number, step: number) => {
    const row = document.createElement('label'), input = document.createElement('input'), text = document.createElement('span');
    Object.assign(input, { type: 'range', min: String(min), max: String(max), step: String(step), value: String(tuning[key]) });
    const show = () => (text.textContent = `${label} ${tuning[key]}`);
    input.addEventListener('input', () => {
      tuning[key] = Number(input.value);
      show();
      log('tune', { [key]: tuning[key] });
    });
    show();
    row.append(text, input);
    panel.append(row);
  };
  slider('Pull length', 'pull', 100, 320, 10);
  slider('Guide length', 'guide', 0, 2, 0.25);
  const frames = document.createElement('p');
  panel.append(frames);
  setInterval(() => {
    const f = stage.report();
    frames.textContent = `${f.engine} ${f.fps} fps, slowest 5% ${f.p95} ms, quality ${f.quality}`;
  }, 500);
  document.body.append(panel);
}

async function start(): Promise<void> {
  const canvas = document.getElementById('sky-canvas') as HTMLCanvasElement;
  const saved = load();
  const audio = new Audio();
  audio.on = saved.sound;
  audio.prepare();
  // New graphics that never answer would leave the page loading for ever. Then it starts again, once, with the older kind
  const hung = flags.has('webgl') ? undefined : setTimeout(() => {
    flags.set('webgl', '');
    location.search = flags.toString();
  }, 8000);
  const stage = await Stage.create(canvas, flags.has('webgl'));
  clearTimeout(hung);
  stage.onQuality = (c) => log('quality', { ...c });
  let game: Game;
  const ui = new Ui({
    play: () => {
      audio.wake();
      game.play(fillScreen());
    },
    pause: () => game.pause(),
    resume: () => {
      game.resume(fillScreen());
    },
    title: () => game.toTitle(),
    ball: (id) => game.setBall(id),
    rematch: (id) => {
      audio.wake();
      history.replaceState(null, '', location.pathname + location.search);
      game.rematch(id, fillScreen());
    },
    mode: (m) => game.setMode(m),
    theme: (id) => game.setTheme(id),
    sound: (on) => game.setSound(on),
    dropChallenge: () => {
      game.dropChallenge();
      history.replaceState(null, '', location.pathname + location.search);
    },
    report: () => stage.report(),
    log: readLog,
  }, saved, flags.has('all'));
  game = new Game(stage, ui, audio, saved, canvas);

  const readLink = () => {
    const code = /^#c=([\w-]+)$/.exec(location.hash)?.[1];
    const c = code ? decode(code) : null;
    // The link must really produce the score it claims
    if (!c || !verify(c)) return;
    game.challenge = c;
    if (game.state !== 'play') game.toTitle();
    log('challenge', { score: c.score, ball: c.ballId });
  };
  readLink();
  addEventListener('hashchange', readLink);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) game.pause();
  });
  addEventListener('blur', () => game.pause());
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) game.pause();
  });
  addEventListener('resize', () => ui.redraw());
  // Android can already fill the screen, so it needs no offer to install
  addEventListener('beforeinstallprompt', (e) => e.preventDefault());
  if (flags.has('tune')) showTuning(stage);
  document.body.classList.add('ready');
  let lastTick = 0;
  const loop = (now: number) => {
    game.frame(now);
    lastTick = now;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  log('ready', { ms: Math.round(performance.now()), engine: stage.report().engine, webgpu: 'gpu' in navigator, secure: isSecureContext, screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, touch: navigator.maxTouchPoints });
  Object.assign(globalThis, { skyharp: { game, stage, get lastTick() { return lastTick; } } });
}

start().catch((e: unknown) => {
  console.error(e);
  document.body.classList.add('failed');
  document.getElementById('failed')!.textContent = 'The graphics could not start on this browser. Updating it may help.';
});
