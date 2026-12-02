import { describe, expect, it } from 'vitest';
import { emptyDayStats, type DayReport } from '../src/sim/state';
import { average, compare, insights, streak, weekdayOf } from '../src/ui/trends';

function report(day: number, revenue: number, profit: number, served = 20, lost = 0): DayReport {
  return { ...emptyDayStats(), day, revenue, profit, served, lost, wages: 0, rent: 0, marketing: 0, dayRating: 3, rating: 3, cash: 1000 };
}

describe('trends', () => {
  it('compares two values', () => {
    expect(compare(110, 100).dir).toBe('up');
    expect(compare(110, 100).pct).toBeCloseTo(0.1);
    expect(compare(90, 100).dir).toBe('down');
    expect(compare(101, 100).dir).toBe('flat');
    expect(compare(5, 0).pct).toBeNull();
    expect(compare(-50, -100).dir).toBe('up');
  });

  it('averages a range and counts streaks', () => {
    const r = [report(1, 100, 10), report(2, 120, 20), report(3, 150, 30), report(4, 140, 40)];
    expect(average(r, 'revenue', 0, 2)).toBe(110);
    expect(average(r, 'revenue', 5, 9)).toBeNull();
    expect(streak(r, 'profit')).toBe(3);
    expect(streak(r, 'revenue')).toBe(-1);
  });

  it('maps days to weekdays', () => {
    expect(weekdayOf(0, 1)).toBe('Mo');
    expect(weekdayOf(5, 3)).toBe('Mo');
  });

  it('writes insights for a week', () => {
    const r = Array.from({ length: 10 }, (_, i) => report(i + 1, 500 + i * 50, 50 + i * 10, 30, i < 5 ? 8 : 2));
    const text = insights(r, 0, (v) => `${v}€`).join('\n');
    expect(text).toContain('Ø Gewinn');
    expect(text).toContain('Umsatz steigt seit 9 Tagen');
    expect(text).toContain('Bester Tag: Tag 10');
    expect(text).toContain('Stärkster Wochentag');
    expect(insights([report(1, 1, 1)], 0, String)).toEqual([]);
  });
});
