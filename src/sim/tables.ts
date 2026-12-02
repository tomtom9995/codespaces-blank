import type { SimState } from './state';

/** "Tisch 3": tables numbered in placement order. */
export function tableNumberOf(state: SimState, id: number): number {
  const tables = state.objects.filter((o) => o.type === 'table2' || o.type === 'table4');
  return tables.findIndex((o) => o.id === id) + 1;
}
