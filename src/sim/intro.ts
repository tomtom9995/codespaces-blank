import { t } from '../i18n';
import { WEEKDAYS, WEEKDAY_TRAFFIC } from './calendar';
import { remainingPath } from './career';
import type { SimState } from './state';

/**
 * Guided start (P6c): the first days show only the core (build, staff, menu,
 * check). Marketing opens on day 2, operations on day 3 – each with a note
 * that says what it is for. Every report ends with a short outlook on
 * tomorrow, a natural place to stop.
 */

export type IntroSystem = 'marketing' | 'operations';

export interface IntroUnlock {
  id: IntroSystem;
  day: number;
  icon: string;
  label: string;
  what: string;
}

export const INTRO_UNLOCKS: readonly IntroUnlock[] = [
  { id: 'marketing', day: 2, icon: '📣', label: t('Marketing'), what: t('Werbung und Aktionen bringen mehr Gäste.') },
  { id: 'operations', day: 3, icon: '🏢', label: t('Betrieb'), what: t('Öffnungszeiten, Kasse, Ausbau und Nebengeschäfte.') },
];

/** Flag that opens everything at once (demo, tests). */
export const INTRO_SKIP = 'introSkip';

export function systemOpen(state: SimState, id: IntroSystem): boolean {
  const u = INTRO_UNLOCKS.find((x) => x.id === id);
  return !u || state.day >= u.day || state.career.level >= 2 || state.story.flags.includes(INTRO_SKIP);
}

/** Systems that open today (for the morning note and the pulsing button). */
export function unlockedToday(state: SimState): IntroUnlock[] {
  if (state.career.level >= 2 || state.story.flags.includes(INTRO_SKIP)) return [];
  return INTRO_UNLOCKS.filter((u) => u.day === state.day);
}

/** A few lines about tomorrow for the end-of-day report. */
export function outlook(state: SimState): string[] {
  const lines: string[] = [];
  const tomorrow = state.day + 1;
  const wd = (state.calendar.startWeekday + tomorrow - 1) % 7;
  const day = WEEKDAYS[wd] ?? '';
  const traffic = WEEKDAY_TRAFFIC[wd] ?? 1;
  if (traffic >= 1.2) lines.push(t('Morgen ({day}) ist viel los: Plane genug Personal ein.', { day }));
  else if (traffic <= 0.85) lines.push(t('Morgen ({day}) ist es eher ruhig: Zeit zum Umbauen.', { day }));
  else lines.push(t('Morgen ({day}) wird ein normaler Tag.', { day }));
  if (state.career.level < 2 && !state.story.flags.includes(INTRO_SKIP))
    for (const u of INTRO_UNLOCKS) if (u.day === tomorrow) lines.push(t('Morgen neu: {icon} {label} – {what}', { icon: u.icon, label: u.label, what: u.what }));
  const opening = state.story.modifiers.find((m) => m.id === 'opening');
  if (opening && opening.until === tomorrow) lines.push(t('Morgen ist der letzte Tag mit Eröffnungs-Andrang.'));
  const path = remainingPath(state);
  if (path) lines.push(t('Bis zur nächsten Stufe: {path}', { path }));
  lines.push(t('Morgen warten neue Tagesaufgaben.'));
  return lines;
}
