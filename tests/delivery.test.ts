import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { DELIVERY } from '../src/sim/delivery';
import { endDay } from '../src/sim/economy';
import { createNewGame } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { hireStaff } from '../src/sim/staff';

describe('delivery platform', () => {
  it('needs level 2 and a delivery manager', () => {
    const s = createNewGame(5);
    expect(applyCommand(s, { type: 'signDelivery' }).ok).toBe(false);
    s.career.level = 2;
    expect(applyCommand(s, { type: 'signDelivery' }).ok).toBe(true);
    runTicks(s, 1500);
    expect(s.dayStats.deliveryOrders).toBe(0); // no manager yet
  });

  it('orders come in, the kitchen cooks them, the platform keeps its share', () => {
    const s = createNewGame(5);
    s.career.level = 2;
    applyCommand(s, { type: 'signDelivery' });
    hireStaff(s, 'delivery', { skill: 3 });
    hireStaff(s, 'cook', { skill: 3 });
    runTicks(s, 2400);
    const ds = s.dayStats;
    expect(ds.deliveryOrders).toBeGreaterThan(0);
    expect(ds.deliveryRevenue).toBeGreaterThan(0);
    expect(ds.deliveryFees).toBeGreaterThan(ds.deliveryRevenue * DELIVERY.commission);
    const r = endDay(s);
    expect(r.deliveryFees).toBeGreaterThanOrEqual(DELIVERY.dailyFee);
    expect(s.orders.some((o) => o.delivery)).toBe(false);
  });
});
