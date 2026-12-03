import { t } from '../i18n';
import { getPref, setPref } from '../app/save';

export type SoundName = 'coin' | 'door' | 'angry' | 'click' | 'place' | 'sell' | 'day' | 'error' | 'buy' | 'reward' | 'unlock' | 'fanfare';
export type SoundLevel = 'on' | 'quiet' | 'off';

const LEVEL_GAIN: Record<SoundLevel, number> = { on: 0.5, quiet: 0.18, off: 0 };
export const SOUND_LABEL: Record<SoundLevel, string> = { on: t('🔊 Ton: an'), quiet: t('🔉 Ton: leise'), off: t('🔇 Ton: aus') };

/** Minimum seconds between two plays of the same sound (busy evenings stay pleasant). */
const MIN_GAP: Record<SoundName, number> = {
  coin: 0.35,
  door: 0.9,
  angry: 2.5,
  click: 0.05,
  place: 0.08,
  sell: 0.2,
  day: 1,
  error: 0.4,
  buy: 0.15,
  reward: 0.6,
  unlock: 1,
  fanfare: 2,
};

/**
 * Small WebAudio synth – no audio files. Soft mallet/bell voices through a
 * low-pass filter, a short echo for warmth and a compressor so nothing clips.
 * The context is created lazily on the first user gesture (iOS Safari).
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private bus: AudioNode | null = null;
  private noise: AudioBuffer | null = null;
  private readonly last = new Map<SoundName, number>();
  level: SoundLevel = parseLevel(getPref('sound'));

  get enabled(): boolean {
    return this.level !== 'off';
  }

  get label(): string {
    return SOUND_LABEL[this.level];
  }

  /** Call from a user gesture to unlock audio on mobile. */
  unlock(): void {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        const ctx = new Ctor();
        this.ctx = ctx;
        this.master = ctx.createGain();
        this.master.gain.value = LEVEL_GAIN[this.level];
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.ratio.value = 4;
        // Gentle top end: no harsh highs on phone speakers.
        const lowpass = ctx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 5200;
        lowpass.connect(comp).connect(this.master).connect(ctx.destination);
        // Short, quiet echo = a bit of room.
        const delay = ctx.createDelay(0.5);
        delay.delayTime.value = 0.13;
        const feedback = ctx.createGain();
        feedback.gain.value = 0.22;
        const wet = ctx.createGain();
        wet.gain.value = 0.18;
        delay.connect(feedback).connect(delay);
        delay.connect(wet).connect(lowpass);
        const input = ctx.createGain();
        input.connect(lowpass);
        input.connect(delay);
        this.bus = input;
        this.noise = makeNoise(ctx);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  /** Cycles an → leise → aus. Returns whether sound is on. */
  toggle(): boolean {
    this.level = this.level === 'on' ? 'quiet' : this.level === 'quiet' ? 'off' : 'on';
    setPref('sound', this.level);
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(LEVEL_GAIN[this.level], this.ctx.currentTime, 0.05);
    if (this.enabled) {
      this.unlock();
      this.play('click');
    }
    return this.enabled;
  }

  /** Short vibration on phones that support it (off with the sound). */
  buzz(ms: number): void {
    if (!this.enabled) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      // not supported
    }
  }

  play(name: SoundName): void {
    if (!this.enabled || !this.ctx || !this.bus || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    if (t - (this.last.get(name) ?? -10) < MIN_GAP[name]) return;
    this.last.set(name, t);
    switch (name) {
      case 'coin':
        // Two small bells: "ka-ching", soft.
        this.bell(1568, t, 0.5, 0.12);
        this.bell(2093, t + 0.075, 0.6, 0.1);
        break;
      case 'door':
        // Shop-door chime, two notes falling.
        this.bell(1319, t, 0.9, 0.07);
        this.bell(988, t + 0.14, 1.1, 0.07);
        break;
      case 'angry':
        // Muted, falling "hmpf" – no buzz.
        this.mallet(330, t, 0.35, 0.16, 247);
        this.mallet(247, t + 0.18, 0.45, 0.14, 196);
        break;
      case 'click':
        this.tick(t, 0.035, 3200, 0.09);
        break;
      case 'place':
        // Wooden "tock" when furniture lands.
        this.mallet(196, t, 0.22, 0.28, 140);
        this.tick(t, 0.03, 1800, 0.12);
        break;
      case 'sell':
        this.whoosh(t, 0.28, 0.12);
        this.mallet(523, t + 0.04, 0.25, 0.1, 392);
        break;
      case 'error':
        this.mallet(233, t, 0.22, 0.16);
        this.mallet(220, t + 0.14, 0.3, 0.16);
        break;
      case 'buy':
        // Till drawer: a short tick and a low bell.
        this.tick(t, 0.025, 2600, 0.1);
        this.bell(784, t + 0.05, 0.35, 0.08);
        break;
      case 'reward':
        // Coins plus a rising sparkle.
        this.bell(1568, t, 0.45, 0.1);
        this.bell(2093, t + 0.07, 0.5, 0.09);
        [1319, 1760, 2637].forEach((f, i) => this.bell(f, t + 0.16 + i * 0.06, 0.5, 0.05));
        break;
      case 'unlock':
        // Two rising mallet notes and a bell: "something new".
        this.mallet(392, t, 0.3, 0.14);
        this.mallet(587, t + 0.1, 0.4, 0.14);
        this.bell(1175, t + 0.2, 0.9, 0.06);
        break;
      case 'fanfare':
        // Short brass-like fanfare from mallets: G–C–E–G, last note held.
        [392, 523, 659].forEach((f, i) => this.mallet(f, t + i * 0.1, 0.35, 0.16));
        this.mallet(784, t + 0.3, 1.1, 0.2);
        this.mallet(523, t + 0.3, 1.1, 0.1);
        this.bell(1568, t + 0.42, 1.4, 0.06);
        break;
      case 'day':
        // Marimba arpeggio, C major with a soft bell on top.
        [523, 659, 784, 1047].forEach((f, i) => this.mallet(f, t + i * 0.12, 0.7, 0.16));
        this.bell(2093, t + 0.48, 1.2, 0.05);
        break;
    }
  }

  /** Marimba-like: sine with a quick 4th-harmonic transient, exponential decay. */
  private mallet(freq: number, start: number, dur: number, vol: number, endFreq?: number): void {
    this.voice(freq, start, dur, vol, 'sine', endFreq);
    this.voice(freq * 4, start, Math.min(0.08, dur), vol * 0.25, 'sine');
  }

  /** Bell: sine plus an inharmonic partial, long soft tail. */
  private bell(freq: number, start: number, dur: number, vol: number): void {
    this.voice(freq, start, dur, vol, 'sine');
    this.voice(freq * 2.76, start, dur * 0.4, vol * 0.3, 'sine');
  }

  private voice(freq: number, start: number, dur: number, vol: number, type: OscillatorType, endFreq?: number): void {
    if (!this.ctx || !this.bus) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur * 0.8);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(vol, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain).connect(this.bus);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  /** Short filtered noise burst (clicks, wood). */
  private tick(start: number, dur: number, freq: number, vol: number): void {
    this.noiseBurst(start, dur, vol, 'bandpass', freq, freq);
  }

  private whoosh(start: number, dur: number, vol: number): void {
    this.noiseBurst(start, dur, vol, 'bandpass', 2400, 500);
  }

  private noiseBurst(start: number, dur: number, vol: number, type: BiquadFilterType, from: number, to: number): void {
    if (!this.ctx || !this.bus || !this.noise) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(from, start);
    if (to !== from) filter.frequency.exponentialRampToValueAtTime(to, start + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(vol, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter).connect(gain).connect(this.bus);
    src.start(start);
    src.stop(start + dur + 0.02);
  }
}

function parseLevel(v: string | null | undefined): SoundLevel {
  // Old saves stored 'on' / 'off'.
  return v === 'off' ? 'off' : v === 'quiet' ? 'quiet' : 'on';
}

function makeNoise(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
  const data = buf.getChannelData(0);
  let seed = 1;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed / 2147483647) * 2 - 1;
  }
  return buf;
}
