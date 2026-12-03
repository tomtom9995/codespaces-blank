import { t } from '../i18n';
import { onDuty } from './shifts';
import { CATALOG } from './catalog';
import { SEGMENTS } from './content';
import { recipeOf } from './menu';
import type { Group, Metrics, SatisfactionScores, SimState } from './state';

/** Ambience 0..1 from decoration, minus dirty tables. */
export function ambienceScore(state: SimState): number {
  let sum = 0;
  for (const o of state.objects) if (!o.locked) sum += CATALOG[o.type].ambience ?? 0;
  const dirty = state.dirtyTables.length * 0.06;
  return Math.max(0, Math.min(1, sum / 40 - dirty));
}

/** Whether a host is working (and in a usable mood). */
export function hasHost(state: SimState): boolean {
  return state.staff.some((s) => s.role === 'host' && s.morale > 0.15 && onDuty(state, s));
}

const EMA = 0.15;

/** Folds a finished group's experience into the rolling metrics. */
export function recordMetrics(state: SimState, group: Group, waits: Partial<Metrics>): void {
  const m = state.metrics;
  for (const [k, v] of Object.entries(waits) as [keyof Metrics, number][]) {
    m[k] = m[k] * (1 - EMA) + v * EMA;
  }
  void group;
}

export function recordAdmission(state: SimState, admitted: boolean): void {
  state.metrics.admitted = state.metrics.admitted * (1 - EMA) + (admitted ? 1 : 0) * EMA;
}

/** Complaint texts per weakest component. */
const COMPLAINTS: Record<keyof SatisfactionScores, string[]> = {
  service: [t('Wir haben ewig gewartet!'), t('Der Service war viel zu langsam.'), t('Niemand hat sich um uns gekümmert.')],
  food: [t('Das Essen war enttäuschend.'), t('Geschmacklich eher mau.'), t('Für ein Restaurant zu wenig Qualität.')],
  price: [t('Viel zu teuer für das Gebotene!'), t('Die Preise sind gesalzen.'), t('Das war uns zu teuer.')],
  ambience: [t('Ziemlich kahl hier drin.'), t('Ungemütlich – etwas Deko fehlt.'), t('Das Ambiente passt nicht.')],
  variety: [t('Kaum Auswahl auf der Karte.'), t('Wir hätten gern ein Dessert gehabt.'), t('Die Karte ist sehr dünn.')],
};
const PRAISE = [t('Fantastisch, wir kommen wieder!'), t('Bestes Essen seit Langem!'), t('Toller Service, sehr gemütlich.'), t('Preis-Leistung top!')];
export const COMPLAINT_LABELS: Record<keyof SatisfactionScores | 'angry' | 'seats' | 'kitchen' | 'payment' | 'delivery', string> = {
  service: t('Service zu langsam'),
  kitchen: t('Küche zu langsam'),
  payment: t('Keine Kartenzahlung'),
  food: t('Essensqualität'),
  price: t('Preise'),
  ambience: t('Ambiente'),
  variety: t('Auswahl'),
  angry: t('Verärgert gegangen'),
  seats: t('Kein Platz frei'),
  delivery: t('Lieferung zu spät'),
};

function pick<T>(list: readonly T[], seed: number): T {
  return list[seed % list.length] as T;
}

/** Name of the best (≥ 85 %) or worst (< 45 %) plate the group had, if any. */
function standoutDish(state: SimState, group: Group, best: boolean): string | null {
  const qs = group.dishQ;
  if (!qs || qs.length === 0) return null;
  let k = 0;
  qs.forEach((q, i) => {
    if (best ? q > (qs[k] ?? 0) : q < (qs[k] ?? 1)) k = i;
  });
  const q = qs[k] ?? 0.6;
  if (best ? q < 0.85 : q >= 0.45) return null;
  const id = group.dishes[k];
  return id ? (recipeOf(state, id)?.name ?? null) : null;
}

/** Records a guest voice for the group (complaint about the weakest part or praise). */
export function recordFeedback(state: SimState, group: Group): void {
  const seg = SEGMENTS[group.segment];
  let text: string;
  let good = false;
  let category: string;
  if (group.angry) {
    const p = group.lostIn;
    if (p === 'waiting' || p === 'arriving') {
      category = 'seats';
      text = t('Kein freier Tisch – wir gehen woanders hin.');
    } else if (p === 'waitingFood') {
      category = 'kitchen';
      text = t('Das Essen kommt und kommt nicht!');
    } else if (p === 'paying') {
      category = 'service';
      text = t('Niemand bringt die Rechnung – dann eben nicht!');
    } else {
      category = 'service';
      text = t('Keiner nimmt unsere Bestellung auf. Tschüss!');
    }
  } else if (group.scores && group.satisfaction >= 0.82) {
    good = true;
    category = 'praise';
    text = pick(PRAISE, group.id);
  } else if (group.scores) {
    // Weakest component weighted by what this guest type cares about.
    let worst: keyof SatisfactionScores = 'service';
    let worstLoss = -1;
    for (const k of Object.keys(group.scores) as (keyof SatisfactionScores)[]) {
      const loss = (1 - group.scores[k]) * seg.weights[k];
      if (loss > worstLoss) {
        worstLoss = loss;
        worst = k;
      }
    }
    category = worst;
    if (worstLoss < 0.04) {
      text = t('Ganz ordentlich.');
      good = true;
      category = 'praise';
    } else {
      text = pick(COMPLAINTS[worst], group.id);
    }
  } else {
    return;
  }
  // Standout plates get named (P3c): the best one in praise, the worst one in food complaints.
  const dish = standoutDish(state, group, good);
  if (dish && good && group.id % 2 === 0) text = t('„{dish}“ war ein Gedicht!', { dish });
  if (dish && !good && category === 'food') text = t('„{dish}“ war leider nichts.', { dish });
  if (good) state.dayStats.praise += 1;
  else state.dayStats.complaints[category] = (state.dayStats.complaints[category] ?? 0) + 1;
  state.feedback.unshift({ day: state.day, text, good, segment: group.segment });
  if (state.feedback.length > 12) state.feedback.length = 12;
  state.events.push({ type: 'feedback', text, good });
}
