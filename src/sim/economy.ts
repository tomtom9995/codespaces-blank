import { runAnnex, runClub } from './business';
import { dayLengthTicks, formatHour, hourOfDay, hoursFactor, rollWeather } from './calendar';
import { CONFIG } from './config';
import { LOCATIONS } from './content';
import { dailyMarketingCost } from './marketing';
import { sendEveryoneHome } from './guests';
import { generateCandidates } from './staff';
import { emptyDayStats, type DayReport, type SimState } from './state';
import { checkGoals } from './goals';
import { generateReservations } from './reservations';
import { storyDailyCost, storyEvening, storyMorning, storyRent } from './story';
import { fairWage } from './staff';

/** Wages are agreed for 12 hours; longer opening hours cost more. */
export function dailyWages(state: SimState): number {
  return Math.round(state.staff.reduce((sum, s) => sum + s.wage, 0) * hoursFactor(state));
}

export const CARD_TERMINAL_PER_DAY = 4;

export function dailyRent(state: SimState): number {
  return Math.round(LOCATIONS[state.setup.location].rentPerDay * storyRent(state));
}

export function dailyMarketing(state: SimState): number {
  return dailyMarketingCost(state);
}

/** Ends the day once the clock ran out and guests left (or overtime is over). */
export function checkDayEnd(state: SimState): void {
  const len = dayLengthTicks(state);
  if (state.dayTick < len) return;
  if (state.groups.length > 0 && state.dayTick < len + CONFIG.overtimeTicks) return;
  endDay(state);
}

/**
 * Overnight mood update: fair pay and a reasonable workload keep staff happy.
 * Very unhappy staff quit.
 */
function updateMorale(state: SimState): void {
  for (const s of [...state.staff]) {
    const util = s.role === 'host' ? 0.5 : s.busyTicks / dayLengthTicks(state);
    const pay = s.wage / fairWage(s.role, s.skill) - 1;
    const delta = 0.06 + pay * 0.6 - Math.max(0, util - 0.75) * 0.5 + tipMood(state, s);
    s.morale = Math.max(0, Math.min(1, s.morale + delta));
    s.busyTicks = 0;
    if (s.morale < 0.08) {
      state.staff = state.staff.filter((m) => m.id !== s.id);
      state.events.push({ type: 'staffQuit', name: s.name });
    }
  }
}

/**
 * Tips lift the mood: waiters keep theirs (policy 'staff'), everyone shares
 * (policy 'pool') or the house keeps them, which waiters resent.
 */
function tipMood(state: SimState, s: SimState['staff'][number]): number {
  const tips = state.dayStats.tips;
  const waiters = state.staff.filter((m) => m.role === 'waiter').length || 1;
  switch (state.tipPolicy) {
    case 'staff':
      return s.role === 'waiter' ? Math.min(0.1, tips / waiters / 120) : 0;
    case 'pool':
      return Math.min(0.06, tips / Math.max(1, state.staff.length) / 120);
    case 'house':
      return s.role === 'waiter' ? -0.05 : 0;
  }
}

export function endDay(state: SimState): DayReport {
  sendEveryoneHome(state);
  storyEvening(state);
  const ds = state.dayStats;
  ds.story = -storyDailyCost(state);
  state.cash += ds.story;
  // Side businesses run alongside / after the restaurant.
  ds.annex = runAnnex(state);
  const club = runClub(state);
  ds.club = club.profit;
  ds.clubGuests = club.guests;
  const card = state.cardPayment ? CARD_TERMINAL_PER_DAY : 0;
  ds.cardFees = round2(ds.cardFees + card);
  state.cash -= card;
  state.cash += ds.annex + ds.club;
  const wages = dailyWages(state);
  const rent = dailyRent(state);
  const marketing = dailyMarketing(state);
  state.cash -= wages + rent + marketing;
  const profit = round2(
    ds.revenue + ds.tipsHouse + ds.annex + ds.club + ds.story - ds.foodCost - ds.cardFees - wages - rent - marketing,
  );
  const dayRating = ds.satisfactionCount > 0 ? (ds.satisfactionSum / ds.satisfactionCount) * 5 : state.rating;
  state.rating = Math.round((state.rating * 0.5 + dayRating * 0.5) * 10) / 10;
  state.lossStreak = profit < 0 ? state.lossStreak + 1 : 0;
  const report: DayReport = {
    ...ds,
    complaints: { ...ds.complaints },
    revenue: round2(ds.revenue),
    foodCost: round2(ds.foodCost),
    day: state.day,
    wages,
    rent,
    marketing,
    profit,
    dayRating: Math.round(dayRating * 10) / 10,
    rating: state.rating,
    cash: round2(state.cash),
  };
  state.reports.push(report);
  if (state.reports.length > 30) state.reports.shift();
  updateMorale(state);
  // Overnight the staff tidies up and goes back to the door.
  state.tasks = [];
  state.dirtyTables = [];
  for (const s of state.staff) {
    s.taskId = 0;
    s.timer = 0;
    s.path = [];
  }
  state.events.push({ type: 'dayEnded', day: state.day });
  checkGoals(state);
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
  state.hours = { ...state.nextHours };
  rollWeather(state);
  generateCandidates(state);
  generateReservations(state);
  storyMorning(state);
  return true;
}

/** In-game time of day as "HH:MM" (15-minute steps). */
export function clockText(state: SimState): string {
  return formatHour(Math.min(hourOfDay(state), state.hours.close));
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
