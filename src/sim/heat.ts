/**
 * Where things happen: how much each table is used, where the waiters walk
 * (heatmap, fading over a few days) and how full the restaurant is over the
 * day (half-hour samples for the report's chart).
 */
import { TICKS_PER_HOUR } from './calendar';
import { onDuty } from './shifts';
import type { SimState } from './state';
import { computeSeating } from './world';

/** Heat sampling interval, the daily fade and the chart's sampling step. */
export const HEAT = { every: 5, fade: 0.5, curveStep: TICKS_PER_HOUR / 2 } as const;

export interface HeatMap {
  /** Waiter presence per cell (flat grid index). */
  walk: number[];
  /** Seated-group time per table id. */
  tables: Record<string, number>;
}

function heatOf(state: SimState): HeatMap {
  const n = state.grid.width * state.grid.depth;
  if (!state.heat || state.heat.walk.length !== n) state.heat = { walk: new Array<number>(n).fill(0), tables: {} };
  return state.heat;
}

/** Per tick: sample walking, seated tables and (every half hour) the load curve. */
export function trackHeat(state: SimState): void {
  if (state.dayTick % HEAT.every === 0) {
    const h = heatOf(state);
    const w = state.grid.width;
    for (const s of state.staff) {
      if (s.role !== 'waiter' || !onDuty(state, s)) continue;
      const i = Math.round(s.z) * w + Math.round(s.x);
      if (i >= 0 && i < h.walk.length) h.walk[i] = (h.walk[i] ?? 0) + 1;
    }
    for (const g of state.groups) {
      if (!g.tableId || g.phase === 'seating' || g.phase === 'leaving') continue;
      h.tables[g.tableId] = (h.tables[g.tableId] ?? 0) + 1;
    }
  }
  if (state.dayTick % HEAT.curveStep === 0) {
    const seating = computeSeating(state);
    const used = new Set(state.groups.filter((g) => g.tableId).map((g) => g.tableId));
    const share = seating.length > 0 ? seating.filter((t) => used.has(t.tableId)).length / seating.length : 0;
    const team = state.staff.filter((m) => (m.role === 'waiter' || m.role === 'cook') && onDuty(state, m));
    const staff = team.length > 0 ? team.reduce((a, m) => a + (m.load ?? 0), 0) / team.length : 0;
    const ds = state.dayStats;
    ds.curveStart ??= state.hours.open + state.dayTick / TICKS_PER_HOUR;
    (ds.loadCurve ??= []).push(Math.round(share * 100) / 100);
    (ds.staffCurve ??= []).push(Math.round(staff * 100) / 100);
  }
}

/** Morning: yesterday's heat fades, so the map shows the last few days. */
export function fadeHeat(state: SimState): void {
  const h = state.heat;
  if (!h) return;
  h.walk = h.walk.map((v) => Math.round(v * HEAT.fade));
  const tables: Record<string, number> = {};
  for (const [id, v] of Object.entries(h.tables)) {
    // Tables that are gone drop out.
    if (state.objects.some((o) => String(o.id) === id)) tables[id] = Math.round(v * HEAT.fade);
  }
  h.tables = tables;
}

export type TableHeat = 'popular' | 'normal' | 'avoided';

/** Each table's popularity relative to the others (needs some data to judge). */
export function tablePopularity(state: SimState): { tableId: number; share: number; kind: TableHeat }[] {
  const h = state.heat;
  const tables = state.objects.filter((o) => o.type === 'table2' || o.type === 'table4');
  const values = tables.map((t) => h?.tables[t.id] ?? 0);
  const max = Math.max(0, ...values);
  const enough = values.reduce((a, b) => a + b, 0) > 200;
  return tables.map((t, i) => {
    const share = max > 0 ? (values[i] ?? 0) / max : 0;
    const kind: TableHeat = !enough ? 'normal' : share >= 0.7 ? 'popular' : share < 0.2 ? 'avoided' : 'normal';
    return { tableId: t.id, share, kind };
  });
}

/** In-game hour of curve sample `i` (sampled every half hour from opening). */
export function curveHour(start: number, i: number): number {
  return start + i * (HEAT.curveStep / TICKS_PER_HOUR);
}
