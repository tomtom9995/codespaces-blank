import type { ObjectType, Rotation } from './catalog';
import type { StaffRole } from './config';
import { startNextDay } from './economy';
import { MAX_PRICE, MIN_PRICE } from './menu';
import { fireStaff, hireStaff } from './staff';
import type { SimState } from './state';
import { placeObject, sellObject, type PlaceError, type SellError } from './world';

/** Everything the UI may ask the simulation to do. */
export type Command =
  | { type: 'place'; object: ObjectType; x: number; z: number; rot: Rotation }
  | { type: 'sell'; id: number }
  | { type: 'hire'; role: StaffRole }
  | { type: 'fire'; id: number }
  | { type: 'setPrice'; dish: string; price: number }
  | { type: 'startDay' };

export type CommandError = PlaceError | SellError | 'staffLimit' | 'invalid';
export type CommandResult = { ok: true; id?: number } | { ok: false; error: CommandError };

export function applyCommand(state: SimState, cmd: Command): CommandResult {
  switch (cmd.type) {
    case 'place':
      return placeObject(state, cmd.object, cmd.x, cmd.z, cmd.rot);
    case 'sell':
      return sellObject(state, cmd.id);
    case 'hire': {
      const s = hireStaff(state, cmd.role);
      return s ? { ok: true, id: s.id } : { ok: false, error: 'staffLimit' };
    }
    case 'fire':
      return fireStaff(state, cmd.id) ? { ok: true } : { ok: false, error: 'notFound' };
    case 'setPrice': {
      const d = state.menu.find((m) => m.id === cmd.dish);
      if (!d) return { ok: false, error: 'notFound' };
      d.price = Math.max(MIN_PRICE, Math.min(MAX_PRICE, Math.round(cmd.price)));
      return { ok: true };
    }
    case 'startDay':
      return startNextDay(state) ? { ok: true } : { ok: false, error: 'invalid' };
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
  staffLimit: 'Mehr Personal passt nicht',
  invalid: 'Gerade nicht möglich',
};
