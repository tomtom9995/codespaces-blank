import { t } from '../i18n';
/**
 * Terrace and beer garden in four stages instead of loose outdoor furniture and
 * a weekly permit to remember. Each stage furnishes itself and decides on which
 * days you can seat guests outside, how much they like it and what it costs to
 * run (street-use fee for the terrace, energy for heaters and lights).
 */
import { CATALOG, type ObjectType, type Rotation } from './catalog';
import type { SimState } from './state';
import { DOOR_X, MAIN_D, MAIN_W } from './state';
import { footprintCells, setParts, type SetId } from './world';
import { cellBuildable, gardenCols, reservedCells, terraceRows } from './zones';
export { gardenCols, stageWeatherOk, terraceRows } from './zones';

export type OutdoorZone = 'terrace' | 'garden';

export interface OutdoorStage {
  stage: number;
  name: string;
  icon: string;
  /** What the stage adds (German, for the card). */
  text: string;
  /** Satisfaction bonus for guests seated outside. */
  satisfaction: number;
  /** Energy per open day (heaters, lights). */
  energy: number;
}

export const OUTDOOR_STAGES: readonly OutdoorStage[] = [
  { stage: 1, name: t('Einfach'), icon: '🪑', text: t('Tische und Stühle. Offen bei schönem Wetter: ab 10 °C, kein Regen, nicht im Winter.'), satisfaction: 0, energy: 0 },
  { stage: 2, name: t('Gemütlich'), icon: '♨️', text: t('Mehr Plätze, Sonnenschirme und Heizpilze: auch an kühlen, trockenen Tagen ab 3 °C offen.'), satisfaction: 0.03, energy: 12 },
  { stage: 3, name: t('Wetterfest'), icon: '⛱️', text: t('Markise und Windschutz: auch bei Regen offen (nicht im Winter).'), satisfaction: 0.04, energy: 18 },
  { stage: 4, name: t('Premium'), icon: '✨', text: t('Lounge-Möbel, Lichterketten und beheizte Überdachung: das ganze Jahr offen, außer bei Schnee.'), satisfaction: 0.08, energy: 30 },
];
export const MAX_OUTDOOR_STAGE = OUTDOOR_STAGES.length;

/** Price of each stage (index = stage − 1). */
export const OUTDOOR_COSTS: Record<OutdoorZone, readonly number[]> = {
  terrace: [900, 800, 1400, 2400],
  garden: [2800, 1800, 2400, 3600],
};
/** Career level each stage needs. */
export const OUTDOOR_LEVELS: Record<OutdoorZone, readonly number[]> = {
  terrace: [2, 2, 3, 3],
  garden: [3, 3, 3, 4],
};
/** Street-use fee per open terrace day (the city bills it, nothing to book). */
export const TERRACE_FEE = 14;

export function stageInfo(stage: number): OutdoorStage | null {
  return OUTDOOR_STAGES[stage - 1] ?? null;
}

/** Running costs for an open day: terrace fee and energy. */
export function outdoorDayCost(state: SimState, zone: OutdoorZone): number {
  const stage = state.expansions[zone].level;
  const info = stageInfo(stage);
  if (!info) return 0;
  return (zone === 'terrace' ? TERRACE_FEE : 0) + info.energy;
}

export function outdoorSatisfaction(state: SimState, zone: OutdoorZone): number {
  return stageInfo(state.expansions[zone].level)?.satisfaction ?? 0;
}

// ------------------------------------------------------------------ furnishing
interface Piece {
  set?: SetId;
  type?: ObjectType;
  x: number;
  z: number;
  rot: Rotation;
}

/** Fixed layouts: tables along a walkway, decor in the corners, more with each stage. */
function layout(zone: OutdoorZone, stage: number): Piece[] {
  const out: Piece[] = [];
  if (zone === 'terrace') {
    const z0 = MAIN_D;
    // Row along the wall, walkway in the middle, a second table row at the street (3 rows).
    for (const x of [1, 4, DOOR_X + 2]) out.push({ set: 'set2', x, z: z0, rot: 0 });
    if (terraceRows(stage) >= 3) for (const x of [1, 4, DOOR_X + 2]) out.push({ set: 'set2', x, z: z0 + 2, rot: 0 });
    const decor: ObjectType[] = stage >= 4 ? ['plant', 'lamp'] : stage >= 2 ? ['heater', 'parasol'] : ['plant'];
    decor.forEach((type, i) => out.push({ type, x: MAIN_W - 2 + i, z: z0, rot: 0 }));
    if (stage >= 2 && terraceRows(stage) >= 3) out.push({ type: 'heater', x: MAIN_W - 1, z: z0 + 2, rot: 0 });
    if (stage >= 4) out.push({ type: 'heater', x: MAIN_W - 2, z: z0 + 2, rot: 0 });
    return out;
  }
  // Garden: walkway along the house wall (garden door), 4-person tables in a column, decor at the side.
  const x0 = MAIN_W;
  for (const z of [2, 7, 12]) out.push({ set: 'set4', x: x0 + 1, z, rot: 0 });
  if (gardenCols(stage) >= 8) for (const z of [2, 7, 12]) out.push({ set: 'set4', x: x0 + 5, z, rot: 0 });
  const decor: ObjectType[] = stage >= 4 ? ['lamp', 'plant', 'heater', 'plant'] : stage >= 2 ? ['parasol', 'heater', 'parasol'] : ['plant'];
  decor.forEach((type, i) => out.push({ type, x: x0 + 3, z: 1 + i * 4, rot: 0 }));
  return out;
}

function inZone(zone: OutdoorZone, x: number, z: number): boolean {
  return zone === 'terrace' ? x < MAIN_W && z >= MAIN_D : x >= MAIN_W && z < MAIN_D;
}

/** Places one piece if all its cells are free and owned (no cost, marked as auto). */
function put(state: SimState, type: ObjectType, x: number, z: number, rot: Rotation): boolean {
  const cells = footprintCells(state, type, x, z, rot);
  if (!cells) return false;
  const w = state.grid.width;
  const reserved = new Set(reservedCells(state));
  if (cells.some((c) => reserved.has(c) || state.occupancy[c] !== 0 || !cellBuildable(state, c % w, Math.floor(c / w)))) return false;
  const id = state.nextId++;
  state.objects.push({ id, type, x, z, rot, auto: true });
  for (const c of cells) state.occupancy[c] = id;
  return true;
}

/** Guests at a table outside or a dirty table there: rebuilding has to wait. */
export function outdoorBusy(state: SimState, zone: OutdoorZone): boolean {
  const ids = new Set(state.objects.filter((o) => inZone(zone, o.x, o.z)).map((o) => o.id));
  return state.groups.some((g) => ids.has(g.tableId)) || state.dirtyTables.some((t) => ids.has(t)) || state.orders.some((o) => ids.has(o.pickupId));
}

/**
 * Sets up the zone for its current stage: whatever stood there goes back
 * (own furniture refunded), then the stage's layout is placed for free.
 */
export function furnishOutdoor(state: SimState, zone: OutdoorZone): void {
  const gone = state.objects.filter((o) => inZone(zone, o.x, o.z));
  const ids = new Set(gone.map((o) => o.id));
  for (const o of gone) if (!o.auto) state.cash += CATALOG[o.type].cost;
  state.objects = state.objects.filter((o) => !ids.has(o.id));
  for (let i = 0; i < state.occupancy.length; i++) if (ids.has(state.occupancy[i]!)) state.occupancy[i] = 0;
  for (const m of state.staff) if (ids.has(m.targetId)) m.targetId = 0;
  const stage = state.expansions[zone].level;
  if (stage <= 0) return;
  for (const p of layout(zone, stage)) {
    if (p.set) {
      // A set goes in completely or not at all.
      const parts = setParts(p.set, p.x, p.z, p.rot);
      const fits = parts.every((q) => (footprintCells(state, q.type, q.x, q.z, q.rot) ?? []).every((c) => state.occupancy[c] === 0));
      if (fits) for (const q of parts) put(state, q.type, q.x, q.z, q.rot);
    } else if (p.type) put(state, p.type, p.x, p.z, p.rot);
  }
}
