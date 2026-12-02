import { QUALITY_LABEL, type QualityPref } from '../app/quality';
import { button, el } from './dom';
import { mountSheet } from './sheet';

export interface OptionsHandlers {
  quality(): QualityPref;
  onQuality(q: QualityPref): void;
  onNewGame(): void;
  onToggleSound(): boolean;
  onResetTips(): void;
  soundLabel(): string;
  onToggleMusic(): void;
  musicLabel(): string;
  onToggleVoice(): void;
  voiceLabel(): string;
  onToggleTidy(): void;
  tidyLabel(): string;
}

export function mountOptionsPanel(root: HTMLElement, h: OptionsHandlers) {
  const sheet = mountSheet(root, '☰ Optionen');
  const sound = button('btn wide', '', () => {
    h.onToggleSound();
    label();
  });
  const music = button('btn wide', '', () => {
    h.onToggleMusic();
    label();
  });
  const voice = button('btn wide', '', () => {
    h.onToggleVoice();
    label();
  });
  const tidy = button('btn wide', '', () => {
    h.onToggleTidy();
    label();
  });
  const label = () => {
    voice.textContent = h.voiceLabel();
    tidy.textContent = h.tidyLabel();
    sound.textContent = h.soundLabel();
    music.textContent = h.musicLabel();
  };
  let armed = false;
  const reset = button('btn wide bad', '🗑️ Neues Spiel', () => {
    if (!armed) {
      armed = true;
      reset.textContent = 'Wirklich? Fortschritt geht verloren';
      return;
    }
    h.onNewGame();
  });
  const gfx = button('btn wide', '', () => {
    const order: QualityPref[] = ['auto', 'high', 'medium', 'low'];
    h.onQuality(order[(order.indexOf(h.quality()) + 1) % order.length] ?? 'auto');
    gfxLabel();
  });
  const gfxLabel = () => {
    const hint: Record<QualityPref, string> = {
      auto: 'misst beim Start',
      high: 'Glow, feine Schatten, Lampenlicht',
      medium: 'Schatten, kein Glow',
      low: 'Akku sparen',
    };
    gfx.textContent = `🎨 Grafik: ${QUALITY_LABEL[h.quality()]} (${hint[h.quality()]})`;
  };
  const tips = button('btn wide', '💡 Tipps wieder anzeigen', () => {
    h.onResetTips();
    sheet.close();
  });
  sheet.body.append(
    music,
    voice,
    tidy,
    sound,
    gfx,
    tips,
    reset,
    el('div', 'panel-foot', 'Der Spielstand wird nach jedem Tag und beim Verlassen automatisch gespeichert.'),
  );
  return {
    open() {
      armed = false;
      reset.textContent = '🗑️ Neues Spiel';
      label();
      gfxLabel();
      sheet.open();
    },
  };
}
