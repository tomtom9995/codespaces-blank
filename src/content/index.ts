/**
 * Game content as data (P5a). Every JSON file in this folder has a schema in
 * `SCHEMAS`; `tests/content.test.ts` validates them all, so a typo in a data
 * file fails the build instead of the game. Text that players read comes as
 * `{ de, en }` and is shown with `loc()` from `src/i18n`.
 *
 * Pure data: usable from the sim (no DOM).
 */
import cooks from './cooks.json';
import critics from './critics.json';
import gossip from './gossip.json';
import names from './names.json';
import regulars from './regulars.json';
import restaurants from './restaurants.json';
import type { Schema, Text } from './schema';

export type { Text } from './schema';

const CUISINE_KEYS = ['italian', 'german', 'asian', 'french'] as const;

const nameList: Schema = { type: 'array', items: { type: 'string', min: 2, max: 24 }, min: 10, unique: true };

const text = (max: number): Schema => ({ type: 'text', max });

/** When a piece of town gossip fits (P5c). */
export const GOSSIP_WHEN = ['any', 'highRating', 'lowRating', 'chain', 'chainGone', 'contestWin', 'erna', 'summer', 'winter', 'famousCook', 'rival'] as const;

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
  restaurants: { type: 'record', keys: CUISINE_KEYS, values: { type: 'array', items: { type: 'string', min: 2, max: 28 }, min: 30, unique: true } },
  gossip: { type: 'array', min: 30, unique: 'text', items: { type: 'object', props: { when: { type: 'string', oneOf: GOSSIP_WHEN }, text: text(130) } } },
  regulars: {
    type: 'array',
    min: 20,
    unique: 'id',
    items: { type: 'object', props: { id: { type: 'string', min: 2, max: 20 }, name: { type: 'string', min: 3, max: 26 }, icon: { type: 'string', min: 1, max: 8 }, story: text(140) } },
  },
  critics: {
    type: 'array',
    min: 4,
    unique: 'id',
    items: {
      type: 'object',
      props: { id: { type: 'string', min: 2 }, name: { type: 'string', min: 3 }, outlet: text(40), quirk: text(80), rave: text(80), fair: text(80), pan: text(80) },
    },
  },
  names: {
    type: 'object',
    props: {
      firstNames: nameList,
      lastNames: nameList,
    },
  },
};

export interface NamesFile {
  firstNames: string[];
  lastNames: string[];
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

type CuisineKey = (typeof CUISINE_KEYS)[number];

/** 30 restaurant names per cuisine (P5c): onboarding suggestions and the dice. */
export const RESTAURANT_NAMES: Readonly<Record<CuisineKey, readonly string[]>> = restaurants as Record<CuisineKey, string[]>;

export interface Gossip {
  when: (typeof GOSSIP_WHEN)[number];
  text: Text;
}
/** What the town talks about (P5c), by situation. */
export const GOSSIP: readonly Gossip[] = gossip as Gossip[];

export interface RegularBio {
  id: string;
  name: string;
  icon: string;
  story: Text;
}
/** Regular guests with a story (P5c). */
export const REGULARS: readonly RegularBio[] = regulars as RegularBio[];

export interface Critic {
  id: string;
  name: string;
  outlet: Text;
  quirk: Text;
  rave: Text;
  fair: Text;
  pan: Text;
}
/** Named restaurant critics with their own headlines (P5c). */
export const CRITICS: readonly Critic[] = critics as Critic[];
