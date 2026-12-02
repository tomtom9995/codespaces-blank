import { CATALOG } from './catalog';
import { LOCATIONS } from './content';
import { ambienceScore } from './feedback';
import { itemsForCourse, menuVariety } from './menu';
import type { SimState } from './state';
import { blockedObjects, computeSeating } from './world';
import { tableNumberOf } from './tables';

export type NeedId =
  | 'seats'
  | 'service'
  | 'kitchen'
  | 'food'
  | 'prices'
  | 'variety'
  | 'ambience'
  | 'staff'
  | 'clean'
  | 'access';

export interface Need {
  id: NeedId;
  icon: string;
  label: string;
  /** 0..1, 1 = perfectly fine. */
  value: number;
  /** Concrete advice when the value is low. */
  advice: string;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/**
 * The "what's missing?" check: one bar per area, like needs in a life sim.
 * Combines rolling guest metrics with the current setup.
 */
export function computeNeeds(state: SimState): Need[] {
  const m = state.metrics;
  const seating = computeSeating(state);
  const seats = seating.reduce((sum, t) => sum + Math.min(t.capacity, t.chairIds.length), 0);
  const waiters = state.staff.filter((s) => s.role === 'waiter');
  const cooks = state.staff.filter((s) => s.role === 'cook');
  const hosts = state.staff.filter((s) => s.role === 'host');
  const stoves = state.objects.filter((o) => o.type === 'stove').length;
  const counters = state.objects.filter((o) => o.type === 'counter').length;
  const avgMorale = state.staff.length > 0 ? state.staff.reduce((a, s) => a + s.morale, 0) / state.staff.length : 1;
  const unhappy = state.staff.filter((s) => s.morale < 0.35);

  const needs: Need[] = [];

  // Walkways: furniture nobody can reach (blocked by other furniture).
  const blocked = blockedObjects(state);
  if (blocked.length > 0) {
    const tables = blocked.filter((o) => o.type === 'table2' || o.type === 'table4').map((o) => tableNumberOf(state, o.id));
    const kitchen = blocked.some((o) => o.type === 'stove' || o.type === 'counter');
    const what = [
      tables.length ? `Tisch ${tables.join(', ')}` : '',
      kitchen ? 'Küche/Theke' : '',
      blocked.length > tables.length && !kitchen ? 'Stühle' : '',
    ]
      .filter(Boolean)
      .join(' und ');
    needs.push({
      id: 'access',
      icon: '🚧',
      label: 'Wege',
      value: 0,
      advice: `${what}: Niemand kommt hin – Möbel versperren den Weg von der Tür. Möbel verschieben oder verkaufen, bis ein Gang frei ist.`,
    });
  }

  // Seats: groups turned away or waiting long for a table.
  {
    let value = clamp(Math.min(m.admitted, m.tableWait) * (seats > 0 ? 1 : 0));
    let advice = 'Mehr Tische mit Stühlen aufstellen – Gäste finden keinen Platz.';
    if (seats === 0) advice = 'Es gibt keine Sitzplätze: Tisch aufstellen und Stühle direkt daneben.';
    else if (seating.some((t) => t.chairIds.length === 0)) {
      advice = 'Ein Tisch hat keine Stühle – Stühle direkt daneben stellen.';
      value = Math.min(value, 0.6);
    }
    // Blocked walkways make every seat useless – more tables would only make it worse.
    if (blocked.length > 0) advice = 'Erst die Wege freiräumen (siehe 🚧 Wege) – mehr Tische helfen gerade nicht.';
    needs.push({ id: 'seats', icon: '🪑', label: 'Plätze', value, advice });
  }

  // Service: waiting for order / bill.
  {
    let value = clamp((m.orderWait + m.payWait) / 2);
    let advice = 'Mehr Kellner einstellen – Bestellungen und Rechnungen dauern zu lange.';
    if (waiters.length === 0) {
      value = 0;
      advice = 'Ohne Kellner bestellt niemand: Kellner einstellen (👥).';
    } else if (hosts.length === 0 && m.tableWait < 0.7) {
      advice = 'Einen Empfang einstellen: Wartende Gäste bleiben länger geduldig.';
    }
    needs.push({ id: 'service', icon: '🤵', label: 'Service', value, advice });
  }

  // Kitchen: waiting for food.
  {
    let value = clamp(m.foodWait);
    let advice = 'Die Küche kommt nicht hinterher: weiteren Koch einstellen.';
    if (stoves === 0) {
      value = 0;
      advice = 'Kein Herd: Ohne Herd kann nicht gekocht werden.';
    } else if (cooks.length === 0) {
      value = 0;
      advice = 'Kein Koch: Koch einstellen (👥).';
    } else if (cooks.length > stoves) {
      advice = 'Mehr Köche als Herde – noch einen Herd aufstellen.';
      value = Math.min(value, 0.65);
    } else if (counters === 0) {
      advice = 'Eine Theke neben dem Herd beschleunigt die Essensausgabe.';
    }
    needs.push({ id: 'kitchen', icon: '🔥', label: 'Küche', value, advice });
  }

  // Food quality.
  {
    const value = clamp(m.food);
    let advice = 'Bessere Zutaten wählen oder geübtere Köche einstellen.';
    if (state.ingredientLevel === 0) advice = 'Einfache Zutaten schmeckt man: auf Standard oder Premium wechseln (📋).';
    else if (cooks.length > 0 && cooks.every((c) => c.skill <= 2)) advice = 'Deine Köche sind unerfahren – einen besseren Koch einstellen.';
    needs.push({ id: 'food', icon: '😋', label: 'Essen', value, advice });
  }

  // Prices.
  needs.push({
    id: 'prices',
    icon: '💶',
    label: 'Preise',
    value: clamp(m.price),
    advice:
      LOCATIONS[state.setup.location].mix.budget > 0.5
        ? 'Hier sitzen Sparfüchse – Preise auf der Karte senken.'
        : 'Gäste finden es zu teuer – Preise senken (📋).',
  });

  // Variety.
  {
    const missing: string[] = [];
    if (itemsForCourse(state, 'starter').length === 0) missing.push('Vorspeisen');
    if (itemsForCourse(state, 'dessert').length === 0) missing.push('Desserts');
    if (itemsForCourse(state, 'drink').length === 0) missing.push('Getränke');
    const value = clamp(Math.min(m.variety, menuVariety(state) + 0.2));
    const advice =
      missing.length > 0
        ? `Auf der Karte fehlen ${missing.join(' und ')}.`
        : 'Mehr Gerichte auf die Karte – neue Rezepte lernen (📋).';
    needs.push({ id: 'variety', icon: '📋', label: 'Auswahl', value, advice });
  }

  // Ambience.
  {
    const amb = ambienceScore(state);
    const gourmet = LOCATIONS[state.setup.location].mix.gourmet;
    const value = clamp(Math.min(m.ambience, 0.35 + amb * 0.9 - gourmet * 0.2));
    const decor = state.objects.filter((o) => (CATALOG[o.type].ambience ?? 0) > 0).length;
    needs.push({
      id: 'ambience',
      icon: '✨',
      label: 'Ambiente',
      value,
      advice:
        decor === 0
          ? 'Kahle Wände: Pflanzen, Lampen oder ein Aquarium aufstellen (🔨).'
          : 'Mehr Deko aufstellen – Feinschmecker legen Wert aufs Ambiente.',
    });
  }

  // Staff mood.
  needs.push({
    id: 'staff',
    icon: '😊',
    label: 'Personal',
    value: clamp(avgMorale * 1.15),
    advice:
      unhappy.length > 0
        ? `${unhappy[0]?.name} ist unzufrieden – Gehalt erhöhen oder Team verstärken, sonst droht die Kündigung.`
        : 'Die Stimmung im Team sinkt – faire Gehälter zahlen und Überlastung vermeiden.',
  });

  // Cleanliness.
  {
    const tables = seating.length || 1;
    const value = clamp(1 - state.dirtyTables.length / tables);
    needs.push({
      id: 'clean',
      icon: '🧽',
      label: 'Sauberkeit',
      value,
      advice: 'Schmutzige Tische bleiben stehen – mehr Kellner zum Abräumen.',
    });
  }
  return needs;
}

/** The most urgent need below the threshold, if any. */
export function topNeed(state: SimState, threshold = 0.6): Need | null {
  let worst: Need | null = null;
  for (const n of computeNeeds(state)) if (n.value < threshold && (!worst || n.value < worst.value)) worst = n;
  return worst;
}
