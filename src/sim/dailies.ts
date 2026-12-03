import { euro, t } from '../i18n';
import { recipeById } from './content';
import type { SimState } from './state';

/**
 * Daily tasks (P6b): two or three small goals for today, each paying a bonus
 * the moment it is reached. Targets grow with yesterday's numbers, so they
 * stay reachable but ask a little more. The choice is deterministic from the
 * day (no RNG draw, so seeds and balancing stay unchanged).
 */

export type DailyKind = 'served' | 'revenue' | 'dish' | 'praise' | 'happy';

export interface DailyTask {
  kind: DailyKind;
  target: number;
  reward: number;
  /** Recipe id for 'dish'. */
  dish?: string;
  done: boolean;
}

const ORDER: DailyKind[] = ['served', 'dish', 'revenue', 'praise', 'happy'];
/** Satisfaction target for 'happy', in percent. */
const HAPPY = 80;
const HAPPY_MIN_GUESTS = 5;

function round5(n: number): number {
  return Math.max(5, Math.round(n / 5) * 5);
}

/** Today's tasks: 2 on level 1, 3 from level 2. Call at the start of a day. */
export function pickDailies(state: SimState): void {
  const last = state.reports.at(-1);
  const count = state.career.level >= 2 ? 3 : 2;
  const start = (state.day * 3) % ORDER.length;
  const tasks: DailyTask[] = [];
  const pay = (factor: number) => round5((30 + state.career.level * 20) * factor);
  for (let i = 0; tasks.length < count && i < ORDER.length; i++) {
    const kind = ORDER[(start + i) % ORDER.length] as DailyKind;
    if (kind === 'served') tasks.push({ kind, target: Math.max(8, Math.round((last?.served ?? 8) * 1.1)), reward: pay(1), done: false });
    else if (kind === 'revenue') tasks.push({ kind, target: Math.max(150, Math.round(((last?.revenue ?? 150) * 1.1) / 10) * 10), reward: pay(1), done: false });
    else if (kind === 'praise') tasks.push({ kind, target: Math.max(2, Math.round((last?.praise ?? 2) * 1.2)), reward: pay(0.8), done: false });
    else if (kind === 'happy') {
      if (!last) continue; // the short opening night is no day for this
      tasks.push({ kind, target: HAPPY, reward: pay(1.2), done: false });
    } else {
      // The dish sold least yesterday (but on the menu): a nudge to push it.
      const food = state.menu.map((m) => m.recipeId).filter((id) => recipeById(state.setup.cuisine, id)?.course !== 'drink');
      const pickFrom = food.length > 0 ? food : state.menu.map((m) => m.recipeId);
      if (pickFrom.length === 0) continue;
      const sold = (id: string) => last?.dishes[id] ?? 0;
      const dish = [...pickFrom].sort((a, b) => sold(a) - sold(b) || a.localeCompare(b))[(state.day % 2) % pickFrom.length] as string;
      tasks.push({ kind, dish, target: Math.max(3, Math.round(sold(dish) * 1.3) + 1), reward: pay(0.8), done: false });
    }
  }
  state.dailies = tasks;
}

/** Current value towards the target. */
export function dailyProgress(state: SimState, d: DailyTask): number {
  const ds = state.dayStats;
  switch (d.kind) {
    case 'served':
      return ds.served;
    case 'revenue':
      return Math.floor(ds.revenue);
    case 'praise':
      return ds.praise;
    case 'dish':
      return ds.dishes[d.dish ?? ''] ?? 0;
    case 'happy':
      return ds.satisfactionCount >= HAPPY_MIN_GUESTS ? Math.round((ds.satisfactionSum / ds.satisfactionCount) * 100) : 0;
  }
}

export function dailyTitle(state: SimState, d: DailyTask): string {
  switch (d.kind) {
    case 'served':
      return t('{n} Gäste bewirten', { n: d.target });
    case 'revenue':
      return t('{n} Umsatz machen', { n: euro(d.target) });
    case 'praise':
      return t('{n}-mal gelobt werden', { n: d.target });
    case 'dish':
      return t('{n}× „{dish}“ verkaufen', { n: d.target, dish: recipeById(state.setup.cuisine, d.dish ?? '')?.name ?? d.dish ?? '' });
    case 'happy':
      return t('Gäste im Schnitt zu {n} % zufrieden', { n: d.target });
  }
}

/** Pays out reached tasks. 'happy' is judged at closing time only. */
export function checkDailies(state: SimState, closing = false): void {
  for (const d of state.dailies) {
    if (d.done || (d.kind === 'happy' && !closing)) continue;
    if (dailyProgress(state, d) < d.target) continue;
    d.done = true;
    state.cash += d.reward;
    state.dayStats.story += d.reward;
    const title = dailyTitle(state, d);
    state.events.push({ type: 'dailyDone', title, reward: d.reward });
    state.dayStats.dailyBonus = (state.dayStats.dailyBonus ?? 0) + d.reward;
    state.dayStats.dailyDone = (state.dayStats.dailyDone ?? 0) + 1;
  }
}
