import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Text check (P1b): UI texts are German, finished and short enough for their
 * place. Scans the string literals in src/ – see the text rule in CLAUDE.md.
 */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

interface Lit {
  file: string;
  line: number;
  text: string;
}

/** String and template literals (comments stripped first). */
function literals(): Lit[] {
  const out: Lit[] = [];
  for (const file of files('src')) {
    const src = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
      .replace(/(^|[^:'"`])\/\/.*$/gm, (m, p: string) => p + ' '.repeat(m.length - p.length));
    const re = /'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;
    for (let m = re.exec(src); m; m = re.exec(src)) {
      const text = m[1] ?? m[2] ?? '';
      out.push({ file, line: src.slice(0, m.index).split('\n').length, text });
    }
  }
  return out;
}

/** Looks like text for people: words with spaces, not code, CSS or a selector. */
const isUiText = (t: string) => /[A-Za-zÄÖÜäöüß]{3,} [A-Za-zÄÖÜäöüß]/.test(t) && !/[{};]\s*$/.test(t) && !/^[\w.-]+ [\w.-]+$/.test(t.replace(/\$\{[^}]*\}/g, ''));

const all = literals();
const ui = all.filter((l) => isUiText(l.text));
const where = (l: Lit) => `${l.file}:${l.line} „${l.text.slice(0, 60)}“`;

describe('UI texts (P1b)', () => {
  it('finds a reasonable amount of UI text (the scanner works)', () => {
    expect(ui.length).toBeGreaterThan(300);
  });

  it('no unfinished or meta texts', () => {
    const bad = /\b(TODO|FIXME|TBD|XXX|Lorem|ipsum|Platzhalter|placeholder|Claude|Anthropic|ChatGPT|KI-generiert)\b|\?\?\?/i;
    expect(ui.filter((l) => bad.test(l.text)).map(where)).toEqual([]);
  });

  it('no hedging: the game states what is, not what should be', () => {
    const hedge = /\b(sollte|sollten|eventuell|vielleicht noch|wahrscheinlich)\b/i;
    expect(ui.filter((l) => hedge.test(l.text)).map(where)).toEqual([]);
  });

  it('no English UI words', () => {
    const english = /\b(Cancel|Save|Loading|Settings|Close|Next|Back|Click|Tap here|Error|Warning|Please|Level up|Staff|Menu item)\b/;
    // Code-ish strings (event names, ids) are not UI text; only check texts with an umlaut or a typical German word.
    const german = /[äöüÄÖÜß]|\b(der|die|das|und|mit|für|nicht|ein|eine|ist)\b/;
    expect(ui.filter((l) => german.test(l.text) && english.test(l.text)).map(where)).toEqual([]);
  });

  it('button labels stay short (one line on the phone)', () => {
    const long: string[] = [];
    for (const file of files('src/ui').concat('src/main.ts')) {
      const src = readFileSync(file, 'utf8');
      const re = /button\(\s*['`][^'`]*['`],\s*'([^']*)'/g;
      for (let m = re.exec(src); m; m = re.exec(src)) {
        if ([...(m[1] ?? '')].length > 32) long.push(`${file}: „${m[1]}“`);
      }
    }
    expect(long).toEqual([]);
  });

  it('typographic quotes and no double spaces in UI texts', () => {
    expect(ui.filter((l) => /\w"\w|"\s\w+"|\S {2,}\S/.test(l.text.replace(/\$\{[^}]*\}/g, 'x'))).map(where)).toEqual([]);
  });
});
