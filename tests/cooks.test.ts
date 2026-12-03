import { describe, expect, it } from 'vitest';
import { createDemoState } from '../src/sim/scenarios';
import { deserialize, SAVE_VERSION } from '../src/sim/state';
import { cookQuality, cookSpeed, fameTraffic, MASTER, profileFor, recordCooking } from '../src/sim/cooks';
import { generateCandidates, hireCandidate } from '../src/sim/staff';

describe('cooks as personalities (P3b)', () => {
  it('profiles come from the id, half from your own kitchen', () => {
    expect(profileFor(42, 'italian')).toEqual(profileFor(42, 'italian'));
    let own = 0;
    for (let id = 1; id <= 200; id++) if (profileFor(id, 'german').cuisine === 'german') own++;
    expect(own).toBeGreaterThan(70);
    expect(own).toBeLessThan(130);
  });

  it('the hired cook is the applicant you saw', () => {
    const s = createDemoState(5);
    generateCandidates(s);
    const c = s.candidates.find((x) => x.role === 'cook')!;
    expect(c.cook).toBeDefined();
    s.staff = s.staff.filter((m) => m.role !== 'cook');
    const hired = hireCandidate(s, c.id);
    expect(typeof hired).toBe('object');
    if (typeof hired === 'object') {
      expect(hired.cook?.cuisine).toBe(c.cook?.cuisine);
      expect(hired.cook?.trait).toBe(c.cook?.trait);
    }
  });

  it('practice turns a main course into the signature dish, which then cooks better', () => {
    const s = createDemoState(5);
    const cook = s.staff.find((m) => m.role === 'cook')!;
    cook.cook = { cuisine: s.setup.cuisine, trait: 'steady', dishes: {}, signature: null, fame: 0 };
    const main = s.menu.find((m) => ['pomodoro', 'margherita', 'lasagne'].includes(m.recipeId))!.recipeId;
    const before = cookQuality(s, cook, main);
    for (let i = 0; i < MASTER; i++) recordCooking(s, cook, [main], [0.7]);
    expect(cook.cook.signature).toBe(main);
    expect(s.events.some((e) => e.type === 'signatureDish')).toBe(true);
    expect(cookQuality(s, cook, main)).toBeGreaterThan(before + 0.1);
  });

  it('excellent signature plates bring fame, fame brings guests', () => {
    const s = createDemoState(5);
    const cook = s.staff.find((m) => m.role === 'cook')!;
    cook.cook = { cuisine: s.setup.cuisine, trait: 'steady', dishes: { lasagne: MASTER }, signature: 'lasagne', fame: 0 };
    expect(fameTraffic(s)).toBe(1);
    for (let i = 0; i < 60; i++) recordCooking(s, cook, ['lasagne'], [0.9]);
    expect(cook.cook.fame).toBeGreaterThanOrEqual(25);
    expect(s.events.some((e) => e.type === 'cookFamous')).toBe(true);
    expect(fameTraffic(s)).toBeGreaterThan(1.03);
  });

  it('traits change speed', () => {
    const s = createDemoState(5);
    const cook = s.staff.find((m) => m.role === 'cook')!;
    cook.cook = { cuisine: 'french', trait: 'speedy', dishes: {}, signature: null, fame: 0 };
    expect(cookSpeed(cook)).toBeLessThan(1);
    cook.cook.trait = 'perfectionist';
    expect(cookSpeed(cook)).toBeGreaterThan(1);
  });

  it('old saves: cooks get a profile with your kitchen as home cuisine', () => {
    const s = createDemoState(5) as unknown as { version: number; staff: { role: string; cook?: unknown }[]; setup: { cuisine: string } };
    for (const m of s.staff) delete m.cook;
    s.version = 25;
    const loaded = deserialize(JSON.stringify(s));
    expect(loaded.version).toBe(SAVE_VERSION);
    const cooks = loaded.staff.filter((m) => m.role === 'cook');
    expect(cooks.length).toBeGreaterThan(0);
    for (const c of cooks) expect(c.cook?.cuisine).toBe(loaded.setup.cuisine);
  });
});
