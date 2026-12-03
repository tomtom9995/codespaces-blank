import ICONS from '../ui/iconSet.json';

/**
 * Loads the icon font (all parts, about 90 KB) and the game font before anything
 * is drawn into a canvas – a canvas does not redraw once the font arrives. Gives up after 3 s.
 */
export async function loadIcons(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const text = ICONS.map((hex) => String.fromCodePoint(parseInt(hex, 16))).join('');
  const fonts = Promise.all([
    document.fonts.load(`600 16px GameIcons`, text).catch(() => []),
    document.fonts.load(`700 16px 'Nunito Variable'`, /* i18n-keep-start */ 'Aa Ää 0123 €' /* i18n-keep-end */).catch(() => []),
  ]);
  await Promise.race([fonts, new Promise((r) => setTimeout(r, 3000))]);
}
