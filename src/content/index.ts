/**
 * Game content as data (P5a). Every JSON file in this folder has a schema in
 * `SCHEMAS`; `tests/content.test.ts` validates them all, so a typo in a data
 * file fails the build instead of the game. Text that players read comes as
 * `{ de, en }` and is shown with `loc()` from `src/i18n`.
 *
 * Pure data: usable from the sim (no DOM).
 */
import cooks from './cooks.json';
import names from './names.json';
import type { Schema, Text } from './schema';

export type { Text } from './schema';

const CUISINE_KEYS = ['italian', 'german', 'asian', 'french'] as const;

const nameList: Schema = { type: 'array', items: { type: 'string', min: 2, max: 24 }, min: 10, unique: true };

const text = (max: number): Schema => ({ type: 'text', max });

/** Schema per content file (file name without .json). */
export const SCHEMAS: Readonly<Record<string, Schema>> = {
  cooks: {
    type: 'array',
    min: 50,
    unique: 'id',
    items: {
      type: 'object',
      props: {
        id: { type: 'string', min: 2, max: 20 },
        name: { type: 'string', min: 3, max: 26 },
        cuisine: { type: 'string', oneOf: CUISINE_KEYS },
        trait: { type: 'string', oneOf: ['perfectionist', 'speedy', 'creative', 'steady'] },
        weakCourse: { type: 'string', oneOf: ['starter', 'main', 'dessert', 'none'] },
        origin: text(30),
        strength: text(50),
        weakness: text(50),
        quirk: text(70),
        favorite: text(40),
        story: text(130),
      },
    },
  },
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

/** A cook with a life of their own (P5b): applicants are drawn from these. */
export interface CookBio {
  id: string;
  name: string;
  cuisine: (typeof CUISINE_KEYS)[number];
  trait: 'perfectionist' | 'speedy' | 'creative' | 'steady';
  weakCourse: 'starter' | 'main' | 'dessert' | 'none';
  origin: Text;
  strength: Text;
  weakness: Text;
  quirk: Text;
  favorite: Text;
  story: Text;
}

export const COOKS: readonly CookBio[] = cooks as CookBio[];
