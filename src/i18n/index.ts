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

export type Params = Record<string, string | number | null | undefined>;

/** Translates a German text into the current language and fills in `{placeholders}`. */
export function t(text: string, params?: Params): string {
  const out = DICTS[current][text] ?? text;
  if (!params) return out;
  return out.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k] ?? '') : m));
}

/** Text from a content file (`{ de, en }`, see src/content) in the current language, with placeholders. */
export function loc(text: { de: string; en: string }, params?: Params): string {
  const out = text[current] || text.de;
  if (!params) return out;
  return out.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k] ?? '') : m));
}

const numCache = new Map<string, Intl.NumberFormat>();
function numFormat(key: string, make: () => Intl.NumberFormat): Intl.NumberFormat {
  const k = `${locale()}|${key}`;
  let f = numCache.get(k);
  if (!f) numCache.set(k, (f = make()));
  return f;
}

/** Number in the current language ("3,5" / "3.5"); `digits` fixes the decimals, otherwise up to 2. */
export function num(value: number, digits?: number): string {
  return numFormat(`n${digits ?? ''}`, () =>
    new Intl.NumberFormat(locale(), digits === undefined ? { maximumFractionDigits: 2 } : { minimumFractionDigits: digits, maximumFractionDigits: digits }),
  ).format(value);
}

/** Euro amount in the current language ("1.200 €" / "€1,200"); `digits` decimals (default 0). */
export function euro(value: number, digits = 0): string {
  return numFormat(`e${digits}`, () =>
    new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits }),
  ).format(digits === 0 ? Math.round(value) : value);
}
