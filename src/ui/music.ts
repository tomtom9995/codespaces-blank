import { t } from '../i18n';
import { getPref, setPref } from '../app/save';

export type MusicLevel = 'on' | 'quiet' | 'off';
const GAIN: Record<MusicLevel, number> = { on: 0.22, quiet: 0.09, off: 0 };
export const MUSIC_LABEL: Record<MusicLevel, string> = { on: t('🎵 Musik: an'), quiet: t('🎶 Musik: leise'), off: t('🔇 Musik: aus') };

/** What is going on, set by the game every few frames. */
export interface MusicMood {
  /** In-game hour (e.g. 11.5). */
  hour: number;
  /** 0..1 how full the restaurant is. */
  busy: number;
  /** Day over (report) or before opening: calm pads only. */
  closed: boolean;
  /** Club night downstairs (late evening thump). */
  club: boolean;
}

// Chord progressions (MIDI notes, rooted around C3) – day: light bossa, evening: jazzier, night: pads.
const DAY = [
  [48, 52, 55, 59], // Cmaj7
  [45, 48, 52, 55], // Am7
  [50, 53, 57, 60], // Dm7
  [43, 47, 50, 53], // G7
];
const EVENING = [
  [50, 53, 57, 60, 64], // Dm9
  [43, 47, 50, 53, 57], // G9
  [48, 52, 55, 59, 62], // Cmaj9
  [45, 48, 52, 55, 59], // Am9
];
const NIGHT = [
  [41, 45, 48, 52], // Fmaj7
  [48, 52, 55, 59], // Cmaj7
];
const PENTA = [0, 2, 4, 7, 9];

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/**
 * Procedural background music with WebAudio (no files): a soft electric
 * piano, bass, brushes and the odd melody note, following time of day and
 * how busy it is; a muffled club beat on club nights; short stingers.
 */
export class Music {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer = 0;
  private nextBeat = 0;
  private beat = 0;
  private bar = 0;
  private seed = 1;
  private mood: MusicMood = { hour: 12, busy: 0, closed: false, club: false };
  level: MusicLevel = parse(getPref('music'));

  get label(): string {
    return MUSIC_LABEL[this.level];
  }

  /** Call from a user gesture (iOS). */
  start(): void {
    if (this.level === 'off') return;
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        const ctx = new Ctor();
        this.ctx = ctx;
        this.out = ctx.createGain();
        this.out.gain.value = GAIN[this.level];
        this.filter = ctx.createBiquadFilter();
        this.filter.type = 'lowpass';
        this.filter.frequency.value = 3200;
        this.filter.connect(this.out).connect(ctx.destination);
        this.noise = makeNoise(ctx);
        this.nextBeat = ctx.currentTime + 0.2;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      if (!this.timer) this.timer = window.setInterval(() => this.schedule(), 120);
    } catch {
      this.ctx = null;
    }
  }

  /** Tab hidden: pause the music. */
  pause(paused: boolean): void {
    if (!this.ctx) return;
    if (paused) void this.ctx.suspend();
    else if (this.level !== 'off') void this.ctx.resume();
  }

  /** Cycles an → leise → aus. */
  toggle(): void {
    this.level = this.level === 'on' ? 'quiet' : this.level === 'quiet' ? 'off' : 'on';
    setPref('music', this.level);
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(GAIN[this.level], this.ctx.currentTime, 0.3);
    if (this.level !== 'off') this.start();
  }

  setMood(m: MusicMood): void {
    this.mood = m;
  }

  /** Short motif: 'up' (level up, goal), 'day' (end of day). */
  stinger(kind: 'up' | 'day'): void {
    if (!this.ctx || this.level === 'off') return;
    const t = this.ctx.currentTime + 0.05;
    const notes = kind === 'up' ? [72, 76, 79, 84] : [67, 64, 60];
    notes.forEach((n, i) => this.keys(hz(n), t + i * 0.13, 0.9, 0.12));
  }

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** Look-ahead scheduler: plans the next beats a little in advance. */
  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.level === 'off') return;
    const m = this.mood;
    const evening = m.hour >= 18.5 || m.hour < 6;
    const bpm = m.closed ? 60 : (evening ? 76 : 88) + m.busy * 14;
    const step = 60 / bpm / 2; // eighth notes
    // Darker, softer sound late in the evening and when closed.
    if (this.filter) this.filter.frequency.setTargetAtTime(m.closed ? 1400 : evening ? 2200 : 3400, ctx.currentTime, 1.5);
    while (this.nextBeat < ctx.currentTime + 0.35) {
      this.play(this.nextBeat, step, evening);
      this.nextBeat += step;
      this.beat = (this.beat + 1) % 8;
      if (this.beat === 0) this.bar += 1;
    }
  }

  private play(t: number, step: number, evening: boolean): void {
    const m = this.mood;
    const prog = m.closed ? NIGHT : evening ? EVENING : DAY;
    const chord = prog[Math.floor(this.bar / (m.closed ? 2 : 1)) % prog.length]!;
    const b = this.beat;
    if (m.closed) {
      if (b === 0) chord.forEach((n) => this.pad(hz(n + 12), t, step * 16, 0.035));
      return;
    }
    // Comping: bossa-like accents on the piano.
    if (b === 0 || b === 3 || b === 6) chord.forEach((n) => this.keys(hz(n + 12), t, step * 2.5, 0.045));
    // Bass: root and fifth.
    if (b === 0) this.bass(hz(chord[0]! - 12), t, step * 2.8);
    if (b === 4) this.bass(hz(chord[0]! - 5), t, step * 2.2);
    // Brushes when it is busy.
    if (m.busy > 0.25 && (b === 2 || b === 6)) this.brush(t, 0.05 + m.busy * 0.04);
    if (m.busy > 0.55 && b % 2 === 1) this.brush(t, 0.025);
    // An occasional melody note from the pentatonic scale.
    if ((b === 1 || b === 5) && this.rand() < 0.25 + m.busy * 0.3) {
      const n = 72 + PENTA[Math.floor(this.rand() * PENTA.length)]! + (evening ? -2 : 0);
      this.keys(hz(n), t, step * 3, 0.05);
    }
    // Club night: a muffled kick from the cellar after 21:00.
    if (m.club && m.hour >= 21 && b % 2 === 0) this.kick(t);
  }

  private voice(freq: number, t: number, dur: number, vol: number, type: OscillatorType, attack: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.filter!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** Electric-piano-ish: sine + quiet octave. */
  private keys(freq: number, t: number, dur: number, vol: number): void {
    this.voice(freq, t, dur, vol, 'sine', 0.01);
    this.voice(freq * 2, t, dur * 0.5, vol * 0.25, 'triangle', 0.005);
  }

  private pad(freq: number, t: number, dur: number, vol: number): void {
    this.voice(freq, t, dur, vol, 'triangle', dur * 0.3);
  }

  private bass(freq: number, t: number, dur: number): void {
    this.voice(freq, t, dur, 0.09, 'triangle', 0.01);
  }

  private brush(t: number, vol: number): void {
    const ctx = this.ctx!;
    if (!this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 5000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    src.connect(f).connect(g).connect(this.filter!);
    src.start(t);
    src.stop(t + 0.15);
  }

  private kick(t: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g).connect(this.filter!);
    o.start(t);
    o.stop(t + 0.3);
  }
}

function parse(v: string | null): MusicLevel {
  return v === 'off' ? 'off' : v === 'on' ? 'on' : 'quiet';
}

function makeNoise(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
  const d = buf.getChannelData(0);
  let s = 7;
  for (let i = 0; i < d.length; i++) {
    s = (s * 16807) % 2147483647;
    d[i] = (s / 2147483647) * 2 - 1;
  }
  return buf;
}
