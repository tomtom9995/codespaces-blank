import { CONFIG } from './config';
import { sendEveryoneHome } from './guests';
import { emptyDayStats, type DayReport, type SimState } from './state';

export function dailyWages(state: SimState): number {
  return state.staff.reduce((sum, s) => sum + CONFIG.wages[s.role], 0);
}

/** Ends the day once the clock ran out and guests left (or overtime is over). */
export function checkDayEnd(state: SimState): void {
  if (state.dayTick < CONFIG.dayTicks) return;
  if (state.groups.length > 0 && state.dayTick < CONFIG.dayTicks + CONFIG.overtimeTicks) return;
  endDay(state);
}

export function endDay(state: SimState): DayReport {
  sendEveryoneHome(state);
  const wages = dailyWages(state);
  const rent = CONFIG.rentPerDay;
  state.cash -= wages + rent;
  const ds = state.dayStats;
  const profit = round2(ds.revenue - ds.foodCost - wages - rent);
  const dayRating = ds.satisfactionCount > 0 ? (ds.satisfactionSum / ds.satisfactionCount) * 5 : state.rating;
  state.rating = Math.round((state.rating * 0.5 + dayRating * 0.5) * 10) / 10;
  state.lossStreak = profit < 0 ? state.lossStreak + 1 : 0;
  const report: DayReport = {
    ...ds,
    revenue: round2(ds.revenue),
    foodCost: round2(ds.foodCost),
    day: state.day,
    wages,
    rent,
    profit,
    dayRating: Math.round(dayRating * 10) / 10,
    rating: state.rating,
    cash: round2(state.cash),
  };
  state.reports.push(report);
  // Overnight the staff tidies up and goes back to the door.
  state.tasks = [];
  state.dirtyTables = [];
  for (const s of state.staff) {
    s.taskId = 0;
    s.timer = 0;
    s.path = [];
  }
  state.events.push({ type: 'dayEnded', day: state.day });
  if (state.lossStreak >= CONFIG.lossDaysForGameOver) {
    state.phase = 'gameOver';
    state.events.push({ type: 'gameOver' });
  } else {
    state.phase = 'report';
  }
  return report;
}

export function startNextDay(state: SimState): boolean {
  if (state.phase !== 'report') return false;
  state.phase = 'running';
  state.day += 1;
  state.dayTick = 0;
  state.nextArrival = 0;
  state.dayStats = emptyDayStats();
  return true;
}

/** In-game time of day as "HH:MM". */
export function clockText(state: SimState): string {
  const span = (CONFIG.closeHour - CONFIG.openHour) * 60;
  const minutes = Math.min(span, Math.floor((state.dayTick / CONFIG.dayTicks) * span));
  const h = CONFIG.openHour + Math.floor(minutes / 60);
  const m = Math.floor((minutes % 60) / 15) * 15;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
