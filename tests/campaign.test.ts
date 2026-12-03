import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { chapter, chapterDue, finaleDue, personalGoal } from '../src/sim/campaign';
import { createNewGame } from '../src/sim/scenarios';
import { EVENTS, activeModifiers, storyMorning } from '../src/sim/story';
import { DEALS } from '../src/sim/deals';

type S = ReturnType<typeof createNewGame>;
function morning(s: S): void {
  storyMorning(s);
}
function answer(s: S): string | null {
  const id = s.story.pending;
  if (id) expect(applyCommand(s, { type: 'decide', option: 0 }).ok).toBe(true);
  return id;
}

describe('campaign: Erna’s dream (P4b)', () => {
  it('opens with Erna’s postcard on day 2', () => {
    const s = createNewGame(8);
    s.day = 1;
    expect(chapterDue(s)).toBeNull();
    s.day = 2;
    morning(s);
    expect(answer(s)).toBe('ch1_postcard');
    expect(chapter(s)).toBe(1);
  });

  it('each career level opens the next chapter', () => {
    const s = createNewGame(8);
    s.day = 2;
    morning(s);
    answer(s);
    s.day = 5;
    expect(chapterDue(s)).toBeNull();
    s.career.level = 2;
    expect(chapterDue(s)).toBe('ch2_visit');
    s.career.level = 3;
    morning(s);
    expect(answer(s)).toBe('ch2_visit');
    s.day = 6;
    morning(s);
    expect(answer(s)).toBe('ch3_viktor');
    expect(chapter(s)).toBe(3);
    // Chapter 3 brings the chain if it is not here yet.
    expect(s.story.scheduled.some((x) => x.event === 'chain_arrives')).toBe(true);
  });

  it('chapter 4 gives Erna’s recipe book; the finale needs all three marks', () => {
    const s = createNewGame(8);
    s.story.seen.push('ch1_postcard', 'ch2_visit', 'ch3_viktor');
    s.career.level = 4;
    s.day = 30;
    morning(s);
    expect(answer(s)).toBe('ch4_wish');
    expect(activeModifiers(s).some((m) => m.id === 'ernaBook')).toBe(true);
    expect(personalGoal(s).map((g) => g.done)).toEqual([true, false, false]);
    expect(finaleDue(s)).toBe(false);
    s.contests.wins = 3;
    s.chain.stage = 2;
    expect(finaleDue(s)).toBe(true);
    s.day = 31;
    morning(s);
    expect(answer(s)).toBe('ch_finale');
    expect(activeModifiers(s).some((m) => m.id === 'ernaDream')).toBe(true);
    expect(chapterDue(s)).toBeNull();
  });

  it('existing events fit the story (P4c)', () => {
    const s = createNewGame(8);
    s.day = 20;
    s.rating = 4;
    // Erna's savings only after her postcard.
    expect(EVENTS.inheritance!.when!(s)).toBe(false);
    s.story.seen.push('ch1_postcard');
    expect(EVENTS.inheritance!.when!(s)).toBe(true);
    // One opponent at a time.
    expect(EVENTS.rival_opens!.when!(s)).toBe(true);
    expect(EVENTS.competitor_opens!.when!(s)).toBe(true);
    s.chain.stage = 1;
    expect(EVENTS.rival_opens!.when!(s)).toBe(false);
    expect(EVENTS.competitor_opens!.when!(s)).toBe(false);
    expect(EVENTS.health_report!.text(s)).toContain('Tellerwerk');
    // No brewery-only wording: a drinks supplier finances you.
    expect(JSON.stringify(DEALS)).not.toMatch(/Brauerei|Bier\b/);
  });
});
