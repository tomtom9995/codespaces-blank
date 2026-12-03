/**
 * A tiny schema language for the content files (P5a): enough to check the
 * JSON in `src/content/` without pulling in a library. `validate()` returns a
 * list of readable errors with the path to each problem (empty = fine).
 */

/** Text in every language: German is the source, English the translation. */
export interface Text {
  de: string;
  en: string;
}

export type Schema =
  | { type: 'string'; min?: number; max?: number; oneOf?: readonly string[] }
  | { type: 'number'; min?: number; max?: number; int?: boolean }
  | { type: 'text'; max?: number }
  | { type: 'array'; items: Schema; min?: number; max?: number; unique?: boolean | string }
  | { type: 'object'; props: Readonly<Record<string, Schema>>; optional?: readonly string[] }
  | { type: 'record'; keys: readonly string[]; values: Schema };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Placeholders like {name} must match between the languages of a text. */
function placeholders(s: string): string {
  return (s.match(/\{\w+\}/g) ?? []).sort().join();
}

export function validate(schema: Schema, value: unknown, path = '$'): string[] {
  const errs: string[] = [];
  const err = (m: string) => errs.push(`${path}: ${m}`);
  switch (schema.type) {
    case 'string': {
      if (typeof value !== 'string') return [`${path}: expected a string`];
      if (value.trim() !== value || value.includes('  ')) err('stray spaces');
      if (schema.min !== undefined && value.length < schema.min) err(`shorter than ${schema.min}`);
      if (schema.max !== undefined && value.length > schema.max) err(`longer than ${schema.max}`);
      if (schema.oneOf && !schema.oneOf.includes(value)) err(`must be one of ${schema.oneOf.join(', ')}`);
      return errs;
    }
    case 'number': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return [`${path}: expected a number`];
      if (schema.int && !Number.isInteger(value)) err('expected an integer');
      if (schema.min !== undefined && value < schema.min) err(`below ${schema.min}`);
      if (schema.max !== undefined && value > schema.max) err(`above ${schema.max}`);
      return errs;
    }
    case 'text': {
      if (!isObj(value)) return [`${path}: expected { de, en }`];
      for (const lang of ['de', 'en'] as const) {
        const s = value[lang];
        if (typeof s !== 'string' || s.trim() === '') err(`missing ${lang}`);
        else {
          if (s.trim() !== s || s.includes('  ')) err(`${lang}: stray spaces`);
          if (schema.max !== undefined && s.length > schema.max) err(`${lang}: longer than ${schema.max}`);
        }
      }
      for (const k of Object.keys(value)) if (k !== 'de' && k !== 'en') err(`unknown language ${k}`);
      if (typeof value.de === 'string' && typeof value.en === 'string' && placeholders(value.de) !== placeholders(value.en)) err('placeholders differ');
      return errs;
    }
    case 'array': {
      if (!Array.isArray(value)) return [`${path}: expected a list`];
      if (schema.min !== undefined && value.length < schema.min) err(`fewer than ${schema.min} entries`);
      if (schema.max !== undefined && value.length > schema.max) err(`more than ${schema.max} entries`);
      value.forEach((v, i) => errs.push(...validate(schema.items, v, `${path}[${i}]`)));
      if (schema.unique) {
        const keyOf = (v: unknown) => JSON.stringify(typeof schema.unique === 'string' && isObj(v) ? v[schema.unique] : v);
        const seen = new Set<string>();
        for (const v of value) {
          const k = keyOf(v);
          if (seen.has(k)) err(`duplicate ${k}`);
          seen.add(k);
        }
      }
      return errs;
    }
    case 'object': {
      if (!isObj(value)) return [`${path}: expected an object`];
      for (const [k, s] of Object.entries(schema.props)) {
        if (!(k in value)) {
          if (!schema.optional?.includes(k)) err(`missing ${k}`);
          continue;
        }
        errs.push(...validate(s, value[k], `${path}.${k}`));
      }
      for (const k of Object.keys(value)) if (!(k in schema.props)) err(`unknown field ${k}`);
      return errs;
    }
    case 'record': {
      if (!isObj(value)) return [`${path}: expected an object`];
      for (const k of schema.keys) {
        if (!(k in value)) err(`missing ${k}`);
        else errs.push(...validate(schema.values, value[k], `${path}.${k}`));
      }
      for (const k of Object.keys(value)) if (!schema.keys.includes(k)) err(`unknown key ${k}`);
      return errs;
    }
  }
}
