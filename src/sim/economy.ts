import { euro, t } from '../i18n';
import { PAYMENT } from './payment';
import { runBranches } from './branches';
import { BACKROOM_RENT, runAnnex, runClub } from './business';
import { dayLengthTicks, formatHour, hourOfDay, hoursFactor, rollWeather } from './calendar';
import { CONFIG } from './config';
import { LOCATIONS } from './content';
import { dailyMarketingCost } from './marketing';
import { sendEveryoneHome } from './guests';
import { generateCandidates } from './staff';
import { emptyDayStats, type DayReport, type SimState } from './state';
import { checkGoals } from './goals';
import { checkDailies, pickDailies } from './dailies';
import { outlook, unlockedToday } from './intro';
import { generateReservations } from './reservations';
import { storyDailyCost, storyEvening, storyMorning, storyProfitShare, storyRent } from './story';
import { QUIT, ROLE_NAMES, fairWage, fireStaff, wantsToQuit } from './staff';
import { payLoans } from './bank';
import { runPlannedMove } from './relocation';
import { autoArrange } from './arrange';
import { ensurePass } from './world';
import { fadeHeat } from './heat';
import { settleDelivery } from './delivery';
import { advanceTrainings, startTrainings } from './training';
import { MAX_STREAK, morningSickCalls, planInfo, todayPlan, worksToday } from './shifts';
import { regularsEvening, regularsMorning } from './regulars';
import { checkCareer } from './career';
import { overdraftInterest, overdraftLimit, refreshOffers, settleDeals } from './deals';
import { hasBackroom, outdoorOpen } from './zones';
import { outdoorDayCost } from './outdoor';
import { cookCalm, fadeFame } from './cooks';

/** A line for tonight's report and the news log. */
function note(state: SimState, icon: string, text: string): void {
  state.dayStats.notes.push(`${icon} ${text}`);
  state.story.log.unshift({ day: state.day, icon, text });
  if (state.story.log.length > 30) state.story.log.length = 30;
}

/** Wages are agreed for 12 hours; longer opening hours cost more. */
export function dailyWages(state: SimState): number {
  return Math.round(state.staff.reduce((sum, s) => sum + s.wage * planInfo(todayPlan(state, s)).wage, 0) * hoursFactor(state));
}


export function dailyRent(state: SimState): number {
  // The small starter shop is only part of the building: 60 % of the rent (the back room adds a bit).
  const size = state.premises === 'small' ? 0.6 + (hasBackroom(state) ? BACKROOM_RENT : 0) : 1;
  return Math.round(LOCATIONS[state.setup.location].rentPerDay * storyRent(state) * size);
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
function updateMorale(state: SimState, report: DayReport): void {
  const before = avgMorale(state);
  const quit: NonNullable<DayReport['team']>['quit'] = [];
  for (const s of [...state.staff]) {
    const reasons = moraleForecast(state, s);
    const sum = reasons.reduce((a, r) => a + r.delta, 0);
    const delta = sum < 0 ? sum * cookCalm(s) : sum;
    s.morale = Math.max(0, Math.min(1, s.morale + delta));
    s.streak = worksToday(state, s) ? (s.streak ?? 0) + 1 : 0;
    s.busyTicks = 0;
    s.doneToday = 0;
    s.breakUsed = false;
    s.breakTicks = 0;
    s.unhappyNights = s.morale < QUIT.critical ? (s.unhappyNights ?? 0) + 1 : 0;
    if (s.unhappyNights >= QUIT.nights) {
      // The biggest minus is the reason they give.
      const worst = [...reasons].sort((a, b) => a.delta - b.delta)[0];
      const reason = worst && worst.delta < 0 ? worst.label : t('fühlt sich nicht wertgeschätzt');
      fireStaff(state, s.id, false);
      quit.push({ name: s.name, role: s.role, reason });
      state.events.push({ type: 'staffQuit', name: s.name, role: s.role, reason });
      state.story.log.unshift({ day: state.day, icon: '🚪', text: t('{name} ({n}) hat gekündigt – {reason}', { name: s.name, n: ROLE_NAMES[s.role], reason }) });
    }
  }
  report.team = {
    quit,
    warned: state.staff.filter((m) => wantsToQuit(m)).map((m) => m.name),
    hired: [...(report.hired ?? [])],
    morale: Math.round(avgMorale(state) * 100) / 100,
    moraleBefore: Math.round(before * 100) / 100,
  };
}

function avgMorale(state: SimState): number {
  return state.staff.length ? state.staff.reduce((a, m) => a + m.morale, 0) / state.staff.length : 0;
}

export interface MoraleReason {
  /** German explanation, e.g. "Lohn 10 % unter fair". */
  label: string;
  /** Change tonight (morale is 0..1). */
  delta: number;
}

/**
 * Tonight's mood change and why (same numbers the overnight update uses).
 * `util` is the share of the day spent working so far.
 */
/** Mood effects of the weekly plan. */
export const REST = { offDay: 0.04, perDay: 0.01, maxPenalty: 0.05 } as const;

export function moraleForecast(state: SimState, s: SimState['staff'][number]): MoraleReason[] {
  const util = s.role === 'host' ? 0.5 : s.busyTicks / dayLengthTicks(state);
  const pay = s.wage / fairWage(s.role, s.skill) - 1;
  const out: MoraleReason[] = [{ label: t('Gute Arbeit im Team'), delta: 0.06 }];
  const payPct = Math.round(Math.abs(pay) * 100);
  out.push({
    label: Math.abs(pay) < 0.01 ? t('Lohn ist fair') : pay > 0 ? t('Lohn {payPct} % über fair', { payPct }) : t('Lohn {payPct} % unter fair', { payPct }),
    delta: pay * 0.6,
  });
  const over = Math.max(0, util - 0.75);
  out.push({
    label: over > 0 ? t('Viel zu tun ({n} % ausgelastet)', { n: Math.round(util * 100) }) : t('Auslastung ok ({n} %)', { n: Math.round(util * 100) }),
    delta: -over * 0.5,
  });
  // Days off: a rest lifts the mood, too many days in a row wear people down.
  if (!s.sick && (todayPlan(state, s) === 'off' || s.offDay === state.day)) out.push({ label: t('Freier Tag – gut erholt'), delta: REST.offDay });
  const streak = worksToday(state, s) ? (s.streak ?? 0) + 1 : 0;
  if (streak > MAX_STREAK) {
    out.push({ label: t('{streak} Tage am Stück ohne freien Tag', { streak }), delta: -Math.min(REST.maxPenalty, REST.perDay * (streak - MAX_STREAK)) });
  }
  const tip = tipMood(state, s);
  if (tip !== 0 || state.tipPolicy === 'house') {
    out.push({ label: tip < 0 ? t('Trinkgeld behält das Haus') : t('Trinkgeld heute'), delta: tip });
  }
  return out;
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
  regularsEvening(state);
  const ds = state.dayStats;
  // Story money booked during the day (catering, food truck, daily tasks) stays in the report.
  const storyCost = storyDailyCost(state);
  ds.story = round2(ds.story - storyCost);
  state.cash -= storyCost;
  // Side businesses run alongside / after the restaurant.
  ds.annex = runAnnex(state);
  const club = runClub(state);
  ds.club = club.profit;
  ds.clubGuests = club.guests;
  if (club.note) ds.notes.push(club.note);
  const card = PAYMENT[state.payment].daily;
  ds.cardFees = round2(ds.cardFees + card);
  state.cash -= card;
  state.cash += ds.annex + ds.club;
  // Terrace fee and energy for heaters/lights on days the outdoor areas were open.
  ds.outdoor = (['terrace', 'garden'] as const).reduce((sum, z) => sum + (outdoorOpen(state, z) ? outdoorDayCost(state, z) : 0), 0);
  state.cash -= ds.outdoor;
  const wages = dailyWages(state);
  const rent = dailyRent(state);
  const marketing = dailyMarketing(state);
  state.cash -= wages + rent + marketing;
  // Loan payments: only the interest is a cost, repayment just moves money.
  payLoans(state);
  advanceTrainings(state);
  fadeFame(state);
  settleDelivery(state);
  for (const n of settleDeals(state)) note(state, n.icon, n.text);
  // Overdraft (Dispo): interest on a negative balance.
  const od = overdraftInterest(state);
  if (od > 0) {
    state.cash -= od;
    ds.loanInterest += od;
    note(state, '🏦', t('Konto im Minus: {n} Dispozinsen', { n: euro(od, 2) }));
  }
  checkDailies(state, true);
  // Small places live on goodwill: a tip jar for happy days on the first two levels (P6a).
  const jar = tipJar(state);
  if (jar > 0) {
    state.cash += jar;
    ds.story = round2(ds.story + jar);
    ds.tipJar = jar;
  }
  ds.loanInterest = round2(ds.loanInterest);
  ds.loanRepay = round2(ds.loanRepay);
  ds.contracts = round2(ds.contracts);
  let profit = round2(
    ds.revenue +
      ds.tipsHouse +
      ds.annex +
      ds.club +
      ds.story -
      ds.foodCost -
      ds.cardFees -
      wages -
      rent -
      marketing -
      ds.loanInterest -
      ds.contracts -
      ds.deliveryFees -
      ds.training -
      (ds.outdoor ?? 0),
  );
  // An investor takes a share of a good day.
  const share = storyProfitShare(state);
  if (share > 0 && profit > 0) {
    const payout = round2(profit * share);
    state.cash -= payout;
    ds.story = round2(ds.story - payout);
    profit = round2(profit - payout);
    note(state, '💼', t('Investor: {n} % vom Gewinn = {n2}', { n: Math.round(share * 100), n2: euro(payout, 2) }));
  }
  // Far below the overdraft limit two nights running: the bank cancels the account.
  const limit = overdraftLimit(state);
  state.finance.overdraftNights = state.cash < -limit ? state.finance.overdraftNights + 1 : 0;
  if (state.finance.overdraftNights === 1) note(state, '⚠', t('Über dem Dispo-Limit (−{limit} €)! Noch eine Nacht, dann kündigt die Bank.', { limit }));
  const dayRating = ds.satisfactionCount > 0 ? (ds.satisfactionSum / ds.satisfactionCount) * 5 : state.rating;
  state.rating = Math.round((state.rating * 0.5 + dayRating * 0.5) * 10) / 10;
  state.lossStreak = profit < 0 ? state.lossStreak + 1 : 0;
  const report: DayReport = {
    ...ds,
    complaints: { ...ds.complaints },
    dishes: { ...ds.dishes },
    notes: [...ds.notes],
    dishRevenue: { ...ds.dishRevenue },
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
    outlook: outlook(state),
  };
  // The branch managers close their day too.
  if (state.branches.length > 0) {
    runBranches(state);
    report.branches = state.branches.map((b) => ({ name: b.name, profit: b.lastProfit, served: b.lastServed, cash: Math.round(b.state.cash) }));
  }
  state.reports.push(report);
  const tv = state.totals;
  tv.days += 1;
  tv.revenue = round2(tv.revenue + report.revenue);
  tv.profit = round2(tv.profit + profit);
  tv.served += report.served;
  tv.lost += report.lost;
  tv.tips = round2(tv.tips + report.tips);
  tv.interest = round2(tv.interest + report.loanInterest);
  if (state.reports.length > 30) state.reports.shift();
  updateMorale(state, report);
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
  checkCareer(state);
  const insolvent = state.finance.overdraftNights >= 2;
  // Bankrupt: three loss days in a row with an empty till – or the bank cancels the account.
  const broke = state.lossStreak >= CONFIG.lossDaysForGameOver && state.cash < 0;
  if (broke || insolvent) {
    state.gameOverReason = insolvent ? 'insolvency' : 'loss';
    state.phase = 'gameOver';
    state.events.push({ type: 'gameOver' });
  } else {
    state.phase = 'report';
  }
  return report;
}

export function startNextDay(state: SimState): boolean {
  if (state.phase !== 'report') return false;
  // A move planned for tonight happens before the doors open.
  runPlannedMove(state);
  if (state.plannedTidy) {
    state.plannedTidy = false;
    autoArrange(state, state.tidyStyle ?? 'compact');
  }
  ensurePass(state);
  fadeHeat(state);
  state.phase = 'running';
  state.day += 1;
  state.dayTick = 0;
  state.nextArrival = 0;
  state.dayStats = emptyDayStats();
  state.hours = { ...state.nextHours };
  rollWeather(state);
  generateCandidates(state);
  refreshOffers(state);
  startTrainings(state);
  morningSickCalls(state);
  regularsMorning(state);
  generateReservations(state);
  storyMorning(state);
  pickDailies(state);
  for (const u of unlockedToday(state)) state.events.push({ type: 'systemUnlocked', icon: u.icon, label: u.label, what: u.what });
  return true;
}

/** In-game time of day as "HH:MM" (15-minute steps). */
export function clockText(state: SimState): string {
  return formatHour(Math.min(hourOfDay(state), state.hours.close));
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Bonus for a happy day on levels 1–2: per served guest, at an average satisfaction of 70 % or more. */
export function tipJar(state: SimState): number {
  const ds = state.dayStats;
  if (state.career.level > 2 || ds.satisfactionCount < 5) return 0;
  if (ds.satisfactionSum / ds.satisfactionCount < CONFIG.tipJarMinSatisfaction) return 0;
  return Math.round(ds.served * CONFIG.tipJarPerGuest);
}
