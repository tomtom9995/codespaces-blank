import { PAYMENT, setPayment } from './payment';
import { recipeOf } from './menu';
import { ROLE_NAMES, fireStaff, raiseWage } from './staff';
import { hygieneTrained } from './training';
/**
 * Story layer: city reputation, restaurant image, timed modifiers and
 * decision events (single events and multi-step storylines).
 *
 * Event definitions are code (they contain functions); the state only keeps
 * ids, flags and numbers so it stays JSON-serialisable.
 */
import { hourOfDay, isWeekend, season } from './calendar';
import { ambienceScore } from './feedback';
import { nextFloat } from './rng';
import type { SimState } from './state';

// ------------------------------------------------------------------ state

/** Name of the rival restaurant (B11). */
const RIVAL = 'Goldener Löffel';

export interface Modifier {
  id: string;
  label: string;
  icon: string;
  /** Last day (inclusive) the modifier is active; Infinity-like 99999 = permanent. */
  until: number;
  traffic?: number;
  budgetShift?: number;
  gourmetShift?: number;
  foodCost?: number;
  quality?: number;
  rent?: number;
  satisfaction?: number;
  /** Fixed cost per day (loan repayments, contracts). */
  dailyCost?: number;
  /** Share of a positive daily profit that goes to someone else (investor). */
  profitShare?: number;
  /** A dish that cannot be ordered while active (supplier shortage). */
  unavailable?: string;
}

export interface StoryState {
  /** City reputation 0..100. */
  reputation: number;
  /** −1 = cheap snack bar … +1 = gourmet restaurant. */
  image: number;
  flags: string[];
  modifiers: Modifier[];
  /** Event waiting for the player's decision (pauses the day). */
  pending: string | null;
  /** Result text of the last decision, shown once. */
  outcome: { title: string; text: string } | null;
  scheduled: { event: string; day: number; hour: number }[];
  seen: string[];
  log: { day: number; icon: string; text: string }[];
  lastEventDay: number;
}

export function createStory(): StoryState {
  return {
    reputation: 50,
    image: 0,
    flags: [],
    modifiers: [],
    pending: null,
    outcome: null,
    scheduled: [],
    seen: [],
    log: [],
    lastEventDay: 0,
  };
}

// ------------------------------------------------------------------ effects

const PERMANENT = 99999;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function news(state: SimState, icon: string, text: string): void {
  state.story.log.unshift({ day: state.day, icon, text });
  if (state.story.log.length > 30) state.story.log.length = 30;
}

function rep(state: SimState, delta: number): void {
  state.story.reputation = clamp(state.story.reputation + delta, 0, 100);
}

function image(state: SimState, delta: number): void {
  state.story.image = clamp(state.story.image + delta, -1, 1);
}

/** For other sim modules (regulars, …): add or replace a timed modifier. */
export function addStoryModifier(state: SimState, m: Omit<Modifier, 'until'>, days: number): void {
  addModifier(state, m, days);
}

function addModifier(state: SimState, m: Omit<Modifier, 'until'>, days: number): void {
  state.story.modifiers = state.story.modifiers.filter((x) => x.id !== m.id);
  state.story.modifiers.push({ ...m, until: days >= PERMANENT ? PERMANENT : state.day + days - 1 });
}

function schedule(state: SimState, event: string, inDays: number, hour = 0): void {
  state.story.scheduled.push({ event, day: state.day + inDays, hour });
}

function flag(state: SimState, f: string): void {
  if (!state.story.flags.includes(f)) state.story.flags.push(f);
}

function has(state: SimState, f: string): boolean {
  return state.story.flags.includes(f);
}

function chance(state: SimState, p: number): boolean {
  return nextFloat(state.rng) < p;
}

function result(state: SimState, title: string, text: string, icon = '📰'): void {
  state.story.outcome = { title, text };
  news(state, icon, title);
}

/** Active modifiers today. */
export function activeModifiers(state: SimState): Modifier[] {
  return state.story.modifiers.filter((m) => m.until >= state.day);
}

function product(state: SimState, key: 'traffic' | 'foodCost' | 'rent'): number {
  return activeModifiers(state).reduce((a, m) => a * (m[key] ?? 1), 1);
}

function sum(state: SimState, key: 'budgetShift' | 'gourmetShift' | 'quality' | 'satisfaction' | 'dailyCost'): number {
  return activeModifiers(state).reduce((a, m) => a + (m[key] ?? 0), 0);
}

/** Traffic from reputation (0 → 0.6×, 50 → 1×, 100 → 1.4×) and story modifiers. */
export function storyTraffic(state: SimState): number {
  return (0.6 + 0.008 * state.story.reputation) * product(state, 'traffic');
}

export function storyMixShift(state: SimState): { budget: number; gourmet: number } {
  const img = state.story.image;
  return { budget: -0.15 * img + sum(state, 'budgetShift'), gourmet: 0.15 * img + sum(state, 'gourmetShift') };
}

export const storyFoodCost = (s: SimState) => product(s, 'foodCost');
export const storyQuality = (s: SimState) => sum(s, 'quality');
export const storyRent = (s: SimState) => product(s, 'rent');
export const storySatisfaction = (s: SimState) => sum(s, 'satisfaction');
export const storyDailyCost = (s: SimState) => sum(s, 'dailyCost');
/** Dishes that cannot be ordered right now (supplier shortages). */
export const storyUnavailable = (s: SimState): Set<string> =>
  new Set(activeModifiers(s).map((m) => m.unavailable).filter((x): x is string => !!x));
export const storyProfitShare = (s: SimState) => activeModifiers(s).reduce((a, m) => a + (m.profitShare ?? 0), 0);

// ------------------------------------------------------------------ events

export interface StoryOption {
  label: string;
  /** Short effect hint shown on the button. */
  hint: string;
  cost?: number;
  apply(state: SimState): void;
}

export interface StoryEvent {
  id: string;
  icon: string;
  /** Kicker above the headline. */
  kicker: string;
  title: string;
  text(state: SimState): string;
  options(state: SimState): StoryOption[];
  /** Random events only: may it happen today? */
  when?(state: SimState): boolean;
  /** Random events only: relative weight. */
  weight?: number;
  once?: boolean;
}

const avgSatisfaction = (s: SimState) =>
  s.dayStats.satisfactionCount > 0 ? s.dayStats.satisfactionSum / s.dayStats.satisfactionCount : 0.6;

/** 0..1 hygiene estimate used by the health inspection. */
export function hygieneScore(state: SimState): number {
  const tables = state.objects.filter((o) => o.type === 'table2' || o.type === 'table4').length || 1;
  const dirty = state.dirtyTables.length / tables;
  const counters = state.objects.some((o) => o.type === 'counter') ? 0.1 : 0;
  const cooks = state.staff.filter((m) => m.role === 'cook');
  const skill = cooks.length ? cooks.reduce((a, m) => a + m.skill, 0) / cooks.length : 1;
  return clamp(0.45 + counters + hygieneTrained(state) * 0.12 + skill * 0.06 + state.ingredientLevel * 0.06 - dirty * 0.5 + (has(state, 'cheapSupplier') ? -0.15 : 0), 0, 1);
}

export const EVENTS: Readonly<Record<string, StoryEvent>> = {
  // ---------------------------------------------------- UNESCO storyline
  unesco_start: {
    id: 'unesco_start',
    icon: '🏛️',
    kicker: 'Stadtnachrichten',
    title: 'Die Stadt bewirbt sich als UNESCO-Welterbe',
    text: () =>
      'Der Bürgermeister will die Altstadt auf die Welterbe-Liste bringen. Gastronomen sollen mitziehen: regionale Küche, gepflegte Lokale, Engagement. Gewinnt die Stadt, kommen Touristen aus aller Welt.',
    once: true,
    options: () => [
      {
        label: 'Initiative unterstützen',
        hint: '−600 € · Ruf +6 · bessere Chancen',
        cost: 600,
        apply: (s) => {
          s.cash -= 600;
          rep(s, 6);
          flag(s, 'unescoSupport');
          result(s, 'Du unterstützt die Welterbe-Initiative', 'Dein Name steht auf der Unterstützerliste. Im Gutachten zählt jetzt auch dein Lokal.', '🏛️');
          schedule(s, 'unesco_visit', 7, 15);
        },
      },
      {
        label: 'Abwarten',
        hint: 'kostet nichts',
        apply: (s) => {
          result(s, 'Du hältst dich raus', 'Die Bewerbung läuft auch ohne dich weiter.', '🏛️');
          schedule(s, 'unesco_visit', 7, 15);
        },
      },
    ],
  },
  unesco_visit: {
    id: 'unesco_visit',
    icon: '🧐',
    kicker: 'Besuch',
    title: 'Die UNESCO-Gutachter sind in der Stadt',
    text: (s) =>
      `Eine Delegation testet Lokale in der Innenstadt – auch deins. Ambiente aktuell ${Math.round(ambienceScore(s) * 100)} %, Bewertung ${s.rating.toLocaleString('de-DE')} ★.`,
    options: () => [
      {
        label: 'Regionale Spezialitäten servieren',
        hint: '−250 € · heute Qualität +',
        cost: 250,
        apply: (s) => {
          s.cash -= 250;
          addModifier(s, { id: 'unescoMenu', label: 'Gutachter-Menü', icon: '🧐', quality: 0.12 }, 1);
          flag(s, 'unescoImpressed');
          result(s, 'Die Gutachter waren begeistert', 'Sie lobten die regionale Küche und notierten deinen Namen.', '🧐');
          schedule(s, 'unesco_result', 9);
        },
      },
      {
        label: 'Ganz normal bedienen',
        hint: 'Ambiente & Bewertung entscheiden',
        apply: (s) => {
          if (ambienceScore(s) >= 0.45 && s.rating >= 3.5) flag(s, 'unescoImpressed');
          result(
            s,
            has(s, 'unescoImpressed') ? 'Die Gutachter fühlten sich wohl' : 'Die Gutachter blieben kühl',
            has(s, 'unescoImpressed') ? 'Ambiente und Service haben überzeugt.' : 'Etwas mehr Ambiente hätte geholfen.',
            '🧐',
          );
          schedule(s, 'unesco_result', 9);
        },
      },
    ],
  },
  unesco_result: {
    id: 'unesco_result',
    icon: '🌍',
    kicker: 'Eilmeldung',
    title: 'Entscheidung der UNESCO',
    text: (s) => {
      const p = 0.35 + (has(s, 'unescoSupport') ? 0.25 : 0) + (has(s, 'unescoImpressed') ? 0.25 : 0);
      const won = has(s, 'unescoWon') || (!has(s, 'unescoLost') && chance(s, p));
      flag(s, won ? 'unescoWon' : 'unescoLost');
      return won
        ? 'Geschafft! Die Altstadt ist Welterbe. Reisebusse rollen an, Feinschmecker aus aller Welt suchen gute Lokale.'
        : 'Leider abgelehnt. Die Stadt will es in ein paar Jahren erneut versuchen.';
    },
    options: (s) =>
      has(s, 'unescoWon')
        ? [
            {
              label: 'Feiern! Touristen willkommen',
              hint: 'dauerhaft Andrang +18 %, mehr Feinschmecker',
              apply: (st) => {
                addModifier(st, { id: 'unesco', label: 'Welterbe-Touristen', icon: '🌍', traffic: 1.18, gourmetShift: 0.08 }, PERMANENT);
                rep(st, has(st, 'unescoSupport') ? 10 : 4);
                result(st, 'Welterbe! Die Touristen kommen', 'Ab sofort mehr Gäste – vor allem anspruchsvolle.', '🌍');
              },
            },
          ]
        : [
            {
              label: 'Schade – weitermachen',
              hint: has(s, 'unescoSupport') ? 'Ruf +2 fürs Engagement' : '',
              apply: (st) => {
                if (has(st, 'unescoSupport')) rep(st, 2);
                result(st, 'Keine Welterbe-Stadt', 'Der Alltag geht weiter.', '🌍');
              },
            },
          ],
  },

  // ---------------------------------------------------- Competitor & health office storyline
  competitor_opens: {
    id: 'competitor_opens',
    icon: '🍔',
    kicker: 'Konkurrenz',
    title: 'Gegenüber eröffnet eine Burger-Kette',
    text: () => 'Billige Burger, laute Werbung. Die Sparfüchse laufen erst mal rüber. Wie reagierst du?',
    once: true,
    when: (s) => s.day >= 5,
    weight: 3,
    options: () => [
      {
        label: 'Preiskampf: günstiger werden',
        hint: 'Image → Imbiss · Sparfüchse bleiben',
        apply: (s) => {
          image(s, -0.25);
          addModifier(s, { id: 'competitor', label: 'Burger-Kette gegenüber', icon: '🍔', budgetShift: -0.05 }, 10);
          result(s, 'Du nimmst den Preiskampf an', 'Günstiger Ruf, die Kette ärgert sich.', '🍔');
          schedule(s, 'health_report', 3, 13);
        },
      },
      {
        label: 'Qualitätsoffensive',
        hint: 'Image → Feinschmecker · weniger Sparfüchse',
        apply: (s) => {
          image(s, 0.25);
          addModifier(s, { id: 'competitor', label: 'Burger-Kette gegenüber', icon: '🍔', traffic: 0.92, budgetShift: -0.12 }, 10);
          result(s, 'Du setzt auf Qualität', 'Die Sparfüchse gehen rüber, Genießer schätzen dich umso mehr.', '🍔');
          schedule(s, 'health_report', 3, 13);
        },
      },
      {
        label: 'Ignorieren',
        hint: '10 Tage Andrang −12 %',
        apply: (s) => {
          addModifier(s, { id: 'competitor', label: 'Burger-Kette gegenüber', icon: '🍔', traffic: 0.88 }, 10);
          result(s, 'Du ignorierst die Kette', 'Es wird ruhiger bei dir.', '🍔');
          schedule(s, 'health_report', 3, 13);
        },
      },
    ],
  },
  health_report: {
    id: 'health_report',
    icon: '🦠',
    kicker: 'Gesundheitsamt',
    title: 'Anonyme Anzeige – Kontrolle übermorgen',
    text: (s) =>
      `Jemand hat dich beim Gesundheitsamt angeschwärzt – vermutlich die Konkurrenz. Übermorgen kommt die Kontrolle. Deine Hygiene-Einschätzung: ${Math.round(hygieneScore(s) * 100)} %.`,
    options: () => [
      {
        label: 'Grundreinigung durch Profis',
        hint: '−450 € · Kontrolle sicher bestanden',
        cost: 450,
        apply: (s) => {
          s.cash -= 450;
          flag(s, 'deepClean');
          result(s, 'Alles blitzt', 'Die Reinigungsfirma hat ganze Arbeit geleistet.', '🧽');
          schedule(s, 'health_inspection', 2, 14);
        },
      },
      {
        label: 'Team schulen',
        hint: '−150 € · Stimmung −, Chancen +',
        cost: 150,
        apply: (s) => {
          s.cash -= 150;
          flag(s, 'training');
          for (const m of s.staff) m.morale = clamp(m.morale - 0.05, 0, 1);
          result(s, 'Hygieneschulung absolviert', 'Das Team murrt, weiß jetzt aber Bescheid.', '📋');
          schedule(s, 'health_inspection', 2, 14);
        },
      },
      {
        label: 'Abwarten – wir sind sauber',
        hint: 'Risiko!',
        apply: (s) => {
          result(s, 'Du lässt es drauf ankommen', 'Hoffentlich bleiben die Tische sauber …', '🤞');
          schedule(s, 'health_inspection', 2, 14);
        },
      },
    ],
  },
  health_inspection: {
    id: 'health_inspection',
    icon: '🔍',
    kicker: 'Kontrolle',
    title: 'Das Gesundheitsamt steht in der Küche',
    text: (s) => {
      if (!has(s, 'healthPass') && !has(s, 'healthFail')) {
        const score = hygieneScore(s) + (has(s, 'training') ? 0.15 : 0);
        const pass = has(s, 'deepClean') || chance(s, clamp(score, 0.05, 0.98));
        flag(s, pass ? 'healthPass' : 'healthFail');
      }
      const pass = has(s, 'healthPass');
      return pass
        ? 'Die Kontrolleurin nickt zufrieden: „Vorbildlich.“ Die Anzeige war wohl nur Neid.'
        : 'Schmutzige Tische, fragwürdige Ware – die Kontrolleurin schreibt einen Mängelbericht. Die Lokalzeitung wird berichten.';
    },
    options: (s) =>
      has(s, 'healthPass')
        ? [
            {
              label: 'Pressemitteilung: „Sauber!“',
              hint: 'Ruf +6',
              apply: (st) => {
                rep(st, 6);
                result(st, 'Kontrolle bestanden', 'Die Zeitung lobt deine Küche.', '✅');
              },
            },
          ]
        : [
            {
              label: 'Bußgeld zahlen',
              hint: '−800 € · Ruf −12 · 5 Tage schlechte Presse',
              apply: (st) => {
                st.cash -= 800;
                rep(st, -12);
                addModifier(st, { id: 'badPress', label: 'Schlechte Presse', icon: '🗞️', traffic: 0.78 }, 5);
                result(st, 'Mängel bei der Kontrolle', 'Bußgeld und hämische Schlagzeilen. Jetzt heißt es: sauber bleiben.', '❌');
              },
            },
          ],
  },

  // ---------------------------------------------------- Single events
  cheap_supplier: {
    id: 'cheap_supplier',
    icon: '🚚',
    kicker: 'Angebot',
    title: 'Großhändler bietet Ware 40 % günstiger',
    text: () => 'Ein Vertreter verspricht „Top-Qualität zum Kampfpreis“. Die Herkunft ist … unklar. Ein Bio-Hof bietet dir parallel frische Ware an – teurer, aber besser.',
    once: true,
    when: (s) => s.day >= 3,
    weight: 3,
    options: () => [
      {
        label: 'Billig-Großhändler',
        hint: '14 Tage Einsatz −40 %, Qualität −, Risiko',
        apply: (s) => {
          addModifier(s, { id: 'supplier', label: 'Billig-Großhändler', icon: '🚚', foodCost: 0.6, quality: -0.15 }, 14);
          flag(s, 'cheapSupplier');
          image(s, -0.15);
          result(s, 'Vertrag mit dem Großhändler', 'Der Wareneinsatz sinkt deutlich. Hoffentlich merkt keiner was.', '🚚');
          schedule(s, 'food_scandal', 9, 12);
        },
      },
      {
        label: 'Bio-Hof aus der Region',
        hint: '14 Tage Einsatz +20 %, Qualität +, Image +',
        apply: (s) => {
          addModifier(s, { id: 'supplier', label: 'Bio-Hof', icon: '🥕', foodCost: 1.2, quality: 0.1 }, 14);
          image(s, 0.15);
          rep(s, 3);
          result(s, 'Frisches vom Bio-Hof', 'Gäste schmecken den Unterschied.', '🥕');
        },
      },
      { label: 'Beim bisherigen Lieferanten bleiben', hint: 'nichts ändert sich', apply: (s) => result(s, 'Alles bleibt beim Alten', '', '🚚') },
    ],
  },
  food_scandal: {
    id: 'food_scandal',
    icon: '😷',
    kicker: 'Skandal',
    title: 'Gammelfleisch beim Großhändler aufgeflogen',
    text: () => 'Die Behörden ermitteln gegen deinen Billig-Lieferanten. Reporter fragen, wer bei ihm eingekauft hat.',
    options: () => [
      {
        label: 'Offen zugeben und entschuldigen',
        hint: 'Ruf −8 · Image −',
        apply: (s) => {
          rep(s, -8);
          image(s, -0.1);
          s.story.modifiers = s.story.modifiers.filter((m) => m.id !== 'supplier');
          result(s, 'Du stehst dazu', 'Ehrlichkeit wird geschätzt – ein Imageschaden bleibt.', '😷');
        },
      },
      {
        label: 'Abstreiten',
        hint: '50 %: nichts passiert · sonst Ruf −20',
        apply: (s) => {
          s.story.modifiers = s.story.modifiers.filter((m) => m.id !== 'supplier');
          if (chance(s, 0.5)) result(s, 'Glück gehabt', 'Dein Name taucht in den Berichten nicht auf.', '😅');
          else {
            rep(s, -20);
            addModifier(s, { id: 'badPress', label: 'Schlechte Presse', icon: '🗞️', traffic: 0.75 }, 6);
            result(s, 'Aufgeflogen!', 'Die Zeitung findet deine Lieferscheine. Der Ruf ist ramponiert.', '😱');
          }
        },
      },
    ],
  },
  rent_increase: {
    id: 'rent_increase',
    icon: '🏠',
    kicker: 'Brief vom Vermieter',
    title: 'Die Miete soll um 20 % steigen',
    text: () => '„Die Lage hat sich enorm aufgewertet“, schreibt der Vermieter. Ab sofort 20 % mehr – oder?',
    once: true,
    when: (s) => s.day >= 8,
    weight: 2,
    options: () => [
      {
        label: 'Akzeptieren',
        hint: 'Miete dauerhaft +20 %',
        apply: (s) => {
          addModifier(s, { id: 'rent', label: 'Mieterhöhung', icon: '🏠', rent: 1.2 }, PERMANENT);
          result(s, 'Neue Miete akzeptiert', '', '🏠');
        },
      },
      {
        label: 'Verhandeln',
        hint: '60 %: +8 % · sonst +25 %',
        apply: (s) => {
          const ok = chance(s, 0.6);
          addModifier(s, { id: 'rent', label: ok ? 'Mieterhöhung (verhandelt)' : 'Mieterhöhung (verärgert)', icon: '🏠', rent: ok ? 1.08 : 1.25 }, PERMANENT);
          result(s, ok ? 'Gut verhandelt' : 'Verhandlung gescheitert', ok ? 'Nur 8 % mehr.' : 'Der Vermieter ist verärgert: 25 % mehr.', '🏠');
        },
      },
      {
        label: 'Anwalt einschalten',
        hint: '−300 € · 75 %: keine Erhöhung',
        cost: 300,
        apply: (s) => {
          s.cash -= 300;
          if (chance(s, 0.75)) result(s, 'Erhöhung abgewehrt', 'Die Klausel im Vertrag war unwirksam.', '⚖️');
          else {
            addModifier(s, { id: 'rent', label: 'Mieterhöhung', icon: '🏠', rent: 1.2 }, PERMANENT);
            result(s, 'Vor Gericht verloren', 'Die Erhöhung bleibt.', '⚖️');
          }
        },
      },
    ],
  },
  // ---------------------------------------------------- S2a: football, wedding, strike
  em_start: {
    id: 'em_start',
    icon: '⚽',
    kicker: 'Sommermärchen?',
    title: 'Die Fußball-EM beginnt',
    text: () => 'Ganz Deutschland fiebert mit. Ein großer Fernseher fürs Public Viewing bringt an Spieltagen Fans – die trinken viel und essen wenig, und Feinschmecker meiden den Trubel.',
    when: (s) => season(s) === 'summer' && s.day >= 3,
    once: true,
    weight: 3,
    options: () => [
      {
        label: 'Großbild-TV kaufen',
        hint: '−400 € · Public Viewing an Spieltagen',
        cost: 400,
        apply: (s) => {
          s.cash -= 400;
          flag(s, 'emTv');
          for (const d of [2, 5, 9]) schedule(s, 'em_match', d, 17);
          schedule(s, 'em_final', 13, 19);
          result(s, 'Der Fernseher hängt', 'An Spieltagen wird es voll und laut.', '📺');
        },
      },
      {
        label: 'Kein Fußball bei uns',
        hint: 'Ruhiger Abend für Genießer',
        apply: (s) => {
          s.story.image = Math.min(1, s.story.image + 0.05);
          schedule(s, 'em_final', 13, 19);
          result(s, 'Fußballfreie Zone', 'Wer in Ruhe essen will, kommt zu dir.', '🍷');
        },
      },
    ],
  },
  em_match: {
    id: 'em_match',
    icon: '📺',
    kicker: 'Spieltag',
    title: 'Heute spielt Deutschland',
    text: () => 'Die Fans stehen schon vor der Tür. Wie willst du den Abend fahren?',
    options: () => [
      {
        label: 'Fan-Menü: Bier & Würstchen',
        hint: 'Viel Andrang, einfaches Essen',
        apply: (s) => {
          addModifier(s, { id: 'emMatch', label: 'Public Viewing', icon: '📺', traffic: 1.4, budgetShift: 0.25, gourmetShift: -0.2, quality: -0.03 }, 1);
          result(s, 'Tor! Tor! Tor!', 'Die Bude ist voll, die Küche kommt kaum hinterher.', '⚽');
        },
      },
      {
        label: 'Normale Karte, Ton leise',
        hint: 'Etwas mehr Gäste, Qualität bleibt',
        apply: (s) => {
          addModifier(s, { id: 'emMatch', label: 'Fußball im Hintergrund', icon: '📺', traffic: 1.15 }, 1);
          result(s, 'Ein ruhiger Spieltag', '', '📺');
        },
      },
    ],
  },
  em_final: {
    id: 'em_final',
    icon: '🏆',
    kicker: 'Finale',
    title: 'Deutschland steht im Finale!',
    text: (s) => (has(s, 'emTv') ? 'Dein Lokal ist ausgebucht. Jetzt entscheidet das Spiel über die Stimmung der Stadt.' : 'Die ganze Stadt schaut das Finale – bei dir bleibt es ruhig.'),
    options: (s) => [
      {
        label: 'Daumen drücken',
        hint: 'Sieg: Party · Niederlage: Frust',
        apply: (st) => {
          const tv = has(st, 'emTv');
          if (chance(st, 0.5)) {
            addModifier(st, { id: 'emWin', label: 'Europameister!', icon: '🏆', traffic: tv ? 1.5 : 1.15, satisfaction: 0.04 }, 2);
            rep(st, tv ? 6 : 2);
            result(st, 'Europameister!', tv ? 'Bis in die Nacht wird bei dir gefeiert.' : 'Die Stadt feiert – ein paar Feiernde landen auch bei dir.', '🎉');
          } else {
            addModifier(st, { id: 'emLoss', label: 'Finale verloren', icon: '😢', traffic: 0.85 }, 2);
            result(st, 'Knapp verloren', 'Die Stimmung ist im Keller, zwei Tage bleiben die Leute zu Hause.', '😢');
          }
          void s;
        },
      },
    ],
  },
  wedding: {
    id: 'wedding',
    icon: '💍',
    kicker: 'Großbuchung',
    title: 'Ein Brautpaar will dein ganzes Lokal',
    text: () => 'Hochzeit mit 60 Gästen, Festpreis-Menü 3.200 €. Dafür ist das Lokal einen Abend für normale Gäste geschlossen – und Küche und Team arbeiten am Limit.',
    when: (s) => s.day >= 6 && s.rating >= 3.3,
    weight: 2,
    options: () => [
      {
        label: 'Zusagen',
        hint: '+3.200 € · Team gestresst · ein Abend exklusiv',
        apply: (s) => {
          s.cash += 3200;
          s.dayStats.story += 3200;
          addModifier(s, { id: 'wedding', label: 'Hochzeitsfeier (geschlossene Gesellschaft)', icon: '💍', traffic: 0.1 }, 1);
          for (const m of s.staff) m.morale = clamp(m.morale - 0.08, 0, 1);
          const good = s.staff.filter((m) => m.role === 'cook').reduce((a, m) => a + m.skill, 0) >= 4;
          if (good) {
            rep(s, 6);
            result(s, 'Traumhochzeit', 'Das Brautpaar ist begeistert und erzählt es überall.', '💐');
          } else {
            rep(s, -4);
            result(s, 'Holprige Feier', 'Die Küche war überfordert, die Suppe kalt. Bezahlt wird trotzdem.', '😬');
          }
        },
      },
      {
        label: 'Absagen',
        hint: 'Normaler Betrieb · Ruf leicht −',
        apply: (s) => {
          rep(s, -2);
          result(s, 'Abgesagt', 'Das Paar feiert woanders – und erzählt das auch.', '💔');
        },
      },
    ],
  },
  strike: {
    id: 'strike',
    icon: '✊',
    kicker: 'Gewerkschaft',
    title: 'Dein Team fordert 10 % mehr Lohn',
    text: () => 'Die Gewerkschaft hat dein Personal organisiert. Ohne Lohnerhöhung droht morgen ein Warnstreik.',
    when: (s) => s.staff.length >= 4 && s.day >= 10,
    once: true,
    weight: 2,
    options: () => [
      {
        label: 'Nachgeben: +10 % für alle',
        hint: 'Löhne +10 %, Stimmung +',
        apply: (s) => {
          for (const m of s.staff) {
            m.wage = Math.round(m.wage * 1.1);
            m.morale = clamp(m.morale + 0.1, 0, 1);
          }
          result(s, 'Einigung', 'Das Team ist zufrieden – die Lohnkosten steigen.', '🤝');
        },
      },
      {
        label: 'Verhandeln',
        hint: '50 %: +5 % · sonst Streik',
        apply: (s) => {
          if (chance(s, 0.5)) {
            for (const m of s.staff) m.wage = Math.round(m.wage * 1.05);
            result(s, 'Kompromiss', '5 % mehr – beide Seiten können damit leben.', '🤝');
          } else {
            addModifier(s, { id: 'strike', label: 'Warnstreik (Notbesetzung)', icon: '✊', traffic: 0.35, satisfaction: -0.1 }, 1);
            for (const m of s.staff) m.morale = clamp(m.morale - 0.05, 0, 1);
            result(s, 'Verhandlung gescheitert', 'Morgen läuft nur eine Notbesetzung.', '✊');
          }
        },
      },
      {
        label: 'Aussitzen',
        hint: 'Streiktag · Stimmung −− · Kündigungen möglich',
        apply: (s) => {
          addModifier(s, { id: 'strike', label: 'Streik (Notbesetzung)', icon: '✊', traffic: 0.25, satisfaction: -0.12 }, 2);
          for (const m of s.staff) m.morale = clamp(m.morale - 0.2, 0, 1);
          result(s, 'Streik!', 'Zwei Tage Notbetrieb, das Team ist sauer. Wer unzufrieden ist, kündigt bald.', '✊');
        },
      },
    ],
  },
  // ---------------------------------------------------- S2b: investor, inheritance, prices, food truck
  investor: {
    id: 'investor',
    icon: '💼',
    kicker: 'Angebot',
    title: 'Ein Investor will einsteigen',
    text: () => '„15.000 € sofort – dafür bekomme ich 30 Tage lang ein Viertel deines Tagesgewinns. Und ich rede bei der Karte mit: Premium-Zutaten, bitte.“',
    when: (s) => s.day >= 8 && s.career.level >= 2,
    once: true,
    weight: 2,
    options: () => [
      {
        label: 'Einschlagen',
        hint: '+15.000 € · 30 Tage 25 % vom Gewinn · Premium-Zutaten',
        apply: (s) => {
          s.cash += 15000;
          s.dayStats.loanIn += 15000;
          s.ingredientLevel = Math.max(s.ingredientLevel, 2);
          addModifier(s, { id: 'investor', label: 'Investor (25 % vom Gewinn)', icon: '💼', profitShare: 0.25 }, 30);
          result(s, 'Deal!', 'Das Geld ist da. Ab jetzt schaut dir jemand über die Schulter.', '💼');
        },
      },
      {
        label: 'Gegenangebot: 10.000 € für 15 %',
        hint: '60 %: angenommen · sonst nichts',
        apply: (s) => {
          if (chance(s, 0.6)) {
            s.cash += 10000;
            s.dayStats.loanIn += 10000;
            addModifier(s, { id: 'investor', label: 'Investor (15 % vom Gewinn)', icon: '💼', profitShare: 0.15 }, 30);
            result(s, 'Er schlägt ein', '10.000 € für 15 % – ohne Auflagen bei der Karte.', '🤝');
          } else result(s, 'Zu wenig für ihn', 'Der Investor sucht sich ein anderes Lokal.', '💼');
        },
      },
      { label: 'Ablehnen', hint: 'Unabhängig bleiben', apply: (s) => result(s, 'Abgelehnt', 'Dein Laden bleibt dein Laden.', '🗝️') },
    ],
  },
  inheritance: {
    id: 'inheritance',
    icon: '📜',
    kicker: 'Notar',
    title: 'Großtante Erna hat dir etwas vererbt',
    text: () => '4.000 € und ihr handgeschriebenes Rezeptbuch. „Für das Lokal, das ich nie hatte“, steht auf der ersten Seite.',
    when: (s) => s.day >= 5,
    once: true,
    weight: 1,
    options: () => [
      {
        label: 'Geld in den Laden stecken',
        hint: '+4.000 €',
        apply: (s) => {
          s.cash += 4000;
          s.dayStats.story += 4000;
          result(s, 'Danke, Tante Erna', 'Ein Polster für schlechte Tage.', '💶');
        },
      },
      {
        label: 'Ernas Rezepte auf die Karte',
        hint: '+1.500 € · 14 Tage Qualität +, Ruf +',
        apply: (s) => {
          s.cash += 1500;
          s.dayStats.story += 1500;
          addModifier(s, { id: 'erna', label: 'Ernas Rezepte', icon: '📜', quality: 0.06, satisfaction: 0.02 }, 14);
          rep(s, 4);
          result(s, 'Omas Küche', 'Die Gäste fragen nach dem Geheimnis.', '🥧');
        },
      },
    ],
  },
  food_prices: {
    id: 'food_prices',
    icon: '📈',
    kicker: 'Großmarkt',
    title: 'Die Lebensmittelpreise steigen um 15 %',
    text: () => 'Missernte, teurer Diesel – der Großhändler gibt die Kosten weiter. Für die nächsten zwei Wochen wird dein Einkauf deutlich teurer.',
    when: (s) => s.day >= 6,
    weight: 2,
    options: () => [
      {
        label: 'Preise auf der Karte +10 %',
        hint: 'Marge bleibt · manche Gäste murren',
        apply: (s) => {
          addModifier(s, { id: 'foodPrices', label: 'Teurer Einkauf', icon: '📈', foodCost: 1.15 }, 14);
          for (const m of s.menu) m.price = Math.round(m.price * 1.1 * 2) / 2;
          result(s, 'Karte angepasst', 'Alle Preise +10 %. Preisbewusste Gäste merken es.', '📈');
        },
      },
      {
        label: 'Marge opfern',
        hint: 'Preise bleiben · weniger Gewinn',
        apply: (s) => {
          addModifier(s, { id: 'foodPrices', label: 'Teurer Einkauf', icon: '📈', foodCost: 1.15 }, 14);
          result(s, 'Preise bleiben', 'Deine Gäste merken nichts – deine Kasse schon.', '📉');
        },
      },
      {
        label: 'Günstigere Zutaten',
        hint: 'Einsatz bleibt · Qualität −',
        apply: (s) => {
          addModifier(s, { id: 'foodPrices', label: 'Billigere Ware', icon: '📦', quality: -0.06 }, 14);
          result(s, 'Billiger eingekauft', 'Es schmeckt man ein bisschen.', '📦');
        },
      },
    ],
  },
  food_truck: {
    id: 'food_truck',
    icon: '🚚',
    kicker: 'Wochenende',
    title: 'Food-Truck-Festival im Park',
    text: () => 'Für 500 € kannst du einen Truck mieten und am Festival mitmachen. Was du verdienst, hängt an deinen Köchen und deinem Ruf.',
    when: (s) => s.day >= 4 && season(s) !== 'winter',
    weight: 2,
    options: () => [
      {
        label: 'Truck mieten',
        hint: '−500 € · Umsatz je nach Küche · Team müde',
        cost: 500,
        apply: (s) => {
          const cooks = s.staff.filter((m) => m.role === 'cook');
          const skill = cooks.reduce((a, m) => a + m.skill, 0) / Math.max(1, cooks.length);
          const earned = Math.round(500 + skill * 220 + s.story.reputation * 6 + nextFloat(s.rng) * 300);
          s.cash += earned - 500;
          s.dayStats.story += earned - 500;
          for (const m of cooks) m.morale = clamp(m.morale - 0.06, 0, 1);
          rep(s, 3);
          result(s, 'Lange Schlangen am Truck', `Der Truck bringt ${earned} € (abzüglich 500 € Miete). Die Köche sind erledigt.`, '🚚');
        },
      },
      { label: 'Nicht dabei', hint: 'Normales Wochenende', apply: (s) => result(s, 'Kein Truck', '', '🚚') },
    ],
  },
  // ---------------------------------------------------- P0c: card payment as a decision
  card_question: {
    id: 'card_question',
    icon: '💳',
    kicker: 'An der Kasse',
    title: 'Gäste fragen nach Kartenzahlung',
    text: (s) =>
      `Gestern wollten ${s.reports.at(-1)?.complaints.payment ?? 'einige'} Gäste mit Karte zahlen und mussten zum Geldautomaten. Zwei Anbieter haben schon Prospekte dagelassen.`,
    options: () =>
      (['terminal', 'pos', 'cash'] as const).map((mode) => {
        const p = PAYMENT[mode];
        return {
          label: `${p.icon} ${p.name}`,
          hint:
            mode === 'cash'
              ? 'keine Kosten · Kartenzahler etwas verärgert'
              : `${p.daily} €/Tag + ${String(p.fee * 100).replace('.', ',')} %${p.setup ? ` · ${p.setup} € Einrichtung · schneller kassieren` : ''}`,
          ...(p.setup ? { cost: p.setup } : {}),
          apply: (st: SimState) => {
            setPayment(st, mode);
            if (mode === 'cash') {
              image(st, -0.05);
              result(st, 'Nur Barzahlung', 'Ein Schild an der Tür sagt es allen. Kartenzahler murren, aber sie wissen Bescheid.', '💶');
            } else result(st, `${p.name} ist da`, mode === 'pos' ? 'Kassieren am Tisch geht jetzt ruck, zuck.' : 'Ab heute geht auch Karte.', p.icon);
          },
        };
      }),
  },

  tip_question: {
    id: 'tip_question',
    icon: '🫙',
    kicker: 'Teamsitzung',
    title: 'Wem gehört das Trinkgeld?',
    text: (s) =>
      `Gestern kamen ${Math.round(s.reports.at(-1)?.tips ?? 0)} € Trinkgeld zusammen. Die Küche fragt, warum nur der Service etwas davon hat. Die Kellner sehen das anders.`,
    options: () => [
      {
        label: '🤵 Kellner behalten es',
        hint: 'Kellner glücklich · Küche etwas enttäuscht',
        apply: (st: SimState) => {
          st.tipPolicy = 'staff';
          for (const m of st.staff) if (m.role === 'cook') m.morale = clamp(m.morale - 0.04, 0, 1);
          result(st, 'Trinkgeld bleibt beim Service', 'Die Kellner strahlen, in der Küche wird gemurrt.', '🤵');
        },
      },
      {
        label: '🫙 Topf fürs ganze Team',
        hint: 'alle zufrieden · Kellner bekommen weniger',
        apply: (st: SimState) => {
          st.tipPolicy = 'pool';
          for (const m of st.staff) if (m.role !== 'waiter') m.morale = clamp(m.morale + 0.05, 0, 1);
          result(st, 'Ein Topf für alle', 'Ab heute wird geteilt. Die Küche fühlt sich gesehen.', '🫙');
        },
      },
      {
        label: '🏦 Das Haus behält es',
        hint: 'mehr Geld · Kellner sauer',
        apply: (st: SimState) => {
          st.tipPolicy = 'house';
          for (const m of st.staff) if (m.role === 'waiter') m.morale = clamp(m.morale - 0.08, 0, 1);
          result(st, 'Das Trinkgeld geht in die Kasse', 'Die Kellner schauen dich lange an.', '🏦');
        },
      },
    ],
  },

  // ---------------------------------------------------- B5: supplier events
  supplier_sale: {
    id: 'supplier_sale',
    icon: '🏷️',
    kicker: 'Großmarkt',
    title: 'Sonderangebot beim Großhändler',
    text: () => 'Der Großmarkt räumt das Lager: Wer heute 300 € Vorkasse leistet, bekommt sechs Tage lang 20 % Rabatt auf den gesamten Einkauf.',
    when: (s) => s.day >= 3,
    weight: 2,
    options: () => [
      {
        label: 'Vorkasse leisten',
        hint: '−300 € · 6 Tage Einkauf −20 %',
        cost: 300,
        apply: (s) => {
          s.cash -= 300;
          s.dayStats.story -= 300;
          addModifier(s, { id: 'supplierSale', label: 'Großmarkt-Rabatt', icon: '🏷️', foodCost: 0.8 }, 6);
          result(s, 'Rabatt gesichert', 'Bei viel Betrieb rechnet sich das schnell.', '🏷️');
        },
      },
      { label: 'Kein Bedarf', hint: 'Nichts passiert', apply: (s) => result(s, 'Abgelehnt', '', '🏷️') },
    ],
  },
  supplier_shortage: {
    id: 'supplier_shortage',
    icon: '⚠️',
    kicker: 'Lieferengpass',
    title: 'Eine Zutat ist nicht lieferbar',
    text: (s) => `Für „${shortageDishName(s)}“ fehlt die Hauptzutat – drei Tage lang. Ein anderer Lieferant hätte sie, aber deutlich teurer.`,
    when: (s) => s.day >= 4 && s.menu.some((m) => recipeOf(s, m.recipeId)?.course === 'main'),
    weight: 2,
    options: () => [
      {
        label: 'Teurer woanders kaufen',
        hint: '3 Tage Einsatz +25 %',
        apply: (s) => {
          addModifier(s, { id: 'shortage', label: 'Ersatz-Lieferant', icon: '🚚', foodCost: 1.25 }, 3);
          result(s, 'Ersatz gefunden', 'Das Gericht bleibt auf der Karte – die Marge leidet.', '🚚');
        },
      },
      {
        label: 'Gericht pausieren',
        hint: '3 Tage nicht bestellbar',
        apply: (s) => {
          const dish = shortageDish(s);
          addModifier(s, { id: 'shortage', label: `${shortageDishName(s)} ausverkauft`, icon: '⚠️', unavailable: dish ?? '' }, 3);
          result(s, 'Heute leider aus', 'Ein paar Gäste sind enttäuscht, aber die Kasse stimmt.', '⚠️');
        },
      },
    ],
  },
  supplier_quality: {
    id: 'supplier_quality',
    icon: '🥬',
    kicker: 'Wareneingang',
    title: 'Die Lieferung sieht nicht gut aus',
    text: () => 'Welkes Gemüse, matschige Tomaten. Zurückschicken heißt: heute nur eine Notkarte. Behalten heißt: Es schmeckt man.',
    when: (s) => s.day >= 3,
    weight: 2,
    options: () => [
      {
        label: 'Zurückschicken',
        hint: '1 Tag weniger Gäste · Ruf bleibt',
        apply: (s) => {
          addModifier(s, { id: 'badDelivery', label: 'Notkarte (Lieferung zurück)', icon: '🥬', traffic: 0.8 }, 1);
          result(s, 'Zurück an den Absender', 'Heute gibt es nur das, was noch da ist.', '📦');
        },
      },
      {
        label: 'Trotzdem verwenden',
        hint: '2 Tage Qualität −',
        apply: (s) => {
          addModifier(s, { id: 'badDelivery', label: 'Mäßige Ware', icon: '🥬', quality: -0.08 }, 2);
          result(s, 'Wird schon gehen', 'Die Gäste merken es teilweise.', '🥬');
        },
      },
    ],
  },
  // ---------------------------------------------------- B11: rival restaurant
  rival_opens: {
    id: 'rival_opens',
    icon: '🥄',
    kicker: 'Konkurrenz',
    title: `Der „${RIVAL}“ eröffnet gegenüber`,
    text: () =>
      `Schräg gegenüber hat der „${RIVAL}“ aufgemacht: frisch renoviert, Eröffnungsrabatt, Luftballons an der Tür. Die ersten deiner Gäste schauen neugierig rüber.`,
    when: (s) => s.day >= 12 && s.rating >= 3 && !activeModifiers(s).some((m) => m.id === 'competitor'),
    once: true,
    weight: 2,
    options: () => [
      {
        label: 'Gelassen bleiben',
        hint: '5 Tage −12 % Gäste',
        apply: (s) => {
          addModifier(s, { id: 'rival', label: `${RIVAL} lockt Gäste`, icon: '🥄', traffic: 0.88 }, 5);
          startRival(s);
          result(s, 'Abwarten', 'Die Neugier auf den Neuen kostet dich ein paar Tage lang Gäste.', '🥄');
        },
      },
      {
        label: 'Konter: Probiertage',
        hint: '−400 € · 5 Tage nur −3 % Gäste',
        cost: 400,
        apply: (s) => {
          s.cash -= 400;
          s.dayStats.story -= 400;
          addModifier(s, { id: 'rival', label: 'Probiertage gegen die Konkurrenz', icon: '🍽️', traffic: 0.97 }, 5);
          startRival(s);
          result(s, 'Probiertage', 'Kleine Gratis-Häppchen vor der Tür – die Leute bleiben dir treu.', '🍽️');
        },
      },
      {
        label: 'Auf Qualität setzen',
        hint: '5 Tage −8 % Gäste, zufriedenere Gäste',
        apply: (s) => {
          addModifier(s, { id: 'rival', label: 'Qualität statt Rabatt', icon: '👨‍🍳', traffic: 0.92, satisfaction: 0.04 }, 5);
          startRival(s);
          rep(s, 2);
          result(s, 'Qualität zählt', 'Wer bleibt, merkt den Unterschied – und erzählt davon.', '👨‍🍳');
        },
      },
    ],
  },
  rival_poach: {
    id: 'rival_poach',
    icon: '🕴️',
    kicker: 'Konkurrenz',
    title: `Der „${RIVAL}“ will dein Personal`,
    text: (s) => {
      const m = poachTarget(s);
      return m
        ? `${m.name} (${ROLE_NAMES[m.role]}) hat ein Angebot vom „${RIVAL}“ bekommen – mehr Geld, bessere Schichten. ${m.name} fragt, was du dazu sagst.`
        : `Der „${RIVAL}“ hat versucht, dein Team abzuwerben – aber niemand wollte wechseln.`;
    },
    options: (s) => {
      const m = poachTarget(s);
      if (!m) return [{ label: 'Gut so', hint: 'Das Team hält zusammen', apply: (st) => result(st, 'Treues Team', 'Niemand geht.', '🤝') }];
      return [
        {
          label: 'Gehalt erhöhen',
          hint: `+12 % Lohn für ${m.name} · bleibt motiviert`,
          apply: (st) => {
            raiseWage(st, m.id);
            result(st, `${m.name} bleibt`, 'Mehr Lohn – und das gute Gefühl, gebraucht zu werden.', '🤝');
          },
        },
        {
          label: 'Einmaliger Bonus',
          hint: '−300 € · Stimmung +',
          cost: 300,
          apply: (st) => {
            st.cash -= 300;
            st.dayStats.story -= 300;
            const x = st.staff.find((y) => y.id === m.id);
            if (x) x.morale = Math.min(1, x.morale + 0.25);
            result(st, `${m.name} bleibt`, 'Der Bonus überzeugt – fürs Erste.', '💶');
          },
        },
        {
          label: 'Ziehen lassen',
          hint: `${m.name} geht zum Rivalen`,
          apply: (st) => {
            fireStaff(st, m.id);
            result(st, `${m.name} wechselt`, 'Eine Lücke im Team – unter 👥 findest du Bewerber.', '👋');
          },
        },
      ];
    },
  },
  rival_pricewar: {
    id: 'rival_pricewar',
    icon: '🏷️',
    kicker: 'Preiskampf',
    title: `Der „${RIVAL}“ senkt die Preise`,
    text: () => `Neue Tafel vor dem „${RIVAL}“: „Alles 20 % billiger!“ Deine Stammgäste fragen schon, ob du mitziehst.`,
    options: () => [
      {
        label: 'Mitziehen',
        hint: 'Ganze Karte dauerhaft 10 % billiger',
        apply: (s) => {
          for (const m of s.menu) m.price = Math.max(1, Math.round(m.price * 0.9 * 2) / 2);
          result(s, 'Preise gesenkt', 'Die Gäste bleiben – die Marge schrumpft. Unter 📋 kannst du später wieder anpassen.', '🏷️');
        },
      },
      {
        label: 'Nicht mitmachen',
        hint: '4 Tage −12 % Gäste',
        apply: (s) => {
          addModifier(s, { id: 'pricewar', label: 'Preiskampf nebenan', icon: '🏷️', traffic: 0.88 }, 4);
          result(s, 'Du bleibst bei deinen Preisen', 'Ein paar Schnäppchenjäger gehen rüber – die meisten kommen wieder.', '🏷️');
        },
      },
      {
        label: 'Tagesgericht bewerben',
        hint: '−200 € · 4 Tage nur −4 % Gäste',
        cost: 200,
        apply: (s) => {
          s.cash -= 200;
          s.dayStats.story -= 200;
          addModifier(s, { id: 'pricewar', label: 'Tagesgericht-Plakate', icon: '⭐', traffic: 0.96 }, 4);
          result(s, 'Plakate hängen', 'Dein Tagesgericht hält mit, ohne die ganze Karte zu verramschen. Tipp: unter 📋 ein Tagesgericht wählen.', '⭐');
        },
      },
    ],
  },
  rival_end: {
    id: 'rival_end',
    icon: '🥄',
    kicker: 'Konkurrenz',
    title: `Wie läuft es beim „${RIVAL}“?`,
    text: (s) =>
      s.rating >= 3.7
        ? `Der „${RIVAL}“ hat gegen dich keine Chance: Heute hängt ein Schild an der Tür – „Wir schließen“. Seine Gäste suchen ein neues Lieblingslokal.`
        : `Der „${RIVAL}“ hat sich festgesetzt und nimmt dir weiter Gäste weg. Mit besserer Bewertung (ab 3,7 ★) hättest du ihn abgehängt.`,
    options: (s) =>
      s.rating >= 3.7
        ? [
            {
              label: 'Die Gäste willkommen heißen',
              hint: '4 Tage +10 % Gäste',
              apply: (st) => {
                addModifier(st, { id: 'rivalGone', label: `Gäste vom ${RIVAL}`, icon: '🎉', traffic: 1.1 }, 4);
                st.story.flags = st.story.flags.filter((f) => f !== 'rival');
                rep(st, 4);
                result(st, 'Konkurrenz besiegt', 'Das Viertel gehört wieder dir.', '🎉');
              },
            },
          ]
        : [
            {
              label: 'Dranbleiben',
              hint: '2 Wochen −5 % Gäste, dann nächste Runde',
              apply: (st) => {
                addModifier(st, { id: 'rival', label: `${RIVAL} nebenan`, icon: '🥄', traffic: 0.95 }, 14);
                schedule(st, 'rival_end', 14);
                result(st, 'Der Kampf geht weiter', 'Bessere Bewertungen sind die beste Waffe.', '🥄');
              },
            },
          ],
  },
  // ---------------------------------------------------- location storylines
  old_christmas: {
    id: 'old_christmas',
    icon: '🎄',
    kicker: 'Altstadt',
    title: 'Der Weihnachtsmarkt sucht noch Stände',
    text: () => 'Direkt vor deiner Tür baut die Stadt den Weihnachtsmarkt auf. Ein Glühwein-Stand mit deinem Namen? Kostet Standgebühr, bringt aber Laufkundschaft.',
    when: (s) => s.setup.location === 'altstadt' && season(s) === 'winter',
    weight: 3,
    options: () => [
      {
        label: 'Stand mieten',
        hint: '−600 € · 7 Tage mehr Gäste, Ruf +',
        cost: 600,
        apply: (s) => {
          s.cash -= 600;
          addModifier(s, { id: 'xmasStand', label: 'Weihnachtsmarkt-Stand', icon: '🎄', traffic: 1.2, satisfaction: 0.02 }, 7);
          rep(s, 5);
          result(s, 'Glühwein läuft', 'Der Stand lockt Gäste ins Lokal.', '🎄');
        },
      },
      { label: 'Lieber nicht', hint: 'Nichts passiert', apply: (s) => result(s, 'Kein Stand', 'Der Markt läuft auch ohne dich.', '🎄') },
    ],
  },
  old_tourbus: {
    id: 'old_tourbus',
    icon: '🚌',
    kicker: 'Altstadt',
    title: 'Ein Reisebus-Veranstalter will Gruppenmenüs',
    text: () => 'Jeden Tag halten Reisebusse am Marktplatz. Der Veranstalter bietet einen Vertrag: Gruppen zum Festpreis – viele Gäste, wenig Marge, und Feinschmecker mögen den Trubel nicht.',
    when: (s) => s.setup.location === 'altstadt' && s.day >= 3,
    once: true,
    weight: 2,
    options: () => [
      {
        label: 'Vertrag für 10 Tage',
        hint: 'Viel mehr Gäste, günstigeres Publikum',
        apply: (s) => {
          addModifier(s, { id: 'tourbus', label: 'Reisebus-Gruppen', icon: '🚌', traffic: 1.35, budgetShift: 0.25, gourmetShift: -0.15 }, 10);
          result(s, 'Die Busse kommen', 'Mittags ist die Hütte voll – aber nicht mit Feinschmeckern.', '🚌');
        },
      },
      { label: 'Ablehnen', hint: 'Image bleibt gehoben', apply: (s) => { s.story.image = Math.min(1, s.story.image + 0.1); result(s, 'Abgelehnt', 'Dein Lokal bleibt ein Geheimtipp für Kenner.', '🚌'); } },
    ],
  },
  harbor_cruise: {
    id: 'harbor_cruise',
    icon: '🛳️',
    kicker: 'Hafen',
    title: 'Ein Kreuzfahrtschiff legt an',
    text: () => '3.000 Passagiere gehen für zwei Tage an Land. Mit einem Flyer-Team am Terminal könntest du einen Teil davon abholen.',
    when: (s) => s.setup.location === 'hafen' && season(s) !== 'winter',
    weight: 3,
    options: () => [
      {
        label: 'Flyer-Team ans Terminal',
        hint: '−250 € · 2 Tage deutlich mehr Gäste',
        cost: 250,
        apply: (s) => {
          s.cash -= 250;
          addModifier(s, { id: 'cruise', label: 'Kreuzfahrtgäste', icon: '🛳️', traffic: 1.45, gourmetShift: 0.1 }, 2);
          result(s, 'Volles Haus', 'Die Kreuzfahrer strömen herein.', '🛳️');
        },
      },
      {
        label: 'Einfach abwarten',
        hint: '2 Tage etwas mehr Gäste',
        apply: (s) => {
          addModifier(s, { id: 'cruise', label: 'Kreuzfahrtgäste', icon: '🛳️', traffic: 1.12 }, 2);
          result(s, 'Ein paar verirren sich zu dir', '', '🛳️');
        },
      },
    ],
  },
  harbor_fish: {
    id: 'harbor_fish',
    icon: '🐟',
    kicker: 'Hafen',
    title: 'Ein Fischer bietet dir seinen Fang an',
    text: () => '„Direkt vom Kutter, ohne Großhändler.“ Frischer und günstiger – aber ohne Kühlkette und Papiere.',
    when: (s) => s.setup.location === 'hafen' && s.day >= 4,
    once: true,
    weight: 2,
    options: () => [
      {
        label: 'Zuschlagen',
        hint: '10 Tage besser & billiger · 20 % Risiko',
        apply: (s) => {
          if (chance(s, 0.8)) {
            addModifier(s, { id: 'fisher', label: 'Fisch vom Kutter', icon: '🐟', quality: 0.06, foodCost: 0.9 }, 10);
            result(s, 'Fangfrisch', 'Die Gäste schwärmen vom Fisch.', '🐟');
          } else {
            rep(s, -8);
            addModifier(s, { id: 'fisher', label: 'Verdorbener Fang', icon: '🤢', satisfaction: -0.08 }, 3);
            result(s, 'Schlechte Charge', 'Ein paar Gäste vertragen den Fisch nicht. Das spricht sich herum.', '🤢');
          }
        },
      },
      { label: 'Beim Großhändler bleiben', hint: 'Sicher ist sicher', apply: (s) => result(s, 'Abgelehnt', 'Lieber mit Lieferschein.', '🐟') },
    ],
  },
  harbor_fest: {
    id: 'harbor_fest',
    icon: '⚓',
    kicker: 'Hafen',
    title: 'Hafengeburtstag am Wochenende',
    text: () => 'Feuerwerk, Schiffsparade, eine halbe Million Besucher. Verlängerte Öffnung bis spät in die Nacht?',
    when: (s) => s.setup.location === 'hafen' && season(s) === 'summer',
    weight: 2,
    options: () => [
      {
        label: 'Mitfeiern',
        hint: '3 Tage voll · Personal am Limit',
        apply: (s) => {
          addModifier(s, { id: 'harborFest', label: 'Hafengeburtstag', icon: '⚓', traffic: 1.5 }, 3);
          for (const m of s.staff) m.morale = clamp(m.morale - 0.06, 0, 1);
          result(s, 'Was für ein Fest', 'Drei Tage Ausnahmezustand – das Team ist erschöpft, die Kasse voll.', '🎆');
        },
      },
      { label: 'Normal öffnen', hint: 'Etwas mehr Gäste', apply: (s) => { addModifier(s, { id: 'harborFest', label: 'Hafengeburtstag', icon: '⚓', traffic: 1.15 }, 3); result(s, 'Ruhig geblieben', '', '⚓'); } },
    ],
  },
  critic: {
    id: 'critic',
    icon: '🖋️',
    kicker: 'Gerücht',
    title: 'Ein Restaurantkritiker ist in der Stadt',
    text: () => 'Die gefürchtete Kritikerin der Sonntagszeitung isst heute angeblich bei dir. Ihr Urteil hängt davon ab, wie zufrieden deine Gäste heute sind.',
    when: (s) => s.day >= 4,
    weight: 2,
    options: () => [
      {
        label: 'Küchenchef kocht persönlich',
        hint: '−180 € · heute Qualität +',
        cost: 180,
        apply: (s) => {
          s.cash -= 180;
          addModifier(s, { id: 'criticChef', label: 'Chef kocht persönlich', icon: '👨‍🍳', quality: 0.12 }, 1);
          flag(s, 'criticToday');
          result(s, 'Alle Mann an Deck', 'Der Chef steht heute selbst am Herd.', '🖋️');
        },
      },
      {
        label: 'Ganz normal weitermachen',
        hint: 'das Urteil fällt heute Abend',
        apply: (s) => {
          flag(s, 'criticToday');
          result(s, 'Business as usual', 'Mal sehen, was sie schreibt …', '🖋️');
        },
      },
    ],
  },
  influencer: {
    id: 'influencer',
    icon: '🤳',
    kicker: 'Anfrage',
    title: 'Food-Bloggerin will gratis essen – und posten',
    text: () => '120.000 Follower. Sie bietet einen Post gegen ein kostenloses Menü. Wenn es ihr nicht schmeckt, schreibt sie das allerdings auch.',
    when: (s) => s.day >= 3,
    weight: 2,
    options: () => [
      {
        label: 'Einladen',
        hint: '−60 € · meist Andrang +25 % für 5 Tage',
        cost: 60,
        apply: (s) => {
          s.cash -= 60;
          if (chance(s, clamp(0.35 + s.metrics.food * 0.5, 0, 0.95))) {
            addModifier(s, { id: 'influencer', label: 'Viraler Post', icon: '🤳', traffic: 1.25, budgetShift: 0.05 }, 5);
            rep(s, 4);
            result(s, 'Der Post geht viral', '„Geheimtipp der Stadt!“ – es wird voll.', '🤳');
          } else {
            rep(s, -6);
            result(s, 'Verriss auf Social Media', '„Leider enttäuschend.“ Autsch.', '🤳');
          }
        },
      },
      { label: 'Ablehnen', hint: 'nichts passiert', apply: (s) => result(s, 'Kein Gratisessen', '', '🤳') },
    ],
  },
  construction: {
    id: 'construction',
    icon: '🚧',
    kicker: 'Stadtwerke',
    title: 'Baustelle vor der Tür',
    text: () => 'Die Straße wird aufgerissen – vier Tage lang. Laufkundschaft findet den Eingang kaum noch.',
    when: (s) => s.day >= 4,
    weight: 2,
    options: () => [
      {
        label: 'Schild „Wir haben geöffnet!“',
        hint: '−80 € · 4 Tage Andrang −12 %',
        cost: 80,
        apply: (s) => {
          s.cash -= 80;
          addModifier(s, { id: 'construction', label: 'Baustelle (mit Schild)', icon: '🚧', traffic: 0.88 }, 4);
          result(s, 'Schild aufgestellt', 'Die Leute finden dich trotzdem.', '🚧');
        },
      },
      {
        label: 'Aussitzen',
        hint: '4 Tage Andrang −30 %',
        apply: (s) => {
          addModifier(s, { id: 'construction', label: 'Baustelle', icon: '🚧', traffic: 0.7 }, 4);
          result(s, 'Du sitzt es aus', '', '🚧');
        },
      },
    ],
  },
  bank: {
    id: 'bank',
    icon: '🏦',
    kicker: 'Krise',
    title: 'Die Bank wird nervös',
    text: () => 'Dein Konto ist knapp, die Verluste häufen sich. Die Bank verlangt einen Plan. Was tust du?',
    when: (s) => s.cash < 800 || s.lossStreak >= 2,
    weight: 6,
    options: (s) => [
      {
        label: 'Teuerste Kraft entlassen',
        hint: 'Löhne sinken · Stimmung im Team −',
        apply: (st) => {
          const m = [...st.staff].sort((a, b) => b.wage - a.wage)[0];
          if (m) {
            st.staff = st.staff.filter((x) => x.id !== m.id);
            for (const o of st.staff) o.morale = clamp(o.morale - 0.12, 0, 1);
            result(st, `${m.name} wurde entlassen`, 'Hart, aber die Kosten sinken. Das Team ist geschockt.', '📉');
          } else result(st, 'Niemand zum Entlassen', '', '📉');
        },
      },
      {
        label: 'Kredit aufnehmen',
        hint: '+2.500 € jetzt · 15 Tage je 190 €',
        apply: (st) => {
          st.cash += 2500;
          addModifier(st, { id: 'loan', label: 'Kreditrate', icon: '🏦', dailyCost: 190 }, 15);
          result(st, 'Kredit bewilligt', 'Luft zum Atmen – die Raten laufen 15 Tage.', '🏦');
        },
      },
      {
        label: s.ingredientLevel > 0 ? 'Auf billige Zutaten umstellen' : 'Durchhalten',
        hint: s.ingredientLevel > 0 ? 'Einsatz −, Qualität −, Image → Imbiss' : 'kostet nichts',
        apply: (st) => {
          if (st.ingredientLevel > 0) {
            st.ingredientLevel = 0;
            image(st, -0.2);
            result(st, 'Sparkurs in der Küche', 'Billigere Zutaten. Die Gäste werden es merken.', '🥫');
          } else result(st, 'Du hältst durch', '', '💪');
        },
      },
    ],
  },
  city_festival: {
    id: 'city_festival',
    icon: '🎪',
    kicker: 'Stadtfest',
    title: 'Am Wochenende ist Stadtfest!',
    text: () => 'Musik, Buden, tausende Besucher. Du kannst einen Stand am Marktplatz mieten – oder auf den Ansturm im Lokal setzen.',
    when: (s) => s.day >= 5 && (season(s) === 'summer' || season(s) === 'spring') && !isWeekend(s),
    weight: 3,
    options: () => [
      {
        label: 'Stand am Marktplatz mieten',
        hint: '−400 € · 2 Tage Extra-Umsatz + Ruf',
        cost: 400,
        apply: (s) => {
          s.cash -= 400;
          flag(s, 'festivalStand');
          addModifier(s, { id: 'festival', label: 'Stadtfest mit Stand', icon: '🎪', traffic: 1.35, dailyCost: -350 }, 2);
          rep(s, 4);
          result(s, 'Dein Stand steht', 'Der Stand bringt jeden Tag zusätzlich Geld und macht dich bekannt.', '🎪');
        },
      },
      {
        label: 'Nur im Lokal feiern',
        hint: '2 Tage Andrang +35 %',
        apply: (s) => {
          addModifier(s, { id: 'festival', label: 'Stadtfest', icon: '🎪', traffic: 1.35 }, 2);
          result(s, 'Volles Haus erwartet', 'Genug Personal eingeplant?', '🎪');
        },
      },
    ],
  },
  heatwave: {
    id: 'heatwave',
    icon: '🥵',
    kicker: 'Wetter',
    title: 'Hitzewelle!',
    text: () => '35 Grad. Drinnen ist es stickig, draußen sind alle Plätze heiß begehrt. Eis und kalte Getränke gehen weg wie nichts.',
    when: (s) => season(s) === 'summer',
    weight: 3,
    options: () => [
      {
        label: 'Klimaanlage mieten',
        hint: '−220 € · 3 Tage Zufriedenheit +',
        cost: 220,
        apply: (s) => {
          s.cash -= 220;
          addModifier(s, { id: 'heat', label: 'Hitzewelle (klimatisiert)', icon: '❄️', satisfaction: 0.04 }, 3);
          result(s, 'Angenehm kühl', 'Gäste bleiben gern drinnen.', '❄️');
        },
      },
      {
        label: 'Durchschwitzen',
        hint: '3 Tage Zufriedenheit −, Andrang −10 %',
        apply: (s) => {
          addModifier(s, { id: 'heat', label: 'Hitzewelle', icon: '🥵', satisfaction: -0.06, traffic: 0.9 }, 3);
          result(s, 'Es ist heiß', '', '🥵');
        },
      },
    ],
  },
};

const RANDOM_EVENTS = Object.values(EVENTS).filter((e) => e.when);

// ------------------------------------------------------------------ engine

/**
 * Morning check (called when a new day starts): due storyline steps first,
 * otherwise maybe a random event.
 */
export function storyMorning(state: SimState): void {
  const st = state.story;
  // Daily drift: reputation slowly follows the guest rating.
  st.reputation = clamp(st.reputation + (state.rating - 3) * 0.6, 0, 100);
  st.modifiers = st.modifiers.filter((m) => m.until >= state.day);
  if (st.pending) return;
  if (state.day === 3 && !st.seen.includes('unesco_start')) return trigger(state, 'unesco_start');
  if (tryScheduled(state)) return;
  if (state.day < 3 || state.day - st.lastEventDay < 2 || !chance(state, 0.4)) return;
  const pool = RANDOM_EVENTS.filter((e) => (!e.once || !st.seen.includes(e.id)) && e.when?.(state));
  const total = pool.reduce((a, e) => a + (e.weight ?? 1), 0);
  let r = nextFloat(state.rng) * total;
  for (const e of pool) {
    r -= e.weight ?? 1;
    if (r < 0) return trigger(state, e.id);
  }
}

/** Hourly check during the day for storyline steps with a time. */
export function storyHourly(state: SimState): void {
  if (!state.story.pending) tryScheduled(state);
}

function tryScheduled(state: SimState): boolean {
  const st = state.story;
  const h = hourOfDay(state);
  const due = st.scheduled.find((x) => x.day < state.day || (x.day === state.day && h >= x.hour));
  if (!due) return false;
  st.scheduled = st.scheduled.filter((x) => x !== due);
  trigger(state, due.event);
  return true;
}

function trigger(state: SimState, id: string): void {
  const st = state.story;
  st.pending = id;
  st.lastEventDay = state.day;
  if (!st.seen.includes(id)) st.seen.push(id);
  state.events.push({ type: 'story', id });
}

/** Text of the pending event – evaluated once and cached (some texts roll dice). */
const textCache = new WeakMap<SimState, { id: string; day: number; text: string }>();
export function pendingText(state: SimState): string {
  const id = state.story.pending;
  if (!id) return '';
  const hit = textCache.get(state);
  if (hit && hit.id === id && hit.day === state.day) return hit.text;
  const text = EVENTS[id]?.text(state) ?? '';
  textCache.set(state, { id, day: state.day, text });
  return text;
}

export function decide(state: SimState, option: number): boolean {
  const id = state.story.pending;
  if (!id) return false;
  const ev = EVENTS[id];
  if (!ev) {
    state.story.pending = null;
    return false;
  }
  pendingText(state); // make sure outcome-deciding texts have run
  const opt = ev.options(state)[option];
  if (!opt) return false;
  if (opt.cost && state.cash < opt.cost) return false;
  state.story.pending = null;
  opt.apply(state);
  return true;
}

/** Evening hooks: the critic's verdict. */
export function storyEvening(state: SimState): void {
  const st = state.story;
  // Guests asked for card payment: tomorrow the decision is due.
  if (!has(state, 'paymentAsked') && state.payment === 'cash' && (state.dayStats.complaints.payment ?? 0) >= 2) {
    flag(state, 'paymentAsked');
    schedule(state, 'card_question', 1);
  }
  // Once there is real tip money and a kitchen to share with: the team asks.
  if (!has(state, 'tipAsked') && state.day >= 3 && state.dayStats.tips >= 15 && state.staff.some((m) => m.role === 'cook')) {
    flag(state, 'tipAsked');
    schedule(state, 'tip_question', has(state, 'paymentAsked') && !st.seen.includes('card_question') ? 2 : 1);
  }
  if (has(state, 'criticToday')) {
    st.flags = st.flags.filter((f) => f !== 'criticToday');
    const sat = avgSatisfaction(state);
    if (sat >= 0.75) {
      rep(state, 12);
      addModifier(state, { id: 'review', label: 'Glänzende Kritik', icon: '🖋️', traffic: 1.15, gourmetShift: 0.08 }, 7);
      news(state, '🖋️', 'Sonntagszeitung: „Ein Juwel!“ – glänzende Kritik');
    } else if (sat >= 0.55) {
      rep(state, 3);
      news(state, '🖋️', 'Sonntagszeitung: „Solide Küche, nette Atmosphäre.“');
    } else {
      rep(state, -10);
      addModifier(state, { id: 'review', label: 'Verriss', icon: '🖋️', traffic: 0.85 }, 5);
      news(state, '🖋️', 'Sonntagszeitung: Verriss – „Lange Wartezeiten, mäßiges Essen.“');
    }
  }
}

/** Picks the cheapest affordable option (used by headless tests and the demo autopilot). */
export function autoDecide(state: SimState): void {
  const id = state.story.pending;
  if (!id) return;
  pendingText(state);
  const opts = EVENTS[id]?.options(state) ?? [];
  let best = 0;
  opts.forEach((o, i) => {
    if ((o.cost ?? 0) < (opts[best]?.cost ?? 0)) best = i;
  });
  if (!decide(state, best)) state.story.pending = null;
}

/** The main dish hit by a shortage (deterministic for the day). */
function shortageDish(s: SimState): string | null {
  const mains = s.menu.map((m) => m.recipeId).filter((id) => recipeOf(s, id)?.course === 'main');
  return mains.length ? mains[s.day % mains.length]! : null;
}

function shortageDishName(s: SimState): string {
  const id = shortageDish(s);
  return (id && recipeOf(s, id)?.name) || 'ein Hauptgericht';
}


/** The rival storyline: poaching, price war and the showdown follow. */
function startRival(s: SimState): void {
  flag(s, 'rival');
  schedule(s, 'rival_poach', 4, 11);
  schedule(s, 'rival_pricewar', 8);
  schedule(s, 'rival_end', 14);
}

/** The rival wants your best person (waiter or cook). */
function poachTarget(s: SimState): SimState['staff'][number] | null {
  const pool = s.staff.filter((m) => m.role === 'waiter' || m.role === 'cook');
  if (pool.length < 2) return null;
  return [...pool].sort((a, b) => b.skill - a.skill || a.id - b.id)[0] ?? null;
}
