import { t } from '../i18n';
/**
 * Supplier deals and less official money, modelled on how bars and
 * restaurants are really financed:
 *
 * - Drinks supplier loan: interest-free money, paid off by
 *   buying their beer. Minimum purchase per day, compensation for every
 *   missing drink, penalty for leaving early.
 * - Equipment for a supply contract (tap system, fridge, espresso machine).
 * - Cash from "Getränke-Toni": no paperwork, cheap goods "off the lorry",
 *   risky inspections, people come by when you miss an instalment.
 * - Loan shark: only shows up when cash is tight.
 *
 * Also the bank overdraft (Dispo): negative cash costs interest, and too far
 * below the limit for two nights means the bank pulls the plug.
 */
import { recipeOf } from './menu';
import { nextFloat } from './rng';
import type { SimState } from './state';

export type DealId = 'breweryLoan' | 'breweryGear' | 'wholesale' | 'coffee' | 'toni' | 'shark';

export interface DealTemplate {
  id: DealId;
  icon: string;
  partner: string;
  title: string;
  /** The pitch, as the partner would put it. */
  pitch: string;
  /** Cash paid out on signing. */
  cash: number;
  /** What you get besides cash (equipment), shown to the player. */
  gear: string | null;
  days: number;
  /** Drinks to sell per day; every missing one costs `shortfallFee`. */
  minDrinks: number;
  shortfallFee: number;
  /** Fixed cost per day (e.g. coffee supply). */
  dailyFee: number;
  /** Instalments for cash deals: total to pay back, spread over `days`. */
  repay: number;
  /** Purchase price of drinks (factor) while the contract runs. */
  drinkCost: number;
  /** Drink quality and guest satisfaction while the contract runs. */
  drinkQuality: number;
  satisfaction: number;
  /** Penalty for leaving early (plus the unpaid part of brewery money). */
  exitFee: number;
  /** Chance per day of an inspection (dubious goods). */
  inspection: number;
  shady: boolean;
  /** The small print, one line per point. */
  terms: string[];
}

export const DEALS: Record<DealId, DealTemplate> = {
  breweryLoan: {
    id: 'breweryLoan',
    icon: '🍺',
    partner: t('Getränkehaus Hopfenstolz'),
    title: t('Darlehen vom Getränkelieferanten'),
    pitch: t('„5.000 € auf die Hand, null Zinsen. Sie schenken nur unsere Getränke aus – das Darlehen trinkt sich quasi von selbst ab.“'),
    cash: 5000,
    gear: null,
    days: 30,
    minDrinks: 30,
    shortfallFee: 3,
    dailyFee: 0,
    repay: 0,
    drinkCost: 1.15,
    drinkQuality: 0,
    satisfaction: 0,
    exitFee: 1500,
    inspection: 0,
    shady: false,
    terms: [
      t('Keine Zinsen – getilgt wird über deinen Getränkeeinkauf'),
      t('Getränke im Einkauf 15 % teurer (nur Hopfenstolz)'),
      t('Mindestabnahme 30 Getränke pro Tag, sonst 3 € je fehlendes'),
      t('Vorzeitiger Ausstieg: Restdarlehen + 1.500 € Vertragsstrafe'),
    ],
  },
  breweryGear: {
    id: 'breweryGear',
    icon: '🚰',
    partner: t('Getränkehaus Hopfenstolz'),
    title: t('Zapfanlage & Schankausstattung'),
    pitch: t('„Neue Zapfanlage, Kühlung, Gläser mit Logo – alles von uns gestellt. Sie binden sich nur an unser Fass.“'),
    cash: 0,
    gear: t('Zapfanlage, Kühlung, Logo-Gläser'),
    days: 40,
    minDrinks: 35,
    shortfallFee: 4,
    dailyFee: 0,
    repay: 0,
    drinkCost: 1.05,
    drinkQuality: 0.08,
    satisfaction: 0.03,
    exitFee: 4000,
    inspection: 0,
    shady: false,
    terms: [
      t('Frisch gezapft: Getränke besser, Gäste zufriedener'),
      t('Getränke im Einkauf 5 % teurer'),
      t('Mindestabnahme 35 Getränke pro Tag, sonst 4 € je fehlendes'),
      t('Ausstieg: Anlage ablösen für 4.000 €'),
    ],
  },
  wholesale: {
    id: 'wholesale',
    icon: '🥤',
    partner: t('Getränke Krause'),
    title: t('Werbekostenzuschuss'),
    pitch: t('„2.000 € Werbekostenzuschuss und eine Kühlvitrine. Dafür kommen alle Softdrinks von uns.“'),
    cash: 2000,
    gear: t('Kühlvitrine mit Logo'),
    days: 20,
    minDrinks: 15,
    shortfallFee: 2,
    dailyFee: 0,
    repay: 0,
    drinkCost: 1.1,
    drinkQuality: 0.02,
    satisfaction: 0,
    exitFee: 1200,
    inspection: 0,
    shady: false,
    terms: [
      t('Getränke im Einkauf 10 % teurer'),
      t('Mindestabnahme 15 Getränke pro Tag, sonst 2 € je fehlendes'),
      t('Ausstieg: Zuschuss anteilig zurück + 1.200 €'),
    ],
  },
  coffee: {
    id: 'coffee',
    icon: '☕',
    partner: t('Rösterei Bohnenglück'),
    title: t('Siebträger gestellt'),
    pitch: t('„Eine echte Siebträgermaschine, Wert 6.000 €. Sie zahlen nur die Bohnen – zum Festpreis.“'),
    cash: 0,
    gear: t('Siebträgermaschine'),
    days: 30,
    minDrinks: 0,
    shortfallFee: 0,
    dailyFee: 35,
    repay: 0,
    drinkCost: 1,
    drinkQuality: 0.06,
    satisfaction: 0.02,
    exitFee: 2500,
    inspection: 0,
    shady: false,
    terms: [
      t('Bessere Getränke, zufriedenere Gäste'),
      t('Fester Bohnenbezug: 35 € pro Tag, auch an ruhigen Tagen'),
      t('Ausstieg: Maschine ablösen für 2.500 €'),
    ],
  },
  toni: {
    id: 'toni',
    icon: '🕶',
    partner: t('„Getränke-Toni“'),
    title: t('Bargeld ohne Papierkram'),
    pitch: t('„3.000 bar, keine Fragen, keine Bank. Und meine Ware ist billig – frag nicht, woher.“'),
    cash: 3000,
    gear: null,
    days: 12,
    minDrinks: 0,
    shortfallFee: 0,
    dailyFee: 0,
    repay: 4200,
    drinkCost: 0.8,
    drinkQuality: -0.06,
    satisfaction: 0,
    exitFee: 0,
    inspection: 0.04,
    shady: true,
    terms: [
      t('Zurück: 4.200 € in 12 Tagesraten à 350 € (40 % Aufschlag)'),
      t('Getränke 20 % billiger – aber schlechter'),
      t('Zoll oder Gesundheitsamt können vorbeischauen (Bußgeld, Ruf)'),
      t('Rate verpasst? Toni schickt Leute.'),
    ],
  },
  shark: {
    id: 'shark',
    icon: '🦈',
    partner: t('Ein „Freund“ vom Hafen'),
    title: t('Schnelles Geld'),
    pitch: t('„Du siehst aus, als bräuchtest du Hilfe. 2.500 sofort. Zurück in zehn Tagen – mit etwas Dankbarkeit.“'),
    cash: 2500,
    gear: null,
    days: 10,
    minDrinks: 0,
    shortfallFee: 0,
    dailyFee: 0,
    repay: 4000,
    drinkCost: 1,
    drinkQuality: 0,
    satisfaction: 0,
    exitFee: 0,
    inspection: 0,
    shady: true,
    terms: [
      t('Zurück: 4.000 € in 10 Tagesraten à 400 € (60 % Aufschlag)'),
      t('Keine Prüfung, kein Vertrag'),
      t('Rate verpasst? Dann wird es ungemütlich – für Laden und Ruf.'),
    ],
  },
};

export interface DealOffer {
  id: number;
  deal: DealId;
  /** Last day the offer stands. */
  until: number;
}

export interface Contract {
  id: number;
  deal: DealId;
  startDay: number;
  daysLeft: number;
  /** Cash deals: still owed. */
  owed: number;
  /** Missed instalments (cash deals). */
  missed: number;
  /** Drinks sold yesterday (for the card). */
  lastDrinks: number;
}

export interface FinanceState {
  offers: DealOffer[];
  contracts: Contract[];
  /** Nights in a row below the overdraft limit. */
  overdraftNights: number;
}

export function createFinance(): FinanceState {
  return { offers: [], contracts: [], overdraftNights: 0 };
}

/** Overdraft (Dispo): how far the account may go below zero. */
export function overdraftLimit(state: SimState): number {
  return Math.round((1000 + state.rating * 500) / 100) * 100;
}

/** Overdraft interest per day on the negative balance. */
export const OVERDRAFT_RATE = 0.003;

function active(state: SimState): { c: Contract; tv: DealTemplate }[] {
  return state.finance.contracts.map((c) => ({ c, tv: DEALS[c.deal] }));
}

/** Purchase price factor for drinks from all running contracts. */
export function dealDrinkCost(state: SimState): number {
  return active(state).reduce((a, { tv }) => a * tv.drinkCost, 1);
}

export function dealDrinkQuality(state: SimState): number {
  return active(state).reduce((a, { tv }) => a + tv.drinkQuality, 0);
}

export function dealSatisfaction(state: SimState): number {
  return active(state).reduce((a, { tv }) => a + tv.satisfaction, 0);
}

/** Drinks sold today (all drink recipes). */
export function drinksToday(state: SimState): number {
  let n = 0;
  for (const [id, count] of Object.entries(state.dayStats.dishes)) {
    if (recipeOf(state, id)?.course === 'drink') n += count;
  }
  return n;
}

/** New offers now and then; the loan shark only when money is tight. */
export function refreshOffers(state: SimState): void {
  const f = state.finance;
  f.offers = f.offers.filter((o) => o.until >= state.day);
  const taken = new Set([...f.contracts.map((c) => c.deal), ...f.offers.map((o) => o.deal)]);
  const add = (deal: DealId, days: number) => {
    if (taken.has(deal)) return;
    f.offers.push({ id: state.nextId++, deal, until: state.day + days - 1 });
    taken.add(deal);
  };
  // Shark: appears when the account is close to empty.
  if (state.cash < 800) add('shark', 2);
  // A rep visits every few days.
  if (state.day >= 2 && (state.day % 4 === 2 || f.offers.length === 0)) {
    const pool: DealId[] = ['breweryLoan', 'breweryGear', 'wholesale', 'coffee', 'toni'];
    const free = pool.filter((d) => !taken.has(d));
    for (let i = 0; i < 2 && free.length > 0; i++) {
      const k = Math.floor(nextFloat(state.rng) * free.length);
      add(free.splice(k, 1)[0]!, 6);
    }
  }
}

export type DealError = 'notFound' | 'dealRunning';

export function acceptDeal(state: SimState, offerId: number): Contract | DealError {
  const f = state.finance;
  const offer = f.offers.find((o) => o.id === offerId);
  if (!offer) return 'notFound';
  const tv = DEALS[offer.deal];
  if (f.contracts.some((c) => DEALS[c.deal].partner === tv.partner && tv.minDrinks > 0 && DEALS[c.deal].minDrinks > 0))
    return 'dealRunning';
  const c: Contract = { id: state.nextId++, deal: tv.id, startDay: state.day, daysLeft: tv.days, owed: tv.repay, missed: 0, lastDrinks: 0 };
  f.contracts.push(c);
  f.offers = f.offers.filter((o) => o.id !== offerId);
  if (tv.cash > 0) {
    state.cash += tv.cash;
    state.dayStats.loanIn += tv.cash;
  }
  return c;
}

/** What leaving a contract early costs right now. */
export function exitCost(c: Contract): number {
  const tv = DEALS[c.deal];
  if (tv.repay > 0) return round2(c.owed);
  // Unpaid part of the money received, plus the penalty.
  const unpaid = tv.cash * (c.daysLeft / tv.days);
  return round2(unpaid + tv.exitFee);
}

export function cancelContract(state: SimState, id: number): true | 'notFound' | 'noCash' {
  const f = state.finance;
  const c = f.contracts.find((x) => x.id === id);
  if (!c) return 'notFound';
  const cost = exitCost(c);
  if (state.cash < cost) return 'noCash';
  state.cash -= cost;
  const tv = DEALS[c.deal];
  if (tv.repay > 0) {
    // Paying off a cash deal: principal is repayment, the rest interest.
    const principalShare = tv.cash / tv.repay;
    state.dayStats.loanRepay += round2(cost * principalShare);
    state.dayStats.loanInterest += round2(cost * (1 - principalShare));
  } else state.dayStats.contracts += cost;
  f.contracts = f.contracts.filter((x) => x.id !== id);
  return true;
}

/** One line per thing that happened tonight, for the news / report. */
export interface DealNews {
  icon: string;
  text: string;
}

/**
 * Overnight: minimum purchases, fees, instalments, inspections, consequences.
 * Returns news lines; money goes into dayStats (contracts = cost).
 */
export function settleDeals(state: SimState): DealNews[] {
  const out: DealNews[] = [];
  const ds = state.dayStats;
  const drinks = drinksToday(state);
  for (const { c, tv } of active(state)) {
    c.lastDrinks = drinks;
    if (tv.minDrinks > 0 && drinks < tv.minDrinks) {
      const fee = (tv.minDrinks - drinks) * tv.shortfallFee;
      state.cash -= fee;
      ds.contracts += fee;
      out.push({ icon: tv.icon, text: t('{partner}: {drinks} Getränke unter Mindestabnahme – {fee} € Ausgleich', { partner: tv.partner, drinks: tv.minDrinks - drinks, fee }) });
    }
    if (tv.dailyFee > 0) {
      state.cash -= tv.dailyFee;
      ds.contracts += tv.dailyFee;
    }
    if (tv.repay > 0 && c.owed > 0) {
      const rate = round2(tv.repay / tv.days);
      const due = Math.min(rate, c.owed);
      if (state.cash >= due) {
        state.cash -= due;
        c.owed = round2(c.owed - due);
        const principalShare = tv.cash / tv.repay;
        ds.loanRepay += round2(due * principalShare);
        ds.loanInterest += round2(due * (1 - principalShare));
      } else {
        c.missed += 1;
        consequences(state, c, tv, out);
      }
    }
    if (tv.inspection > 0 && nextFloat(state.rng) < tv.inspection) {
      state.cash -= 1500;
      ds.contracts += 1500;
      state.story.reputation = Math.max(0, state.story.reputation - 10);
      out.push({ icon: '🚔', text: t('Kontrolle! Ware ohne Papiere – 1.500 € Bußgeld, der Ruf leidet') });
    }
    c.daysLeft -= 1;
  }
  // Finished contracts end; cash deals with debt left keep running until paid.
  state.finance.contracts = state.finance.contracts.filter((c) => {
    const tv = DEALS[c.deal];
    if (tv.repay > 0) return c.owed > 0.01;
    if (c.daysLeft <= 0) out.push({ icon: tv.icon, text: t('Vertrag mit {partner} ist ausgelaufen', { partner: tv.partner }) });
    return c.daysLeft > 0;
  });
  return out;
}

function consequences(state: SimState, c: Contract, tv: DealTemplate, out: DealNews[]): void {
  const harsh = tv.id === 'shark' ? 1.5 : 1;
  const damage = Math.round(400 * c.missed * harsh);
  state.cash -= damage;
  state.dayStats.contracts += damage;
  state.story.reputation = Math.max(0, state.story.reputation - Math.round(6 * c.missed * harsh));
  state.rating = Math.max(1, Math.round((state.rating - 0.2 * harsh) * 10) / 10);
  // Late fee on top of the debt.
  c.owed = round2(c.owed * 1.1);
  out.push({
    icon: tv.icon,
    text:
      c.missed === 1
        ? t('{partner} war „zu Besuch“: Scheibe kaputt, {damage} € Schaden. Die Schuld wächst.', { partner: tv.partner, damage })
        : t('{partner} wird deutlicher: {damage} € Schaden, Gäste haben es gesehen.', { partner: tv.partner, damage }),
  });
}

/** Overdraft interest on a negative balance (a cost). */
export function overdraftInterest(state: SimState): number {
  return state.cash < 0 ? round2(-state.cash * OVERDRAFT_RATE) : 0;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
