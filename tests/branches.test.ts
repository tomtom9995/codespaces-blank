import { describe, expect, it } from 'vitest';
import { BRANCH, companyCash, freeLocations } from '../src/sim/branches';
import { applyCommand } from '../src/sim/commands';
import { createNewGame } from '../src/sim/scenarios';
import { deserialize, serialize, type SimState } from '../src/sim/state';
import { autoplay } from '../src/sim/autoplay';

function company(): SimState {
  const s = createNewGame(11);
  s.career.level = 3;
  s.cash = 30000;
  return s;
}

describe('branches', () => {
  it('needs level 3 and money', () => {
    const s = createNewGame(11);
    const loc = freeLocations(s)[0]!;
    expect(applyCommand(s, { type: 'openBranch', location: loc })).toEqual({ ok: false, error: 'branchLevel' });
    s.career.level = 3;
    s.cash = 100;
    expect(applyCommand(s, { type: 'openBranch', location: loc })).toEqual({ ok: false, error: 'noCash' });
  });

  it('opens a branch in another district and runs it each night', () => {
    const s = company();
    const loc = freeLocations(s)[0]!;
    expect(loc).not.toBe(s.setup.location);
    expect(applyCommand(s, { type: 'openBranch', location: loc }).ok).toBe(true);
    expect(s.cash).toBe(30000 - BRANCH.cost);
    expect(applyCommand(s, { type: 'openBranch', location: loc })).toEqual({ ok: false, error: 'branchPlace' });
    const b = s.branches[0]!;
    expect(b.state.cash).toBe(BRANCH.startCash);
    autoplay(s, 3);
    expect(b.state.day).toBeGreaterThanOrEqual(3);
    expect(b.state.stats.guestsServed).toBeGreaterThan(0);
  });

  it('switching swaps the restaurants and keeps the company intact; saves round-trip', () => {
    const s = company();
    applyCommand(s, { type: 'openBranch', location: freeLocations(s)[0]! });
    const ref = s;
    const mainName = s.setup.name;
    const total = companyCash(s);
    const branchName = s.branches[0]!.name;
    expect(applyCommand(s, { type: 'switchBranch', id: s.branches[0]!.id }).ok).toBe(true);
    expect(ref.setup.name).toBe(branchName);
    expect(ref.branches).toHaveLength(1);
    expect(ref.branches[0]!.name).toBe(mainName);
    expect(ref.branches[0]!.state.branches).toHaveLength(0);
    expect(companyCash(ref)).toBe(total);
    const back = deserialize(serialize(ref));
    expect(back.branches[0]!.state.setup.name).toBe(mainName);
  });

  it('moves money between restaurants', () => {
    const s = company();
    applyCommand(s, { type: 'openBranch', location: freeLocations(s)[0]! });
    const id = s.branches[0]!.id;
    expect(applyCommand(s, { type: 'branchTransfer', id, amount: 1000 }).ok).toBe(true);
    expect(s.branches[0]!.state.cash).toBe(BRANCH.startCash + 1000);
    expect(applyCommand(s, { type: 'branchTransfer', id, amount: -99999 })).toEqual({ ok: false, error: 'noCash' });
  });
});

describe('branches in the day report', () => {
  it('the report lists each branch with its result', () => {
    const s = company();
    applyCommand(s, { type: 'openBranch', location: freeLocations(s)[0]! });
    autoplay(s, 1);
    const r = s.reports.at(-1)!;
    expect(r.branches).toHaveLength(1);
    expect(r.branches![0]!.name).toBe(s.branches[0]!.name);
    expect(r.branches![0]!.served).toBeGreaterThan(0);
  });
});
