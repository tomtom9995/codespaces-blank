import { t } from '../i18n';
export type ObjectType =
  | 'table2'
  | 'table4'
  | 'chair'
  | 'stove'
  | 'counter'
  | 'plant'
  | 'lamp'
  | 'shelf'
  | 'aquarium'
  | 'fountain'
  | 'parasol'
  | 'heater'
  | 'bar';

export type Category = 'seating' | 'kitchen' | 'decor' | 'outdoor';
export const CATEGORY_NAMES: Record<Category, string> = {
  seating: t('Tische'),
  kitchen: t('Küche'),
  decor: t('Deko'),
  outdoor: t('Draußen'),
};

export interface ObjectDef {
  type: ObjectType;
  /** German display name. */
  name: string;
  /** Emoji shown in the build catalog. */
  icon: string;
  cost: number;
  /** Footprint at rotation 0 (x extent, z extent). */
  w: number;
  d: number;
  /** Number of guests a table seats (tables only). */
  seats?: number;
  /** Contribution to the room's ambience. */
  ambience?: number;
  /** Short description for the build catalog. */
  hint?: string;
  category: Category;
  /** Not offered in the build menu any more (kept for old saves). */
  retired?: boolean;
}

export const CATALOG: Readonly<Record<ObjectType, ObjectDef>> = {
  table2: { type: 'table2', category: 'seating', icon: '🍽️', name: t('Tisch (2er)'), cost: 120, w: 1, d: 1, seats: 2, hint: t('2 Plätze') },
  table4: { type: 'table4', category: 'seating', icon: '🍽️', name: t('Tisch (4er)'), cost: 200, w: 2, d: 1, seats: 4, hint: t('4 Plätze') },
  chair: { type: 'chair', category: 'seating', icon: '🪑', name: t('Stuhl'), cost: 40, w: 1, d: 1, hint: t('Direkt neben einen Tisch') },
  stove: { type: 'stove', category: 'kitchen', icon: '🔥', name: t('Herd'), cost: 600, w: 2, d: 1, hint: t('Ein Koch pro Herd') },
  counter: { type: 'counter', category: 'kitchen', icon: '🧾', name: t('Küchenpass'), cost: 250, w: 2, d: 1, hint: t('Essensausgabe, gehört fest zur Küche'), retired: true },
  plant: { type: 'plant', category: 'decor', icon: '🪴', name: t('Pflanze'), cost: 30, w: 1, d: 1, ambience: 2, hint: t('Ambiente +2') },
  lamp: { type: 'lamp', category: 'decor', icon: '💡', name: t('Stehlampe'), cost: 80, w: 1, d: 1, ambience: 3, hint: t('Ambiente +3') },
  shelf: { type: 'shelf', category: 'decor', icon: '📚', name: t('Bücherregal'), cost: 160, w: 1, d: 1, ambience: 5, hint: t('Ambiente +5') },
  aquarium: { type: 'aquarium', category: 'decor', icon: '🐠', name: t('Aquarium'), cost: 650, w: 2, d: 1, ambience: 10, hint: t('Ambiente +10') },
  parasol: { type: 'parasol', category: 'outdoor', icon: '⛱️', name: t('Sonnenschirm'), cost: 90, w: 1, d: 1, ambience: 2, hint: t('Ambiente +2') },
  heater: { type: 'heater', category: 'outdoor', icon: '♨️', name: t('Heizpilz'), cost: 350, w: 1, d: 1, hint: t('Draußen auch ab 3 °C') },
  bar: { type: 'bar', category: 'kitchen', icon: '🍸', name: t('Bar'), cost: 1200, w: 3, d: 1, ambience: 4, hint: t('Wartende trinken etwas – braucht Barkeeper') },
  fountain: { type: 'fountain', category: 'decor', icon: '⛲', name: t('Brunnen'), cost: 1400, w: 2, d: 2, ambience: 18, hint: t('Ambiente +18') },
};

export const OBJECT_TYPES = Object.keys(CATALOG) as ObjectType[];

export function isTable(type: ObjectType): boolean {
  return CATALOG[type].seats !== undefined;
}

/** 0..3 quarter turns. For chairs this is also the facing direction. */
export type Rotation = 0 | 1 | 2 | 3;

export function footprint(type: ObjectType, rot: Rotation): { w: number; d: number } {
  const def = CATALOG[type];
  return rot % 2 === 0 ? { w: def.w, d: def.d } : { w: def.d, d: def.w };
}

/** Pre-placed fixtures: they stand in fixed spots and are unlocked by buying them (not in the build menu). */
export const FIXTURE_TYPES: readonly ObjectType[] = ['bar', 'fountain', 'aquarium', 'shelf'];
