import { getPref, setPref } from '../app/save';

export type SoundName = 'coin' | 'door' | 'angry' | 'click' | 'place' | 'sell' | 'day' | 'error';

/**
 * Tiny WebAudio synth – no audio files. The context is created lazily on the
 * first user gesture (required by iOS Safari).
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  enabled = getPref('sound') !== 'off';

  /** Call from a user gesture to unlock audio on mobile. */
  unlock(): void {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.35;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    setPref('sound', this.enabled ? 'on' : 'off');
    if (this.enabled) this.unlock();
    return this.enabled;
  }

  play(name: SoundName): void {
    if (!this.enabled || !this.ctx || !this.master || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'coin':
        this.tone(988, t, 0.07, 'square', 0.18);
        this.tone(1319, t + 0.07, 0.16, 'square', 0.18);
        break;
      case 'door':
        this.tone(660, t, 0.18, 'sine', 0.25);
        this.tone(880, t + 0.12, 0.25, 'sine', 0.2);
        break;
      case 'angry':
        this.tone(220, t, 0.18, 'sawtooth', 0.12, 160);
        this.tone(180, t + 0.16, 0.22, 'sawtooth', 0.12, 120);
        break;
      case 'click':
        this.tone(1200, t, 0.03, 'triangle', 0.15);
        break;
      case 'place':
        this.tone(300, t, 0.08, 'triangle', 0.3, 160);
        this.tone(520, t + 0.05, 0.08, 'triangle', 0.2);
        break;
      case 'sell':
        this.tone(520, t, 0.08, 'triangle', 0.2, 300);
        break;
      case 'error':
        this.tone(200, t, 0.12, 'square', 0.12);
        break;
      case 'day':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, t + i * 0.11, 0.22, 'triangle', 0.22));
        break;
    }
  }

  private tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, endFreq?: number): void {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(vol, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }
}
