import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

describe('architecture', () => {
  it('src/sim imports neither three nor the DOM', () => {
    const offenders: string[] = [];
    for (const f of files(join(__dirname, '../src/sim'))) {
      const src = readFileSync(f, 'utf8');
      if (/from\s+['"]three/.test(src)) offenders.push(`${f}: three`);
      if (/\b(document|window|localStorage|requestAnimationFrame|HTMLElement)\b/.test(src)) offenders.push(`${f}: DOM`);
      if (/from\s+['"]\.\.\/(render|ui|input)/.test(src)) offenders.push(`${f}: layer`);
    }
    expect(offenders).toEqual([]);
  });
});
