import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { EN } from '../src/i18n/en';
import { pickLang, setLang, t } from '../src/i18n';

/**
 * Languages (P1c): every t('…') in the code has an English translation with
 * the same {placeholders}, and migrated files keep no UI text outside t().
 */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

/** Every file with player-facing text: no German may remain outside t(). */
const CHECKED = [
  'src/main.ts',
  ...files('src/ui').filter((f) => !/debug\.ts$/.test(f)),
  ...files('src/sim').filter((f) => !/autoplay\.ts$/.test(f)),
  ...files('src/render'),
  ...files('src/app').filter((f) => !/bench\.ts$/.test(f)),
];

/** Small German words that give away lowercase UI text ("zu wenig", "noch 3 T."). */
const GERMAN_WORD = /\b(zu|und|noch|nicht|von|an|mit|für|bis|ist|sind|heute|gestern|morgen|nur|mehr|weniger|wenig|kein|keine|fehlen|im|am|ab|seit)\b/;

/** Names the code uses as identifiers (animation clips, render backends), never shown as text. */
const CODE_NAMES = /^(Walk|Eat|Sit|Idle|WebGPU|WebGL2)$/;

const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`])\/\/.*$/gm, (m, p: string) => p + ' '.repeat(m.length - p.length));

function keys(): { key: string; file: string }[] {
  const out: { key: string; file: string }[] = [];
  for (const file of files('src')) {
    const src = stripComments(readFileSync(file, 'utf8'));
    for (const m of src.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) out.push({ key: (m[1] ?? '').replace(/\\'/g, "'").replace(/\\n/g, '\n'), file });
  }
  return out;
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('languages (P1c)', () => {
  afterEach(() => setLang('de'));

  it('translates, fills placeholders and falls back to German', () => {
    setLang('en');
    expect(t('Menü')).toBe(EN['Menü']);
    expect(t('Gibt es nicht {n}', { n: 3 })).toBe('Gibt es nicht 3');
    setLang('de');
    expect(t('Menü')).toBe('Menü');
  });

  it('picks a supported browser language', () => {
    expect(pickLang(['en-US', 'de'])).toBe('en');
    expect(pickLang(['fr-FR', 'de-AT'])).toBe('de');
    expect(pickLang(['ja'])).toBe('de');
  });

  it('every t() text has an English translation with the same placeholders', () => {
    const all = keys();
    expect(all.length).toBeGreaterThan(20);
    const missing = [...new Set(all.filter((k) => !(k.key in EN)).map((k) => `${k.file}: ${k.key}`))];
    expect(missing).toEqual([]);
    const mismatched = [...new Set(all.map((k) => k.key))].filter((k) => k in EN && placeholders(k).join() !== placeholders(EN[k]!).join());
    expect(mismatched).toEqual([]);
  });

  it('t() takes plain texts – values go in as {placeholders}', () => {
    const bad: string[] = [];
    for (const file of files('src')) {
      const src = stripComments(readFileSync(file, 'utf8'));
      for (const m of src.matchAll(/\bt\(\s*`[^`]*\$\{/g)) bad.push(`${file}: ${m[0]}`);
    }
    expect(bad).toEqual([]);
  });

  it('no unused translations', () => {
    const used = new Set(keys().map((k) => k.key));
    expect(Object.keys(EN).filter((k) => !used.has(k))).toEqual([]);
  });

  it('no German UI text outside t()', () => {
    const left: string[] = [];
    for (const file of CHECKED) {
      // Regions between i18n-keep-start and i18n-keep-end (person names) stay untranslated.
      const src = stripComments(readFileSync(file, 'utf8').replace(/i18n-keep-start[\s\S]*?i18n-keep-end/g, ''));
      for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)) {
        const text = (m[1] ?? m[2] ?? '').replace(/\$\{[^}]*\}/g, '');
        // German words (two letters+ with a capital or umlaut) that people read.
        if (/^[a-z][A-Za-z0-9]*$/.test(text) || CODE_NAMES.test(text) || /console\.\w+\(\s*$/.test(src.slice(Math.max(0, m.index - 16), m.index)) || /', \{|\bt\('|sans-serif|GameIcons|Segoe UI|Nunito/.test(text) || /(Error\(|throw |[!=]==)\s*$/.test(src.slice(Math.max(0, m.index - 12), m.index))) continue;
        if (!/[A-ZÄÖÜ][a-zäöüß]{2,}|[äöüß]/.test(text) && !(/\s/.test(text) && GERMAN_WORD.test(text))) continue;
        // Only a real t( counts – toast( and setHint( end in "t(" as well.
        const before = src.slice(Math.max(0, m.index - 4), m.index);
        if (/(^|[^\w.])t\(\s*$/.test(before) || /(from|import)\s*$/.test(src.slice(Math.max(0, m.index - 8), m.index))) continue;
        left.push(`${file}: ${text.slice(0, 50)}`);
      }
    }
    expect(left).toEqual([]);
  });
});
