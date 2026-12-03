import { t } from '../i18n';
import type { Season } from './calendar';
/**
 * Game content: locations, cuisines with recipes, guest segments, marketing,
 * ingredient qualities and staff names. All names are original.
 */
import { TICKS_PER_SECOND } from './clock';

const S = TICKS_PER_SECOND;

// ---------------------------------------------------------------- Segments
export type Segment = 'budget' | 'normal' | 'gourmet';

export interface SegmentDef {
  id: Segment;
  name: string;
  icon: string;
  /** How strongly prices above "fair" hurt. */
  priceSensitivity: number;
  /** Expected dish quality 0..1. */
  qualityExpectation: number;
  /** Expected ambience 0..1. */
  ambienceExpectation: number;
  /** Chance to add a starter/dessert. */
  extraCourseChance: number;
  drinkChance: number;
  /** Weights of the satisfaction components (sum = 1). */
  weights: { service: number; food: number; price: number; ambience: number; variety: number };
}

export const SEGMENTS: Readonly<Record<Segment, SegmentDef>> = {
  budget: {
    id: 'budget',
    name: t('Sparfuchs'),
    icon: '🪙',
    priceSensitivity: 1.6,
    qualityExpectation: 0.35,
    ambienceExpectation: 0.1,
    extraCourseChance: 0.2,
    drinkChance: 0.6,
    weights: { service: 0.35, food: 0.2, price: 0.35, ambience: 0.03, variety: 0.07 },
  },
  normal: {
    id: 'normal',
    name: t('Stammgast'),
    icon: '🙂',
    priceSensitivity: 1.0,
    qualityExpectation: 0.55,
    ambienceExpectation: 0.25,
    extraCourseChance: 0.45,
    drinkChance: 0.75,
    weights: { service: 0.35, food: 0.3, price: 0.2, ambience: 0.08, variety: 0.07 },
  },
  gourmet: {
    id: 'gourmet',
    name: t('Feinschmecker'),
    icon: '🎩',
    priceSensitivity: 0.45,
    qualityExpectation: 0.78,
    ambienceExpectation: 0.5,
    extraCourseChance: 0.85,
    drinkChance: 0.95,
    weights: { service: 0.28, food: 0.37, price: 0.07, ambience: 0.2, variety: 0.08 },
  },
};
export const SEGMENT_IDS: Segment[] = ['budget', 'normal', 'gourmet'];

// ---------------------------------------------------------------- Locations
export type LocationId = 'uni' | 'hafen' | 'altstadt' | 'villen';

export interface LocationDef {
  id: LocationId;
  name: string;
  icon: string;
  description: string;
  rentPerDay: number;
  /** Multiplier on walk-in traffic. */
  traffic: number;
  /** Share of each guest segment (sums to 1). */
  mix: Record<Segment, number>;
  startCash: number;
}

export const LOCATIONS: Readonly<Record<LocationId, LocationDef>> = {
  uni: {
    id: 'uni',
    name: t('Uni-Viertel'),
    icon: '🎓',
    description: t('Günstige Miete, viele Studierende mit kleinem Budget.'),
    rentPerDay: 85,
    traffic: 1.15,
    mix: { budget: 0.65, normal: 0.3, gourmet: 0.05 },
    startCash: 3000,
  },
  hafen: {
    id: 'hafen',
    name: t('Hafenviertel'),
    icon: '⚓',
    description: t('Bunt gemischtes Publikum, solide Laufkundschaft.'),
    rentPerDay: 130,
    traffic: 1.0,
    mix: { budget: 0.4, normal: 0.48, gourmet: 0.12 },
    startCash: 3500,
  },
  altstadt: {
    id: 'altstadt',
    name: t('Altstadt'),
    icon: '🏰',
    description: t('Touristen und Genießer – teure Miete, viel Betrieb.'),
    rentPerDay: 200,
    traffic: 1.25,
    mix: { budget: 0.25, normal: 0.5, gourmet: 0.25 },
    startCash: 4500,
  },
  villen: {
    id: 'villen',
    name: t('Villenviertel'),
    icon: '🌳',
    description: t('Wenige, aber anspruchsvolle Gäste. Ambiente und Qualität zählen.'),
    rentPerDay: 240,
    traffic: 0.8,
    mix: { budget: 0.1, normal: 0.4, gourmet: 0.5 },
    startCash: 5500,
  },
};
export const LOCATION_IDS: LocationId[] = ['uni', 'hafen', 'altstadt', 'villen'];

// ---------------------------------------------------------------- Floor plans
export interface StructureBlock {
  x: number;
  z: number;
  w: number;
  d: number;
  kind: 'pillar' | 'wall' | 'chimney';
}

export type LayoutId = LocationId | 'open';

/** Each location has its own room shape inside the 12×16 main room. */
export const LAYOUTS: Readonly<Record<LayoutId, { name: string; blocks: StructureBlock[] }>> = {
  open: { name: t('Offener Raum'), blocks: [] },
  uni: {
    name: t('L-förmiges Ladenlokal'),
    blocks: [{ x: 9, z: 12, w: 3, d: 4, kind: 'wall' }],
  },
  hafen: {
    name: t('Alte Lagerhalle mit Säulen'),
    blocks: [
      { x: 4, z: 5, w: 1, d: 1, kind: 'pillar' },
      { x: 8, z: 5, w: 1, d: 1, kind: 'pillar' },
      { x: 4, z: 11, w: 1, d: 1, kind: 'pillar' },
      { x: 8, z: 11, w: 1, d: 1, kind: 'pillar' },
    ],
  },
  altstadt: {
    name: t('Gewölbe mit Kamin'),
    blocks: [
      { x: 8, z: 0, w: 2, d: 1, kind: 'chimney' },
      { x: 0, z: 13, w: 2, d: 3, kind: 'wall' },
    ],
  },
  villen: {
    name: t('Salon mit Säulen am Eingang'),
    blocks: [
      { x: 3, z: 12, w: 1, d: 1, kind: 'pillar' },
      { x: 9, z: 12, w: 1, d: 1, kind: 'pillar' },
      { x: 0, z: 15, w: 1, d: 1, kind: 'wall' },
      { x: 11, z: 15, w: 1, d: 1, kind: 'wall' },
    ],
  },
};

// ---------------------------------------------------------------- Recipes
export type Course = 'starter' | 'main' | 'dessert' | 'drink';
export const COURSES: Course[] = ['starter', 'main', 'dessert', 'drink'];
export const COURSE_NAMES: Record<Course, string> = {
  starter: t('Vorspeisen'),
  main: t('Hauptgerichte'),
  dessert: t('Desserts'),
  drink: t('Getränke'),
};

export interface Recipe {
  id: string;
  name: string;
  icon: string;
  course: Course;
  /** Fair price guests expect. */
  basePrice: number;
  /** Ingredient cost at standard quality. */
  cost: number;
  cookTicks: number;
  /** 1..5 – a chef below this skill cooks worse. */
  difficulty: number;
  /** Price to learn the recipe (0 = known from the start). */
  learnCost: number;
  /** Seasonal dish: only orderable in this season (B15). */
  season?: Season;
}

export type CuisineId = 'italian' | 'german' | 'asian' | 'french';

export interface CuisineDef {
  id: CuisineId;
  name: string;
  icon: string;
  description: string;
  recipes: Recipe[];
}

function r(
  id: string,
  name: string,
  icon: string,
  course: Course,
  basePrice: number,
  cost: number,
  cookSec: number,
  difficulty: number,
  known = false,
): Recipe {
  return {
    id,
    name,
    icon,
    course,
    basePrice,
    cost,
    cookTicks: Math.round(cookSec * S),
    difficulty,
    learnCost: known ? 0 : 120 + difficulty * 90,
  };
}

export const CUISINES: Readonly<Record<CuisineId, CuisineDef>> = {
  italian: {
    id: 'italian',
    name: t('Trattoria'),
    icon: '🍝',
    description: t('Italienisch – Pasta, Pizza, Antipasti.'),
    recipes: [
      r('bruschetta', t('Bruschetta'), '🍅', 'starter', 6, 1.5, 4, 1, true),
      r('minestrone', t('Minestrone'), '🥣', 'starter', 7, 1.8, 6, 2),
      r('caprese', t('Caprese'), '🧀', 'starter', 8, 2.6, 3, 1),
      r('pomodoro', t('Spaghetti Pomodoro'), '🍝', 'main', 12, 2.8, 9, 1, true),
      r('margherita', t('Pizza Margherita'), '🍕', 'main', 11, 2.5, 10, 2, true),
      r('lasagne', t('Lasagne'), '🫕', 'main', 15, 4, 14, 3),
      r('risotto', t('Pilz-Risotto'), '🍄', 'main', 17, 4.8, 15, 4),
      r('saltimbocca', t('Saltimbocca'), '🥩', 'main', 23, 7, 16, 5),
      r('tiramisu', t('Tiramisu'), '🍰', 'dessert', 7, 1.8, 4, 2, true),
      r('pannacotta', t('Panna Cotta'), '🍮', 'dessert', 6, 1.5, 3, 1),
      r('limo', t('Zitronenlimo'), '🍋', 'drink', 3.5, 0.6, 0, 1, true),
      r('vino', t('Hauswein'), '🍷', 'drink', 5, 1.3, 0, 1, true),
      r('espresso', t('Espresso'), '☕', 'drink', 2.5, 0.4, 0, 1),
    ],
  },
  german: {
    id: 'german',
    name: t('Wirtshaus'),
    icon: '🥨',
    description: t('Deutsch – deftig, ehrlich, große Portionen.'),
    recipes: [
      r('kartoffelsuppe', t('Kartoffelsuppe'), '🥣', 'starter', 6, 1.4, 5, 1, true),
      r('obazda', t('Brezel mit Obazda'), '🥨', 'starter', 7, 1.8, 3, 1),
      r('feldsalat', t('Feldsalat'), '🥗', 'starter', 7, 2.2, 3, 2),
      r('schnitzel', t('Schnitzel mit Pommes'), '🍖', 'main', 15, 4, 12, 2, true),
      r('spaetzle', t('Käsespätzle'), '🧀', 'main', 12, 2.6, 10, 1, true),
      r('bratwurst', t('Bratwurst mit Kraut'), '🌭', 'main', 11, 2.8, 8, 1),
      r('roulade', t('Rinderroulade'), '🥩', 'main', 19, 5.5, 16, 4),
      r('sauerbraten', t('Sauerbraten'), '🍲', 'main', 21, 6.2, 17, 5),
      r('strudel', t('Apfelstrudel'), '🥧', 'dessert', 7, 1.7, 5, 2, true),
      r('kaiserschmarrn', t('Kaiserschmarrn'), '🥞', 'dessert', 8, 1.9, 6, 3),
      r('schorle', t('Apfelschorle'), '🍏', 'drink', 3.5, 0.6, 0, 1, true),
      r('bier', t('Helles'), '🍺', 'drink', 4.5, 1.1, 0, 1, true),
      r('kaffee', t('Filterkaffee'), '☕', 'drink', 2.5, 0.4, 0, 1),
    ],
  },
  asian: {
    id: 'asian',
    name: t('Garküche'),
    icon: '🍜',
    description: t('Asiatisch – Wok, Nudeln, Curry.'),
    recipes: [
      r('fruehlingsrolle', t('Frühlingsrollen'), '🥟', 'starter', 6, 1.4, 5, 1, true),
      r('miso', t('Miso-Suppe'), '🥣', 'starter', 5, 1.1, 4, 1),
      r('edamame', t('Edamame'), '🫛', 'starter', 5, 1.2, 3, 1),
      r('wok', t('Gebratene Nudeln'), '🍜', 'main', 11, 2.6, 8, 1, true),
      r('curry', t('Gemüse-Curry'), '🍛', 'main', 13, 3, 11, 2, true),
      r('ramen', t('Ramen'), '🍥', 'main', 15, 4, 15, 3),
      r('bibimbap', t('Reisschale'), '🍚', 'main', 14, 3.6, 12, 3),
      r('ente', t('Knusprige Ente'), '🦆', 'main', 22, 7, 18, 5),
      r('mochi', t('Mochi'), '🍡', 'dessert', 6, 1.4, 3, 2, true),
      r('mango', t('Mango mit Klebreis'), '🥭', 'dessert', 7, 1.8, 5, 3),
      r('eistee', t('Eistee'), '🧋', 'drink', 3.5, 0.6, 0, 1, true),
      r('gruentee', t('Grüner Tee'), '🍵', 'drink', 3, 0.4, 0, 1, true),
      r('lychee', t('Lychee-Limo'), '🥤', 'drink', 4, 0.8, 0, 1),
    ],
  },
  french: {
    id: 'french',
    name: t('Bistro'),
    icon: '🥐',
    description: t('Französisch – raffiniert, für Genießer.'),
    recipes: [
      r('zwiebelsuppe', t('Zwiebelsuppe'), '🧅', 'starter', 7, 1.6, 6, 2, true),
      r('nicoise', t('Salade Niçoise'), '🥗', 'starter', 9, 2.8, 4, 2),
      r('pastete', t('Landpastete'), '🍞', 'starter', 10, 3, 3, 3),
      r('quiche', t('Quiche Lorraine'), '🥧', 'main', 13, 3, 11, 2, true),
      r('croque', t('Croque Monsieur'), '🥪', 'main', 11, 2.6, 7, 1, true),
      r('ratatouille', t('Ratatouille'), '🍆', 'main', 14, 3.2, 13, 3),
      r('coqauvin', t('Huhn in Rotwein'), '🍗', 'main', 20, 6, 17, 4),
      r('bourguignon', t('Rindereintopf'), '🥘', 'main', 24, 7.5, 19, 5),
      r('creme', 'Crème brûlée', '🍮', 'dessert', 8, 1.8, 5, 3, true),
      r('mousse', t('Mousse au Chocolat'), '🍫', 'dessert', 7, 1.8, 4, 2),
      r('citron', t('Citron pressé'), '🍋', 'drink', 4, 0.7, 0, 1, true),
      r('rouge', t('Rotwein'), '🍷', 'drink', 6, 1.6, 0, 1, true),
      r('cafeaulait', t('Milchkaffee'), '☕', 'drink', 3, 0.5, 0, 1),
    ],
  },
};
export const CUISINE_IDS: CuisineId[] = ['italian', 'german', 'asian', 'french'];

/** Seasonal dishes – every kitchen can learn them; guests only order them in season. */
export const SEASONAL_RECIPES: readonly Recipe[] = [
  { ...r('baerlauch', t('Bärlauch-Suppe'), '🌿', 'starter', 8, 1.8, 5, 2), season: 'spring' },
  { ...r('spargel', t('Spargel mit Sauce'), '🥬', 'main', 19, 6, 9, 3), season: 'spring' },
  { ...r('erdbeer', t('Erdbeer-Becher'), '🍓', 'dessert', 7, 1.8, 3, 1), season: 'summer' },
  { ...r('kuerbis', t('Kürbissuppe'), '🎃', 'starter', 7, 1.5, 6, 2), season: 'autumn' },
  { ...r('gluehwein', t('Glühwein'), '🍷', 'drink', 5, 1, 2, 1), season: 'winter' },
];
for (const c of Object.values(CUISINES)) c.recipes.push(...SEASONAL_RECIPES);

export function recipeById(cuisine: CuisineId, id: string): Recipe | undefined {
  return CUISINES[cuisine].recipes.find((x) => x.id === id);
}

// ---------------------------------------------------------------- Ingredients
export interface IngredientLevel {
  name: string;
  /** Base dish quality from ingredients. */
  quality: number;
  costFactor: number;
}
export const INGREDIENTS: readonly IngredientLevel[] = [
  { name: t('Einfach'), quality: 0.38, costFactor: 0.65 },
  { name: t('Standard'), quality: 0.6, costFactor: 1 },
  { name: t('Premium'), quality: 0.84, costFactor: 1.6 },
];

// ---------------------------------------------------------------- Marketing
export type CampaignId = 'flyer' | 'social' | 'newspaper' | 'radio' | 'gourmetMag';

export interface CampaignDef {
  id: CampaignId;
  name: string;
  icon: string;
  description: string;
  costPerDay: number;
  /** Additive traffic strength (combined with diminishing returns). */
  traffic: number;
  /** Shifts the guest mix toward these segments (added before renormalising). */
  mixShift: Partial<Record<Segment, number>>;
}

/** Advertising channels – any combination can run at once. */
export const CAMPAIGNS: readonly CampaignDef[] = [
  {
    id: 'flyer',
    name: t('Flyer'),
    icon: '📄',
    description: t('Günstig, erreicht vor allem Sparfüchse in der Nachbarschaft.'),
    costPerDay: 25,
    traffic: 0.14,
    mixShift: { budget: 0.15 },
  },
  {
    id: 'social',
    name: t('Social Media'),
    icon: '📱',
    description: t('Fotos vom Essen – zieht junges, gemischtes Publikum an.'),
    costPerDay: 45,
    traffic: 0.2,
    mixShift: { budget: 0.08, normal: 0.08 },
  },
  {
    id: 'newspaper',
    name: t('Zeitungsanzeige'),
    icon: '📰',
    description: t('Solide Reichweite bei Stammgästen.'),
    costPerDay: 75,
    traffic: 0.26,
    mixShift: { normal: 0.15 },
  },
  {
    id: 'radio',
    name: t('Radiospot'),
    icon: '📻',
    description: t('Große Reichweite quer durch alle Gästetypen.'),
    costPerDay: 150,
    traffic: 0.42,
    mixShift: {},
  },
  {
    id: 'gourmetMag',
    name: t('Gourmet-Magazin'),
    icon: '🍷',
    description: t('Wenig zusätzliche Gäste, aber viele Feinschmecker.'),
    costPerDay: 110,
    traffic: 0.1,
    mixShift: { gourmet: 0.3 },
  },
];

export type PromotionId = 'happyHour' | 'lunch' | 'loyalty';

export interface PromotionDef {
  id: PromotionId;
  name: string;
  icon: string;
  description: string;
  /** Active hours [from, to) in in-game time, or null for all day. */
  hours: [number, number] | null;
  /** Price factor for affected courses while active. */
  discount: number;
  courses: Course[] | 'all';
  /** Arrival multiplier while active. */
  traffic: number;
  mixShift: Partial<Record<Segment, number>>;
  /** Flat satisfaction bonus for guests (loyalty). */
  satisfaction: number;
}

/** Special offers – lower prices during set hours in exchange for more guests. */
export const PROMOTIONS: readonly PromotionDef[] = [
  {
    id: 'lunch',
    name: t('Mittagsmenü'),
    icon: '🕛',
    description: t('11–14 Uhr: Hauptgerichte 15 % günstiger, mittags deutlich mehr Andrang.'),
    hours: [11, 14],
    discount: 0.85,
    courses: ['main'],
    traffic: 1.4,
    mixShift: { budget: 0.15 },
    satisfaction: 0,
  },
  {
    id: 'happyHour',
    name: t('Happy Hour'),
    icon: '🍹',
    description: t('17–19 Uhr: Getränke 30 % günstiger, Feierabend-Andrang.'),
    hours: [17, 19],
    discount: 0.7,
    courses: ['drink'],
    traffic: 1.5,
    mixShift: { normal: 0.1 },
    satisfaction: 0,
  },
  {
    id: 'loyalty',
    name: t('Stammkundenkarte'),
    icon: '💳',
    description: t('Ganztägig 5 % Rabatt auf alles – Gäste sind zufriedener und kommen eher wieder.'),
    hours: null,
    discount: 0.95,
    courses: 'all',
    traffic: 1.06,
    mixShift: {},
    satisfaction: 0.05,
  },
];

// ---------------------------------------------------------------- Looks
export type ThemeId = 'landhaus' | 'modern' | 'retro' | 'nacht';
export const THEMES: Readonly<Record<ThemeId, { name: string; icon: string; description: string }>> = {
  landhaus: { name: t('Landhaus'), icon: '🌾', description: t('Warmes Holz, Terrakotta, gemütlich.') },
  modern: { name: t('Modern'), icon: '🏙️', description: t('Hell, klar, kühle Akzente.') },
  retro: { name: t('Retro-Diner'), icon: '🎸', description: t('Mint, Kirschrot, Schachbrett.') },
  nacht: { name: t('Nachtbar'), icon: '🌙', description: t('Dunkelblau und Gold, edel.') },
};
export const THEME_IDS: ThemeId[] = ['landhaus', 'modern', 'retro', 'nacht'];

// ---------------------------------------------------------------- Names
// Names stay as they are in every language (i18n-keep-start).
export const FIRST_NAMES = [
  'Anna', 'Ben', 'Clara', 'David', 'Elif', 'Finn', 'Greta', 'Hakan', 'Ida', 'Jonas', 'Kira', 'Luca',
  'Mara', 'Niklas', 'Olga', 'Paul', 'Rosa', 'Sami', 'Tilda', 'Umut', 'Vera', 'Wim', 'Yara', 'Zoe',
];
export const LAST_NAMES = [
  'Albers', 'Brandt', 'Conti', 'Dietz', 'Engel', 'Fuchs', 'Graf', 'Hahn', 'Iversen', 'Jung', 'Keller',
  'Lorenz', 'Meyer', 'Nowak', 'Ochs', 'Peters', 'Quast', 'Roth', 'Sommer', 'Thiel', 'Ulrich', 'Voigt',
  'Wolf', 'Yilmaz', 'Ziegler',
];

/** Restaurant name suggestions for the onboarding. */
export const NAME_SUGGESTIONS: Record<CuisineId, string[]> = {
  italian: ['Trattoria Sole', 'Da Lina', 'Pasta Pronto'],
  german: ['Zum Goldenen Löffel', 'Wirtshaus Linde', 'Brotzeit'],
  asian: ['Wok & Roll', 'Nudelhaus Mei', 'Bambusgarten'],
  french: ['Bistro Lumière', 'Chez Margot', 'Le Petit Coin'],
};
// i18n-keep-end
