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
  /** Current game as a save code. */
  onHelp(): void;
  onExport(): Promise<string>;
  /** Loads a save code; returns an error text or null (the page then reloads). */
  onImport(code: string): Promise<string | null>;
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
      auto: 'passt sich laufend an',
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
  // Save code: copy for backup / another device, or paste one to load it.
  const codeBox = el('div', 'save-code');
  codeBox.hidden = true;
  const area = el('textarea', 'save-code-text');
  area.rows = 4;
  area.spellcheck = false;
  area.setAttribute('autocapitalize', 'off');
  area.setAttribute('autocomplete', 'off');
  const codeHint = el('div', 'panel-foot');
  const load = button('btn wide good', '📥 Diesen Spielstand laden', async () => {
    load.disabled = true;
    const err = await h.onImport(area.value);
    load.disabled = false;
    if (err) codeHint.textContent = `⚠️ ${err}`;
  });
  codeBox.append(area, codeHint, load);
  // Prepared when the panel opens: iOS only allows clipboard writes directly in the tap.
  let ready: string | null = null;
  const exportBtn = button('btn wide', '📤 Spielstand-Code kopieren', async () => {
    codeBox.hidden = false;
    load.hidden = true;
    area.readOnly = true;
    const pending = ready === null;
    area.value = ready ?? (await h.onExport());
    area.select();
    codeBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    let copied = false;
    try {
      const write = navigator.clipboard.writeText(area.value);
      if (pending) codeHint.textContent = '…';
      await write;
      copied = true;
    } catch {
      try {
        copied = document.execCommand('copy');
      } catch {
        /* user copies by hand */
      }
    }
    codeHint.textContent = copied
      ? `✅ Kopiert (${Math.round(area.value.length / 1024)} KB). Speichere den Code z. B. in Notizen – auf einem anderen Gerät unter „Spielstand-Code laden“ einfügen.`
      : 'Code markieren und kopieren, dann sicher aufbewahren.';
  });
  const importBtn = button('btn wide', '📥 Spielstand-Code laden', () => {
    codeBox.hidden = false;
    load.hidden = false;
    area.readOnly = false;
    area.value = '';
    area.placeholder = 'Code hier einfügen (beginnt mit RSIM…)';
    codeHint.textContent = 'Achtung: Das aktuelle Spiel wird durch den geladenen Stand ersetzt.';
    area.focus();
    codeBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  const help = button('btn wide', '❓ Wie funktioniert …?', () => {
    sheet.close();
    h.onHelp();
  });
  sheet.body.append(
    help,
    music,
    voice,
    tidy,
    sound,
    gfx,
    tips,
    exportBtn,
    importBtn,
    codeBox,
    reset,
    el('div', 'panel-foot', 'Der Spielstand wird nach jedem Tag und beim Verlassen automatisch gespeichert.'),
  );
  return {
    open() {
      armed = false;
      codeBox.hidden = true;
      area.value = '';
      ready = null;
      void h.onExport().then((c) => (ready = c));
      reset.textContent = '🗑️ Neues Spiel';
      label();
      gfxLabel();
      sheet.open();
    },
  };
}
