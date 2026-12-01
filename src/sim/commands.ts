import type { ObjectType, Rotation } from './catalog';
import type { SimState } from './state';
import { placeObject, sellObject, type PlaceError, type SellError } from './world';

/** Everything the UI may ask the simulation to do. */
export type Command =
  | { type: 'place'; object: ObjectType; x: number; z: number; rot: Rotation }
  | { type: 'sell'; id: number };

export type CommandError = PlaceError | SellError;
export type CommandResult = { ok: true; id?: number } | { ok: false; error: CommandError };

export function applyCommand(state: SimState, cmd: Command): CommandResult {
  switch (cmd.type) {
    case 'place':
      return placeObject(state, cmd.object, cmd.x, cmd.z, cmd.rot);
    case 'sell':
      return sellObject(state, cmd.id);
  }
}

/** German messages for command errors. */
export const ERROR_TEXT: Record<CommandError, string> = {
  outOfBounds: 'Passt nicht in den Raum',
  occupied: 'Platz ist belegt',
  reserved: 'Eingang muss frei bleiben',
  noCash: 'Nicht genug Geld',
  notFound: 'Objekt nicht gefunden',
  inUse: 'Wird gerade benutzt',
};
