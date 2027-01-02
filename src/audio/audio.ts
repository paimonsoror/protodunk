/** All sound is made here from simple waves, so there is nothing to download. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
const LOWEST = 196;
const pitch = (note: number) => LOWEST * 2 ** (SCALE[Math.max(0, Math.min(9, note))]! / 12);

export class Audio {
  private ctx: AudioContext | null = null;
  private out: AudioNode | null = null;
  private hiss: AudioBuffer | null = null;
  on = true;

  /** Opening the sound output can take most of a second, so do it while the game loads. It stays silent until a touch wakes it. */
  prepare(): void {
    if (!this.on || this.ctx) return;
    try {
      this.build();
      this.sleep();
    } catch {
      // The first touch tries again
      this.ctx = null;
    }
  }
  /** Browsers only allow sound after a touch, so call this from one. */
  wake(): void {
    if (!this.on) return;
    try {
      if (!this.ctx) this.build();
      if (this.ctx!.state !== 'running') void this.ctx!.resume();
    } catch {
      this.on = false;
    }
  }
  sleep(): void {
    void this.ctx?.suspend();
  }

  private build(): void {
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    // If the phone's sound output fails, start again on the next touch
    ctx.addEventListener('error', () => {
      if (this.ctx === ctx) this.ctx = null;
    });
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.ratio.value = 6;
    limit.connect(ctx.destination);
    const dry = ctx.createGain();
    dry.gain.value = 0.8;
    dry.connect(limit);
    // A long, soft echo gives the strings a sky to ring in
    const length = Math.floor(ctx.sampleRate * 2.2);
    const room = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = room.getChannelData(c);
      for (let i = 0; i < length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3.2;
    }
    const echo = ctx.createConvolver();
    echo.buffer = room;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    dry.connect(echo).connect(wet).connect(limit);
    this.out = dry;
    this.hiss = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
    const h = this.hiss.getChannelData(0);
    for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
  }
  private get ready(): boolean {
    return this.on && this.ctx?.state === 'running';
  }

  private ring(freq: number, seconds: number, volume: number, partials: readonly (readonly [number, number])[], delay = 0): void {
    if (!this.ready) return;
    const ctx = this.ctx!, t = ctx.currentTime + delay;
    for (const [multiple, share] of partials) {
      const wave = ctx.createOscillator(), level = ctx.createGain();
      const life = seconds / Math.sqrt(multiple);
      wave.frequency.value = freq * multiple;
      level.gain.setValueAtTime(0, t);
      level.gain.linearRampToValueAtTime(volume * share, t + 0.004);
      level.gain.exponentialRampToValueAtTime(0.0001, t + life);
      wave.connect(level).connect(this.out!);
      wave.start(t);
      wave.stop(t + life + 0.02);
    }
  }
  private air(from: number, to: number, seconds: number, volume: number, delay = 0): void {
    if (!this.ready) return;
    const ctx = this.ctx!, t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.hiss;
    f.type = 'bandpass';
    f.Q.value = 0.9;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + seconds);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + seconds * 0.3);
    g.gain.linearRampToValueAtTime(0, t + seconds);
    s.connect(f).connect(g).connect(this.out!);
    s.start(t);
    s.stop(t + seconds);
  }

  pluck(note: number, volume = 0.2, delay = 0): void {
    this.ring(pitch(note), 1.9, volume, [[1, 1], [2.002, 0.45], [3.006, 0.22], [4.01, 0.1], [5.02, 0.05]], delay);
  }
  chord(a: number, b: number): void {
    [a, b].forEach((n, i) => {
      this.pluck(n, 0.2, i * 0.03);
      this.ring(pitch(n) * 2, 2.6, 0.09, [[1, 1], [1.5, 0.5], [2.005, 0.3]], 0.06 + i * 0.05);
    });
  }
  throwBall(power: number): void {
    this.air(300, 900, 0.16, 0.05 + power * 0.1);
  }
  /** The panel is a sounding board: a low, woody boom with a bright edge. */
  bank(): void {
    this.ring(147, 0.7, 0.26, [[1, 1], [1.98, 0.5], [2.9, 0.3], [5.4, 0.12]]);
  }
  /** A fast shot tears away. */
  rush(): void {
    this.air(700, 3200, 0.22, 0.24);
  }
  /** A high arc rings as it nears the top. */
  rise(): void {
    this.ring(1318, 0.9, 0.06, [[1, 1], [1.5, 0.6], [2.004, 0.3]]);
  }
  swish(note: number, perfect: boolean): void {
    this.air(1500, 4200, 0.3, 0.3);
    this.pluck(note, 0.22);
    if (perfect) this.ring(pitch(note) * 1.5, 1.8, 0.1, [[1, 1], [2.003, 0.4]], 0.05);
  }
  rim(speed: number): void {
    this.ring(610, 0.45, Math.min(0.2, 0.03 + speed * 0.02), [[1, 1], [1.51, 0.7], [2.33, 0.5], [3.71, 0.25]]);
  }
  /** A straight ball off the edge: a glassy ping, higher each time. */
  glance(count: number): void {
    this.ring(520 * [1, 1, 1.25, 1.5, 2][count]!, 0.5, 0.2, [[1, 1], [2.76, 0.4], [5.4, 0.15]]);
  }
  thud(): void {
    this.ring(150, 0.22, 0.2, [[1, 1], [1.6, 0.3]]);
  }
  /** The ball hits a wall of air: a slap, and the rush of it going down. */
  slam(): void {
    this.ring(196, 0.18, 0.26, [[1, 1], [1.6, 0.5], [2.7, 0.3]]);
    this.air(3600, 500, 0.26, 0.3);
  }
  /** A slam goes in: the whole ring booms. */
  dunk(): void {
    this.ring(62, 0.8, 0.4, [[1, 1], [1.9, 0.5], [3.1, 0.2]]);
    this.ring(610, 0.7, 0.16, [[1, 1], [1.51, 0.7], [2.33, 0.4]], 0.02);
  }
  /** Firecracker: a crack, then a low boom. */
  blast(): void {
    this.air(5200, 160, 0.38, 0.5);
    this.ring(52, 0.9, 0.42, [[1, 1], [1.7, 0.6], [2.9, 0.3]]);
  }
  /** A wrong call: every string snaps at once. */
  snap(): void {
    [9, 6, 4, 2].forEach((n, i) => this.ring(pitch(n) * 0.94, 0.16, 0.12, [[1, 1], [1.41, 0.7], [2.2, 0.4]], i * 0.045));
  }
  /** A coin drops into the pig. The fuller it is, the higher it rings. */
  coin(share: number): void {
    const f = 1480 * (1 + share * 0.5);
    this.ring(f, 0.35, 0.09, [[1, 1], [2.76, 0.5]], 0.09);
    this.ring(f * 1.335, 0.7, 0.09, [[1, 1], [2.76, 0.4]], 0.16);
  }
  /** Breaking china, then coins if any were saved. */
  smash(coins: number): void {
    this.air(6400, 900, 0.3, 0.42);
    this.ring(196, 0.25, 0.3, [[1, 1], [1.7, 0.5]]);
    [2093, 2637, 3322, 2349].forEach((f, i) => this.ring(f, 0.22, 0.07, [[1, 1], [1.53, 0.7], [2.41, 0.4]], i * 0.035));
    for (let i = 0; i < coins; i++) this.ring(1480 * (1 + ((i * 7) % 5) * 0.12), 0.4, 0.06, [[1, 1], [2.76, 0.5]], 0.1 + i * 0.055 + (i % 3) * 0.012);
  }
  /** The hammer goes up, or back down. */
  /** The rings trade places: two bell notes, up one way and down the other. */
  swap(over: boolean): void {
    this.ring(over ? 784 : 1175, 0.35, 0.1, [[1, 1], [2.01, 0.4], [3.9, 0.12]]);
    this.ring(over ? 1175 : 784, 0.5, 0.1, [[1, 1], [2.01, 0.4], [3.9, 0.12]], 0.07);
  }
  /** One ball of a volley clicks into place, higher each time. */
  load(index: number): void {
    this.ring([392, 494, 587][index] ?? 587, 0.3, 0.13, [[1, 1], [2.4, 0.4], [4.1, 0.2]]);
  }
  leave(index: number): void {
    this.air(300 + index * 120, 1000 + index * 350, 0.15, 0.13);
    this.ring([196, 247, 294][index] ?? 294, 0.4, 0.1, [[1, 1], [2, 0.4]]);
  }
  /** A string joins the storm: a buzz, higher for the mast than for the cloud. */
  zap(side: number): void {
    const f = side === 3 ? 1480 : side === 2 ? 1110 : 740;
    this.ring(f, 0.16, 0.07, [[1, 1], [1.03, 0.9], [2.51, 0.5], [3.97, 0.4]]);
    this.air(5200, 2400, 0.1, 0.07);
  }
  /** Frost creeps over strings: a few tiny glassy ticks for each. */
  frost(strings: number): void {
    for (let i = 0; i < 3 + strings * 2; i++) this.ring(2600 + ((i * 731) % 1900), 0.09, 0.028, [[1, 1], [2.71, 0.4]], 0.04 + i * 0.045);
    this.air(6500, 3600, 0.35, 0.05);
  }
  /** The ball hits ice: a hard, bright tick, higher for each one. */
  crack(count: number): void {
    this.ring(1500 * 1.19 ** count, 0.12, 0.16, [[1, 1], [2.76, 0.7], [5.4, 0.4]]);
    this.air(7000, 3000, 0.06, 0.14);
  }
  /** The ice bursts: a crash, and splinters that tinkle down for longer the more there was. */
  shatter(strings: number): void {
    this.air(8200, 1800, 0.28, 0.24 + strings * 0.06);
    this.ring(196, 0.3, 0.2, [[1, 1], [1.5, 0.5], [2.67, 0.4]]);
    for (let i = 0; i < 6 + strings * 5; i++) this.ring(4300 - i * 90 + ((i * 1277) % 1500), 0.16, 0.07 / (1 + i * 0.05), [[1, 1], [2.76, 0.5]], 0.02 + i * 0.032 + ((i * 7) % 5) * 0.006);
  }
  /** The moon moves on, a soft bell for each step. Covering the sun answers with a low swell, and a long leap with a shimmer above it. */
  moon(steps: number, covered: number): void {
    for (let i = 0; i < steps; i++) this.ring(330 * 1.1225 ** i, 0.5, 0.07, [[1, 1], [2.76, 0.3]], i * 0.07);
    if (!covered) return;
    const at = 0.2 + steps * 0.07;
    (covered > 1 ? [65, 98, 131, 196] : [131, 196]).forEach((f, i) => this.ring(f, 1 + steps * 0.22, 0.24 - i * 0.04, [[1, 1], [2.003, 0.5], [3.01, 0.2]], at + i * 0.05));
    if (covered > 1) [784, 988, 1175, 1568, 1976].slice(0, steps).forEach((f, i) => this.ring(f, 1.5, 0.05, [[1, 1], [2.005, 0.3]], at + 0.22 + i * 0.08));
  }
  /** An animal's voice: a buzz through two hollows, sliding from one pitch to the next. The hollows of a small dog are high. */
  private voice(from: number, top: number, to: number, seconds: number, volume: number, delay = 0, hollows: readonly [number, number] = [950, 2500]): void {
    if (!this.ready) return;
    const ctx = this.ctx!, t = ctx.currentTime + delay, wave = ctx.createOscillator(), level = ctx.createGain();
    wave.type = 'sawtooth';
    wave.frequency.setValueAtTime(from, t);
    wave.frequency.exponentialRampToValueAtTime(top, t + seconds * 0.3);
    wave.frequency.exponentialRampToValueAtTime(to, t + seconds);
    level.gain.setValueAtTime(0, t);
    level.gain.linearRampToValueAtTime(volume, t + seconds * 0.12);
    level.gain.linearRampToValueAtTime(volume * 0.7, t + seconds * 0.5);
    level.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    for (const [at, share] of [[hollows[0], 1], [hollows[1], 0.55]] as const) {
      const hollow = ctx.createBiquadFilter(), part = ctx.createGain();
      hollow.type = 'bandpass';
      hollow.frequency.value = at;
      hollow.Q.value = 2.6;
      part.gain.value = share;
      wave.connect(hollow).connect(part).connect(level);
    }
    level.connect(this.out!);
    wave.start(t);
    wave.stop(t + seconds + 0.02);
  }
  /** The puppy has the ball: a yip, higher for a longer leap, and after a very long one it cannot stop. */
  bark(far: number): void {
    const v = 0.3 + far * 0.04;
    for (let i = 0; i < (far > 4 ? 4 : far > 3 ? 3 : far > 1 ? 2 : 1); i++) {
      const at = i * 0.17 + (i > 1 ? 0.12 : 0);
      this.voice(330 + far * 26, 620 + far * 60 + i * 30, 300 + far * 20, 0.12, v, at);
      this.air(1900, 900, 0.07, 0.06, at);
    }
    if (far > 3) [523, 659, 784, 1047].slice(0, far - 1).forEach((f, i) => this.ring(f, 1.1, 0.09, [[1, 1], [2.005, 0.35], [3.01, 0.12]], 0.06 + i * 0.07));
  }
  /** It snapped at air. */
  whimper(): void {
    this.voice(760, 900, 560, 0.3, 0.13);
    this.voice(700, 780, 430, 0.42, 0.11, 0.3);
  }
  /** The shark charges through the fish: a rush of water, and a bubble for each one, every one higher than the last. */
  bite(fish: number): void {
    this.air(420 + fish * 60, 2100 + fish * 500, 0.24 + fish * 0.05, 0.14 + fish * 0.035);
    for (let i = 0; i < fish; i++) {
      this.ring(392 * 1.189 ** (i * 1.5), 0.16, 0.13, [[1, 1], [1.5, 0.35], [2.01, 0.3]], 0.03 + i * 0.075);
      this.air(1500 + i * 420, 2900 + i * 500, 0.06, 0.05, 0.03 + i * 0.075);
    }
    if (fish > 3) this.ring(65, 0.9, 0.3, [[1, 1], [1.5, 0.45], [2.02, 0.3]], 0.05);
  }
  /** Through a burning hoop: the smaller it is, the more the flames roar. */
  blaze(which: number): void {
    this.air(320 + which * 160, 1700 + which * 900, 0.34 + which * 0.1, 0.2 + which * 0.06);
    this.air(5200, 1400, 0.22, 0.06 + which * 0.02, 0.05);
    [392, 523, 784].slice(0, which + 1).forEach((f, i) => this.ring(f, 0.55 + which * 0.2, 0.09, [[1, 1], [2.005, 0.35], [3.01, 0.12]], 0.05 + i * 0.07));
  }
  /** A ball slams down on the seesaw: a thump of wood, and a spring for each ball that flies off, every one higher than the last. */
  launch(flown: number): void {
    this.air(1100, 140, 0.13, 0.34 + flown * 0.05);
    this.ring(88, 0.36, 0.36, [[1, 1], [1.62, 0.5], [2.75, 0.3], [4.3, 0.15]]);
    for (let i = 0; i < flown; i++) {
      const at = 0.05 + i * 0.07, f = 247 * 1.189 ** (i * 1.5);
      this.voice(f, f * 1.9, f * 1.5, 0.17, 0.07, at);
      this.ring(f * 2, 0.34, 0.1, [[1, 1], [2.01, 0.4], [3.02, 0.15]], at + 0.02);
    }
    if (flown > 3) [523, 659, 784, 1047, 1319].slice(0, flown).forEach((f, i) => this.ring(f, 1.3, 0.08, [[1, 1], [2.005, 0.35]], 0.4 + i * 0.06));
  }
  /** When the last clap was heard. Claps that come too close together wait for each other, or five would sound like one. */
  private clapped = 0;
  /** Two hands slap: three quick cracks and the room behind them. Each clap in a row is brighter. All of them together start a cheer. */
  clap(count: number, all: boolean): void {
    if (!this.ready) return;
    const now = this.ctx!.currentTime, wait = count < 2 ? 0 : Math.max(0, this.clapped + 0.095 - now), up = 1 + count * 0.09;
    this.clapped = now + wait;
    for (const [late, loud] of [[0, 0.3], [0.011, 0.34], [0.024, 0.5]] as const) this.air(1500 * up, 1150 * up, 0.035, loud, wait + late);
    this.air(1250 * up, 800, 0.16, 0.2, wait + 0.03);
    this.ring([392, 523, 659, 784, 1047][Math.min(4, count - 1)]!, 0.7, 0.1 + count * 0.012, [[1, 1], [2.004, 0.4], [3.01, 0.15]], wait + 0.02);
    if (!all) return;
    for (let i = 0; i < 26; i++) this.air(1100 + Math.random() * 1100, 900 + Math.random() * 500, 0.05, 0.16 * (1 - i / 34), wait + 0.14 + i * 0.045 + Math.random() * 0.05);
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.ring(f, 1.6, 0.08, [[1, 1], [2.005, 0.35]], wait + 0.12 + i * 0.06));
  }
  /** Six balls leave at once: a rush of air for each, one on top of the other. */
  away(): void {
    for (let i = 0; i < 6; i++) this.air(420 + i * 150, 1500 + i * 330, 0.22, 0.075, i * 0.018);
    this.ring(880, 0.16, 0.08, [[1, 1], [2, 0.3]]);
  }
  /** A racer flies through the ring: a zip, lower for each one that comes later. */
  passes(which: number): void {
    this.air(3100 - which * 320, 900, 0.1, 0.07);
    this.ring([784, 698, 587, 523, 440][which] ?? 440, 0.2, 0.07, [[1, 1], [2.01, 0.25]]);
  }
  /** The camera on the finish line. */
  shutter(): void {
    this.air(5600, 3400, 0.022, 0.3);
    this.air(4200, 2300, 0.03, 0.26, 0.075);
  }
  /** First gets a fanfare and a cheer, second two bright notes. */
  podium(place: number): void {
    if (place > 1) return [587, 784].forEach((f, i) => this.ring(f, 0.9, 0.09, [[1, 1], [2.005, 0.35]], 0.04 + i * 0.1));
    for (let i = 0; i < 24; i++) this.air(1100 + Math.random() * 1100, 900 + Math.random() * 500, 0.05, 0.13 * (1 - i / 32), 0.1 + i * 0.045 + Math.random() * 0.05);
    [[523, 0], [523, 0.11], [523, 0.22], [784, 0.34], [1047, 0.5]].forEach(([f, at]) => this.ring(f!, f === 523 ? 0.35 : 1.5, 0.11, [[1, 1], [2.005, 0.5], [3.01, 0.3], [4.02, 0.12]], at));
  }
  /** A gong: a thump of felt, then a tone that wavers, with a shimmer that swells above it. The bigger it is the lower it rings, and gold sings. */
  gong(metal: number, size: number): void {
    const f = [415, 220, 131][size]! * [0.89, 1, 1.12][metal]!, long = [1.9, 2.7, 3.4][size]!, loud = [0.2, 0.24, 0.27][size]!;
    const metallic = [[1, 1], [1.48, 0.7], [2.01, 0.6], [2.76, 0.5], [3.43, 0.34], [4.6, 0.22], [5.9, 0.12]] as const;
    this.air(700, 160, 0.07, 0.34);
    this.ring(f, long, loud, metallic);
    this.ring(f * 1.007, long * 0.9, loud * 0.5, metallic.slice(0, 4), 0.012);
    this.ring(f * 5.3, long * 0.7, 0.035 + metal * 0.012, [[1, 1], [1.21, 0.8], [1.47, 0.6]], 0.08);
    if (metal === 2) [784, 1175, 1568].forEach((n, i) => this.ring(n, 1.9, 0.075, [[1, 1], [2.005, 0.35]], 0.1 + i * 0.07));
  }
  /** One more electron joins: a small glass bell, a step higher each time. */
  electron(count: number): void {
    this.ring([440, 494, 587, 659, 784, 988][count - 1] ?? 988, 0.5, 0.045 + count * 0.006, [[1, 1], [2.01, 0.4], [3.02, 0.18]]);
  }
  /** All but one fly off. */
  scatter(): void {
    this.air(3800, 700, 0.4, 0.07);
    [784, 659, 494].forEach((f, i) => this.ring(f, 0.25, 0.03, [[1, 1], [2.01, 0.3]], i * 0.05));
  }
  /** Between the electrons: a rush of air, and a run of notes as long as there were electrons. */
  slipped(count: number): void {
    this.air(900, 4600, 0.2, 0.1 + count * 0.02);
    for (let i = 0; i < count; i++) this.ring([440, 494, 587, 659, 784, 988][i]! * 2, 0.5 + i * 0.12, 0.05 + i * 0.008, [[1, 1], [2.004, 0.35]], i * 0.042);
  }
  /** An electron throws the ball away: a harsh buzz that stutters, over a low thump. */
  shock(): void {
    this.air(7200, 1500, 0.16, 0.3);
    [0, 0.034, 0.061, 0.1, 0.15].forEach((at, i) => this.ring(1240 - i * 160, 0.06, 0.13 - i * 0.015, [[1, 1], [1.06, 0.9], [1.94, 0.6], [3.13, 0.5]], at));
    this.ring(92, 0.35, 0.3, [[1, 1], [1.5, 0.4]]);
  }
  /** One of the earlier shots goes home. */
  hush(): void {
    this.ring(330, 0.5, 0.07, [[1, 1], [2.01, 0.25]], 0.1);
    this.ring(262, 0.8, 0.07, [[1, 1], [2.01, 0.25]], 0.24);
  }
  /** Fur on a hot hoop. */
  sizzle(): void {
    this.air(7200, 3600, 0.32, 0.07, 0.04);
  }
  /** A lion roars: a deep, rough voice that swells and sinks. */
  roar(): void {
    this.voice(105, 168, 74, 0.85, 0.42, 0, [320, 880]);
    this.voice(79, 126, 55, 0.95, 0.34, 0.03, [260, 720]);
    this.air(420, 170, 0.8, 0.2, 0.04);
  }
  /** A log joins the row: a splash, then a wooden knock for every log in it, each higher than the last. */
  log(long: number): void {
    this.air(1300, 260, 0.2, 0.2);
    this.ring(150, 0.16, 0.2, [[1, 1], [1.6, 0.4]]);
    for (let i = 0; i < long; i++) this.ring(262 * 1.189 ** i, 0.13, 0.15, [[1, 1], [2.72, 0.5], [5.2, 0.22]], 0.09 + i * 0.065);
  }
  /** A log cracks: one dry crack. When it breaks there are two, and lower. */
  breakLog(through: boolean): void {
    this.air(4200, 700, 0.1, through ? 0.32 : 0.2);
    (through ? [0, 0.055] : [0]).forEach((at, i) => this.ring(190 - i * 45, 0.1, 0.26, [[1, 1], [1.61, 0.8], [2.9, 0.6], [4.7, 0.4]], at));
  }
  /** The dam bursts and the whole river comes down. */
  flood(): void {
    this.air(260, 2600, 1.2, 0.5);
    [55, 73, 98].forEach((f, i) => this.ring(f, 1.4, 0.34 - i * 0.06, [[1, 1], [1.5, 0.5], [2.02, 0.3]], 0.05 + i * 0.09));
    [392, 494, 587, 784, 988].forEach((f, i) => this.ring(f, 1.2, 0.1, [[1, 1], [2.005, 0.35], [3.01, 0.12]], 0.5 + i * 0.07));
  }
  /** The ball skims a planet. The closer it gets, the higher it sings: ring 2 is the widest and 0 the nearest. */
  skim(ring: number): void {
    const n = 2 - ring;
    [330, 494, 740].slice(n, n + 1).forEach((f) => this.ring(f, 0.5 + n * 0.25, 0.12 + n * 0.02, [[1, 1], [1.5, 0.5], [2.003, 0.4], [3.01, 0.15]]));
    this.air(500 + n * 500, 1500 + n * 1500, 0.22, 0.09 + n * 0.05);
    if (n === 2) [988, 1480].forEach((f, i) => this.ring(f, 0.9, 0.06, [[1, 1], [2.005, 0.3]], 0.07 + i * 0.07));
  }
  /** Metal on rock. */
  clang(speed: number): void {
    const v = Math.min(0.3, 0.1 + speed * 0.018);
    this.ring(412, 0.5, v, [[1, 1], [1.47, 0.8], [2.09, 0.6], [2.93, 0.5], [4.2, 0.3]]);
    this.ring(92, 0.35, v * 1.3, [[1, 1], [1.6, 0.4]]);
    this.air(900, 160, 0.3, v * 0.8);
  }
  /** The ball flies through a star: its strings ring out together, one after the other. */
  star(notes: readonly number[]): void {
    [...notes].sort((a, b) => a - b).forEach((n, i) => this.ring(pitch(n) * 2, 0.8 + notes.length * 0.15, 0.07, [[1, 1], [2.003, 0.45], [3.01, 0.15]], i * 0.045));
  }
  /** The ball lights a fuse: a hiss that climbs, and a few dry ticks. */
  fuse(): void {
    this.air(2600, 7600, 0.38, 0.16);
    [0, 0.06, 0.1, 0.19].forEach((at, i) => this.ring(3600 + ((i * 731) % 1300), 0.03, 0.05, [[1, 1], [1.7, 0.6]], at));
  }
  /** Fireworks, each at its own moment: a thump and a crack, deeper every time. Then the sparks crackle, for longer the more there were. */
  fireworks(at: readonly number[]): void {
    at.forEach((t, i) => {
      this.ring(74 - i * 6, 0.7 + i * 0.12, 0.36, [[1, 1], [1.62, 0.55], [2.7, 0.3]], t);
      this.air(5200, 260, 0.3, 0.34, t);
    });
    const last = Math.max(...at);
    for (let i = 0; i < 5 + at.length * 7; i++) this.ring(2700 + ((i * 1277) % 2600), 0.035, 0.05 / (1 + i * 0.03), [[1, 1], [1.83, 0.5]], last + 0.24 + i * 0.026 + ((i * 7) % 5) * 0.011);
  }
  /** Lightning is within reach: a few dry ticks from the cloud. */
  crackle(): void {
    [0, 0.05, 0.13, 0.17].forEach((at, i) => this.ring(2900 - i * 420, 0.035, 0.05, [[1, 1], [1.7, 0.7]], at));
  }
  /** Lightning: a crack, then thunder that rolls longer the more strings it ran through. */
  thunder(strings: number): void {
    this.air(9000, 700, 0.2, 0.6);
    this.ring(2350, 0.12, 0.2, [[1, 1], [1.37, 0.8], [1.93, 0.6]]);
    [58, 47, 41, 36, 33].slice(0, strings + 1).forEach((f, i) => this.ring(f, 0.9 + i * 0.25, 0.42 - i * 0.05, [[1, 1], [1.49, 0.6], [2.2, 0.35]], 0.05 + i * 0.17));
  }
  /** A stone skips off a string: a wet knock, and the string an octave up. Each one rings brighter. */
  skip(note: number, count: number): void {
    this.ring(380 + count * 90, 0.08, 0.3, [[1, 1], [2.4, 0.5], [4.1, 0.2]]);
    this.air(1500, 500, 0.16, 0.12);
    this.pluck(note + 7 * Math.min(count, 2), 0.2);
  }
  /** The ball knocks the ring on: the clack of two billiard balls, and a short roll. */
  clack(): void {
    this.ring(1850, 0.07, 0.22, [[1, 1], [1.57, 0.6], [2.8, 0.3]]);
    this.ring(720, 0.1, 0.18, [[1, 1], [1.7, 0.4]], 0.004);
    this.air(240, 120, 0.4, 0.12);
  }
  /** The ring goes down the black hole: a long fall, then a boom from far below. */
  pot(): void {
    [988, 784, 587, 440, 330, 247, 165, 110].forEach((f, i) => this.ring(f, 0.3, 0.05 + i * 0.012, [[1, 1], [2.01, 0.3]], 0.12 + i * 0.05));
    this.ring(49, 1.3, 0.45, [[1, 1], [2.02, 0.6], [3.1, 0.25]], 0.52);
    [587, 880, 1175].forEach((f, i) => this.ring(f, 1.3, 0.09, [[1, 1], [2.005, 0.35]], 0.6 + i * 0.06));
  }
  /** Two balls knock together, like wood. */
  bump(): void {
    this.ring(640, 0.12, 0.24, [[1, 1], [1.63, 0.6], [2.9, 0.3]]);
    this.ring(480, 0.16, 0.18, [[1, 1], [1.71, 0.5]], 0.02);
  }
  /** The whole volley went in. */
  allIn(): void {
    [587, 740, 880, 1175].forEach((f, i) => this.ring(f, 1.1, 0.13, [[1, 1], [2.005, 0.35], [3.01, 0.12]], i * 0.055));
  }
  /** The wind over a new sky, louder and higher the harder it blows. */
  gust(strength: number): void {
    this.air(180 + strength * 60, 420 + strength * 260, 0.7 + strength * 0.2, 0.05 + strength * 0.05);
  }
  /** Drops land in the bowl, one after another. The fuller it is, the higher they ring. */
  drops(count: number, level: number): void {
    for (let i = 0; i < count; i++) this.ring(520 * 2 ** ((level - count + i + 1) / 6), 0.22, 0.12, [[1, 1], [1.52, 0.35], [2.6, 0.15]], 0.06 + i * 0.09);
  }
  spill(): void {
    this.air(1800, 240, 0.5, 0.3);
    this.ring(196, 0.4, 0.16, [[1, 1], [1.19, 0.5]], 0.05);
  }
  pour(level: number): void {
    this.air(1100, 380, 0.25 + level * 0.07, 0.16);
    for (let i = 0; i < level; i++) this.ring(620 * 0.84 ** i, 0.14, 0.09, [[1, 1], [1.5, 0.4]], i * 0.07);
  }
  /** A band of sky flares: a soft bell chord, higher in the sky and fuller the brighter it was. */
  shimmer(band: number, glow: number): void {
    const f = [440, 554, 659][band] ?? 440;
    for (let i = 0; i < Math.min(5, glow); i++) this.ring(f * [1, 1.5, 2, 2.5, 3][i]!, 1.2 + glow * 0.12, 0.07, [[1, 1], [2.003, 0.3]], i * 0.05);
  }
  /** A dull knock on stone. */
  rock(speed: number): void {
    const loud = Math.min(0.3, 0.08 + speed * 0.02);
    this.ring(210, 0.14, loud, [[1, 1], [1.41, 0.7], [2.3, 0.4], [3.7, 0.2]]);
    this.air(900, 300, 0.12, loud * 0.8);
  }
  crumble(): void {
    this.air(700, 120, 0.6, 0.16);
  }
  hammer(up: boolean): void {
    this.ring(up ? 294 : 220, 0.3, 0.14, [[1, 1], [2.4, 0.5], [4.1, 0.2]]);
    if (up) this.ring(440, 0.4, 0.12, [[1, 1], [2.4, 0.4]], 0.08);
  }
  miss(): void {
    this.ring(98, 0.35, 0.16, [[1, 1], [1.19, 0.4]]);
  }
  tick(last: boolean): void {
    this.ring(last ? 880 : 587, 0.16, 0.1, [[1, 1], [2, 0.2]]);
  }
}
