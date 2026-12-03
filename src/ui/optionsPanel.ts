import { getLang, LANGS, t } from '../i18n';
import { switchLang } from '../app/lang';
import { textSize, toggleTextSize } from '../app/textSize';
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
  /** Current game as a save code. */
  onHelp(): void;
  onExport(): Promise<string>;
  /** Loads a save code; returns an error text or null (the page then reloads). */
  onImport(code: string): Promise<string | null>;
}

export function mountOptionsPanel(root: HTMLElement, h: OptionsHandlers) {
  const sheet = mountSheet(root, t('☰ Optionen'));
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
  const label = () => {
    voice.textContent = h.voiceLabel();
    sound.textContent = h.soundLabel();
    music.textContent = h.musicLabel();
  };
  let armed = false;
  const reset = button('btn wide bad', t('🗑 Neues Spiel'), () => {
    if (!armed) {
      armed = true;
      reset.textContent = t('Wirklich? Fortschritt geht verloren');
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
      auto: t('passt sich laufend an'),
      high: t('Glow, feine Schatten, Lampenlicht'),
      medium: t('Schatten, kein Glow'),
      low: t('Akku sparen'),
    };
    gfx.textContent = t('🎨 Grafik: {level} ({hint})', { level: QUALITY_LABEL[h.quality()], hint: hint[h.quality()] });
  };
  const tips = button('btn wide', t('💡 Tipps wieder anzeigen'), () => {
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
  const load = button('btn wide good', t('📥 Diesen Spielstand laden'), async () => {
    load.disabled = true;
    const err = await h.onImport(area.value);
    load.disabled = false;
    if (err) codeHint.textContent = `⚠ ${err}`;
  });
  codeBox.append(area, codeHint, load);
  // Prepared when the panel opens: iOS only allows clipboard writes directly in the tap.
  let ready: string | null = null;
  const exportBtn = button('btn wide', t('📤 Spielstand-Code kopieren'), async () => {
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
      ? t('✅ Kopiert ({kb} KB). Speichere den Code z. B. in Notizen – auf einem anderen Gerät unter „Spielstand-Code laden“ einfügen.', { kb: Math.round(area.value.length / 1024) })
      : t('Code markieren und kopieren, dann sicher aufbewahren.');
  });
  const importBtn = button('btn wide', t('📥 Spielstand-Code laden'), () => {
    codeBox.hidden = false;
    load.hidden = false;
    area.readOnly = false;
    area.value = '';
    area.placeholder = t('Code hier einfügen (beginnt mit RSIM…)');
    codeHint.textContent = t('Achtung: Das aktuelle Spiel wird durch den geladenen Stand ersetzt.');
    area.focus();
    codeBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  const langBtn = button('btn wide', '', () => {
    const i = LANGS.findIndex((l) => l.id === getLang());
    switchLang(LANGS[(i + 1) % LANGS.length]!.id);
  });
  langBtn.textContent = `🌐 ${t('Sprache')}: ${LANGS.find((l) => l.id === getLang())?.name ?? ''}`;
  const textBtn = button('btn wide', '', () => {
    toggleTextSize();
    textLabel();
  });
  const textLabel = () => {
    textBtn.textContent = textSize() === 'large' ? t('🔤 Schrift: groß') : t('🔤 Schrift: normal');
  };
  textLabel();
  const help = button('btn wide', t('❓ Wie funktioniert …?'), () => {
    sheet.close();
    h.onHelp();
  });
  sheet.body.append(
    help,
    langBtn,
    textBtn,
    music,
    voice,
    sound,
    gfx,
    tips,
    exportBtn,
    importBtn,
    codeBox,
    reset,
    el('div', 'panel-foot', t('Der Spielstand wird nach jedem Tag und beim Verlassen automatisch gespeichert.')),
  );
  return {
    open() {
      armed = false;
      codeBox.hidden = true;
      area.value = '';
      ready = null;
      void h.onExport().then((c) => (ready = c));
      reset.textContent = t('🗑 Neues Spiel');
      label();
      gfxLabel();
      sheet.open();
    },
  };
}
