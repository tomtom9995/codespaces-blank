import { t } from '../i18n';
import { hourOfDay, isWeekend } from './calendar';
import { LAST_NAMES, type Segment } from './content';
import { spawnGroup } from './guests';
import { nextFloat, nextInt } from './rng';
import type { SimState } from './state';
import { computeSeating } from './world';

export type ReservationStatus = 'booked' | 'held' | 'arrived' | 'seated' | 'noShow' | 'left';

export interface Reservation {
  id: number;
  name: string;
  size: number;
  /** Booked time (fractional hour). */
  hour: number;
  segment: Segment;
  /** Table held for the guests (0 = none yet). */
  tableId: number;
  status: ReservationStatus;
  /** Decided at booking: this party will not show up. */
  noShow: boolean;
}

const SLOTS = [12, 12.5, 13, 18.5, 19, 19.5, 20, 20.5];

/** Phone bookings for today, more on weekends and with a good rating. */
export function generateReservations(state: SimState): void {
  state.reservations = [];
  const tables = computeSeating(state).filter((t) => t.chairIds.length >= 2).length;
  if (tables < 2) return;
  const gourmetAds = state.campaigns.includes('gourmetMag') ? 1 : 0;
  const n = Math.max(
    0,
    Math.min(
      Math.floor(tables * 0.6),
      Math.round(state.rating * 0.7 + (isWeekend(state) ? 2 : 0) + gourmetAds + nextFloat(state.rng) * 2 - 1.5),
    ),
  );
  const slots = SLOTS.filter((h) => h >= state.hours.open + 0.5 && h <= state.hours.close - 1.5);
  for (let i = 0; i < n && slots.length > 0; i++) {
    const hour = slots[nextInt(state.rng, 0, slots.length - 1)] ?? 19;
    const r = nextFloat(state.rng);
    const segment: Segment = r < 0.45 ? 'gourmet' : r < 0.9 ? 'normal' : 'budget';
    const last = LAST_NAMES[nextInt(state.rng, 0, LAST_NAMES.length - 1)] ?? t('Meyer');
    const size = nextInt(state.rng, 2, 4);
    state.reservations.push({
      id: state.nextId++,
      name: size >= 3 ? t('Familie {last}', { last }) : `${nextFloat(state.rng) < 0.5 ? t('Herr') : t('Frau')} ${last}`,
      size,
      hour,
      segment,
      tableId: 0,
      status: 'booked',
      noShow: nextFloat(state.rng) < 0.1,
    });
  }
  state.reservations.sort((a, b) => a.hour - b.hour);
}

/** Tables currently held for reservations (by reservation id). */
export function heldTables(state: SimState): Map<number, number> {
  const m = new Map<number, number>();
  for (const r of state.reservations) if ((r.status === 'held' || r.status === 'arrived') && r.tableId) m.set(r.id, r.tableId);
  return m;
}

export function markReservationSeated(state: SimState, id: number): void {
  const r = state.reservations.find((x) => x.id === id);
  if (r) {
    r.status = 'seated';
    state.dayStats.reservationsKept += 1;
  }
}

/** Holds tables half an hour ahead, lets parties arrive, releases no-shows. */
export function stepReservations(state: SimState): void {
  if (state.reservations.length === 0) return;
  const h = hourOfDay(state);
  for (const r of state.reservations) {
    // The party came but left again before sitting down (patience, no way to the table): free the table.
    if (r.status === 'arrived' && !state.groups.some((g) => g.reservationId === r.id)) {
      r.status = 'left';
      r.tableId = 0;
      continue;
    }
    // Never arrived (e.g. the queue outside was full): give the table back after an hour.
    if ((r.status === 'booked' || r.status === 'held') && h >= r.hour + 1) {
      r.status = 'noShow';
      r.tableId = 0;
      state.dayStats.noShows += 1;
      continue;
    }
    if (r.status === 'booked' && h >= r.hour - 0.5) holdTable(state, r);
    if ((r.status === 'booked' || r.status === 'held') && h >= r.hour) {
      if (r.noShow) {
        if (h >= r.hour + 0.5) {
          r.status = 'noShow';
          r.tableId = 0;
          state.dayStats.noShows += 1;
        }
        continue;
      }
      const g = spawnGroup(state, r.size, { segment: r.segment, reservationId: r.id, force: true });
      if (g) r.status = 'arrived';
    }
  }
}

function holdTable(state: SimState, r: Reservation): void {
  const taken = new Set(state.groups.map((g) => g.tableId).filter((id) => id !== 0));
  for (const id of state.dirtyTables) taken.add(id);
  const held = new Set(heldTables(state).values());
  const table = computeSeating(state)
    .filter((t) => t.chairIds.length >= r.size && !taken.has(t.tableId) && !held.has(t.tableId))
    .sort((a, b) => a.chairIds.length - b.chairIds.length)[0];
  if (table) {
    r.tableId = table.tableId;
    r.status = 'held';
  }
}
