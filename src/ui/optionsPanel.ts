import { button, el } from './dom';
import { mountSheet } from './sheet';

export interface OptionsHandlers {
  quality(): 'high' | 'fast';
  onQuality(q: 'high' | 'fast'): void;
  onNewGame(): void;
  onToggleSound(): boolean;
  onResetTips(): void;
  soundOn(): boolean;
}

export function mountOptionsPanel(root: HTMLElement, h: OptionsHandlers) {
  const sheet = mountSheet(root, '☰ Optionen');
  const sound = button('btn wide', '', () => {
    h.onToggleSound();
    label();
  });
  const label = () => {
    sound.textContent = h.soundOn() ? '🔊 Ton: an' : '🔇 Ton: aus';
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
    h.onQuality(h.quality() === 'high' ? 'fast' : 'high');
    gfxLabel();
  });
  const gfxLabel = () => {
    gfx.textContent = h.quality() === 'high' ? '✨ Grafik: Schön (Glow, feine Schatten)' : '⚡ Grafik: Schnell (Akku sparen)';
  };
  const tips = button('btn wide', '💡 Tipps wieder anzeigen', () => {
    h.onResetTips();
    sheet.close();
  });
  sheet.body.append(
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
