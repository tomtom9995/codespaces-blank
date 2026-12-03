import { describe, expect, it } from 'vitest';
import { COOKS } from '../src/content';
import { bioFor, bioOf, cookQuality } from '../src/sim/cooks';
import { recipeOf } from '../src/sim/menu';
import { createNewGame } from '../src/sim/scenarios';
import { generateCandidates, hireStaff } from '../src/sim/staff';

describe('50 cooks with a story (P5b)', () => {
  it('has 50 cooks spread over all cuisines and traits', () => {
    expect(COOKS.length).toBeGreaterThanOrEqual(50);
    for (const c of ['italian', 'german', 'asian', 'french']) expect(COOKS.filter((b) => b.cuisine === c).length).toBeGreaterThanOrEqual(10);
    for (const tr of ['perfectionist', 'speedy', 'creative', 'steady']) expect(COOKS.filter((b) => b.trait === tr).length).toBeGreaterThanOrEqual(10);
  });

  it('cook applicants come from the pool with name, cuisine and trait – never twice', () => {
    const s = createNewGame(12);
    const seen = new Set<string>();
    for (let day = 0; day < 10; day++) {
      generateCandidates(s);
      for (const c of s.candidates.filter((x) => x.role === 'cook')) {
        const b = bioOf(c.cook);
        expect(b).not.toBeNull();
        expect(c.name).toBe(b!.name);
        expect(c.cook!.cuisine).toBe(b!.cuisine);
        expect(c.cook!.trait).toBe(b!.trait);
      }
      // Hire one per day so the team grows.
      const c = s.candidates.find((x) => x.role === 'cook');
      if (c && s.staff.filter((m) => m.role === 'cook').length < 6) {
        const m = hireStaff(s, 'cook', { name: c.name, cook: c.cook });
        if (m) seen.add(m.cook!.bio!);
      }
    }
    const team = s.staff.filter((m) => m.cook?.bio).map((m) => m.cook!.bio);
    expect(new Set(team).size).toBe(team.length);
    // Nobody on the team shows up as an applicant again.
    generateCandidates(s);
    for (const c of s.candidates) if (c.cook?.bio) expect(team).not.toContain(c.cook.bio);
    expect(seen.size).toBeGreaterThan(0);
  });

  it('the pool is drawn without random numbers (same seed, same applicants)', () => {
    const a = createNewGame(5);
    const b = createNewGame(5);
    generateCandidates(a);
    generateCandidates(b);
    expect(a.candidates.map((c) => c.name)).toEqual(b.candidates.map((c) => c.name));
    expect(a.rng).toEqual(b.rng);
  });

  it('a weak course costs a little quality', () => {
    const s = createNewGame(3);
    const bio = COOKS.find((b) => b.weakCourse === 'dessert' && b.cuisine === s.setup.cuisine)!;
    const m = hireStaff(s, 'cook', { name: bio.name, cook: { cuisine: bio.cuisine, trait: bio.trait, bio: bio.id } })!;
    const dessert = s.knownRecipes.find((id) => recipeOf(s, id)?.course === 'dessert');
    const main = s.knownRecipes.find((id) => recipeOf(s, id)?.course === 'main')!;
    if (dessert) expect(cookQuality(s, m, dessert)).toBeCloseTo(cookQuality(s, m, main) - 0.04);
    expect(bioFor(s, 999)?.id).not.toBe(bio.id);
  });
});
