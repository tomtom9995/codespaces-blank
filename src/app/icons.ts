import ICONS from '../ui/iconSet.json';

/**
 * Loads the icon font (all parts, about 90 KB) before anything is drawn into a
 * canvas – a canvas does not redraw once the font arrives. Gives up after 3 s.
 */
export async function loadIcons(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const text = ICONS.map((hex) => String.fromCodePoint(parseInt(hex, 16))).join('');
  await Promise.race([document.fonts.load(`600 16px GameIcons`, text).catch(() => []), new Promise((r) => setTimeout(r, 3000))]);
}
