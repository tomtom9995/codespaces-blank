import { getLang, LANGS, t } from '../i18n';
import { switchLang } from '../app/lang';
import { textSize, toggleTextSize } from '../app/textSize';
import { initialMode } from '../input/keys';
import { button, el } from './dom';
import { formatMoney } from './format';
import { controls } from './helpPanel';

/** What the start screen shows about the saved game. */
export interface SavedInfo {
  name: string;
  day: number;
  cash: number;
}

export interface StartMenuHandlers {
  /** Loads a save code; returns an error text or null (the page then reloads). */
  onImport(code: string): Promise<string | null>;
}

/**
 * Title screen (P2f): continue, new game, load a save code, settings and
 * controls. Resolves with the player's choice.
 */
export function runStartMenu(root: HTMLElement, saved: SavedInfo | null, h: StartMenuHandlers): Promise<'continue' | 'new'> {
  return new Promise((resolve) => {
    const screen = el('div', 'start-menu');
    const card = el('div', 'start-card');
    const done = (choice: 'continue' | 'new') => {
      screen.remove();
      resolve(choice);
    };
    const head = el('div', 'start-head');
    head.append(el('div', 'start-logo', '🍽'), el('h1', '', t('Restaurant-Simulator')), el('p', '', t('Vom kleinen Lokal zur Institution der Stadt')));
    card.append(head);

    if (saved) {
      const cont = button('btn big good wide start-main', t('▶ Weiterspielen'), () => done('continue'));
      card.append(cont, el('div', 'start-sub', t('{name} · Tag {day} · {cash}', { name: saved.name, day: saved.day, cash: formatMoney(saved.cash) })));
    }
    let armed = false;
    const fresh = button(`btn big wide ${saved ? '' : 'good start-main'}`, t('✨ Neues Spiel'), () => {
      if (saved && !armed) {
        armed = true;
        fresh.textContent = t('Wirklich? Dein Spielstand wird ersetzt');
        fresh.classList.add('bad');
        return;
      }
      done('new');
    });
    card.append(fresh);

    // Load a save code (backup or another device).
    const codeBox = el('div', 'code-box');
    codeBox.hidden = true;
    const area = document.createElement('textarea');
    area.className = 'code-area';
    area.placeholder = t('Code hier einfügen (beginnt mit RSIM…)');
    area.spellcheck = false;
    const hint = el('div', 'panel-foot', '');
    const load = button('btn wide good', t('Laden'), async () => {
      hint.textContent = '…';
      hint.textContent = (await h.onImport(area.value.trim())) ?? '';
    });
    codeBox.append(area, load, hint);
    const importBtn = button('btn wide', t('📥 Spielstand-Code laden'), () => {
      codeBox.hidden = !codeBox.hidden;
      if (!codeBox.hidden) area.focus();
    });
    card.append(importBtn, codeBox);

    // Settings that matter before playing: language and text size.
    const row = el('div', 'start-row');
    const lang = button('btn wide', `🌐 ${LANGS.find((l) => l.id === getLang())?.name ?? ''}`, () => {
      const i = LANGS.findIndex((l) => l.id === getLang());
      switchLang(LANGS[(i + 1) % LANGS.length]!.id);
    });
    lang.setAttribute('aria-label', t('Sprache'));
    const text = button('btn wide', '', () => {
      toggleTextSize();
      textLabel();
    });
    const textLabel = () => {
      text.textContent = textSize() === 'large' ? t('🔤 Schrift: groß') : t('🔤 Schrift: normal');
    };
    textLabel();
    row.append(lang, text);
    card.append(row);

    // Controls for the device in use.
    const mode = initialMode(matchMedia('(pointer: fine)').matches, matchMedia('(hover: hover)').matches);
    const [title, paras] = controls(mode);
    const help = el('details', 'help-topic start-help');
    help.append(el('summary', '', title), ...paras.map((p) => el('p', '', p)));
    card.append(help);

    screen.append(card);
    root.appendChild(screen);
  });
}
