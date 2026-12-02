import { getPref, setPref } from '../app/save';

export type Speaker = 'narrator' | 'guest' | 'host';

/** Pitch and speed per role, so narrator, guests and the host sound different. */
const ROLE: Record<Speaker, { pitch: number; rate: number }> = {
  narrator: { pitch: 1, rate: 1 },
  guest: { pitch: 1.25, rate: 1.08 },
  host: { pitch: 0.85, rate: 0.95 },
};

/**
 * Read texts aloud with the browser's built-in speech (Web Speech API, free,
 * offline on most phones). Subtitles stay on screen; off by default.
 */
export class Voice {
  enabled = getPref('speech') === 'on';
  private voice: SpeechSynthesisVoice | null = null;

  get supported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  get label(): string {
    if (!this.supported) return '🗣️ Vorlesen: nicht verfügbar';
    return this.enabled ? '🗣️ Vorlesen: an' : '🤐 Vorlesen: aus';
  }

  toggle(): void {
    if (!this.supported) return;
    this.enabled = !this.enabled;
    setPref('speech', this.enabled ? 'on' : 'off');
    if (this.enabled) this.say('Vorlesen ist an.', 'narrator');
    else this.stop();
  }

  /** A German voice (picked once the browser has loaded its voices). */
  private pick(): SpeechSynthesisVoice | null {
    if (this.voice) return this.voice;
    const voices = window.speechSynthesis.getVoices();
    this.voice = voices.find((v) => v.lang === 'de-DE') ?? voices.find((v) => v.lang.startsWith('de')) ?? null;
    return this.voice;
  }

  /** Speak now (replaces whatever is being read). */
  say(text: string, who: Speaker = 'narrator', queue = false): void {
    if (!this.enabled || !this.supported || !text.trim()) return;
    try {
      if (!queue) window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(clean(text));
      u.lang = 'de-DE';
      const v = this.pick();
      if (v) u.voice = v;
      u.pitch = ROLE[who].pitch;
      u.rate = ROLE[who].rate;
      window.speechSynthesis.speak(u);
    } catch {
      /* speech is a nice-to-have */
    }
  }

  stop(): void {
    if (this.supported) window.speechSynthesis.cancel();
  }
}

/** Emojis and symbols are not read out. */
function clean(text: string): string {
  return text
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/[„“"]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
