/**
 * Game content as data (P5a). Every JSON file in this folder has a schema in
 * `SCHEMAS`; `tests/content.test.ts` validates them all, so a typo in a data
 * file fails the build instead of the game. Text that players read comes as
 * `{ de, en }` and is shown with `loc()` from `src/i18n`.
 *
 * Pure data: usable from the sim (no DOM).
 */
import names from './names.json';
import type { Schema } from './schema';

export type { Text } from './schema';

const CUISINE_KEYS = ['italian', 'german', 'asian', 'french'] as const;

const nameList: Schema = { type: 'array', items: { type: 'string', min: 2, max: 24 }, min: 10, unique: true };

/** Schema per content file (file name without .json). */
export const SCHEMAS: Readonly<Record<string, Schema>> = {
  names: {
    type: 'object',
    props: {
      firstNames: nameList,
      lastNames: nameList,
      restaurantSuggestions: { type: 'record', keys: CUISINE_KEYS, values: { type: 'array', items: { type: 'string', min: 2, max: 28 }, min: 3, unique: true } },
    },
  },
};

export interface NamesFile {
  firstNames: string[];
  lastNames: string[];
  restaurantSuggestions: Record<(typeof CUISINE_KEYS)[number], string[]>;
}

export const NAMES: Readonly<NamesFile> = names as NamesFile;
