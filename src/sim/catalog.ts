export type ObjectType = 'table2' | 'table4' | 'chair' | 'stove' | 'counter' | 'plant';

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
}

export const CATALOG: Readonly<Record<ObjectType, ObjectDef>> = {
  table2: { type: 'table2', icon: '🍽️', name: 'Tisch (2er)', cost: 120, w: 1, d: 1, seats: 2 },
  table4: { type: 'table4', icon: '🍽️', name: 'Tisch (4er)', cost: 200, w: 2, d: 1, seats: 4 },
  chair: { type: 'chair', icon: '🪑', name: 'Stuhl', cost: 40, w: 1, d: 1 },
  stove: { type: 'stove', icon: '🔥', name: 'Herd', cost: 600, w: 2, d: 1 },
  counter: { type: 'counter', icon: '🧾', name: 'Theke', cost: 250, w: 2, d: 1 },
  plant: { type: 'plant', icon: '🪴', name: 'Pflanze', cost: 30, w: 1, d: 1 },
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
