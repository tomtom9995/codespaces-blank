import { CRITICS, type Critic } from '../content';
import { euro, loc, num, t } from '../i18n';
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
import { CONTEST_TIERS, bestEntry, contestPossible, contestTier, deliUnlocked, enterContest, judgeContest, prizeFor, settleContest } from './contests';
import { dishRating, stars } from './dishes';
import { chapterDue } from './campaign';
import { CHAIN_NAME, chainArrives, chainBeaten, chainMoveDue, chainMoved, chainTraffic, poachCook, successScore } from './chain';
import type { SimState } from './state';
import { raiseSuppliers, setAllSuppliers, supplyTier } from './supply';

// ------------------------------------------------------------------ state

/** Name of the rival restaurant (B11). */
const RIVAL = t('Goldener Löffel');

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
  return (0.6 + 0.008 * state.story.reputation) * product(state, 'traffic') * chainTraffic(state);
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
  return clamp(0.45 + counters + hygieneTrained(state) * 0.12 + skill * 0.06 + Math.min(2, supplyTier(state)) * 0.06 - dirty * 0.5 + (has(state, 'cheapSupplier') ? -0.15 : 0), 0, 1);
}

export const EVENTS: Readonly<Record<string, StoryEvent>> = {
  // ---------------------------------------------------- UNESCO storyline
  unesco_start: {
    id: 'unesco_start',
    icon: '🏛',
    kicker: t('Stadtnachrichten'),
    title: t('Die Stadt bewirbt sich als UNESCO-Welterbe'),
    text: () =>
      t('Der Bürgermeister will die Altstadt auf die Welterbe-Liste bringen. Gastronomen sollen mitziehen: regionale Küche, gepflegte Lokale, Engagement. Gewinnt die Stadt, kommen Touristen aus aller Welt.'),
    once: true,
    options: () => [
      {
        label: t('Initiative unterstützen'),
        hint: t('−600 € · Ruf +6 · bessere Chancen'),
        cost: 600,
        apply: (s) => {
          s.cash -= 600;
          rep(s, 6);
          flag(s, 'unescoSupport');
          result(s, t('Du unterstützt die Welterbe-Initiative'), t('Dein Name steht auf der Unterstützerliste. Im Gutachten zählt jetzt auch dein Lokal.'), '🏛');
          schedule(s, 'unesco_visit', 7, 15);
        },
      },
      {
        label: t('Abwarten'),
        hint: 'kostet nichts',
        apply: (s) => {
          result(s, t('Du hältst dich raus'), t('Die Bewerbung läuft auch ohne dich weiter.'), '🏛');
          schedule(s, 'unesco_visit', 7, 15);
        },
      },
    ],
  },
  unesco_visit: {
    id: 'unesco_visit',
    icon: '🧐',
    kicker: t('Besuch'),
    title: t('Die UNESCO-Gutachter sind in der Stadt'),
    text: (s) =>
      t('Eine Delegation testet Lokale in der Innenstadt – auch deins. Ambiente aktuell {v} %, Bewertung {n} ★.', { v: Math.round(ambienceScore(s) * 100), n: s.rating.toLocaleString('de-DE') }),
    options: () => [
      {
        label: t('Regionale Spezialitäten servieren'),
        hint: t('−250 € · heute Qualität +'),
        cost: 250,
        apply: (s) => {
          s.cash -= 250;
          addModifier(s, { id: 'unescoMenu', label: t('Gutachter-Menü'), icon: '🧐', quality: 0.12 }, 1);
          flag(s, 'unescoImpressed');
          result(s, t('Die Gutachter waren begeistert'), t('Sie lobten die regionale Küche und notierten deinen Namen.'), '🧐');
          schedule(s, 'unesco_result', 9);
        },
      },
      {
        label: t('Ganz normal bedienen'),
        hint: t('Ambiente & Bewertung entscheiden'),
        apply: (s) => {
          if (ambienceScore(s) >= 0.45 && s.rating >= 3.5) flag(s, 'unescoImpressed');
          result(
            s,
            has(s, 'unescoImpressed') ? t('Die Gutachter fühlten sich wohl') : t('Die Gutachter blieben kühl'),
            has(s, 'unescoImpressed') ? t('Ambiente und Service haben überzeugt.') : t('Etwas mehr Ambiente hätte geholfen.'),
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
    kicker: t('Eilmeldung'),
    title: t('Entscheidung der UNESCO'),
    text: (s) => {
      const p = 0.35 + (has(s, 'unescoSupport') ? 0.25 : 0) + (has(s, 'unescoImpressed') ? 0.25 : 0);
      const won = has(s, 'unescoWon') || (!has(s, 'unescoLost') && chance(s, p));
      flag(s, won ? 'unescoWon' : 'unescoLost');
      return won
        ? t('Geschafft! Die Altstadt ist Welterbe. Reisebusse rollen an, Feinschmecker aus aller Welt suchen gute Lokale.')
        : t('Leider abgelehnt. Die Stadt will es in ein paar Jahren erneut versuchen.');
    },
    options: (s) =>
      has(s, 'unescoWon')
        ? [
            {
              label: t('Feiern! Touristen willkommen'),
              hint: t('dauerhaft Andrang +18 %, mehr Feinschmecker'),
              apply: (st) => {
                addModifier(st, { id: 'unesco', label: t('Welterbe-Touristen'), icon: '🌍', traffic: 1.18, gourmetShift: 0.08 }, PERMANENT);
                rep(st, has(st, 'unescoSupport') ? 10 : 4);
                result(st, t('Welterbe! Die Touristen kommen'), t('Ab sofort mehr Gäste – vor allem anspruchsvolle.'), '🌍');
              },
            },
          ]
        : [
            {
              label: t('Schade – weitermachen'),
              hint: has(s, 'unescoSupport') ? t('Ruf +2 fürs Engagement') : '',
              apply: (st) => {
                if (has(st, 'unescoSupport')) rep(st, 2);
                result(st, t('Keine Welterbe-Stadt'), t('Der Alltag geht weiter.'), '🌍');
              },
            },
          ],
  },

  // ---------------------------------------------------- Cooking competitions (P3d)
  contest_invite: {
    id: 'contest_invite',
    icon: '🏆',
    kicker: t('Einladung'),
    title: t('Kochwettbewerb'),
    when: (s) => contestPossible(s),
    weight: 1.4,
    text: (s) => {
      const tier = CONTEST_TIERS[contestTier(s)]!;
      const e = bestEntry(s);
      const r = e ? recipeOf(s, e.recipeId) : undefined;
      const st = stars(e ? dishRating(s, e.recipeId) : 0);
      return t('Einladung zum Wettbewerb „{contest}“: Startgeld {fee}, der Sieg bringt {prize}. Dein bester Teller: {dish} ({stars}) von {cook}.', {
        contest: tier.name,
        fee: euro(tier.fee),
        prize: euro(tier.prize),
        dish: r ? `${r.icon} ${r.name}` : '',
        stars: '★'.repeat(st) + '☆'.repeat(5 - st),
        cook: e?.cook.name ?? '',
      }) + (contestTier(s) === 2 && s.story.seen.includes('ch4_wish') ? ' ' + t('Erna hat die Einladung schon an ihren Kühlschrank geheftet.') : '');
    },
    options: (s) => {
      const tier = CONTEST_TIERS[contestTier(s)]!;
      return [
        {
          label: t('Antreten'),
          hint: t('−{fee} · Ergebnis in zwei Tagen', { fee: euro(tier.fee) }),
          cost: tier.fee,
          apply: (st) => {
            st.cash -= tier.fee;
            st.contests.lastDay = st.day;
            enterContest(st);
            result(st, t('Angemeldet: {contest}', { contest: tier.name }), t('Die Küche probt schon. In zwei Tagen entscheidet die Jury.'), '🏆');
            schedule(st, 'contest_result', 2, 11);
          },
        },
        {
          label: t('Diesmal nicht'),
          hint: t('kostet nichts'),
          apply: (st) => {
            st.contests.lastDay = st.day;
            result(st, t('Du sagst ab'), t('Die nächste Einladung kommt bestimmt.'), '🏆');
          },
        },
      ];
    },
  },
  contest_result: {
    id: 'contest_result',
    icon: '🏆',
    kicker: t('Kochwettbewerb'),
    title: t('Die Jury hat entschieden'),
    text: (s) => {
      const en = s.contests.entry;
      if (!en) return t('Der Wettbewerb ist ausgefallen.');
      const place = judgeContest(s);
      const tier = CONTEST_TIERS[en.tier]!;
      const r = recipeOf(s, en.recipeId);
      const dish = r ? `${r.icon} ${r.name}` : '';
      if (place === 1) return t('Sieg im Wettbewerb „{contest}“! {dish} hat die Jury überzeugt. Preisgeld {prize}, die Zeitung berichtet.', { contest: tier.name, dish, prize: euro(prizeFor(en.tier, 1)) });
      if (place > 0) return t('Platz {place} im Wettbewerb „{contest}“ mit {dish}. Preisgeld {prize}.', { place, contest: tier.name, dish, prize: euro(prizeFor(en.tier, place)) });
      return t('Kein Podestplatz im Wettbewerb „{contest}“. Die Jury fand {dish} nicht stark genug. Bessere Zutaten und ein geübter Koch heben die Wertung.', { contest: tier.name, dish });
    },
    options: (s) => {
      const en = s.contests.entry;
      const place = en ? judgeContest(s) : 0;
      const tier = en?.tier ?? 0;
      const wins = s.contests.wins + (place === 1 ? 1 : 0);
      const unlock = place === 1 && wins === 2 && !deliUnlocked(s) ? t(' · Feinkost freigeschaltet') : place === 1 && wins === 3 ? t(' · dauerhaft mehr Feinschmecker') : '';
      return [
        {
          label: place === 1 ? t('Feiern!') : t('Weiter'),
          hint: place > 0 ? t('+{prize} · Ruf +{rep}{unlock}', { prize: euro(prizeFor(tier, place)), rep: place === 1 ? CONTEST_TIERS[tier]!.rep : 3, unlock }) : t('Ruf −2'),
          apply: (st) => {
            const prize = prizeFor(tier, place);
            st.cash += prize;
            const cook = settleContest(st);
            const name = CONTEST_TIERS[tier]!.name;
            if (place === 1) {
              rep(st, CONTEST_TIERS[tier]!.rep);
              addModifier(st, { id: 'contestWin', label: t('Wettbewerbssieg'), icon: '🏆', traffic: 1.12, gourmetShift: 0.05 }, 6);
              if (st.contests.wins >= 3) addModifier(st, { id: 'goldenToque', label: t('Goldene Kochmütze'), icon: '🏆', gourmetShift: 0.08, traffic: 1.05 }, PERMANENT);
              result(st, t('Sieg: {contest}', { contest: name }), cook ? t('{cook} ist der Star des Abends, die Zeitung berichtet.', { cook: cook.name }) : t('Die Zeitung feiert dein Lokal.'), '🏆');
            } else if (place > 0) {
              rep(st, 3);
              result(st, t('Platz {place}: {contest}', { place, contest: name }), t('Ein Achtungserfolg – das spricht sich herum.'), '🥈');
            } else {
              rep(st, -2);
              result(st, t('Leer ausgegangen: {contest}', { contest: name }), t('Diesmal hat es nicht gereicht.'), '🏆');
            }
          },
        },
      ];
    },
  },

  // ---------------------------------------------------- Rival chain (P4a)
  chain_arrives: {
    id: 'chain_arrives',
    icon: '🏭',
    kicker: t('Gegenspieler'),
    title: t('„{chain}“ will in deine Stadt', { chain: CHAIN_NAME }),
    text: () =>
      t('„{chain}“ hat 300 Filialen, Werbespots im Fernsehen und eine Zentrale, die alles rechnet. Der Expansionschef sitzt an deinem Tresen: „Wir kaufen Ihr Lokal. Oder wir machen nebenan auf. Ihre Wahl.“', { chain: CHAIN_NAME }),
    when: (s) => chainArrives(s),
    once: true,
    weight: 4,
    options: () => [
      {
        label: t('Kampfansage in der Zeitung'),
        hint: t('−300 € · Ruf +4 · Kette schwächer'),
        cost: 300,
        apply: (s) => {
          s.cash -= 300;
          s.dayStats.story -= 300;
          s.chain.stage = 1;
          s.chain.lastMove = s.day;
          s.chain.strength = 50;
          rep(s, 4);
          result(s, t('Kampfansage'), t('„David gegen Goliath“ titelt die Zeitung. Die Stadt steht hinter dir – vorerst.'), '🏭');
        },
      },
      {
        label: t('Höflich ablehnen'),
        hint: t('Die Kette kommt trotzdem'),
        apply: (s) => {
          s.chain.stage = 1;
          s.chain.lastMove = s.day;
          result(s, t('Nicht verkäuflich'), t('Der Expansionschef lächelt: „Wir sehen uns.“ Er meint es ernst.'), '🏭');
        },
      },
    ],
  },
  chain_outlet: {
    id: 'chain_outlet',
    icon: '🏭',
    kicker: t('Gegenspieler'),
    title: t('Neue Filiale von „{chain}“', { chain: CHAIN_NAME }),
    text: (s) => t('Zwei Straßen weiter hängt ein Banner: „Bald auch hier – {chain}!“ Es wäre Filiale Nummer {n} in deinem Viertel. Jede kostet dich Gäste.', { chain: CHAIN_NAME, n: s.chain.outlets + 1 }),
    when: (s) => chainMoveDue(s, 'outlet'),
    weight: 6,
    options: () => [
      {
        label: t('Bürgerinitiative unterstützen'),
        hint: t('−900 € · Filiale verhindert · Kette −10'),
        cost: 900,
        apply: (s) => {
          s.cash -= 900;
          s.dayStats.story -= 900;
          chainMoved(s, -10);
          rep(s, 3);
          result(s, t('Filiale verhindert'), t('Die Anwohner wollen keinen Systemgastro-Klotz. Das Banner verschwindet.'), '✊');
        },
      },
      {
        label: t('Stammkarte als Antwort'),
        hint: t('−400 € · −3 % Gäste · Kette −15'),
        cost: 400,
        apply: (s) => {
          s.cash -= 400;
          s.dayStats.story -= 400;
          s.chain.outlets += 1;
          chainMoved(s, -15);
          result(s, t('Die Filiale macht auf'), t('Aber deine Stammkarte hält die Leute bei dir. Bei „{chain}“ bleibt es leerer als geplant.', { chain: CHAIN_NAME }), '💳');
        },
      },
      {
        label: t('Hinnehmen'),
        hint: t('dauerhaft −3 % Gäste · Kette +5'),
        apply: (s) => {
          s.chain.outlets += 1;
          chainMoved(s, 5);
          result(s, t('Die Filiale macht auf'), t('Neonschild, Kampfpreise, lange Schlangen. Ein paar deiner Gäste gehen jetzt dorthin.'), '🏭');
        },
      },
    ],
  },
  chain_poach: {
    id: 'chain_poach',
    icon: '🕴',
    kicker: t('Gegenspieler'),
    title: t('„{chain}“ will deinen besten Koch', { chain: CHAIN_NAME }),
    text: (s) => {
      const c = poachCook(s);
      return c ? t('{name} hat ein Angebot von „{chain}“: Küchenchef der neuen Filiale, doppeltes Gehalt, Firmenwagen. {name} will wissen, was du bietest.', { name: c.name, chain: CHAIN_NAME }) : t('Die Kette hat es bei deiner Küche versucht – niemand wollte wechseln.');
    },
    when: (s) => chainMoveDue(s, 'poach'),
    weight: 6,
    options: (s) => {
      const c = poachCook(s);
      if (!c) return [{ label: t('Gut so'), hint: t('Kette −5'), apply: (st) => { chainMoved(st, -5); result(st, t('Treue Küche'), t('Niemand geht.'), '🤝'); } }];
      const opts: StoryOption[] = [];
      if (c.cook?.signature)
        opts.push({
          label: t('Eigene Ecke auf der Karte'),
          hint: t('{name} bleibt · Kette −12', { name: c.name }),
          apply: (st) => {
            const x = st.staff.find((y) => y.id === c.id);
            if (x) x.morale = Math.min(1, x.morale + 0.3);
            chainMoved(st, -12);
            result(st, t('{name} bleibt', { name: c.name }), t('Bei dir steht der eigene Name auf der Karte. Bei der Kette wäre es eine Nummer im Handbuch.'), '👨‍🍳');
          },
        });
      opts.push(
        {
          label: t('Gehalt erhöhen'),
          hint: t('+12 % Lohn · Kette −8'),
          apply: (st) => {
            raiseWage(st, c.id);
            chainMoved(st, -8);
            result(st, t('{name} bleibt', { name: c.name }), t('Mehr Lohn – und die Kette geht leer aus.'), '🤝');
          },
        },
        {
          label: t('Ziehen lassen'),
          hint: t('{name} geht · Kette +10', { name: c.name }),
          apply: (st) => {
            fireStaff(st, c.id);
            chainMoved(st, 10);
            result(st, t('{name} wechselt zur Kette', { name: c.name }), t('Eine Lücke in der Küche – unter 👥 findest du Bewerber.'), '👋');
          },
        },
      );
      return opts;
    },
  },
  chain_reviews: {
    id: 'chain_reviews',
    icon: '💬',
    kicker: t('Gegenspieler'),
    title: t('Eine Welle Ein-Stern-Bewertungen'),
    text: () => t('Über Nacht stehen 40 neue Bewertungen im Netz, alle mit einem Stern, alle mit fast demselben Text. Ein Zufall? Die Spur führt zu einer Agentur, die für „{chain}“ arbeitet.', { chain: CHAIN_NAME }),
    when: (s) => chainMoveDue(s, 'reviews'),
    weight: 6,
    options: () => [
      {
        label: t('Anwalt einschalten'),
        hint: t('−700 € · Bewertungen gelöscht · Kette −18'),
        cost: 700,
        apply: (s) => {
          s.cash -= 700;
          s.dayStats.story -= 700;
          chainMoved(s, -18);
          result(s, t('Gelöscht und abgemahnt'), t('Die Plattform löscht die Fake-Bewertungen, die Agentur unterschreibt eine Unterlassung. Peinlich für die Kette.'), '⚖');
        },
      },
      {
        label: t('Öffentlich antworten'),
        hint: t('Ruf +2 · 5 Tage −4 % Gäste · Kette −6'),
        apply: (s) => {
          addModifier(s, { id: 'fakeReviews', label: t('Fake-Bewertungen'), icon: '💬', traffic: 0.96 }, 5);
          rep(s, 2);
          chainMoved(s, -6);
          result(s, t('Klare Worte'), t('Deine Antwort wird geteilt. Die meisten glauben dir – nicht alle.'), '💬');
        },
      },
      {
        label: t('Ignorieren'),
        hint: t('6 Tage −8 % Gäste · Kette +5'),
        apply: (s) => {
          addModifier(s, { id: 'fakeReviews', label: t('Fake-Bewertungen'), icon: '💬', traffic: 0.92 }, 6);
          chainMoved(s, 5);
          result(s, t('Funkstille'), t('Die Bewertungen bleiben stehen. Neue Gäste lesen sie.'), '💬');
        },
      },
    ],
  },
  chain_lease: {
    id: 'chain_lease',
    icon: '🔑',
    kicker: t('Gegenspieler'),
    title: t('„{chain}“ bietet deinem Vermieter mehr', { chain: CHAIN_NAME }),
    text: () => t('Dein Vermieter ruft an, hörbar verlegen: „{chain}“ zahlt deutlich mehr Miete für dein Haus. Er würde lieber mit dir weitermachen – aber nicht umsonst.', { chain: CHAIN_NAME }),
    when: (s) => chainMoveDue(s, 'lease'),
    weight: 6,
    options: () => [
      {
        label: t('Langen Vertrag unterschreiben'),
        hint: t('−1.200 € · Miete bleibt · Kette −12'),
        cost: 1200,
        apply: (s) => {
          s.cash -= 1200;
          s.dayStats.story -= 1200;
          chainMoved(s, -12);
          result(s, t('Zehn Jahre sicher'), t('Der Vertrag ist unterschrieben. Die Kette muss sich ein anderes Haus suchen.'), '🔑');
        },
      },
      {
        label: t('Höhere Miete zahlen'),
        hint: t('dauerhaft Miete +10 % · Kette +3'),
        apply: (s) => {
          const old = activeModifiers(s).find((m) => m.id === 'chainRent')?.rent ?? 1;
          addModifier(s, { id: 'chainRent', label: t('Mietaufschlag wegen {chain}', { chain: CHAIN_NAME }), icon: '🔑', rent: Math.round(old * 1.1 * 100) / 100 }, PERMANENT);
          chainMoved(s, 3);
          result(s, t('Mehr Miete'), t('Du bleibst – und zahlst ab jetzt mehr.'), '🔑');
        },
      },
    ],
  },
  chain_retreat: {
    id: 'chain_retreat',
    icon: '🎉',
    kicker: t('Gegenspieler'),
    title: t('„{chain}“ zieht sich zurück', { chain: CHAIN_NAME }),
    text: (s) => t('Die Zentrale hat gerechnet: Deine Stadt lohnt sich nicht. {n} Filialen schließen, die Neonschilder kommen ab. Ihre Gäste suchen ein neues Stammlokal – deins.', { n: s.chain.outlets }),
    when: (s) => chainBeaten(s),
    weight: 10,
    options: () => [
      {
        label: t('Gewonnen!'),
        hint: t('10 Tage +12 % Gäste · Ruf +10'),
        apply: (s) => {
          s.chain.stage = 2;
          s.chain.outlets = 0;
          addModifier(s, { id: 'chainGone', label: t('Gäste von {chain}', { chain: CHAIN_NAME }), icon: '🎉', traffic: 1.12 }, 10);
          rep(s, 10);
          result(s, t('Die Kette ist weg'), t('David hat Goliath geschlagen. Die Zeitung will ein Interview.'), '🎉');
        },
      },
    ],
  },

  // ---------------------------------------------------- Campaign: Erna's dream (P4b)
  ch1_postcard: {
    id: 'ch1_postcard',
    icon: '✉',
    kicker: t('Kapitel 1'),
    title: t('Ernas Postkarte'),
    text: () =>
      t('Eine Postkarte mit Möwen drauf, die Schrift etwas zittrig: „Du hast dich getraut! Ich wollte mein Leben lang ein eigenes Lokal und habe es nie gewagt. Mach eins draus, von dem die ganze Stadt redet. Deine Großtante Erna.“'),
    options: () => [
      {
        label: t('Zurückschreiben: Versprochen!'),
        hint: t('Dein Ziel: die erste Adresse der Stadt'),
        apply: (s) => result(s, t('Ein Versprechen an Erna'), t('Unter 🎯 Dein Weg siehst du, wie weit du bist.'), '✉'),
      },
    ],
  },
  ch2_visit: {
    id: 'ch2_visit',
    icon: '👵',
    kicker: t('Kapitel 2'),
    title: t('Erna kommt zum Essen'),
    text: (s) => {
      const e = bestEntry(s);
      const r = e ? recipeOf(s, e.recipeId) : undefined;
      return t('Erna steht in der Tür, im guten Mantel, und sieht sich lange um. „Hier hätte mein Klavier gestanden“, sagt sie und zeigt in eine Ecke. Dein bestes Gericht ist gerade {dish}.', { dish: r ? `${r.icon} ${r.name}` : t('noch keins') });
    },
    options: (s) => {
      const e = bestEntry(s);
      const good = !!e && stars(dishRating(s, e.recipeId)) >= 4;
      return [
        {
          label: t('Ihr dein bestes Gericht servieren'),
          hint: good ? t('Ruf +3 · Team motiviert') : t('Ruf +1'),
          apply: (st) => {
            rep(st, good ? 3 : 1);
            if (good) for (const m of st.staff) m.morale = Math.min(1, m.morale + 0.1);
            result(
              st,
              good ? t('Erna isst auf und schweigt lange') : t('Erna lächelt tapfer'),
              good ? t('„Genau so“, sagt sie dann. Das Team hat zugesehen und strahlt.') : t('„Das wird schon“, sagt sie. Bessere Zutaten und Übung machen aus einem Gericht ein Erlebnis.'),
              '👵',
            );
          },
        },
        {
          label: t('Nach Feierabend mit ihr reden'),
          hint: t('Erna erzählt von früher'),
          apply: (st) => {
            flag(st, 'ernaTold');
            result(st, t('Ernas Geschichte'), t('Sie wollte mit ihrem Verlobten Viktor ein Café eröffnen. Dann bekam er ein Angebot von einer großen Firma – und ging. „Er hat das Rechnen dem Träumen vorgezogen“, sagt sie.'), '👵');
          },
        },
      ];
    },
  },
  ch3_viktor: {
    id: 'ch3_viktor',
    icon: '📰',
    kicker: t('Kapitel 3'),
    title: t('Ein alter Bekannter'),
    text: (s) =>
      s.chain.stage === 0
        ? t('In der Zeitung: „{chain} will in unsere Stadt – Expansionschef Viktor Hahn: ‚Wir übernehmen das Viertel.‘“ Erna ruft an. „Das ist er“, sagt sie nur. „Das ist mein Viktor.“', { chain: CHAIN_NAME })
        : t('Erna hat das Foto in der Zeitung gesehen: Der Expansionschef von „{chain}“ heißt Viktor Hahn. „Das ist er“, sagt sie. „Er hat das Café nie gewollt – und jetzt will er deins.“', { chain: CHAIN_NAME }),
    options: (s) => [
      {
        label: t('Jetzt erst recht'),
        hint: s.chain.stage === 0 ? t('Ruf +2 · die Kette kommt') : t('Ruf +2 · Kette −5'),
        apply: (st) => {
          rep(st, 2);
          if (st.chain.stage === 0) schedule(st, 'chain_arrives', 1);
          else if (st.chain.stage === 1) st.chain.strength = Math.max(0, st.chain.strength - 5);
          result(st, t('Es wird persönlich'), t('Das ist nicht mehr nur Geschäft. Das ist Ernas Geschichte – und jetzt deine.'), '📰');
        },
      },
    ],
  },
  ch4_wish: {
    id: 'ch4_wish',
    icon: '📖',
    kicker: t('Kapitel 4'),
    title: t('Ernas Wunsch'),
    text: () =>
      t('Ein Päckchen von Erna: ihr Rezeptbuch, abgegriffen und voller Fettflecken. Auf der letzten Seite steht in großer Schrift: „Gewinn die Goldene Kochmütze. Und zeig Viktor, dass man keine Kette braucht, um die Beste zu sein.“'),
    options: () => [
      {
        label: t('Für Erna'),
        hint: t('dauerhaft Qualität + durch Ernas Rezepte'),
        apply: (s) => {
          addModifier(s, { id: 'ernaBook', label: t('Ernas Rezeptbuch'), icon: '📖', quality: 0.03 }, PERMANENT);
          result(s, t('Das letzte Kapitel beginnt'), t('Unter 🎯 Dein Weg steht, was noch fehlt.'), '📖');
        },
      },
    ],
  },
  ch_finale: {
    id: 'ch_finale',
    icon: '🌟',
    kicker: t('Finale'),
    title: t('Die erste Adresse der Stadt'),
    text: () =>
      t('Die Zeitung widmet dir die Titelseite. Am Fenstertisch sitzt Erna, vor sich ein Glas Sekt, in der Ecke steht ein Klavier, das du heimlich gekauft hast. „Das Lokal, das ich nie hatte“, sagt sie. „Jetzt hab ich es doch.“'),
    options: () => [
      {
        label: t('Auf Erna!'),
        hint: t('dauerhaft mehr Gäste · Ruf +10'),
        apply: (s) => {
          rep(s, 10);
          addModifier(s, { id: 'ernaDream', label: t('Ernas Traum'), icon: '🌟', traffic: 1.05, satisfaction: 0.02 }, PERMANENT);
          result(s, t('Geschafft'), t('Die Geschichte ist erzählt – dein Lokal läuft weiter. Spiel so lange, wie du willst.'), '🌟');
        },
      },
    ],
  },

  // ---------------------------------------------------- Competitor & health office storyline
  competitor_opens: {
    id: 'competitor_opens',
    icon: '🍔',
    kicker: t('Konkurrenz'),
    title: t('Gegenüber eröffnet eine Burger-Kette'),
    text: () => t('Billige Burger, laute Werbung. Die Sparfüchse laufen erst mal rüber. Wie reagierst du?'),
    once: true,
    when: (s) => s.day >= 5 && s.chain.stage !== 1,
    weight: 3,
    options: () => [
      {
        label: t('Preiskampf: günstiger werden'),
        hint: t('Image → Imbiss · Sparfüchse bleiben'),
        apply: (s) => {
          image(s, -0.25);
          addModifier(s, { id: 'competitor', label: t('Burger-Kette gegenüber'), icon: '🍔', budgetShift: -0.05 }, 10);
          result(s, t('Du nimmst den Preiskampf an'), t('Günstiger Ruf, die Kette ärgert sich.'), '🍔');
          schedule(s, 'health_report', 3, 13);
        },
      },
      {
        label: t('Qualitätsoffensive'),
        hint: t('Image → Feinschmecker · weniger Sparfüchse'),
        apply: (s) => {
          image(s, 0.25);
          addModifier(s, { id: 'competitor', label: t('Burger-Kette gegenüber'), icon: '🍔', traffic: 0.92, budgetShift: -0.12 }, 10);
          result(s, t('Du setzt auf Qualität'), t('Die Sparfüchse gehen rüber, Genießer schätzen dich umso mehr.'), '🍔');
          schedule(s, 'health_report', 3, 13);
        },
      },
      {
        label: t('Ignorieren'),
        hint: t('10 Tage Andrang −12 %'),
        apply: (s) => {
          addModifier(s, { id: 'competitor', label: t('Burger-Kette gegenüber'), icon: '🍔', traffic: 0.88 }, 10);
          result(s, t('Du ignorierst die Kette'), t('Es wird ruhiger bei dir.'), '🍔');
          schedule(s, 'health_report', 3, 13);
        },
      },
    ],
  },
  health_report: {
    id: 'health_report',
    icon: '🦠',
    kicker: t('Gesundheitsamt'),
    title: t('Anonyme Anzeige – Kontrolle übermorgen'),
    text: (s) =>
      s.chain.stage === 1
        ? t('Jemand hat dich beim Gesundheitsamt angeschwärzt – die Anzeige kam von einer Adresse, die „{chain}“ gehört. Übermorgen kommt die Kontrolle. Deine Hygiene-Einschätzung: {v} %.', { chain: CHAIN_NAME, v: Math.round(hygieneScore(s) * 100) })
        : t('Jemand hat dich beim Gesundheitsamt angeschwärzt – vermutlich die Konkurrenz. Übermorgen kommt die Kontrolle. Deine Hygiene-Einschätzung: {v} %.', { v: Math.round(hygieneScore(s) * 100) }),
    options: () => [
      {
        label: t('Grundreinigung durch Profis'),
        hint: t('−450 € · Kontrolle sicher bestanden'),
        cost: 450,
        apply: (s) => {
          s.cash -= 450;
          flag(s, 'deepClean');
          result(s, t('Alles blitzt'), t('Die Reinigungsfirma hat ganze Arbeit geleistet.'), '🧽');
          schedule(s, 'health_inspection', 2, 14);
        },
      },
      {
        label: t('Team schulen'),
        hint: t('−150 € · Stimmung −, Chancen +'),
        cost: 150,
        apply: (s) => {
          s.cash -= 150;
          flag(s, 'training');
          for (const m of s.staff) m.morale = clamp(m.morale - 0.05, 0, 1);
          result(s, t('Hygieneschulung absolviert'), t('Das Team murrt, weiß jetzt aber Bescheid.'), '📋');
          schedule(s, 'health_inspection', 2, 14);
        },
      },
      {
        label: t('Abwarten – wir sind sauber'),
        hint: t('Risiko!'),
        apply: (s) => {
          result(s, t('Du lässt es drauf ankommen'), t('Hoffentlich bleiben die Tische sauber …'), '🤞');
          schedule(s, 'health_inspection', 2, 14);
        },
      },
    ],
  },
  health_inspection: {
    id: 'health_inspection',
    icon: '🔍',
    kicker: t('Kontrolle'),
    title: t('Das Gesundheitsamt steht in der Küche'),
    text: (s) => {
      if (!has(s, 'healthPass') && !has(s, 'healthFail')) {
        const score = hygieneScore(s) + (has(s, 'training') ? 0.15 : 0);
        const pass = has(s, 'deepClean') || chance(s, clamp(score, 0.05, 0.98));
        flag(s, pass ? 'healthPass' : 'healthFail');
      }
      const pass = has(s, 'healthPass');
      return pass
        ? t('Die Kontrolleurin nickt zufrieden: „Vorbildlich.“ Die Anzeige war wohl nur Neid.')
        : t('Schmutzige Tische, fragwürdige Ware – die Kontrolleurin schreibt einen Mängelbericht. Die Lokalzeitung wird berichten.');
    },
    options: (s) =>
      has(s, 'healthPass')
        ? [
            {
              label: t('Pressemitteilung: „Sauber!“'),
              hint: t('Ruf +6'),
              apply: (st) => {
                rep(st, 6);
                result(st, t('Kontrolle bestanden'), t('Die Zeitung lobt deine Küche.'), '✅');
              },
            },
          ]
        : [
            {
              label: t('Bußgeld zahlen'),
              hint: t('−800 € · Ruf −12 · 5 Tage schlechte Presse'),
              apply: (st) => {
                st.cash -= 800;
                rep(st, -12);
                addModifier(st, { id: 'badPress', label: t('Schlechte Presse'), icon: '🗞', traffic: 0.78 }, 5);
                result(st, t('Mängel bei der Kontrolle'), t('Bußgeld und hämische Schlagzeilen. Jetzt heißt es: sauber bleiben.'), '❌');
              },
            },
          ],
  },

  // ---------------------------------------------------- Single events
  cheap_supplier: {
    id: 'cheap_supplier',
    icon: '🚚',
    kicker: t('Angebot'),
    title: t('Großhändler bietet Ware 40 % günstiger'),
    text: () => t('Ein Vertreter verspricht „Top-Qualität zum Kampfpreis“. Die Herkunft ist … unklar. Ein Bio-Hof bietet dir parallel frische Ware an – teurer, aber besser.'),
    once: true,
    when: (s) => s.day >= 3,
    weight: 3,
    options: () => [
      {
        label: t('Billig-Großhändler'),
        hint: t('14 Tage Einsatz −40 %, Qualität −, Risiko'),
        apply: (s) => {
          addModifier(s, { id: 'supplier', label: t('Billig-Großhändler'), icon: '🚚', foodCost: 0.6, quality: -0.15 }, 14);
          flag(s, 'cheapSupplier');
          image(s, -0.15);
          result(s, t('Vertrag mit dem Großhändler'), t('Der Wareneinsatz sinkt deutlich. Hoffentlich merkt keiner was.'), '🚚');
          schedule(s, 'food_scandal', 9, 12);
        },
      },
      {
        label: t('Bio-Hof aus der Region'),
        hint: t('14 Tage Einsatz +20 %, Qualität +, Image +'),
        apply: (s) => {
          addModifier(s, { id: 'supplier', label: t('Bio-Hof'), icon: '🥕', foodCost: 1.2, quality: 0.1 }, 14);
          image(s, 0.15);
          rep(s, 3);
          result(s, t('Frisches vom Bio-Hof'), t('Gäste schmecken den Unterschied.'), '🥕');
        },
      },
      { label: t('Beim bisherigen Lieferanten bleiben'), hint: t('nichts ändert sich'), apply: (s) => result(s, t('Alles bleibt beim Alten'), '', '🚚') },
    ],
  },
  food_scandal: {
    id: 'food_scandal',
    icon: '😷',
    kicker: t('Skandal'),
    title: t('Gammelfleisch beim Großhändler aufgeflogen'),
    text: () => t('Die Behörden ermitteln gegen deinen Billig-Lieferanten. Reporter fragen, wer bei ihm eingekauft hat.'),
    options: () => [
      {
        label: t('Offen zugeben und entschuldigen'),
        hint: t('Ruf −8 · Image −'),
        apply: (s) => {
          rep(s, -8);
          image(s, -0.1);
          s.story.modifiers = s.story.modifiers.filter((m) => m.id !== 'supplier');
          result(s, 'Du stehst dazu', t('Ehrlichkeit wird geschätzt – ein Imageschaden bleibt.'), '😷');
        },
      },
      {
        label: t('Abstreiten'),
        hint: t('50 %: nichts passiert · sonst Ruf −20'),
        apply: (s) => {
          s.story.modifiers = s.story.modifiers.filter((m) => m.id !== 'supplier');
          if (chance(s, 0.5)) result(s, t('Glück gehabt'), t('Dein Name taucht in den Berichten nicht auf.'), '😅');
          else {
            rep(s, -20);
            addModifier(s, { id: 'badPress', label: t('Schlechte Presse'), icon: '🗞', traffic: 0.75 }, 6);
            result(s, t('Aufgeflogen!'), t('Die Zeitung findet deine Lieferscheine. Der Ruf ist ramponiert.'), '😱');
          }
        },
      },
    ],
  },
  rent_increase: {
    id: 'rent_increase',
    icon: '🏠',
    kicker: t('Brief vom Vermieter'),
    title: t('Die Miete soll um 20 % steigen'),
    text: () => t('„Die Lage hat sich enorm aufgewertet“, schreibt der Vermieter. Ab sofort 20 % mehr – oder?'),
    once: true,
    when: (s) => s.day >= 8,
    weight: 2,
    options: () => [
      {
        label: t('Akzeptieren'),
        hint: t('Miete dauerhaft +20 %'),
        apply: (s) => {
          addModifier(s, { id: 'rent', label: t('Mieterhöhung'), icon: '🏠', rent: 1.2 }, PERMANENT);
          result(s, t('Neue Miete akzeptiert'), '', '🏠');
        },
      },
      {
        label: t('Verhandeln'),
        hint: '60 %: +8 % · sonst +25 %',
        apply: (s) => {
          const ok = chance(s, 0.6);
          addModifier(s, { id: 'rent', label: ok ? t('Mieterhöhung (verhandelt)') : t('Mieterhöhung (verärgert)'), icon: '🏠', rent: ok ? 1.08 : 1.25 }, PERMANENT);
          result(s, ok ? t('Gut verhandelt') : t('Verhandlung gescheitert'), ok ? t('Nur 8 % mehr.') : t('Der Vermieter ist verärgert: 25 % mehr.'), '🏠');
        },
      },
      {
        label: t('Anwalt einschalten'),
        hint: t('−300 € · 75 %: keine Erhöhung'),
        cost: 300,
        apply: (s) => {
          s.cash -= 300;
          if (chance(s, 0.75)) result(s, t('Erhöhung abgewehrt'), t('Die Klausel im Vertrag war unwirksam.'), '⚖');
          else {
            addModifier(s, { id: 'rent', label: t('Mieterhöhung'), icon: '🏠', rent: 1.2 }, PERMANENT);
            result(s, t('Vor Gericht verloren'), t('Die Erhöhung bleibt.'), '⚖');
          }
        },
      },
    ],
  },
  // ---------------------------------------------------- S2a: football, wedding, strike
  em_start: {
    id: 'em_start',
    icon: '⚽',
    kicker: t('Sommermärchen?'),
    title: t('Die Fußball-EM beginnt'),
    text: () => t('Ganz Deutschland fiebert mit. Ein großer Fernseher fürs Public Viewing bringt an Spieltagen Fans – die trinken viel und essen wenig, und Feinschmecker meiden den Trubel.'),
    when: (s) => season(s) === 'summer' && s.day >= 3,
    once: true,
    weight: 3,
    options: () => [
      {
        label: t('Großbild-TV kaufen'),
        hint: t('−400 € · Public Viewing an Spieltagen'),
        cost: 400,
        apply: (s) => {
          s.cash -= 400;
          flag(s, 'emTv');
          for (const d of [2, 5, 9]) schedule(s, 'em_match', d, 17);
          schedule(s, 'em_final', 13, 19);
          result(s, t('Der Fernseher hängt'), t('An Spieltagen wird es voll und laut.'), '📺');
        },
      },
      {
        label: t('Kein Fußball bei uns'),
        hint: t('Ruhiger Abend für Genießer'),
        apply: (s) => {
          s.story.image = Math.min(1, s.story.image + 0.05);
          schedule(s, 'em_final', 13, 19);
          result(s, t('Fußballfreie Zone'), t('Wer in Ruhe essen will, kommt zu dir.'), '🍷');
        },
      },
    ],
  },
  em_match: {
    id: 'em_match',
    icon: '📺',
    kicker: t('Spieltag'),
    title: t('Heute spielt Deutschland'),
    text: () => t('Die Fans stehen schon vor der Tür. Wie willst du den Abend fahren?'),
    options: () => [
      {
        label: t('Fan-Menü: Bier & Würstchen'),
        hint: t('Viel Andrang, einfaches Essen'),
        apply: (s) => {
          addModifier(s, { id: 'emMatch', label: t('Public Viewing'), icon: '📺', traffic: 1.4, budgetShift: 0.25, gourmetShift: -0.2, quality: -0.03 }, 1);
          result(s, t('Tor! Tor! Tor!'), t('Die Bude ist voll, die Küche kommt kaum hinterher.'), '⚽');
        },
      },
      {
        label: t('Normale Karte, Ton leise'),
        hint: t('Etwas mehr Gäste, Qualität bleibt'),
        apply: (s) => {
          addModifier(s, { id: 'emMatch', label: t('Fußball im Hintergrund'), icon: '📺', traffic: 1.15 }, 1);
          result(s, t('Ein ruhiger Spieltag'), '', '📺');
        },
      },
    ],
  },
  em_final: {
    id: 'em_final',
    icon: '🏆',
    kicker: t('Finale'),
    title: t('Deutschland steht im Finale!'),
    text: (s) => (has(s, 'emTv') ? t('Dein Lokal ist ausgebucht. Jetzt entscheidet das Spiel über die Stimmung der Stadt.') : t('Die ganze Stadt schaut das Finale – bei dir bleibt es ruhig.')),
    options: (s) => [
      {
        label: t('Daumen drücken'),
        hint: t('Sieg: Party · Niederlage: Frust'),
        apply: (st) => {
          const tv = has(st, 'emTv');
          if (chance(st, 0.5)) {
            addModifier(st, { id: 'emWin', label: t('Europameister!'), icon: '🏆', traffic: tv ? 1.5 : 1.15, satisfaction: 0.04 }, 2);
            rep(st, tv ? 6 : 2);
            result(st, t('Europameister!'), tv ? t('Bis in die Nacht wird bei dir gefeiert.') : t('Die Stadt feiert – ein paar Feiernde landen auch bei dir.'), '🎉');
          } else {
            addModifier(st, { id: 'emLoss', label: t('Finale verloren'), icon: '😢', traffic: 0.85 }, 2);
            result(st, t('Knapp verloren'), t('Die Stimmung ist im Keller, zwei Tage bleiben die Leute zu Hause.'), '😢');
          }
          void s;
        },
      },
    ],
  },
  wedding: {
    id: 'wedding',
    icon: '💍',
    kicker: t('Großbuchung'),
    title: t('Ein Brautpaar will dein ganzes Lokal'),
    text: () => t('Hochzeit mit 60 Gästen, Festpreis-Menü 3.200 €. Dafür ist das Lokal einen Abend für normale Gäste geschlossen – und Küche und Team arbeiten am Limit.'),
    when: (s) => s.day >= 6 && s.rating >= 3.3,
    weight: 2,
    options: () => [
      {
        label: t('Zusagen'),
        hint: t('+3.200 € · Team gestresst · ein Abend exklusiv'),
        apply: (s) => {
          s.cash += 3200;
          s.dayStats.story += 3200;
          addModifier(s, { id: 'wedding', label: t('Hochzeitsfeier (geschlossene Gesellschaft)'), icon: '💍', traffic: 0.1 }, 1);
          for (const m of s.staff) m.morale = clamp(m.morale - 0.08, 0, 1);
          const good = s.staff.filter((m) => m.role === 'cook').reduce((a, m) => a + m.skill, 0) >= 4;
          if (good) {
            rep(s, 6);
            result(s, t('Traumhochzeit'), t('Das Brautpaar ist begeistert und erzählt es überall.'), '💐');
          } else {
            rep(s, -4);
            result(s, t('Holprige Feier'), t('Die Küche war überfordert, die Suppe kalt. Bezahlt wird trotzdem.'), '😬');
          }
        },
      },
      {
        label: t('Absagen'),
        hint: t('Normaler Betrieb · Ruf leicht −'),
        apply: (s) => {
          rep(s, -2);
          result(s, t('Abgesagt'), t('Das Paar feiert woanders – und erzählt das auch.'), '💔');
        },
      },
    ],
  },
  strike: {
    id: 'strike',
    icon: '✊',
    kicker: t('Gewerkschaft'),
    title: t('Dein Team fordert 10 % mehr Lohn'),
    text: () => t('Die Gewerkschaft hat dein Personal organisiert. Ohne Lohnerhöhung droht morgen ein Warnstreik.'),
    when: (s) => s.staff.length >= 4 && s.day >= 10,
    once: true,
    weight: 2,
    options: () => [
      {
        label: t('Nachgeben: +10 % für alle'),
        hint: t('Löhne +10 %, Stimmung +'),
        apply: (s) => {
          for (const m of s.staff) {
            m.wage = Math.round(m.wage * 1.1);
            m.morale = clamp(m.morale + 0.1, 0, 1);
          }
          result(s, t('Einigung'), t('Das Team ist zufrieden – die Lohnkosten steigen.'), '🤝');
        },
      },
      {
        label: t('Verhandeln'),
        hint: t('50 %: +5 % · sonst Streik'),
        apply: (s) => {
          if (chance(s, 0.5)) {
            for (const m of s.staff) m.wage = Math.round(m.wage * 1.05);
            result(s, t('Kompromiss'), t('5 % mehr – beide Seiten können damit leben.'), '🤝');
          } else {
            addModifier(s, { id: 'strike', label: t('Warnstreik (Notbesetzung)'), icon: '✊', traffic: 0.35, satisfaction: -0.1 }, 1);
            for (const m of s.staff) m.morale = clamp(m.morale - 0.05, 0, 1);
            result(s, t('Verhandlung gescheitert'), t('Morgen läuft nur eine Notbesetzung.'), '✊');
          }
        },
      },
      {
        label: t('Aussitzen'),
        hint: t('Streiktag · Stimmung −− · Kündigungen möglich'),
        apply: (s) => {
          addModifier(s, { id: 'strike', label: t('Streik (Notbesetzung)'), icon: '✊', traffic: 0.25, satisfaction: -0.12 }, 2);
          for (const m of s.staff) m.morale = clamp(m.morale - 0.2, 0, 1);
          result(s, t('Streik!'), t('Zwei Tage Notbetrieb, das Team ist sauer. Wer unzufrieden ist, kündigt bald.'), '✊');
        },
      },
    ],
  },
  // ---------------------------------------------------- S2b: investor, inheritance, prices, food truck
  investor: {
    id: 'investor',
    icon: '💼',
    kicker: t('Angebot'),
    title: t('Ein Investor will einsteigen'),
    text: () => t('„15.000 € sofort – dafür bekomme ich 30 Tage lang ein Viertel deines Tagesgewinns. Und ich rede bei der Karte mit: Premium-Zutaten, bitte.“'),
    when: (s) => s.day >= 8 && s.career.level >= 2,
    once: true,
    weight: 2,
    options: () => [
      {
        label: t('Einschlagen'),
        hint: t('+15.000 € · 30 Tage 25 % vom Gewinn · Premium-Zutaten'),
        apply: (s) => {
          s.cash += 15000;
          s.dayStats.loanIn += 15000;
          raiseSuppliers(s, 2);
          addModifier(s, { id: 'investor', label: t('Investor (25 % vom Gewinn)'), icon: '💼', profitShare: 0.25 }, 30);
          result(s, t('Deal!'), t('Das Geld ist da. Ab jetzt schaut dir jemand über die Schulter.'), '💼');
        },
      },
      {
        label: t('Gegenangebot: 10.000 € für 15 %'),
        hint: '60 %: angenommen · sonst nichts',
        apply: (s) => {
          if (chance(s, 0.6)) {
            s.cash += 10000;
            s.dayStats.loanIn += 10000;
            addModifier(s, { id: 'investor', label: t('Investor (15 % vom Gewinn)'), icon: '💼', profitShare: 0.15 }, 30);
            result(s, t('Er schlägt ein'), t('10.000 € für 15 % – ohne Auflagen bei der Karte.'), '🤝');
          } else result(s, t('Zu wenig für ihn'), t('Der Investor sucht sich ein anderes Lokal.'), '💼');
        },
      },
      { label: t('Ablehnen'), hint: t('Unabhängig bleiben'), apply: (s) => result(s, t('Abgelehnt'), t('Dein Laden bleibt dein Laden.'), '🗝') },
    ],
  },
  inheritance: {
    id: 'inheritance',
    icon: '📜',
    kicker: t('Post'),
    title: t('Ein Umschlag von Großtante Erna'),
    text: () => t('Darin: 4.000 € und ein Stapel Karteikarten mit Rezepten. „Ich hab mein Leben lang für ein Lokal gespart, das ich nie hatte. Jetzt soll das Geld in deins.“'),
    // Erna's savings come after her postcard (P4b/P4c).
    when: (s) => s.day >= 5 && s.story.seen.includes('ch1_postcard'),
    once: true,
    weight: 1,
    options: () => [
      {
        label: t('Geld in den Laden stecken'),
        hint: '+4.000 €',
        apply: (s) => {
          s.cash += 4000;
          s.dayStats.story += 4000;
          result(s, t('Danke, Tante Erna'), t('Ein Polster für schlechte Tage.'), '💶');
        },
      },
      {
        label: t('Ernas Rezepte auf die Karte'),
        hint: t('+1.500 € · 14 Tage Qualität +, Ruf +'),
        apply: (s) => {
          s.cash += 1500;
          s.dayStats.story += 1500;
          addModifier(s, { id: 'erna', label: t('Ernas Rezepte'), icon: '📜', quality: 0.06, satisfaction: 0.02 }, 14);
          rep(s, 4);
          result(s, t('Ernas Küche'), t('Die Gäste fragen nach dem Geheimnis.'), '🥧');
        },
      },
    ],
  },
  food_prices: {
    id: 'food_prices',
    icon: '📈',
    kicker: t('Großmarkt'),
    title: t('Die Lebensmittelpreise steigen um 15 %'),
    text: () => t('Missernte, teurer Diesel – der Großhändler gibt die Kosten weiter. Für die nächsten zwei Wochen wird dein Einkauf deutlich teurer.'),
    when: (s) => s.day >= 6,
    weight: 2,
    options: () => [
      {
        label: t('Preise auf der Karte +10 %'),
        hint: t('Marge bleibt · manche Gäste murren'),
        apply: (s) => {
          addModifier(s, { id: 'foodPrices', label: t('Teurer Einkauf'), icon: '📈', foodCost: 1.15 }, 14);
          for (const m of s.menu) m.price = Math.round(m.price * 1.1 * 2) / 2;
          result(s, t('Karte angepasst'), t('Alle Preise +10 %. Preisbewusste Gäste merken es.'), '📈');
        },
      },
      {
        label: t('Marge opfern'),
        hint: t('Preise bleiben · weniger Gewinn'),
        apply: (s) => {
          addModifier(s, { id: 'foodPrices', label: t('Teurer Einkauf'), icon: '📈', foodCost: 1.15 }, 14);
          result(s, t('Preise bleiben'), t('Deine Gäste merken nichts – deine Kasse schon.'), '📉');
        },
      },
      {
        label: t('Günstigere Zutaten'),
        hint: t('Einsatz bleibt · Qualität −'),
        apply: (s) => {
          addModifier(s, { id: 'foodPrices', label: t('Billigere Ware'), icon: '📦', quality: -0.06 }, 14);
          result(s, t('Billiger eingekauft'), 'Es schmeckt man ein bisschen.', '📦');
        },
      },
    ],
  },
  food_truck: {
    id: 'food_truck',
    icon: '🚚',
    kicker: t('Wochenende'),
    title: t('Food-Truck-Festival im Park'),
    text: () => t('Für 500 € kannst du einen Truck mieten und am Festival mitmachen. Was du verdienst, hängt an deinen Köchen und deinem Ruf.'),
    when: (s) => s.day >= 4 && season(s) !== 'winter',
    weight: 2,
    options: () => [
      {
        label: t('Truck mieten'),
        hint: t('−500 € · Umsatz je nach Küche · Team müde'),
        cost: 500,
        apply: (s) => {
          const cooks = s.staff.filter((m) => m.role === 'cook');
          const skill = cooks.reduce((a, m) => a + m.skill, 0) / Math.max(1, cooks.length);
          const earned = Math.round(500 + skill * 220 + s.story.reputation * 6 + nextFloat(s.rng) * 300);
          s.cash += earned - 500;
          s.dayStats.story += earned - 500;
          for (const m of cooks) m.morale = clamp(m.morale - 0.06, 0, 1);
          rep(s, 3);
          result(s, t('Lange Schlangen am Truck'), t('Der Truck bringt {earned} € (abzüglich 500 € Miete). Die Köche sind erledigt.', { earned }), '🚚');
        },
      },
      { label: t('Nicht dabei'), hint: t('Normales Wochenende'), apply: (s) => result(s, t('Kein Truck'), '', '🚚') },
    ],
  },
  // ---------------------------------------------------- P6b: bridging money with a catch
  catering: {
    id: 'catering',
    icon: '🥡',
    kicker: t('Anfrage'),
    title: t('Catering für eine Firmenfeier'),
    text: (s) => t('Eine Firma braucht heute Mittag Essen für 40 Leute und zahlt {n} sofort. Deine Köche kochen dann vor und sind abends langsamer.', { n: euro(cateringPay(s)) }),
    when: (s) => s.day >= 3 && s.cash < 1500 && s.career.level <= 3 && !activeModifiers(s).some((m) => m.id === 'catering'),
    weight: 5,
    options: (s) => [
      {
        label: t('Auftrag annehmen'),
        hint: t('+{n} sofort · heute Essen −8 % Qualität', { n: euro(cateringPay(s)) }),
        apply: (st) => {
          const pay = cateringPay(st);
          st.cash += pay;
          st.dayStats.story += pay;
          addModifier(st, { id: 'catering', label: t('Catering-Tag'), icon: '🥡', quality: -0.08 }, 1);
          for (const m of st.staff) if (m.role === 'cook') m.morale = clamp(m.morale - 0.04, 0, 1);
          result(st, t('40 Portionen ausgeliefert'), t('Die Firma zahlt {n}. Heute Abend ist die Küche müde.', { n: euro(pay) }), '🥡');
        },
      },
      { label: t('Ablehnen'), hint: t('Volle Kraft für deine Gäste'), apply: (st) => result(st, t('Kein Catering'), '', '🥡') },
    ],
  },
  // ---------------------------------------------------- P0c: card payment as a decision
  card_question: {
    id: 'card_question',
    icon: '💳',
    kicker: t('An der Kasse'),
    title: t('Gäste fragen nach Kartenzahlung'),
    text: (s) =>
      t('Gestern wollten {n} Gäste mit Karte zahlen und mussten zum Geldautomaten. Zwei Anbieter haben schon Prospekte dagelassen.', { n: s.reports.at(-1)?.complaints.payment ?? 'einige' }),
    options: () =>
      (['terminal', 'pos', 'cash'] as const).map((mode) => {
        const p = PAYMENT[mode];
        return {
          label: `${p.icon} ${p.name}`,
          hint:
            mode === 'cash'
              ? t('keine Kosten · Kartenzahler etwas verärgert')
              : t('{daily}/Tag + {n} %{n2}', { daily: euro(p.daily), n: num(p.fee * 100), n2: p.setup ? t(' · {setup} Einrichtung · schneller kassieren', { setup: euro(p.setup) }) : '' }),
          ...(p.setup ? { cost: p.setup } : {}),
          apply: (st: SimState) => {
            setPayment(st, mode);
            if (mode === 'cash') {
              image(st, -0.05);
              result(st, t('Nur Barzahlung'), t('Ein Schild an der Tür sagt es allen. Kartenzahler murren, aber sie wissen Bescheid.'), '💶');
            } else result(st, t('{name} ist da', { name: p.name }), mode === 'pos' ? t('Kassieren am Tisch geht jetzt ruck, zuck.') : t('Ab heute geht auch Karte.'), p.icon);
          },
        };
      }),
  },

  tip_question: {
    id: 'tip_question',
    icon: '🫙',
    kicker: t('Teamsitzung'),
    title: t('Wem gehört das Trinkgeld?'),
    text: (s) =>
      t('Gestern kamen {n} € Trinkgeld zusammen. Die Küche fragt, warum nur der Service etwas davon hat. Die Kellner sehen das anders.', { n: Math.round(s.reports.at(-1)?.tips ?? 0) }),
    options: () => [
      {
        label: t('🤵 Kellner behalten es'),
        hint: t('Kellner glücklich · Küche etwas enttäuscht'),
        apply: (st: SimState) => {
          st.tipPolicy = 'staff';
          for (const m of st.staff) if (m.role === 'cook') m.morale = clamp(m.morale - 0.04, 0, 1);
          result(st, t('Trinkgeld bleibt beim Service'), t('Die Kellner strahlen, in der Küche wird gemurrt.'), '🤵');
        },
      },
      {
        label: t('🫙 Topf fürs ganze Team'),
        hint: t('alle zufrieden · Kellner bekommen weniger'),
        apply: (st: SimState) => {
          st.tipPolicy = 'pool';
          for (const m of st.staff) if (m.role !== 'waiter') m.morale = clamp(m.morale + 0.05, 0, 1);
          result(st, t('Ein Topf für alle'), t('Ab heute wird geteilt. Die Küche fühlt sich gesehen.'), '🫙');
        },
      },
      {
        label: t('🏦 Das Haus behält es'),
        hint: t('mehr Geld · Kellner sauer'),
        apply: (st: SimState) => {
          st.tipPolicy = 'house';
          for (const m of st.staff) if (m.role === 'waiter') m.morale = clamp(m.morale - 0.08, 0, 1);
          result(st, t('Das Trinkgeld geht in die Kasse'), t('Die Kellner schauen dich lange an.'), '🏦');
        },
      },
    ],
  },

  // ---------------------------------------------------- B5: supplier events
  supplier_sale: {
    id: 'supplier_sale',
    icon: '🏷',
    kicker: t('Großmarkt'),
    title: t('Sonderangebot beim Großhändler'),
    text: () => t('Der Großmarkt räumt das Lager: Wer heute 300 € Vorkasse leistet, bekommt sechs Tage lang 20 % Rabatt auf den gesamten Einkauf.'),
    when: (s) => s.day >= 3,
    weight: 2,
    options: () => [
      {
        label: t('Vorkasse leisten'),
        hint: t('−300 € · 6 Tage Einkauf −20 %'),
        cost: 300,
        apply: (s) => {
          s.cash -= 300;
          s.dayStats.story -= 300;
          addModifier(s, { id: 'supplierSale', label: t('Großmarkt-Rabatt'), icon: '🏷', foodCost: 0.8 }, 6);
          result(s, t('Rabatt gesichert'), t('Bei viel Betrieb rechnet sich das schnell.'), '🏷');
        },
      },
      { label: t('Kein Bedarf'), hint: t('Nichts passiert'), apply: (s) => result(s, t('Abgelehnt'), '', '🏷') },
    ],
  },
  supplier_shortage: {
    id: 'supplier_shortage',
    icon: '⚠',
    kicker: t('Lieferengpass'),
    title: t('Eine Zutat ist nicht lieferbar'),
    text: (s) => t('Für „{v}“ fehlt die Hauptzutat – drei Tage lang. Ein anderer Lieferant hätte sie, aber deutlich teurer.', { v: shortageDishName(s) }),
    when: (s) => s.day >= 4 && s.menu.some((m) => recipeOf(s, m.recipeId)?.course === 'main'),
    weight: 2,
    options: () => [
      {
        label: t('Teurer woanders kaufen'),
        hint: t('3 Tage Einsatz +25 %'),
        apply: (s) => {
          addModifier(s, { id: 'shortage', label: t('Ersatz-Lieferant'), icon: '🚚', foodCost: 1.25 }, 3);
          result(s, t('Ersatz gefunden'), t('Das Gericht bleibt auf der Karte – die Marge leidet.'), '🚚');
        },
      },
      {
        label: t('Gericht pausieren'),
        hint: t('3 Tage nicht bestellbar'),
        apply: (s) => {
          const dish = shortageDish(s);
          addModifier(s, { id: 'shortage', label: `${shortageDishName(s)} ausverkauft`, icon: '⚠', unavailable: dish ?? '' }, 3);
          result(s, t('Heute leider aus'), t('Ein paar Gäste sind enttäuscht, aber die Kasse stimmt.'), '⚠');
        },
      },
    ],
  },
  supplier_quality: {
    id: 'supplier_quality',
    icon: '🥬',
    kicker: t('Wareneingang'),
    title: t('Die Lieferung sieht nicht gut aus'),
    text: () => t('Welkes Gemüse, matschige Tomaten. Zurückschicken heißt: heute nur eine Notkarte. Behalten heißt: Es schmeckt man.'),
    when: (s) => s.day >= 3,
    weight: 2,
    options: () => [
      {
        label: t('Zurückschicken'),
        hint: t('1 Tag weniger Gäste · Ruf bleibt'),
        apply: (s) => {
          addModifier(s, { id: 'badDelivery', label: t('Notkarte (Lieferung zurück)'), icon: '🥬', traffic: 0.8 }, 1);
          result(s, t('Zurück an den Absender'), t('Heute gibt es nur das, was noch da ist.'), '📦');
        },
      },
      {
        label: t('Trotzdem verwenden'),
        hint: t('2 Tage Qualität −'),
        apply: (s) => {
          addModifier(s, { id: 'badDelivery', label: t('Mäßige Ware'), icon: '🥬', quality: -0.08 }, 2);
          result(s, t('Wird schon gehen'), t('Die Gäste merken es teilweise.'), '🥬');
        },
      },
    ],
  },
  // ---------------------------------------------------- B11: rival restaurant
  rival_opens: {
    id: 'rival_opens',
    icon: '🥄',
    kicker: t('Konkurrenz'),
    title: t('Der „{rIVAL}“ eröffnet gegenüber', { rIVAL: RIVAL }),
    text: () =>
      t('Schräg gegenüber hat der „{rIVAL}“ aufgemacht: frisch renoviert, Eröffnungsrabatt, Luftballons an der Tür. Die ersten deiner Gäste schauen neugierig rüber.', { rIVAL: RIVAL }),
    // One opponent at a time: not while the Tellerwerk chain is in town (P4c).
    when: (s) => s.day >= 12 && s.rating >= 3 && s.chain.stage !== 1 && !activeModifiers(s).some((m) => m.id === 'competitor'),
    once: true,
    weight: 2,
    options: () => [
      {
        label: t('Gelassen bleiben'),
        hint: t('5 Tage −12 % Gäste'),
        apply: (s) => {
          addModifier(s, { id: 'rival', label: t('{rIVAL} lockt Gäste', { rIVAL: RIVAL }), icon: '🥄', traffic: 0.88 }, 5);
          startRival(s);
          result(s, t('Abwarten'), t('Die Neugier auf den Neuen kostet dich ein paar Tage lang Gäste.'), '🥄');
        },
      },
      {
        label: t('Konter: Probiertage'),
        hint: t('−400 € · 5 Tage nur −3 % Gäste'),
        cost: 400,
        apply: (s) => {
          s.cash -= 400;
          s.dayStats.story -= 400;
          addModifier(s, { id: 'rival', label: t('Probiertage gegen die Konkurrenz'), icon: '🍽', traffic: 0.97 }, 5);
          startRival(s);
          result(s, t('Probiertage'), t('Kleine Gratis-Häppchen vor der Tür – die Leute bleiben dir treu.'), '🍽');
        },
      },
      {
        label: t('Auf Qualität setzen'),
        hint: t('5 Tage −8 % Gäste, zufriedenere Gäste'),
        apply: (s) => {
          addModifier(s, { id: 'rival', label: t('Qualität statt Rabatt'), icon: '👨‍🍳', traffic: 0.92, satisfaction: 0.04 }, 5);
          startRival(s);
          rep(s, 2);
          result(s, t('Qualität zählt'), t('Wer bleibt, merkt den Unterschied – und erzählt davon.'), '👨‍🍳');
        },
      },
    ],
  },
  rival_poach: {
    id: 'rival_poach',
    icon: '🕴',
    kicker: t('Konkurrenz'),
    title: t('Der „{rIVAL}“ will dein Personal', { rIVAL: RIVAL }),
    text: (s) => {
      const m = poachTarget(s);
      return m
        ? t('{name} ({n}) hat ein Angebot vom „{rIVAL}“ bekommen – mehr Geld, bessere Schichten. {name} fragt, was du dazu sagst.', { name: m.name, n: ROLE_NAMES[m.role], rIVAL: RIVAL })
        : t('Der „{rIVAL}“ hat versucht, dein Team abzuwerben – aber niemand wollte wechseln.', { rIVAL: RIVAL });
    },
    options: (s) => {
      const m = poachTarget(s);
      if (!m) return [{ label: t('Gut so'), hint: t('Das Team hält zusammen'), apply: (st) => result(st, t('Treues Team'), t('Niemand geht.'), '🤝') }];
      return [
        {
          label: t('Gehalt erhöhen'),
          hint: t('+12 % Lohn für {name} · bleibt motiviert', { name: m.name }),
          apply: (st) => {
            raiseWage(st, m.id);
            result(st, `${m.name} bleibt`, t('Mehr Lohn – und das gute Gefühl, gebraucht zu werden.'), '🤝');
          },
        },
        {
          label: t('Einmaliger Bonus'),
          hint: t('−300 € · Stimmung +'),
          cost: 300,
          apply: (st) => {
            st.cash -= 300;
            st.dayStats.story -= 300;
            const x = st.staff.find((y) => y.id === m.id);
            if (x) x.morale = Math.min(1, x.morale + 0.25);
            result(st, `${m.name} bleibt`, t('Der Bonus überzeugt – fürs Erste.'), '💶');
          },
        },
        {
          label: t('Ziehen lassen'),
          hint: t('{name} geht zum Rivalen', { name: m.name }),
          apply: (st) => {
            fireStaff(st, m.id);
            result(st, `${m.name} wechselt`, t('Eine Lücke im Team – unter 👥 findest du Bewerber.'), '👋');
          },
        },
      ];
    },
  },
  rival_pricewar: {
    id: 'rival_pricewar',
    icon: '🏷',
    kicker: t('Preiskampf'),
    title: t('Der „{rIVAL}“ senkt die Preise', { rIVAL: RIVAL }),
    text: () => t('Neue Tafel vor dem „{rIVAL}“: „Alles 20 % billiger!“ Deine Stammgäste fragen schon, ob du mitziehst.', { rIVAL: RIVAL }),
    options: () => [
      {
        label: t('Mitziehen'),
        hint: t('Ganze Karte dauerhaft 10 % billiger'),
        apply: (s) => {
          for (const m of s.menu) m.price = Math.max(1, Math.round(m.price * 0.9 * 2) / 2);
          result(s, t('Preise gesenkt'), t('Die Gäste bleiben – die Marge schrumpft. Unter 📋 kannst du später wieder anpassen.'), '🏷');
        },
      },
      {
        label: t('Nicht mitmachen'),
        hint: t('4 Tage −12 % Gäste'),
        apply: (s) => {
          addModifier(s, { id: 'pricewar', label: t('Preiskampf nebenan'), icon: '🏷', traffic: 0.88 }, 4);
          result(s, t('Du bleibst bei deinen Preisen'), t('Ein paar Schnäppchenjäger gehen rüber – die meisten kommen wieder.'), '🏷');
        },
      },
      {
        label: t('Tagesgericht bewerben'),
        hint: t('−200 € · 4 Tage nur −4 % Gäste'),
        cost: 200,
        apply: (s) => {
          s.cash -= 200;
          s.dayStats.story -= 200;
          addModifier(s, { id: 'pricewar', label: t('Tagesgericht-Plakate'), icon: '⭐', traffic: 0.96 }, 4);
          result(s, t('Plakate hängen'), t('Dein Tagesgericht hält mit, ohne die ganze Karte zu verramschen. Tipp: unter 📋 ein Tagesgericht wählen.'), '⭐');
        },
      },
    ],
  },
  rival_end: {
    id: 'rival_end',
    icon: '🥄',
    kicker: t('Konkurrenz'),
    title: t('Wie läuft es beim „{rIVAL}“?', { rIVAL: RIVAL }),
    text: (s) =>
      s.rating >= 3.7
        ? t('Der „{rIVAL}“ hat gegen dich keine Chance: Heute hängt ein Schild an der Tür – „Wir schließen“. Seine Gäste suchen ein neues Lieblingslokal.', { rIVAL: RIVAL })
        : t('Der „{rIVAL}“ hat sich festgesetzt und nimmt dir weiter Gäste weg. Mit besserer Bewertung (ab 3,7 ★) hättest du ihn abgehängt.', { rIVAL: RIVAL }),
    options: (s) =>
      s.rating >= 3.7
        ? [
            {
              label: t('Die Gäste willkommen heißen'),
              hint: t('4 Tage +10 % Gäste'),
              apply: (st) => {
                addModifier(st, { id: 'rivalGone', label: t('Gäste vom {rIVAL}', { rIVAL: RIVAL }), icon: '🎉', traffic: 1.1 }, 4);
                st.story.flags = st.story.flags.filter((f) => f !== 'rival');
                rep(st, 4);
                result(st, t('Konkurrenz besiegt'), t('Das Viertel gehört wieder dir.'), '🎉');
              },
            },
          ]
        : [
            {
              label: t('Dranbleiben'),
              hint: t('2 Wochen −5 % Gäste, dann nächste Runde'),
              apply: (st) => {
                addModifier(st, { id: 'rival', label: `${RIVAL} nebenan`, icon: '🥄', traffic: 0.95 }, 14);
                schedule(st, 'rival_end', 14);
                result(st, t('Der Kampf geht weiter'), t('Bessere Bewertungen sind die beste Waffe.'), '🥄');
              },
            },
          ],
  },
  // ---------------------------------------------------- location storylines
  old_christmas: {
    id: 'old_christmas',
    icon: '🎄',
    kicker: t('Altstadt'),
    title: t('Der Weihnachtsmarkt sucht noch Stände'),
    text: () => t('Direkt vor deiner Tür baut die Stadt den Weihnachtsmarkt auf. Ein Glühwein-Stand mit deinem Namen? Kostet Standgebühr, bringt aber Laufkundschaft.'),
    when: (s) => s.setup.location === 'altstadt' && season(s) === 'winter',
    weight: 3,
    options: () => [
      {
        label: t('Stand mieten'),
        hint: t('−600 € · 7 Tage mehr Gäste, Ruf +'),
        cost: 600,
        apply: (s) => {
          s.cash -= 600;
          addModifier(s, { id: 'xmasStand', label: t('Weihnachtsmarkt-Stand'), icon: '🎄', traffic: 1.2, satisfaction: 0.02 }, 7);
          rep(s, 5);
          result(s, t('Glühwein läuft'), t('Der Stand lockt Gäste ins Lokal.'), '🎄');
        },
      },
      { label: t('Lieber nicht'), hint: t('Nichts passiert'), apply: (s) => result(s, t('Kein Stand'), t('Der Markt läuft auch ohne dich.'), '🎄') },
    ],
  },
  old_tourbus: {
    id: 'old_tourbus',
    icon: '🚌',
    kicker: t('Altstadt'),
    title: t('Ein Reisebus-Veranstalter will Gruppenmenüs'),
    text: () => t('Jeden Tag halten Reisebusse am Marktplatz. Der Veranstalter bietet einen Vertrag: Gruppen zum Festpreis – viele Gäste, wenig Marge, und Feinschmecker mögen den Trubel nicht.'),
    when: (s) => s.setup.location === 'altstadt' && s.day >= 3,
    once: true,
    weight: 2,
    options: () => [
      {
        label: t('Vertrag für 10 Tage'),
        hint: t('Viel mehr Gäste, günstigeres Publikum'),
        apply: (s) => {
          addModifier(s, { id: 'tourbus', label: t('Reisebus-Gruppen'), icon: '🚌', traffic: 1.35, budgetShift: 0.25, gourmetShift: -0.15 }, 10);
          result(s, t('Die Busse kommen'), t('Mittags ist die Hütte voll – aber nicht mit Feinschmeckern.'), '🚌');
        },
      },
      { label: t('Ablehnen'), hint: t('Image bleibt gehoben'), apply: (s) => { s.story.image = Math.min(1, s.story.image + 0.1); result(s, t('Abgelehnt'), t('Dein Lokal bleibt ein Geheimtipp für Kenner.'), '🚌'); } },
    ],
  },
  harbor_cruise: {
    id: 'harbor_cruise',
    icon: '🛳',
    kicker: t('Hafen'),
    title: t('Ein Kreuzfahrtschiff legt an'),
    text: () => t('3.000 Passagiere gehen für zwei Tage an Land. Mit einem Flyer-Team am Terminal könntest du einen Teil davon abholen.'),
    when: (s) => s.setup.location === 'hafen' && season(s) !== 'winter',
    weight: 3,
    options: () => [
      {
        label: t('Flyer-Team ans Terminal'),
        hint: t('−250 € · 2 Tage deutlich mehr Gäste'),
        cost: 250,
        apply: (s) => {
          s.cash -= 250;
          addModifier(s, { id: 'cruise', label: t('Kreuzfahrtgäste'), icon: '🛳', traffic: 1.45, gourmetShift: 0.1 }, 2);
          result(s, t('Volles Haus'), t('Die Kreuzfahrer strömen herein.'), '🛳');
        },
      },
      {
        label: t('Einfach abwarten'),
        hint: t('2 Tage etwas mehr Gäste'),
        apply: (s) => {
          addModifier(s, { id: 'cruise', label: t('Kreuzfahrtgäste'), icon: '🛳', traffic: 1.12 }, 2);
          result(s, t('Ein paar verirren sich zu dir'), '', '🛳');
        },
      },
    ],
  },
  harbor_fish: {
    id: 'harbor_fish',
    icon: '🐟',
    kicker: t('Hafen'),
    title: t('Ein Fischer bietet dir seinen Fang an'),
    text: () => t('„Direkt vom Kutter, ohne Großhändler.“ Frischer und günstiger – aber ohne Kühlkette und Papiere.'),
    when: (s) => s.setup.location === 'hafen' && s.day >= 4,
    once: true,
    weight: 2,
    options: () => [
      {
        label: t('Zuschlagen'),
        hint: t('10 Tage besser & billiger · 20 % Risiko'),
        apply: (s) => {
          if (chance(s, 0.8)) {
            addModifier(s, { id: 'fisher', label: t('Fisch vom Kutter'), icon: '🐟', quality: 0.06, foodCost: 0.9 }, 10);
            result(s, t('Fangfrisch'), t('Die Gäste schwärmen vom Fisch.'), '🐟');
          } else {
            rep(s, -8);
            addModifier(s, { id: 'fisher', label: t('Verdorbener Fang'), icon: '🤢', satisfaction: -0.08 }, 3);
            result(s, t('Schlechte Charge'), t('Ein paar Gäste vertragen den Fisch nicht. Das spricht sich herum.'), '🤢');
          }
        },
      },
      { label: t('Beim Großhändler bleiben'), hint: t('Sicher ist sicher'), apply: (s) => result(s, t('Abgelehnt'), t('Lieber mit Lieferschein.'), '🐟') },
    ],
  },
  harbor_fest: {
    id: 'harbor_fest',
    icon: '⚓',
    kicker: t('Hafen'),
    title: t('Hafengeburtstag am Wochenende'),
    text: () => t('Feuerwerk, Schiffsparade, eine halbe Million Besucher. Verlängerte Öffnung bis spät in die Nacht?'),
    when: (s) => s.setup.location === 'hafen' && season(s) === 'summer',
    weight: 2,
    options: () => [
      {
        label: t('Mitfeiern'),
        hint: t('3 Tage voll · Personal am Limit'),
        apply: (s) => {
          addModifier(s, { id: 'harborFest', label: t('Hafengeburtstag'), icon: '⚓', traffic: 1.5 }, 3);
          for (const m of s.staff) m.morale = clamp(m.morale - 0.06, 0, 1);
          result(s, t('Was für ein Fest'), t('Drei Tage Ausnahmezustand – das Team ist erschöpft, die Kasse voll.'), '🎆');
        },
      },
      { label: t('Normal öffnen'), hint: t('Etwas mehr Gäste'), apply: (s) => { addModifier(s, { id: 'harborFest', label: t('Hafengeburtstag'), icon: '⚓', traffic: 1.15 }, 3); result(s, t('Ruhig geblieben'), '', '⚓'); } },
    ],
  },
  critic: {
    id: 'critic',
    icon: '🖋',
    kicker: t('Gerücht'),
    title: t('Ein Restaurantkritiker ist in der Stadt'),
    text: (s) => {
      const c = criticOf(s);
      return t('{name} von {outlet} isst heute angeblich bei dir. {quirk} Das Urteil hängt davon ab, wie zufrieden deine Gäste heute sind.', { name: c.name, outlet: loc(c.outlet), quirk: loc(c.quirk) });
    },
    when: (s) => s.day >= 4,
    weight: 2,
    options: () => [
      {
        label: t('Küchenchef kocht persönlich'),
        hint: t('−180 € · heute Qualität +'),
        cost: 180,
        apply: (s) => {
          s.cash -= 180;
          addModifier(s, { id: 'criticChef', label: t('Chef kocht persönlich'), icon: '👨‍🍳', quality: 0.12 }, 1);
          flag(s, 'criticToday');
          result(s, t('Alle Mann an Deck'), t('Der Chef steht heute selbst am Herd.'), '🖋');
        },
      },
      {
        label: t('Ganz normal weitermachen'),
        hint: t('das Urteil fällt heute Abend'),
        apply: (s) => {
          flag(s, 'criticToday');
          result(s, t('Business as usual'), t('Mal sehen, was sie schreibt …'), '🖋');
        },
      },
    ],
  },
  influencer: {
    id: 'influencer',
    icon: '🤳',
    kicker: t('Anfrage'),
    title: t('Food-Bloggerin will gratis essen – und posten'),
    text: () => t('120.000 Follower. Sie bietet einen Post gegen ein kostenloses Menü. Wenn es ihr nicht schmeckt, schreibt sie das allerdings auch.'),
    when: (s) => s.day >= 3,
    weight: 2,
    options: () => [
      {
        label: t('Einladen'),
        hint: t('−60 € · meist Andrang +25 % für 5 Tage'),
        cost: 60,
        apply: (s) => {
          s.cash -= 60;
          if (chance(s, clamp(0.35 + s.metrics.food * 0.5, 0, 0.95))) {
            addModifier(s, { id: 'influencer', label: t('Viraler Post'), icon: '🤳', traffic: 1.25, budgetShift: 0.05 }, 5);
            rep(s, 4);
            result(s, t('Der Post geht viral'), t('„Geheimtipp der Stadt!“ – es wird voll.'), '🤳');
          } else {
            rep(s, -6);
            result(s, t('Verriss auf Social Media'), t('„Leider enttäuschend.“ Autsch.'), '🤳');
          }
        },
      },
      { label: t('Ablehnen'), hint: 'nichts passiert', apply: (s) => result(s, t('Kein Gratisessen'), '', '🤳') },
    ],
  },
  construction: {
    id: 'construction',
    icon: '🚧',
    kicker: t('Stadtwerke'),
    title: t('Baustelle vor der Tür'),
    text: () => t('Die Straße wird aufgerissen – vier Tage lang. Laufkundschaft findet den Eingang kaum noch.'),
    when: (s) => s.day >= 4,
    weight: 2,
    options: () => [
      {
        label: t('Schild „Wir haben geöffnet!“'),
        hint: t('−80 € · 4 Tage Andrang −12 %'),
        cost: 80,
        apply: (s) => {
          s.cash -= 80;
          addModifier(s, { id: 'construction', label: t('Baustelle (mit Schild)'), icon: '🚧', traffic: 0.88 }, 4);
          result(s, t('Schild aufgestellt'), t('Die Leute finden dich trotzdem.'), '🚧');
        },
      },
      {
        label: t('Aussitzen'),
        hint: t('4 Tage Andrang −30 %'),
        apply: (s) => {
          addModifier(s, { id: 'construction', label: t('Baustelle'), icon: '🚧', traffic: 0.7 }, 4);
          result(s, t('Du sitzt es aus'), '', '🚧');
        },
      },
    ],
  },
  bank: {
    id: 'bank',
    icon: '🏦',
    kicker: t('Krise'),
    title: t('Die Bank wird nervös'),
    text: () => t('Dein Konto ist knapp, die Verluste häufen sich. Die Bank verlangt einen Plan. Was tust du?'),
    when: (s) => s.cash < 800 || s.lossStreak >= 2,
    weight: 6,
    options: (s) => [
      {
        label: t('Teuerste Kraft entlassen'),
        hint: t('Löhne sinken · Stimmung im Team −'),
        apply: (st) => {
          const m = [...st.staff].sort((a, b) => b.wage - a.wage)[0];
          if (m) {
            st.staff = st.staff.filter((x) => x.id !== m.id);
            for (const o of st.staff) o.morale = clamp(o.morale - 0.12, 0, 1);
            result(st, `${m.name} wurde entlassen`, t('Hart, aber die Kosten sinken. Das Team ist geschockt.'), '📉');
          } else result(st, t('Niemand zum Entlassen'), '', '📉');
        },
      },
      {
        label: t('Kredit aufnehmen'),
        hint: t('+2.500 € jetzt · 15 Tage je 190 €'),
        apply: (st) => {
          st.cash += 2500;
          addModifier(st, { id: 'loan', label: t('Kreditrate'), icon: '🏦', dailyCost: 190 }, 15);
          result(st, t('Kredit bewilligt'), t('Luft zum Atmen – die Raten laufen 15 Tage.'), '🏦');
        },
      },
      {
        label: supplyTier(s) > 0 ? t('Auf billige Zutaten umstellen') : t('Durchhalten'),
        hint: supplyTier(s) > 0 ? t('Einsatz −, Qualität −, Image → Imbiss') : t('kostet nichts'),
        apply: (st) => {
          if (supplyTier(st) > 0) {
            setAllSuppliers(st, 0);
            image(st, -0.2);
            result(st, t('Sparkurs in der Küche'), t('Billigere Zutaten. Die Gäste werden es merken.'), '🥫');
          } else result(st, t('Du hältst durch'), '', '💪');
        },
      },
    ],
  },
  city_festival: {
    id: 'city_festival',
    icon: '🎪',
    kicker: t('Stadtfest'),
    title: t('Am Wochenende ist Stadtfest!'),
    text: () => t('Musik, Buden, tausende Besucher. Du kannst einen Stand am Marktplatz mieten – oder auf den Ansturm im Lokal setzen.'),
    when: (s) => s.day >= 5 && (season(s) === 'summer' || season(s) === 'spring') && !isWeekend(s),
    weight: 3,
    options: () => [
      {
        label: t('Stand am Marktplatz mieten'),
        hint: t('−400 € · 2 Tage Extra-Umsatz + Ruf'),
        cost: 400,
        apply: (s) => {
          s.cash -= 400;
          flag(s, 'festivalStand');
          addModifier(s, { id: 'festival', label: t('Stadtfest mit Stand'), icon: '🎪', traffic: 1.35, dailyCost: -350 }, 2);
          rep(s, 4);
          result(s, t('Dein Stand steht'), t('Der Stand bringt jeden Tag zusätzlich Geld und macht dich bekannt.'), '🎪');
        },
      },
      {
        label: t('Nur im Lokal feiern'),
        hint: t('2 Tage Andrang +35 %'),
        apply: (s) => {
          addModifier(s, { id: 'festival', label: t('Stadtfest'), icon: '🎪', traffic: 1.35 }, 2);
          result(s, t('Volles Haus erwartet'), t('Genug Personal eingeplant?'), '🎪');
        },
      },
    ],
  },
  heatwave: {
    id: 'heatwave',
    icon: '🥵',
    kicker: t('Wetter'),
    title: t('Hitzewelle!'),
    text: () => t('35 Grad. Drinnen ist es stickig, draußen sind alle Plätze heiß begehrt. Eis und kalte Getränke gehen weg wie nichts.'),
    when: (s) => season(s) === 'summer',
    weight: 3,
    options: () => [
      {
        label: t('Klimaanlage mieten'),
        hint: t('−220 € · 3 Tage Zufriedenheit +'),
        cost: 220,
        apply: (s) => {
          s.cash -= 220;
          addModifier(s, { id: 'heat', label: t('Hitzewelle (klimatisiert)'), icon: '❄', satisfaction: 0.04 }, 3);
          result(s, t('Angenehm kühl'), t('Gäste bleiben gern drinnen.'), '❄');
        },
      },
      {
        label: t('Durchschwitzen'),
        hint: t('3 Tage Zufriedenheit −, Andrang −10 %'),
        apply: (s) => {
          addModifier(s, { id: 'heat', label: t('Hitzewelle'), icon: '🥵', satisfaction: -0.06, traffic: 0.9 }, 3);
          result(s, t('Es ist heiß'), '', '🥵');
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
  // The rival chain grows with your success (P4a).
  if (state.chain.stage === 1) state.chain.strength = clamp(state.chain.strength + successScore(state) * 1.5, 0, 100);
  st.modifiers = st.modifiers.filter((m) => m.until >= state.day);
  if (st.pending) return;
  if (state.day === 3 && !st.seen.includes('unesco_start')) return trigger(state, 'unesco_start');
  // The campaign's turning points come first (P4b).
  const ch = chapterDue(state);
  if (ch) return trigger(state, ch);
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

/** Today's critic (P5c): one of the named critics from src/content, by day. */
function criticOf(state: SimState): Critic {
  return CRITICS[(state.day * 7 + state.seed) % CRITICS.length]!;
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
      addModifier(state, { id: 'review', label: t('Glänzende Kritik'), icon: '🖋', traffic: 1.15, gourmetShift: 0.08 }, 7);
      news(state, '🖋', loc(criticOf(state).rave));
    } else if (sat >= 0.55) {
      rep(state, 3);
      news(state, '🖋', loc(criticOf(state).fair));
    } else {
      rep(state, -10);
      addModifier(state, { id: 'review', label: t('Verriss'), icon: '🖋', traffic: 0.85 }, 5);
      news(state, '🖋', loc(criticOf(state).pan));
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
  return (id && recipeOf(s, id)?.name) || t('ein Hauptgericht');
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

/** New restaurants draw the curious: more guests for the first three days (P6a). */
export function openingBuzz(state: SimState): void {
  addModifier(state, { id: 'opening', label: t('Neueröffnung'), icon: '🎉', traffic: 1.3 }, 3);
}

/** What a catering job pays: more with level and a bigger kitchen team. */
export function cateringPay(state: SimState): number {
  const cooks = state.staff.filter((m) => m.role === 'cook').length;
  return 250 + state.career.level * 150 + cooks * 60;
}
