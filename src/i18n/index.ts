/**
 * Languages (P1c). gettext style: the German text is the message id, so the
 * code stays readable and a missing translation falls back to German.
 *
 *   t('Kasse')                          → "Cash desk" (en)
 *   t('Gestern: ca. {n} Gäste', { n })  → placeholders in braces
 *
 * Translations live in `en.ts`; `tests/i18n.test.ts` checks that every
 * `t(…)` call in the code has one. Pure module: no DOM, usable from the sim.
 */
import { EN } from './en';

export type Lang = 'de' | 'en';
export const LANGS: readonly { id: Lang; name: string; locale: string }[] = [
  { id: 'de', name: 'Deutsch', locale: 'de-DE' },
  { id: 'en', name: 'English', locale: 'en-GB' },
];

const DICTS: Record<Lang, Readonly<Record<string, string>>> = { de: {}, en: EN };

let current: Lang = 'de';

export function setLang(lang: Lang): void {
  current = lang;
}

export function getLang(): Lang {
  return current;
}

/** Locale for number and date formatting. */
export function locale(): string {
  return LANGS.find((l) => l.id === current)?.locale ?? 'de-DE';
}

/** Picks a supported language from a browser language list ("en-US" → en). */
export function pickLang(wanted: readonly string[]): Lang {
  for (const w of wanted) {
    const id = w.slice(0, 2).toLowerCase();
    if (id === 'de' || id === 'en') return id;
  }
  return 'de';
}

export type Params = Record<string, string | number>;

/** Translates a German text into the current language and fills in `{placeholders}`. */
export function t(text: string, params?: Params): string {
  const out = DICTS[current][text] ?? text;
  if (!params) return out;
  return out.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}
