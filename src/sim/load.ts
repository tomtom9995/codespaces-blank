import { t } from '../i18n';
/**
 * Live utilisation: how full the room is, what waits where, how busy each
 * person is right now – and the bottleneck in plain words. Everything here is
 * derived from the state (plus a smoothed per-person load kept on the staff).
 */
import { TICKS_PER_HOUR } from './calendar';
import { doorsOpen, queuedGroups } from './guests';
import { onDuty } from './shifts';
import type { SimState, Staff } from './state';
import { computeSeating } from './world';

/** Smoothing of the per-person load (about half an in-game hour) and the traffic-light bands. */
export const LOAD = { span: TICKS_PER_HOUR / 2, low: 0.3, high: 0.85 } as const;

export type LoadLevel = 'idle' | 'ok' | 'busy';

export function loadLevel(load: number): LoadLevel {
  return load >= LOAD.high ? 'busy' : load < LOAD.low ? 'idle' : 'ok';
}

export const LOAD_TEXT: Record<LoadLevel, string> = { idle: t('unterfordert'), ok: t('gut ausgelastet'), busy: t('überlastet') };
export const LOAD_ICON: Record<LoadLevel, string> = { idle: '🔵', ok: '🟢', busy: '🔴' };

/** Called once per tick for everyone on duty. */
export function trackLoad(s: Staff, busy: boolean): void {
  const cur = s.load ?? 0;
  s.load = cur + ((busy ? 1 : 0) - cur) / LOAD.span;
}

export type BottleneckKind = 'kitchen' | 'service' | 'seats';

export interface LiveLoad {
  tablesUsed: number;
  tablesTotal: number;
  /** Groups / guests waiting at the door or on the sidewalk. */
  queueGroups: number;
  queueGuests: number;
  /** Orders waiting for a cook, being cooked, ready for a waiter. */
  ordersQueued: number;
  ordersCooking: number;
  ordersReady: number;
  /** Tables waiting for a waiter (to order or to pay). */
  tablesCalling: number;
  /** Average minutes the groups waiting for food have waited so far. */
  foodWaitMin: number;
  bottleneck: { kind: BottleneckKind; icon: string; text: string } | null;
}

const minutes = (ticks: number) => Math.round((ticks / TICKS_PER_HOUR) * 60);

function avgLoad(state: SimState, role: Staff['role']): { avg: number; n: number } {
  const team = state.staff.filter((m) => m.role === role && onDuty(state, m));
  if (team.length === 0) return { avg: 0, n: 0 };
  return { avg: team.reduce((a, m) => a + (m.load ?? 0), 0) / team.length, n: team.length };
}

export function liveLoad(state: SimState): LiveLoad {
  const seating = computeSeating(state);
  const used = new Set(state.groups.filter((g) => g.tableId).map((g) => g.tableId));
  const queue = queuedGroups(state);
  const waitingFood = state.groups.filter((g) => g.phase === 'waitingFood');
  const foodWait = waitingFood.length > 0 ? waitingFood.reduce((a, g) => a + (g.patienceMax - g.patience), 0) / waitingFood.length : 0;
  const tableOrders = state.orders.filter((o) => !o.delivery);
  const out: LiveLoad = {
    tablesUsed: seating.filter((t) => used.has(t.tableId)).length,
    tablesTotal: seating.length,
    queueGroups: queue.length,
    queueGuests: queue.reduce((a, g) => a + g.size, 0),
    ordersQueued: state.orders.filter((o) => o.state === 'queued').length,
    ordersCooking: state.orders.filter((o) => o.state === 'cooking').length,
    ordersReady: tableOrders.filter((o) => o.state === 'ready').length,
    tablesCalling: state.groups.filter((g) => g.phase === 'ordering' || g.phase === 'paying').length,
    foodWaitMin: minutes(foodWait),
    bottleneck: null,
  };
  out.bottleneck = findBottleneck(state, out);
  return out;
}

/**
 * The one thing that holds the restaurant back right now – or null when it
 * runs smoothly (or is closed). Scores compare how much waits at each station.
 */
function findBottleneck(state: SimState, l: LiveLoad): LiveLoad['bottleneck'] {
  if (state.phase !== 'running' || (!doorsOpen(state) && state.groups.length === 0)) return null;
  const cooks = avgLoad(state, 'cook');
  const waiters = avgLoad(state, 'waiter');
  const candidates: { kind: BottleneckKind; score: number; icon: string; text: string }[] = [];
  if (l.ordersQueued >= 2 && (cooks.n === 0 || cooks.avg >= LOAD.high - 0.1)) {
    candidates.push({
      kind: 'kitchen',
      score: l.ordersQueued + (cooks.n === 0 ? 5 : 0),
      icon: '🔥',
      text:
        cooks.n === 0
          ? t('Kein Koch im Dienst – {ordersQueued} Bestellungen warten.', { ordersQueued: l.ordersQueued })
          : t('Die Küche ist der Engpass – {ordersQueued} Bestellungen warten{n}. Ein weiterer Koch (und Herd) hilft.', { ordersQueued: l.ordersQueued, n: l.foodWaitMin > 0 ? t(', Gäste warten im Schnitt {foodWaitMin} Min aufs Essen', { foodWaitMin: l.foodWaitMin }) : '' }),
    });
  }
  const serviceWait = l.ordersReady + l.tablesCalling;
  if (serviceWait >= 3 && (waiters.n === 0 || waiters.avg >= LOAD.high - 0.1)) {
    candidates.push({
      kind: 'service',
      score: serviceWait + (waiters.n === 0 ? 5 : 0),
      icon: '🏃',
      text:
        waiters.n === 0
          ? t('Kein Kellner im Dienst – {serviceWait} Tische warten.', { serviceWait })
          : t('Der Service ist der Engpass – {tablesCalling} Tische warten auf Kellner{n}. Ein weiterer Kellner hilft.', { tablesCalling: l.tablesCalling, n: l.ordersReady > 0 ? t(', {ordersReady} Teller stehen am Pass', { ordersReady: l.ordersReady }) : '' }),
    });
  }
  if (l.queueGroups >= 2 && l.tablesTotal > 0 && l.tablesUsed >= l.tablesTotal) {
    candidates.push({
      kind: 'seats',
      score: l.queueGroups * 1.5,
      icon: '🪑',
      text: t('Alle Tische belegt – {queueGuests} Gäste warten am Eingang. Mehr Tische helfen (oder schnellerer Service).', { queueGuests: l.queueGuests }),
    });
  }
  candidates.sort((a, b) => b.score - a.score);
  const top = candidates[0];
  return top ? { kind: top.kind, icon: top.icon, text: top.text } : null;
}
