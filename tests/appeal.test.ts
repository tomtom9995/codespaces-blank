import { describe, expect, it } from 'vitest';
import { appealSatisfaction, appealText, spotAppeal } from '../src/sim/appeal';
import { createDemoState } from '../src/sim/scenarios';
import { MAIN_D } from '../src/sim/state';
import { canPlace } from '../src/sim/world';
import { restroomCells } from '../src/sim/zones';

describe('layout with meaning (PL-3)', () => {
  it('a seat by the glass beats one by the kitchen and one at the door', () => {
    const s = createDemoState(1);
    s.objects = s.objects.filter((o) => o.type === 'stove' || o.type === 'counter');
    delete s.heat;
    const stove = s.objects.find((o) => o.type === 'stove')!;
    const glass = spotAppeal(s, 0, 8, 1, 1);
    const kitchen = spotAppeal(s, stove.x + 3, stove.z, 1, 1);
    const door = spotAppeal(s, 6, MAIN_D - 4, 1, 1);
    expect(glass.reasons).toContain('daylight');
    expect(kitchen.reasons).toContain('kitchen');
    expect(door.reasons).toContain('door');
    expect(glass.value).toBeGreaterThan(kitchen.value);
    expect(glass.value).toBeGreaterThan(door.value);
    expect(appealText(glass)).toMatch(/★★★/);
  });

  it('decor nearby makes a spot cosy', () => {
    const s = createDemoState(2);
    delete s.heat;
    const plant = s.objects.find((o) => o.type === 'plant')!;
    const a = spotAppeal(s, plant.x, Math.min(plant.z + 1, 14), 1, 1);
    expect(a.reasons).toContain('cosy');
  });

  it('turns into a small satisfaction bonus or malus', () => {
    const s = createDemoState(3);
    for (const o of s.objects.filter((x) => x.type === 'table2' || x.type === 'table4')) {
      const b = appealSatisfaction(s, o);
      expect(Math.abs(b)).toBeLessThanOrEqual(0.05);
    }
  });

  it('the restroom door stays free and tables next to it are unpopular', () => {
    const s = createDemoState(4);
    s.objects = s.objects.filter((o) => o.type === 'stove' || o.type === 'counter');
    s.occupancy.fill(0);
    for (const o of s.objects) s.occupancy[o.z * s.grid.width + o.x] = o.id;
    delete s.heat;
    for (const c of restroomCells(s.grid.width)) {
      expect(canPlace(s, 'plant', c % s.grid.width, Math.floor(c / s.grid.width), 0)).toBe('reserved');
    }
    const wc = spotAppeal(s, 1, 10, 1, 1);
    expect(wc.reasons).toContain('restroom');
    expect(spotAppeal(s, 1, 4, 1, 1).reasons).not.toContain('restroom');
  });
});
