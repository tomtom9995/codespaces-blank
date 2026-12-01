import type { ThemeId } from '../sim/content';

/** Palette shared by all procedural meshes; `applyTheme` swaps the themeable colours. */
export const PALETTE = {
  background: 0xf6e7d4,
  floorA: 0xf3d9b8,
  floorB: 0xeccba4,
  wall: 0xf7efe3,
  wallTrim: 0xd99b7b,
  base: 0xc98a63,
  ground: 0xe9d6bf,
  select: 0xffffff,
  sun: 0xfff1de,
  sky: 0xfff6ea,
  groundLight: 0xd8b89a,
  wood: 0xc68b5e,
  woodDark: 0x9c6844,
  tableTop: 0xf6e3c9,
  cloth: 0xfffaf2,
  seat: 0xe57c6b,
  steel: 0xc3ccd3,
  steelDark: 0x5b6168,
  burner: 0xe5634f,
  counter: 0x9cc8b8,
  counterTop: 0xfaf3e8,
  pot: 0xd77f5b,
  leaf: 0x7fb77e,
  leafDark: 0x5c9a63,
  skin: 0xf2c9a5,
  door: 0xb9e0d2,
  ghostOk: 0x5fd18a,
  ghostBad: 0xf0605a,
  glass: 0x9fd3e6,
  water: 0x6fb7e0,
  stone: 0xd9d2c5,
  books: 0x8a5a44,
  lampShade: 0xfff0c8,
};

/** Shirt colours for guest groups. */
export const GUEST_COLORS = [0x8fb8de, 0xf2a7a0, 0xb5d99c, 0xf6d186, 0xc6a8e0, 0x9fd8d3, 0xf0b27a] as const;


type Themeable = 'background' | 'floorA' | 'floorB' | 'wall' | 'wallTrim' | 'base' | 'wood' | 'woodDark' | 'tableTop' | 'cloth' | 'seat' | 'counter' | 'counterTop' | 'groundLight' | 'sky';

const THEME_COLORS: Record<ThemeId, Record<Themeable, number>> = {
  landhaus: {
    background: 0xf6e7d4, floorA: 0xf3d9b8, floorB: 0xeccba4, wall: 0xf7efe3, wallTrim: 0xd99b7b, base: 0xc98a63,
    wood: 0xc68b5e, woodDark: 0x9c6844, tableTop: 0xf6e3c9, cloth: 0xfffaf2, seat: 0xe57c6b, counter: 0x9cc8b8,
    counterTop: 0xfaf3e8, groundLight: 0xd8b89a, sky: 0xfff6ea,
  },
  modern: {
    background: 0xeef2f4, floorA: 0xe9edf0, floorB: 0xdde3e8, wall: 0xfafbfc, wallTrim: 0x7fb8c4, base: 0x9aa6b0,
    wood: 0xb9c2c9, woodDark: 0x7d8790, tableTop: 0xffffff, cloth: 0xf4f7f9, seat: 0x5fa8b8, counter: 0x4f5d6a,
    counterTop: 0xf4f7f9, groundLight: 0xc9d2d8, sky: 0xf6fbff,
  },
  retro: {
    background: 0xf4ece3, floorA: 0xfafafa, floorB: 0x4a4a52, wall: 0xe9f6f1, wallTrim: 0xe0525a, base: 0xc2464e,
    wood: 0x9fd8c8, woodDark: 0x6fb8a6, tableTop: 0xfdfdfd, cloth: 0xffe9e9, seat: 0xe0525a, counter: 0xe0525a,
    counterTop: 0xfafafa, groundLight: 0xd8c9c0, sky: 0xfff8f0,
  },
  nacht: {
    background: 0x1f2238, floorA: 0x3b4266, floorB: 0x333959, wall: 0x2a2f4a, wallTrim: 0xd4af5a, base: 0x181b2e,
    wood: 0x6a5240, woodDark: 0x4a382c, tableTop: 0x2f3452, cloth: 0xf3ead6, seat: 0xd4af5a, counter: 0x3d4670,
    counterTop: 0xe8dcc0, groundLight: 0x3a3550, sky: 0xc9cdf0,
  },
};

/** Applies a look before any mesh is built. */
export function applyTheme(theme: ThemeId): void {
  Object.assign(PALETTE, THEME_COLORS[theme]);
}

/** CSS colours for the onboarding swatches. */
export function themeSwatches(theme: ThemeId): string[] {
  const c = THEME_COLORS[theme];
  return [c.floorA, c.floorB, c.wall, c.seat, c.wood, c.counter].map((v) => `#${v.toString(16).padStart(6, '0')}`);
}

export function themeBackground(theme: ThemeId): string {
  return `#${THEME_COLORS[theme].background.toString(16).padStart(6, '0')}`;
}
