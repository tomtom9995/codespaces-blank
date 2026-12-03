import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCHEMAS } from '../src/content';
import { validate, type Schema } from '../src/content/schema';
import { getLang, loc, setLang } from '../src/i18n';

const DIR = join(__dirname, '../src/content');

describe('content files (P5a)', () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));

  it('every content file has a schema and every schema a file', () => {
    expect(files.map((f) => f.replace(/\.json$/, '')).sort()).toEqual(Object.keys(SCHEMAS).sort());
  });

  for (const f of files) {
    it(`${f} matches its schema`, () => {
      const data: unknown = JSON.parse(readFileSync(join(DIR, f), 'utf8'));
      expect(validate(SCHEMAS[f.replace(/\.json$/, '')]!, data)).toEqual([]);
    });
  }

  it('the validator catches mistakes', () => {
    const s: Schema = {
      type: 'object',
      props: { id: { type: 'string', min: 2 }, n: { type: 'number', int: true, min: 0 }, text: { type: 'text' }, tags: { type: 'array', items: { type: 'string' }, unique: true } },
      optional: ['tags'],
    };
    expect(validate(s, { id: 'ab', n: 2, text: { de: 'Hallo {x}', en: 'Hello {x}' } })).toEqual([]);
    const errs = validate(s, { id: 'a', n: 1.5, text: { de: 'Hallo {x}', en: 'Hello' }, tags: ['a', 'a'], extra: 1 });
    expect(errs.join('\n')).toMatch(/\$\.id: shorter than 2/);
    expect(errs.join('\n')).toMatch(/\$\.n: expected an integer/);
    expect(errs.join('\n')).toMatch(/\$\.text: placeholders differ/);
    expect(errs.join('\n')).toMatch(/duplicate/);
    expect(errs.join('\n')).toMatch(/unknown field extra/);
    expect(validate(s, { n: 1, text: { de: 'x' } }).join('\n')).toMatch(/missing id[\s\S]*missing en/);
  });

  it('loc() shows the current language', () => {
    const before = getLang();
    setLang('en');
    expect(loc({ de: 'Hallo {name}', en: 'Hello {name}' }, { name: 'Erna' })).toBe('Hello Erna');
    setLang('de');
    expect(loc({ de: 'Hallo {name}', en: 'Hello {name}' }, { name: 'Erna' })).toBe('Hallo Erna');
    setLang(before);
  });
});
