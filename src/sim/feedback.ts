import { inTraining } from './training';
import { CATALOG } from './catalog';
import { SEGMENTS } from './content';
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
  return state.staff.some((s) => s.role === 'host' && s.morale > 0.15 && !inTraining(s));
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
  service: ['Wir haben ewig gewartet!', 'Der Service war viel zu langsam.', 'Niemand hat sich um uns gekümmert.'],
  food: ['Das Essen war enttäuschend.', 'Geschmacklich eher mau.', 'Für ein Restaurant zu wenig Qualität.'],
  price: ['Viel zu teuer für das Gebotene!', 'Die Preise sind gesalzen.', 'Das war uns zu teuer.'],
  ambience: ['Ziemlich kahl hier drin.', 'Ungemütlich – etwas Deko fehlt.', 'Das Ambiente passt nicht.'],
  variety: ['Kaum Auswahl auf der Karte.', 'Wir hätten gern ein Dessert gehabt.', 'Die Karte ist sehr dünn.'],
};
const PRAISE = ['Fantastisch, wir kommen wieder!', 'Bestes Essen seit Langem!', 'Toller Service, sehr gemütlich.', 'Preis-Leistung top!'];
export const COMPLAINT_LABELS: Record<keyof SatisfactionScores | 'angry' | 'seats' | 'kitchen' | 'payment' | 'delivery', string> = {
  service: 'Service zu langsam',
  kitchen: 'Küche zu langsam',
  payment: 'Keine Kartenzahlung',
  food: 'Essensqualität',
  price: 'Preise',
  ambience: 'Ambiente',
  variety: 'Auswahl',
  angry: 'Verärgert gegangen',
  seats: 'Kein Platz frei',
  delivery: 'Lieferung zu spät',
};

function pick<T>(list: readonly T[], seed: number): T {
  return list[seed % list.length] as T;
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
      text = 'Kein freier Tisch – wir gehen woanders hin.';
    } else if (p === 'waitingFood') {
      category = 'kitchen';
      text = 'Das Essen kommt und kommt nicht!';
    } else if (p === 'paying') {
      category = 'service';
      text = 'Niemand bringt die Rechnung – dann eben nicht!';
    } else {
      category = 'service';
      text = 'Keiner nimmt unsere Bestellung auf. Tschüss!';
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
      text = 'Ganz ordentlich.';
      good = true;
      category = 'praise';
    } else {
      text = pick(COMPLAINTS[worst], group.id);
    }
  } else {
    return;
  }
  if (good) state.dayStats.praise += 1;
  else state.dayStats.complaints[category] = (state.dayStats.complaints[category] ?? 0) + 1;
  state.feedback.unshift({ day: state.day, text, good, segment: group.segment });
  if (state.feedback.length > 12) state.feedback.length = 12;
  state.events.push({ type: 'feedback', text, good });
}
