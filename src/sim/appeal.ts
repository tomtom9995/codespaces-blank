import { t } from '../i18n';
import { footprint, isTable } from './catalog';
import { DOOR_X, MAIN_D, MAIN_W, type PlacedObject, type SimState } from './state';
import { RESTROOM_DOORS, zoneAt } from './zones';

/**
 * Layout with meaning (PL-3): where a table stands matters. Seats by the glass and
 * cosy corners near decor are popular; seats by the kitchen, at the door or
 * on the waiters' busiest path are not. Guests take the best free table
 * first and are a little happier there. The build preview shows it.
 */

/** Glazing centres along the walls of the main room (shared with the 3D lot). */
export const GLAZING = {
  back: [2.5, 6, 9.5],
  left: [3, 8, 13],
  front: [2.5, 9.5],
  right: [3, 12.5],
} as const;

const DECOR = new Set(['plant', 'lamp', 'shelf', 'aquarium', 'fountain']);

export type AppealReason = 'daylight' | 'cosy' | 'corner' | 'kitchen' | 'door' | 'restroom' | 'path';

export interface Appeal {
  /** −1 (avoided) … +1 (favourite). */
  value: number;
  reasons: AppealReason[];
}

/** Appeal of a table with this footprint (top-left x, z and size w × d). */
export function spotAppeal(state: SimState, x: number, z: number, w: number, d: number, ignoreId = 0): Appeal {
  const reasons: AppealReason[] = [];
  let v = 0;
  const cx = x + w / 2;
  const cz = z + d / 2;
  const zone = zoneAt(x, z);
  if (zone === 'main') {
    const small = state.premises === 'small';
    const near = (list: readonly number[], c: number) => list.some((p) => Math.abs(p - c) <= 1.3);
    const bright =
      (x === 0 && near(GLAZING.left, cz)) ||
      (z + d === MAIN_D && near(GLAZING.front, cx)) ||
      (!small && z === 0 && near(GLAZING.back, cx)) ||
      (!small && x + w === MAIN_W && near(GLAZING.right, cz));
    if (bright) {
      v += 0.35;
      reasons.push('daylight');
    }
    const walls = (x === 0 ? 1 : 0) + (x + w === MAIN_W ? 1 : 0) + (z === 0 || (small && z === 4) ? 1 : 0) + (z + d === MAIN_D ? 1 : 0);
    if (walls >= 2) {
      v += 0.1;
      reasons.push('corner');
    }
  }
  const dist = (o: PlacedObject) => {
    const f = footprint(o.type, o.rot);
    const dx = Math.max(0, o.x - (x + w - 1), x - (o.x + f.w - 1));
    const dz = Math.max(0, o.z - (z + d - 1), z - (o.z + f.d - 1));
    return dx + dz;
  };
  const others = state.objects.filter((o) => o.id !== ignoreId && !o.locked);
  if (others.some((o) => DECOR.has(o.type) && dist(o) <= 2)) {
    v += 0.2;
    reasons.push('cosy');
  }
  if (others.some((o) => (o.type === 'stove' || o.type === 'counter') && dist(o) <= 2)) {
    v -= 0.35;
    reasons.push('kitchen');
  }
  // The front door of the dining room (the entrance cell itself lies outside on the street).
  if (zone === 'main' && Math.abs(cx - (DOOR_X + 0.5)) + Math.abs(cz - MAIN_D) <= 4) {
    v -= 0.3;
    reasons.push('door');
  }
  // The restroom doors on the left wall: nobody likes to eat next to them.
  if (zone === 'main' && x <= 2 && RESTROOM_DOORS.some((rz) => Math.abs(cz - rz) <= 1.5)) {
    v -= 0.3;
    reasons.push('restroom');
  }
  // The waiters' busiest cells right next to the table.
  const walk = state.heat?.walk;
  if (walk && walk.length > 0) {
    const max = Math.max(1, ...walk);
    let around = 0;
    for (let ax = x - 1; ax <= x + w; ax++)
      for (let az = z - 1; az <= z + d; az++) {
        if (ax >= x && ax < x + w && az >= z && az < z + d) continue;
        around = Math.max(around, walk[az * state.grid.width + ax] ?? 0);
      }
    if (around / max > 0.6) {
      v -= 0.2;
      reasons.push('path');
    }
  }
  return { value: Math.max(-1, Math.min(1, Math.round(v * 100) / 100)), reasons };
}

export function tableAppeal(state: SimState, table: PlacedObject | undefined): Appeal {
  if (!table || !isTable(table.type)) return { value: 0, reasons: [] };
  const { w, d } = footprint(table.type, table.rot);
  return spotAppeal(state, table.x, table.z, w, d, table.id);
}

/** Satisfaction bonus at a table: ±5 % at the extremes. */
export function appealSatisfaction(state: SimState, table: PlacedObject | undefined): number {
  return tableAppeal(state, table).value * 0.05;
}

const REASON_TEXT: Record<AppealReason, string> = {
  daylight: t('Fenster'),
  cosy: t('gemütlich'),
  corner: t('Ecke'),
  kitchen: t('laut von der Küche'),
  door: t('zugig an der Tür'),
  restroom: t('am WC'),
  path: t('viel Durchgang'),
};

/** "★★☆ · Fenster, gemütlich" for the build hint and the table card. */
export function appealText(a: Appeal): string {
  const n = a.value >= 0.3 ? 3 : a.value > -0.2 ? 2 : 1;
  const stars = '★'.repeat(n) + '☆'.repeat(3 - n);
  return a.reasons.length > 0 ? t('Platz {stars} · {why}', { stars, why: a.reasons.map((r) => REASON_TEXT[r]).join(', ') }) : t('Platz {stars}', { stars });
}
