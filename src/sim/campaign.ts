import { t } from '../i18n';
import type { SimState } from './state';

/**
 * The campaign (P4b): your great-aunt Erna always wanted a restaurant and
 * never dared. You did. Her dream is your personal goal: make it the best
 * address in town. One chapter per career level, each opened by a turning
 * point; the old flame who left Erna for a career now runs expansion for the
 * Tellerwerk chain (P4a). The finale comes with the Golden Toque (P3d) and the
 * chain gone.
 *
 * No state of its own: chapters follow the career level, progress lives in
 * the story's seen list and flags.
 */

export interface Chapter {
  n: number;
  /** Story event that opens it. */
  event: string;
  title: string;
  /** What this chapter is about, one line. */
  aim: string;
}

export const CHAPTERS: readonly Chapter[] = [
  { n: 1, event: 'ch1_postcard', title: t('Ernas Postkarte'), aim: t('Fuß fassen: Die ersten Gäste sollen wiederkommen.') },
  { n: 2, event: 'ch2_visit', title: t('Erna kommt zum Essen'), aim: t('Aus dem Geheimtipp wird ein Name in der Stadt.') },
  { n: 3, event: 'ch3_viktor', title: t('Ein alter Bekannter'), aim: t('Viktor und seine Kette wollen dein Viertel. Halte dagegen.') },
  { n: 4, event: 'ch4_wish', title: t('Ernas Wunsch'), aim: t('Gewinn die Goldene Kochmütze und vertreib die Kette.') },
];

export const FINALE = 'ch_finale';

/** Chapter you are in (the last opened one), 0 before the first. */
export function chapter(state: SimState): number {
  let n = 0;
  for (const c of CHAPTERS) if (state.story.seen.includes(c.event)) n = c.n;
  return n;
}

/** Event of the next chapter, if it is due now (day 2 for the first, then each new level). */
export function chapterDue(state: SimState): string | null {
  const next = CHAPTERS[chapter(state)];
  if (next) {
    const ok = next.n === 1 ? state.day >= 2 : state.career.level >= next.n;
    return ok ? next.event : null;
  }
  return finaleDue(state) ? FINALE : null;
}

/** The three marks of the personal goal. */
export function personalGoal(state: SimState): { id: 'level' | 'toque' | 'chain'; label: string; done: boolean }[] {
  return [
    { id: 'level', label: t('Stufe „Institution“ erreichen'), done: state.career.level >= 4 },
    { id: 'toque', label: t('Die Goldene Kochmütze gewinnen'), done: state.contests.wins >= 3 },
    { id: 'chain', label: t('„Tellerwerk“ aus der Stadt vertreiben'), done: state.chain.stage === 2 },
  ];
}

export function finaleDue(state: SimState): boolean {
  return chapter(state) === CHAPTERS.length && !state.story.seen.includes(FINALE) && personalGoal(state).every((g) => g.done);
}

export function campaignDone(state: SimState): boolean {
  return state.story.seen.includes(FINALE);
}
