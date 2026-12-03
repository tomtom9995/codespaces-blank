import { loc, t } from '../i18n';
import { bioOf, FAME_STEPS, fameStars, mastery, TRAITS, type CookProfile } from '../sim/cooks';
import { CUISINES, type CuisineId } from '../sim/content';
import { recipeOf } from '../sim/menu';
import type { SimState } from '../sim/state';
import { el } from './dom';
import { meter } from './tabs';

/** One short line: home cuisine and trait („🍝 Trattoria ✓ · 🎯 Perfektionist“). */
export function cookLine(state: SimState, p: Pick<CookProfile, 'cuisine' | 'trait'>): string {
  const c = CUISINES[p.cuisine];
  const home = p.cuisine === state.setup.cuisine ? t('{icon} {name} ✓', { icon: c.icon, name: c.name }) : `${c.icon} ${c.name}`;
  const tr = TRAITS[p.trait];
  return `${home} · ${tr.icon} ${tr.name}`;
}

/** Signature dish for the list („⭐ Signature: Lasagne“), or null. */
export function signatureLine(state: SimState, p: CookProfile): string | null {
  const r = p.signature ? recipeOf(state, p.signature) : null;
  return r ? t('⭐ Signature: {icon} {name}', { icon: r.icon, name: r.name }) : null;
}

/** Name of the cook whose signature this dish is. */
export function signatureCook(state: SimState, recipeId: string): string | null {
  return state.staff.find((m) => m.cook?.signature === recipeId)?.name ?? null;
}

function cuisineName(id: CuisineId): string {
  return `${CUISINES[id].icon} ${CUISINES[id].name}`;
}

/** Detail block for the staff card. */
export function cookBlock(state: SimState, p: CookProfile): HTMLElement {
  const box = el('div', 'card-block');
  // Life story from the content pool (P5b).
  const bio = bioOf(p);
  if (bio) {
    box.append(
      el('div', 'section-title', t('📖 Über {name}', { name: bio.name })),
      el('div', 'row-sub', `${loc(bio.origin)}. ${loc(bio.story)}`),
      el('div', 'row-sub', t('💪 Stärke: {text}', { text: loc(bio.strength) })),
      el('div', 'row-sub', t('🫣 Schwäche: {text}', { text: loc(bio.weakness) })),
      el('div', 'row-sub', t('🌀 Macke: {text}', { text: loc(bio.quirk) })),
      el('div', 'row-sub', t('❤ Lieblingsgericht: {text}', { text: loc(bio.favorite) })),
    );
  }
  box.append(el('div', 'section-title', t('👨‍🍳 Am Herd')));
  const own = p.cuisine === state.setup.cuisine;
  box.append(
    el('div', 'row-sub', own ? t('Heimatküche {name}: kocht deine Gerichte besser.', { name: cuisineName(p.cuisine) }) : t('Heimatküche {name}: deine Küche ist neu für sie oder ihn.', { name: cuisineName(p.cuisine) })),
    el('div', 'row-sub', `${TRAITS[p.trait].icon} ${TRAITS[p.trait].name}: ${TRAITS[p.trait].text}`),
  );
  const sig = signatureLine(state, p);
  if (sig) box.append(el('div', 'row-title', sig), el('div', 'row-sub', t('Gelingt besonders gut. Sehr gute Teller davon machen berühmt.')));
  else {
    // The dish closest to mastery.
    const best = Object.keys(p.dishes)
      .filter((id) => ['main', 'dessert'].includes(recipeOf(state, id)?.course ?? ''))
      .sort((a, b) => (p.dishes[b] ?? 0) - (p.dishes[a] ?? 0))[0];
    const r = best ? recipeOf(state, best) : null;
    if (r) {
      const line = el('div', 'mood-line');
      line.append(el('span', 'mood-text', t('Übt {icon} {name}', { icon: r.icon, name: r.name })), meter(mastery(p, r.id)));
      box.append(line, el('div', 'row-sub', t('Wer ein Hauptgericht oder Dessert ganz beherrscht, macht es zum Signature-Gericht.')));
    } else box.append(el('div', 'row-sub', t('Noch kein Signature-Gericht. Das kommt mit Übung.')));
  }
  const stars = fameStars(p.fame);
  const next = FAME_STEPS.find((f) => p.fame < f);
  const fame = el('div', 'mood-line');
  fame.append(el('span', 'mood-text', t('Ruhm {stars}', { stars: '★'.repeat(stars) + '☆'.repeat(3 - stars) })), meter(next ? p.fame / next : 1));
  box.append(fame, el('div', 'row-sub', stars > 0 ? t('Berühmte Köche locken Gäste an (bis +15 %).') : t('Ruhm wächst mit sehr guten Tellern des Signature-Gerichts.')));
  return box;
}
