/**
 * Sets the language before any other module runs (imported first in main.ts),
 * so texts in module-level tables are translated too.
 * Order: ?lang= in the URL, saved choice, browser language, German.
 */
import { pickLang, setLang, type Lang } from '../i18n';
import { getPref, setPref } from './prefs';

const fromUrl = new URLSearchParams(location.search).get('lang');
const saved = getPref('lang');
/** Follow the browser language when nothing is chosen (every text has an English version). */
const AUTO_DETECT = true;
const lang: Lang =
  fromUrl === 'de' || fromUrl === 'en' ? fromUrl : saved === 'de' || saved === 'en' ? saved : AUTO_DETECT ? pickLang(navigator.languages ?? []) : 'de';
setLang(lang);
document.documentElement.lang = lang;

/** Switches the language for good (the page reloads to rebuild every text). */
export function switchLang(next: Lang): void {
  setPref('lang', next);
  const url = new URL(location.href);
  url.searchParams.delete('lang');
  location.replace(url.toString());
}
