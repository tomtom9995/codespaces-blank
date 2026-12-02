import { WEEKDAYS } from '../sim/calendar';
import type { DayReport } from '../sim/state';

/** Numbers of a day report that can be charted / compared. */
export type Metric = 'revenue' | 'profit' | 'served' | 'lost' | 'dayRating' | 'rating' | 'cash' | 'lostShare';

export function value(r: DayReport, m: Metric): number {
  if (m === 'lostShare') return r.served + r.lost > 0 ? r.lost / (r.served + r.lost) : 0;
  return r[m];
}

export interface Trend {
  delta: number;
  /** Relative change, null when the base is 0. */
  pct: number | null;
  dir: 'up' | 'down' | 'flat';
}

export function compare(cur: number, prev: number, flatBand = 0.02): Trend {
  const delta = cur - prev;
  const pct = prev !== 0 ? delta / Math.abs(prev) : null;
  const rel = pct ?? (delta === 0 ? 0 : Math.sign(delta));
  const dir = Math.abs(rel) <= flatBand ? 'flat' : delta > 0 ? 'up' : 'down';
  return { delta, pct, dir };
}

/** Average over reports[from, to) (clamped); null when empty. */
export function average(reports: readonly DayReport[], m: Metric, from: number, to: number): number | null {
  const slice = reports.slice(Math.max(0, from), Math.max(0, to));
  if (slice.length === 0) return null;
  return slice.reduce((s, r) => s + value(r, m), 0) / slice.length;
}

/** Days in a row (ending with the last report) the metric went up (> 0) or down (< 0). */
export function streak(reports: readonly DayReport[], m: Metric): number {
  let n = 0;
  let sign = 0;
  for (let i = reports.length - 1; i > 0; i--) {
    const d = value(reports[i]!, m) - value(reports[i - 1]!, m);
    const s = Math.sign(d);
    if (s === 0 || (sign !== 0 && s !== sign)) break;
    sign = s;
    n++;
  }
  return n * sign;
}

export function weekdayOf(startWeekday: number, day: number): string {
  return WEEKDAYS[(((startWeekday + day - 1) % 7) + 7) % 7] ?? 'Mo';
}

const LABEL: Partial<Record<Metric, string>> = { revenue: 'Umsatz', profit: 'Gewinn', served: 'Bediente Gäste' };

/**
 * Short German sentences about the last days ("Umsatz steigt seit 3 Tagen", best day, week comparison).
 * `money` formats amounts (kept out so this stays DOM-free and testable).
 */
export function insights(
  reports: readonly DayReport[],
  startWeekday: number,
  money: (v: number) => string,
  plainMoney: (v: number) => string = money,
): string[] {
  const out: string[] = [];
  const n = reports.length;
  if (n < 2) return out;

  // Week against the week before (or the last days against the days before).
  const span = Math.min(7, Math.floor(n / 2));
  if (span >= 2) {
    const now = average(reports, 'profit', n - span, n)!;
    const before = average(reports, 'profit', n - 2 * span, n - span)!;
    const t = compare(now, before);
    const what = span === 7 ? 'diese Woche' : `letzte ${span} Tage`;
    const arrow = t.dir === 'up' ? '📈' : t.dir === 'down' ? '📉' : '➡️';
    out.push(`${arrow} Ø Gewinn ${what}: ${money(now)} pro Tag (davor ${money(before)})`);
  }

  for (const m of ['revenue', 'profit', 'served'] as const) {
    const s = streak(reports, m);
    if (Math.abs(s) >= 2) out.push(`${s > 0 ? '⬆️' : '⬇️'} ${LABEL[m]} ${s > 0 ? 'steigt' : 'sinkt'} seit ${Math.abs(s)} Tagen`);
  }

  const best = reports.reduce((a, b) => (b.profit > a.profit ? b : a));
  out.push(`🏆 Bester Tag: Tag ${best.day} (${weekdayOf(startWeekday, best.day)}) mit ${money(best.profit)}`);

  const lostNow = average(reports, 'lostShare', n - span, n) ?? 0;
  const lostBefore = average(reports, 'lostShare', n - 2 * span, n - span);
  if (lostNow > 0.05 || (lostBefore !== null && lostBefore > 0.05)) {
    const pct = (v: number) => `${Math.round(v * 100)} %`;
    out.push(`🚶 Verlorene Gäste: ${pct(lostNow)}${lostBefore !== null ? ` (davor ${pct(lostBefore)})` : ''}`);
  }

  // Strongest weekday once every weekday was seen.
  if (n >= 7) {
    const sums = new Map<string, { s: number; c: number }>();
    for (const r of reports) {
      const w = weekdayOf(startWeekday, r.day);
      const e = sums.get(w) ?? { s: 0, c: 0 };
      e.s += r.revenue;
      e.c++;
      sums.set(w, e);
    }
    const [wd, e] = [...sums].reduce((a, b) => (b[1].s / b[1].c > a[1].s / a[1].c ? b : a));
    out.push(`📅 Stärkster Wochentag: ${wd} (Ø Umsatz ${plainMoney(e.s / e.c)})`);
  }
  return out;
}
