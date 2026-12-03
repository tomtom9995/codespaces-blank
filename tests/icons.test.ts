import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import ICONS from '../src/ui/iconSet.json';

/**
 * Icon set (P2a): every emoji in the game comes from the bundled icon font
 * (Noto Emoji, monochrome), so it looks the same on every device.
 * New emoji in the code? Run `python3 scripts/icons.py`.
 */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') || (p.includes('content') && p.endsWith('.json')) ? [p] : [];
  });
}

const isSymbol = (cp: number) => (cp >= 0x2190 && cp <= 0x2bff) || (cp >= 0x1f000 && cp <= 0x1faff) || (cp >= 0x2300 && cp <= 0x23ff);
/** Plain text symbols that the text font draws well (arrows, stars, ticks). */
const TEXT_SYMBOLS = new Set([...'←→↶↺↻−≈≤≥▲▼●★☆☰✓✕✥✦❚'].map((c) => c.codePointAt(0)!));
const covered = new Set(ICONS.map((h) => parseInt(h, 16)));
const sources = [...files('src'), 'index.html'].map((f) => ({ f, src: readFileSync(f, 'utf8') }));

describe('icon set (P2a)', () => {
  it('every emoji in the code is in the icon font', () => {
    const missing = new Set<string>();
    for (const { f, src } of sources) {
      for (const ch of src) {
        const cp = ch.codePointAt(0)!;
        if (isSymbol(cp) && !covered.has(cp) && !TEXT_SYMBOLS.has(cp)) missing.add(`${ch} (${f})`);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('no emoji variation selector – it would switch back to colour emoji', () => {
    expect(sources.filter(({ src }) => src.includes('️')).map(({ f }) => f)).toEqual([]);
  });

  it('every font file in src/icons.css exists', () => {
    const css = readFileSync('src/icons.css', 'utf8');
    const urls = [...css.matchAll(/url\('\/(fonts\/[^']+)'\)/g)].map((m) => m[1]!);
    expect(urls.length).toBeGreaterThan(3);
    for (const u of urls) expect(existsSync(join('public', u)), u).toBe(true);
  });
});
