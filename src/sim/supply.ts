import { deliUnlocked } from './contests';
import { t } from '../i18n';
/**
 * Ingredients and suppliers (P3a). Every recipe is made from a few ingredient
 * groups; for each group the player picks a supplier. A supplier sets the
 * quality and the price of that group. A dish's base quality and its cost are
 * the weighted mix of its groups (the main group counts most).
 */
import type { SimState } from './state';

export type SupplyGroup = 'veg' | 'meat' | 'dairy' | 'dry' | 'drinks';
export const SUPPLY_GROUPS: readonly SupplyGroup[] = ['veg', 'meat', 'dairy', 'dry', 'drinks'];

export const GROUP_INFO: Readonly<Record<SupplyGroup, { icon: string; name: string }>> = {
  veg: { icon: '🥕', name: t('Gemüse & Obst') },
  meat: { icon: '🥩', name: t('Fleisch & Geflügel') },
  dairy: { icon: '🧀', name: t('Milch, Käse & Eier') },
  dry: { icon: '🌾', name: t('Mehl, Nudeln & Reis') },
  drinks: { icon: '🍷', name: t('Getränke') },
};

export interface Supplier {
  /** 0 discount … 3 delicatessen. */
  tier: number;
  name: string;
  /** What makes this supplier different. */
  note: string;
  /** Base dish quality from this group. */
  quality: number;
  /** Price factor against the recipe's standard cost. */
  costFactor: number;
  /** Career level needed (top suppliers only deliver to known restaurants). */
  minLevel: number;
}

const TIER = [
  { quality: 0.38, costFactor: 0.65, minLevel: 1, note: t('Billig, schmeckt man aber') },
  { quality: 0.6, costFactor: 1, minLevel: 1, note: t('Solide Großhandelsware') },
  { quality: 0.8, costFactor: 1.45, minLevel: 1, note: t('Frisch aus der Region, Gäste schätzen das') },
  { quality: 0.95, costFactor: 2.1, minLevel: 3, note: t('Spitzenware, liefert erst ab Stufe 3') },
] as const;

/* i18n-keep-start – supplier names are proper names */
const NAMES: Record<SupplyGroup, [string, string, string, string]> = {
  veg: ['Spar-Kiste', 'Großmarkt Nord', 'Hof Sonnenfeld', 'Gärtnerei Lindqvist'],
  meat: ['Fleisch-Discount', 'Metzgerei Krämer', 'Weidehof Brandt', 'Maison Duroc'],
  dairy: ['Molkerei Günstig', 'Käsehandel Vogt', 'Alm-Käserei Hubert', 'Affinerie Lemaire'],
  dry: ['Vorratsprofi', 'Mühle Hansen', 'Pastificio Rossi', 'Reis & Korn Manufaktur'],
  drinks: ['Getränke-Lager', 'Getränke Becker', 'Weingut Sommer', 'Kellerei Aurelia'],
};
/* i18n-keep-end */

export function suppliers(group: SupplyGroup): Supplier[] {
  return TIER.map((x, tier) => ({ ...x, tier, name: NAMES[group][tier]! }));
}

export function supplierOf(state: SimState, group: SupplyGroup): Supplier {
  const tier = state.supply[group] ?? 1;
  return suppliers(group)[tier] ?? suppliers(group)[1]!;
}

/** Ingredient groups of each recipe, main group first (it counts 60 %, the rest share 40 %). */
const RECIPE_GROUPS: Readonly<Record<string, readonly SupplyGroup[]>> = {
  // Italian
  bruschetta: ['veg', 'dry'],
  minestrone: ['veg', 'dry'],
  caprese: ['dairy', 'veg'],
  pomodoro: ['dry', 'veg'],
  margherita: ['dry', 'dairy', 'veg'],
  lasagne: ['meat', 'dry', 'dairy'],
  risotto: ['dry', 'veg', 'dairy'],
  saltimbocca: ['meat'],
  tiramisu: ['dairy', 'dry'],
  pannacotta: ['dairy'],
  // German
  kartoffelsuppe: ['veg'],
  obazda: ['dairy', 'dry'],
  feldsalat: ['veg'],
  schnitzel: ['meat', 'veg', 'dry'],
  spaetzle: ['dry', 'dairy'],
  bratwurst: ['meat', 'veg'],
  roulade: ['meat', 'veg'],
  sauerbraten: ['meat', 'veg'],
  strudel: ['veg', 'dry'],
  kaiserschmarrn: ['dairy', 'dry'],
  // Asian
  fruehlingsrolle: ['veg', 'dry'],
  miso: ['veg'],
  edamame: ['veg'],
  wok: ['dry', 'veg', 'meat'],
  curry: ['veg', 'dry'],
  ramen: ['dry', 'meat', 'veg'],
  bibimbap: ['dry', 'veg', 'dairy'],
  ente: ['meat', 'veg'],
  mochi: ['dry'],
  mango: ['veg', 'dry'],
  // French
  zwiebelsuppe: ['veg', 'dairy', 'dry'],
  nicoise: ['veg', 'dairy'],
  pastete: ['meat', 'dry'],
  quiche: ['dairy', 'dry', 'meat'],
  croque: ['dry', 'dairy', 'meat'],
  ratatouille: ['veg'],
  coqauvin: ['meat', 'drinks', 'veg'],
  bourguignon: ['meat', 'drinks', 'veg'],
  creme: ['dairy'],
  mousse: ['dairy'],
  // Seasonal
  baerlauch: ['veg', 'dairy'],
  spargel: ['veg', 'dairy'],
  erdbeer: ['veg', 'dairy'],
  kuerbis: ['veg'],
  // Drinks
  limo: ['drinks'],
  vino: ['drinks'],
  espresso: ['drinks'],
  schorle: ['drinks'],
  bier: ['drinks'],
  kaffee: ['drinks'],
  eistee: ['drinks'],
  gruentee: ['drinks'],
  lychee: ['drinks'],
  citron: ['drinks'],
  rouge: ['drinks'],
  cafeaulait: ['drinks'],
  gluehwein: ['drinks'],
};

/** Ingredient groups of a recipe (drinks: the drinks group). */
export function recipeGroups(recipeId: string, course?: string): readonly SupplyGroup[] {
  return RECIPE_GROUPS[recipeId] ?? (course === 'drink' ? ['drinks'] : ['veg']);
}

function weights(groups: readonly SupplyGroup[]): [SupplyGroup, number][] {
  if (groups.length === 1) return [[groups[0]!, 1]];
  const rest = 0.4 / (groups.length - 1);
  return groups.map((g, i) => [g, i === 0 ? 0.6 : rest]);
}

/** Base quality (0..1) and price factor of a recipe from the chosen suppliers. */
export function supplyMix(state: SimState, recipeId: string, course?: string): { quality: number; costFactor: number } {
  let quality = 0;
  let costFactor = 0;
  for (const [g, w] of weights(recipeGroups(recipeId, course))) {
    const s = supplierOf(state, g);
    quality += s.quality * w;
    costFactor += s.costFactor * w;
  }
  return { quality, costFactor };
}

/** Average supplier tier over the groups the menu uses (0 discount … 3 delicatessen). */
export function supplyTier(state: SimState): number {
  let sum = 0;
  let n = 0;
  for (const m of state.menu) {
    for (const [g, w] of weights(recipeGroups(m.recipeId))) {
      sum += (state.supply[g] ?? 1) * w;
      n += w;
    }
  }
  if (n === 0) return SUPPLY_GROUPS.reduce((a, g) => a + (state.supply[g] ?? 1), 0) / SUPPLY_GROUPS.length;
  return sum / n;
}

/** How many dishes on the menu use a group. */
export function groupUse(state: SimState, group: SupplyGroup): number {
  return state.menu.filter((m) => recipeGroups(m.recipeId).includes(group)).length;
}

export type SupplyError = 'invalid' | 'levelLocked';

/** Delivers to you: level reached, or delicatessen unlocked early by a regional title (P3d). */
export function supplierOpen(state: SimState, s: Supplier): boolean {
  return state.career.level >= s.minLevel || (s.tier === 3 && deliUnlocked(state));
}

export function setSupplier(state: SimState, group: SupplyGroup, tier: number): SupplyError | null {
  const s = suppliers(group)[tier];
  if (!s || !SUPPLY_GROUPS.includes(group)) return 'invalid';
  if (!supplierOpen(state, s)) return 'levelLocked';
  state.supply[group] = tier;
  return null;
}

/** Every group at once (quick choice, story events). Groups without that supplier yet keep theirs. */
export function setAllSuppliers(state: SimState, tier: number): void {
  for (const g of SUPPLY_GROUPS) setSupplier(state, g, tier);
}

/** Groups raised to at least this tier (e.g. an investor brings premium contacts). */
export function raiseSuppliers(state: SimState, tier: number): void {
  for (const g of SUPPLY_GROUPS) if ((state.supply[g] ?? 1) < tier) state.supply[g] = tier;
}
