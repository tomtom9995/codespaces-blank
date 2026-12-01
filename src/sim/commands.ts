import type { ObjectType, Rotation } from './catalog';
import type { StaffRole } from './config';
import { CAMPAIGNS, INGREDIENTS, PROMOTIONS, type CampaignId, type PromotionId } from './content';
import { startNextDay } from './economy';
import { MAX_PRICE, MIN_PRICE, addToMenu, learnRecipe, removeFromMenu, type MenuError } from './menu';
import { fireStaff, hireCandidate, hireStaff, raiseWage } from './staff';
import type { SimState } from './state';
import { placeObject, sellObject, type PlaceError, type SellError } from './world';

/** Everything the UI may ask the simulation to do. */
export type Command =
  | { type: 'place'; object: ObjectType; x: number; z: number; rot: Rotation }
  | { type: 'sell'; id: number }
  | { type: 'hire'; role: StaffRole }
  | { type: 'hireCandidate'; id: number }
  | { type: 'fire'; id: number }
  | { type: 'raise'; id: number }
  | { type: 'setPrice'; dish: string; price: number }
  | { type: 'learnRecipe'; id: string }
  | { type: 'addToMenu'; id: string }
  | { type: 'removeFromMenu'; id: string }
  | { type: 'setIngredients'; level: number }
  | { type: 'toggleCampaign'; id: CampaignId }
  | { type: 'togglePromotion'; id: PromotionId }
  | { type: 'startDay' };

export type CommandError = PlaceError | SellError | MenuError | 'staffLimit' | 'invalid';
export type CommandResult = { ok: true; id?: number } | { ok: false; error: CommandError };

const fail = (error: CommandError): CommandResult => ({ ok: false, error });
const done = (err: MenuError | null): CommandResult => (err ? fail(err) : { ok: true });

export function applyCommand(state: SimState, cmd: Command): CommandResult {
  switch (cmd.type) {
    case 'place':
      return placeObject(state, cmd.object, cmd.x, cmd.z, cmd.rot);
    case 'sell':
      return sellObject(state, cmd.id);
    case 'hire': {
      const s = hireStaff(state, cmd.role);
      return s ? { ok: true, id: s.id } : fail('staffLimit');
    }
    case 'hireCandidate': {
      const s = hireCandidate(state, cmd.id);
      return typeof s === 'string' ? fail(s) : { ok: true, id: s.id };
    }
    case 'fire':
      return fireStaff(state, cmd.id) ? { ok: true } : fail('notFound');
    case 'raise':
      return raiseWage(state, cmd.id) ? { ok: true } : fail('notFound');
    case 'setPrice': {
      const d = state.menu.find((m) => m.recipeId === cmd.dish);
      if (!d) return fail('notFound');
      d.price = Math.max(MIN_PRICE, Math.min(MAX_PRICE, Math.round(cmd.price * 2) / 2));
      return { ok: true };
    }
    case 'learnRecipe':
      return done(learnRecipe(state, cmd.id));
    case 'addToMenu':
      return done(addToMenu(state, cmd.id));
    case 'removeFromMenu':
      return done(removeFromMenu(state, cmd.id));
    case 'setIngredients':
      if (!INGREDIENTS[cmd.level]) return fail('invalid');
      state.ingredientLevel = cmd.level;
      return { ok: true };
    case 'toggleCampaign': {
      if (!CAMPAIGNS.some((c) => c.id === cmd.id)) return fail('invalid');
      const on = state.campaigns.includes(cmd.id);
      state.campaigns = on ? state.campaigns.filter((x) => x !== cmd.id) : [...state.campaigns, cmd.id];
      return { ok: true };
    }
    case 'togglePromotion': {
      if (!PROMOTIONS.some((p) => p.id === cmd.id)) return fail('invalid');
      const on = state.promotions.includes(cmd.id);
      state.promotions = on ? state.promotions.filter((x) => x !== cmd.id) : [...state.promotions, cmd.id];
      return { ok: true };
    }
    case 'startDay':
      return startNextDay(state) ? { ok: true } : fail('invalid');
  }
}

/** German messages for command errors. */
export const ERROR_TEXT: Record<CommandError, string> = {
  outOfBounds: 'Passt nicht in den Raum',
  occupied: 'Platz ist belegt',
  reserved: 'Eingang muss frei bleiben',
  noCash: 'Nicht genug Geld',
  notFound: 'Nicht gefunden',
  inUse: 'Wird gerade benutzt',
  staffLimit: 'Mehr Personal dieser Art passt nicht',
  invalid: 'Gerade nicht möglich',
  menuFull: 'Die Karte ist voll (max. 8 Gerichte)',
  known: 'Rezept schon bekannt',
  lastMain: 'Mindestens ein Hauptgericht muss bleiben',
};
