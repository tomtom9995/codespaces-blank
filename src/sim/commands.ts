import { fillArea } from './fill';
import { upgradeObject, upgradeTableware } from './furnish';
import { t } from '../i18n';
import { setPayment } from './payment';
import { CATALOG, type ObjectType, type Rotation } from './catalog';
import type { StaffRole } from './config';
import { CAMPAIGNS, PROMOTIONS, type CampaignId, type LocationId, type PromotionId } from './content';
import { startNextDay } from './economy';
import { setSpecial, type SpecialError } from './special';
import { openBranch, setManager, switchBranch, transfer, type BranchError, type ManagerLevel } from './branches';
import { decide } from './story';
import {
  buildClub,
  buildGarden,
  buildTerrace,
  digCellar,
  openAnnex,
  setClub,
  setHours,
  setTipPolicy,
  upgradeAnnex,
  setCafeWorker,
  type ExpansionError,
} from './expansion';
import { MAX_PRICE, MIN_PRICE, addToMenu, learnRecipe, removeFromMenu, type MenuError } from './menu';
import { fireStaff, hireCandidate, hireStaff, raiseWage, sendOnBreak, talkTo, type TalkAction } from './staff';
import type { AnnexKind, ClubConcept, ClubNights, LoanProductId, PaymentMode, SimState, TipPolicy } from './state';
import { repayLoan, takeLoan, type LoanError } from './bank';
import { acceptDeal, cancelContract, type DealError } from './deals';
import { startLeaving } from './guests';
import { unlockFixture, type FixtureError } from './fixtures';
import { cancelDelivery, setDeliveryPaused, signDelivery } from './delivery';
import { bookCourse } from './training';
import { autoArrange, type ArrangeStyle } from './arrange';
import { planTables, setPlanDay, setShift, suggestPlan, type DayPlan, type Shift } from './shifts';
import { MOVE_LEVEL, planMove, type MoveId } from './relocation';
import { LEVELS, levelInfo, pathToLevel, remainingPath, unlockLevel } from './career';
import { hasBackroom } from './zones';
import {
  blockedObjects,
  ensurePass,
  moveGroup,
  moveGroupOf,
  placeObject,
  placeSet,
  sellObject,
  undoPlacement,
  type PlaceError,
  type SellError,
  type SetId,
  stoveSpot,
} from './world';
import { setAllSuppliers, setSupplier, type SupplyGroup } from './supply';

/** Everything the UI may ask the simulation to do. */
export type Command =
  | { type: 'place'; object: ObjectType; x: number; z: number; rot: Rotation }
  | { type: 'sell'; id: number }
  | { type: 'placeSet'; set: SetId; x: number; z: number; rot: Rotation }
  | { type: 'upgrade'; id: number }
  | { type: 'upgradeTableware' }
  | { type: 'fillArea'; x: number; z: number }
  | { type: 'move'; id: number; x: number; z: number; rot: Rotation }
  | { type: 'undoPlace'; ids: number[] }
  | { type: 'hire'; role: StaffRole }
  | { type: 'hireCandidate'; id: number; withStove?: boolean }
  | { type: 'fire'; id: number }
  | { type: 'raise'; id: number }
  | { type: 'talkTo'; id: number; action: TalkAction }
  | { type: 'sendBreak'; id: number }
  | { type: 'takeLoan'; product: LoanProductId }
  | { type: 'repayLoan'; id: number }
  | { type: 'acceptDeal'; id: number }
  | { type: 'unlockFixture'; id: number }
  | { type: 'signDelivery' }
  | { type: 'autoArrange'; style?: ArrangeStyle }
  | { type: 'setShift'; id: number; shift: Shift }
  | { type: 'setPlanDay'; id: number; weekday: number; plan: DayPlan }
  | { type: 'suggestPlan' }
  | { type: 'relocate'; to: MoveId | null }
  | { type: 'bookCourse'; staffId: number; course: string }
  | { type: 'pauseDelivery'; paused: boolean }
  | { type: 'cancelDelivery' }
  | { type: 'cancelDeal'; id: number }
  | { type: 'setPrice'; dish: string; price: number }
  | { type: 'learnRecipe'; id: string }
  | { type: 'addToMenu'; id: string }
  | { type: 'removeFromMenu'; id: string }
  | { type: 'setIngredients'; level: number }
  | { type: 'setSupplier'; group: SupplyGroup; tier: number }
  | { type: 'toggleCampaign'; id: CampaignId }
  | { type: 'togglePromotion'; id: PromotionId }
  | { type: 'setHours'; open: number; close: number }
  | { type: 'setTipPolicy'; policy: TipPolicy }
  | { type: 'setPayment'; mode: PaymentMode }
  | { type: 'buildTerrace' }
  | { type: 'buildGarden' }
  | { type: 'openAnnex'; kind: AnnexKind }
  | { type: 'upgradeAnnex' }
  | { type: 'cafeWorker'; id: number | null }
  | { type: 'digCellar' }
  | { type: 'buildClub' }
  | { type: 'setClub'; nights: ClubNights; concept?: ClubConcept }
  | { type: 'decide'; option: number }
  | { type: 'startDay' }
  | { type: 'setSpecial'; recipeId: string | null }
  | { type: 'openBranch'; location: LocationId }
  | { type: 'switchBranch'; id: number }
  | { type: 'setManager'; id: number; level: ManagerLevel }
  | { type: 'branchTransfer'; id: number; amount: number };

export type CommandError = PlaceError | SellError | MenuError | ExpansionError | 'staffLimit' | 'invalid' | 'breakUsed' | LoanError | DealError | FixtureError | 'arrangeBusy' | 'arrangeNoGain' | BranchError | SpecialError | 'talkedToday' | 'dayOffTaken' | 'noStoveSpot' | 'notUpgradable' | 'tierLocked' | 'noSpace';
export type CommandResult = { ok: true; id?: number; ids?: number[] } | { ok: false; error: CommandError };

const fail = (error: CommandError): CommandResult => ({ ok: false, error });
const done = (err: MenuError | ExpansionError | null): CommandResult => (err ? fail(err) : { ok: true });

export function applyCommand(state: SimState, cmd: Command): CommandResult {
  switch (cmd.type) {
    case 'place': {
      if (CATALOG[cmd.object].retired) return fail('invalid');
      const r = placeObject(state, cmd.object, cmd.x, cmd.z, cmd.rot);
      // The first stove brings its kitchen pass.
      if (r.ok && cmd.object === 'stove') ensurePass(state);
      return r;
    }
    case 'sell':
      freeIfBlocked(state, cmd.id);
      return sellObject(state, cmd.id);
    case 'upgrade':
      return upgradeObject(state, cmd.id);
    case 'upgradeTableware':
      return upgradeTableware(state);
    case 'fillArea': {
      const r = fillArea(state, cmd.x, cmd.z);
      return r.ok ? { ok: true, ids: r.ids, id: r.tables } : fail(r.error);
    }
    case 'placeSet':
      return placeSet(state, cmd.set, cmd.x, cmd.z, cmd.rot);
    case 'move':
      // A table takes its chairs along.
      for (const id of moveGroupOf(state, cmd.id)) freeIfBlocked(state, id);
      return moveGroup(state, cmd.id, cmd.x, cmd.z, cmd.rot);
    case 'undoPlace':
      return undoPlacement(state, cmd.ids);
    case 'hire': {
      const s = hireStaff(state, cmd.role);
      return s ? { ok: true, id: s.id } : fail('staffLimit');
    }
    case 'hireCandidate': {
      if (cmd.withStove) {
        // Hire a cook and buy the stove they need in one go.
        const spot = stoveSpot(state);
        if (!spot) return fail('noStoveSpot');
        const c = state.candidates.find((x) => x.id === cmd.id);
        if (state.cash < CATALOG.stove.cost + (c?.wage ?? 0)) return fail('noCash');
      }
      const s = hireCandidate(state, cmd.id);
      if (typeof s === 'string') return fail(s);
      if (cmd.withStove) {
        const spot = stoveSpot(state)!;
        placeObject(state, 'stove', spot.x, spot.z, 0);
        ensurePass(state);
      }
      return { ok: true, id: s.id };
    }
    case 'fire':
      return fireStaff(state, cmd.id) ? { ok: true } : fail('notFound');
    case 'talkTo': {
      const r = talkTo(state, cmd.id, cmd.action);
      if (r === 'better') return { ok: true, id: 1 };
      if (r === 'noChange') return { ok: true, id: 0 };
      return fail(r);
    }
    case 'raise':
      return raiseWage(state, cmd.id) ? { ok: true } : fail('notFound');
    case 'takeLoan': {
      const r = takeLoan(state, cmd.product);
      return typeof r === 'string' ? fail(r) : { ok: true, id: r.id };
    }
    case 'repayLoan': {
      const r = repayLoan(state, cmd.id);
      return r === true ? { ok: true } : fail(r);
    }
    case 'relocate': {
      const r = planMove(state, cmd.to);
      return r === true ? { ok: true } : fail(r);
    }
    case 'setShift':
      return setShift(state, cmd.id, cmd.shift) ? { ok: true } : fail('notFound');
    case 'setPlanDay':
      return setPlanDay(state, cmd.id, cmd.weekday, cmd.plan) ? { ok: true } : fail('notFound');
    case 'suggestPlan': {
      // ids = people the team is too small to give a day off.
      return { ok: true, ids: suggestPlan(state, planTables(state)) };
    }
    case 'bookCourse': {
      const r = bookCourse(state, cmd.staffId, cmd.course);
      return r === true ? { ok: true } : fail(r);
    }
    case 'autoArrange': {
      const r = autoArrange(state, cmd.style ?? 'compact');
      if (r === 'busy') {
        // Guests at the tables: tidy up tonight instead.
        state.plannedTidy = true;
        state.tidyStyle = cmd.style ?? 'compact';
        return { ok: true, id: -1 };
      }
      if (r === 'noSpace') return fail('arrangeNoGain');
      return { ok: true, id: r.roomAfter - r.roomBefore };
    }
    case 'signDelivery': {
      const r = signDelivery(state);
      return r === true ? { ok: true } : fail(r);
    }
    case 'pauseDelivery': {
      const r = setDeliveryPaused(state, cmd.paused);
      return r === true ? { ok: true } : fail(r);
    }
    case 'cancelDelivery': {
      const r = cancelDelivery(state);
      return r === true ? { ok: true } : fail(r);
    }
    case 'unlockFixture': {
      const r = unlockFixture(state, cmd.id);
      return r === true ? { ok: true } : fail(r);
    }
    case 'acceptDeal': {
      const r = acceptDeal(state, cmd.id);
      return typeof r === 'string' ? fail(r) : { ok: true, id: r.id };
    }
    case 'cancelDeal': {
      const r = cancelContract(state, cmd.id);
      return r === true ? { ok: true } : fail(r);
    }
    case 'sendBreak': {
      const r = sendOnBreak(state, cmd.id);
      return r === 'ok' ? { ok: true } : fail(r === 'used' ? 'breakUsed' : 'notFound');
    }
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
      // Quick choice: every group to this tier (where already available).
      if (!Number.isInteger(cmd.level) || cmd.level < 0 || cmd.level > 3) return fail('invalid');
      setAllSuppliers(state, cmd.level);
      return { ok: true };
    case 'setSupplier': {
      const err = setSupplier(state, cmd.group, cmd.tier);
      return err ? fail(err) : { ok: true };
    }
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
    case 'setHours':
      return done(setHours(state, cmd.open, cmd.close));
    case 'setTipPolicy':
      setTipPolicy(state, cmd.policy);
      return { ok: true };
    case 'setPayment': {
      const r = setPayment(state, cmd.mode);
      return r === true ? { ok: true } : fail(r);
    }
    case 'buildTerrace':
      return done(buildTerrace(state));
    case 'buildGarden':
      return done(buildGarden(state));
    case 'openAnnex':
      return done(openAnnex(state, cmd.kind));
    case 'upgradeAnnex':
      return done(upgradeAnnex(state));
    case 'cafeWorker':
      return done(setCafeWorker(state, cmd.id));
    case 'digCellar':
      return done(digCellar(state));
    case 'buildClub':
      return done(buildClub(state));
    case 'setClub':
      return done(setClub(state, cmd.nights, cmd.concept));
    case 'decide':
      return decide(state, cmd.option) ? { ok: true } : fail('noCash');
    case 'startDay':
      return startNextDay(state) ? { ok: true } : fail('invalid');
    case 'setSpecial': {
      const err = setSpecial(state, cmd.recipeId);
      return err ? fail(err) : { ok: true };
    }
    case 'openBranch': {
      const r = openBranch(state, cmd.location);
      return typeof r === 'string' ? fail(r) : { ok: true, id: r.id };
    }
    case 'switchBranch': {
      const err = switchBranch(state, cmd.id);
      return err ? fail(err) : { ok: true };
    }
    case 'setManager': {
      const err = setManager(state, cmd.id, cmd.level);
      return err ? fail(err) : { ok: true };
    }
    case 'branchTransfer': {
      const err = transfer(state, cmd.id, cmd.amount);
      return err ? fail(err) : { ok: true };
    }
  }
}

/** German messages for command errors. */
export const ERROR_TEXT: Record<CommandError, string> = {
  outOfBounds: t('Passt nicht in den Raum'),
  noStoveSpot: t('Kein Platz für einen weiteren Herd in der Küche'),
  occupied: t('Platz ist belegt'),
  reserved: t('Eingang und Türen bleiben frei'),
  noCash: t('Nicht genug Geld'),
  notOnMenu: t('Das Gericht steht nicht auf der Karte'),
  noDrinkSpecial: t('Ein Getränk kann kein Tagesgericht sein'),
  talkedToday: t('Heute habt ihr schon gesprochen'),
  dayOffTaken: t('Der freie Tag ist schon vergeben'),
  branchLevel: t('Filialen gibt es ab Stufe 3 (Stadtgespräch)'),
  branchMax: t('Mehr Filialen schaffst du nicht gleichzeitig'),
  branchPlace: t('In diesem Viertel hast du schon ein Lokal'),
  branchUnknown: t('Filiale nicht gefunden'),
  branchClosed: t('Diese Filiale ist geschlossen'),
  notFound: t('Nicht gefunden'),
  notUpgradable: t('Höher geht es nicht'),
  noSpace: t('Hier passt kein Tisch hin'),
  tierLocked: t('Diese Ausstattung ist noch nicht freigeschaltet'),
  inUse: t('Wird gerade benutzt'),
  staffLimit: t('Mehr Personal dieser Art passt nicht'),
  breakUsed: t('Heute schon Pause gemacht'),
  creditLimit: t('Die Bank gibt dir gerade nicht mehr Kredit'),
  maxLoans: t('Erst einen Kredit abbezahlen'),
  dealRunning: t('Du hast schon einen Bezugsvertrag bei diesem Partner'),
  fixtureLocked: t('Erst freischalten – Einbauten bleiben an ihrem Platz'),
  arrangeBusy: t('Aufräumen geht nur, wenn gerade keine Gäste an Tischen sitzen (z. B. morgens oder nach Feierabend)'),
  arrangeNoGain: t('Besser geht es nicht – deine Anordnung ist schon gut'),
  blocksPath: t('Versperrt den Weg – Kellner und Gäste kämen nicht mehr durch'),
  tableLimit: t('Mehr Tische passen in dieser Stufe nicht – steig auf (Ziele unter ★)'),
  levelLocked: t('Noch gesperrt – erst in einer höheren Stufe (Ziele unter ★)'),
  needsMove: t('Dafür ist das Ladenlokal zu klein – erst umziehen (★ → Umzug)'),
  backroomInUse: t('Erst das Hinterzimmer leer räumen'),
  outdoorBusy: t('Draußen sitzen gerade Gäste – nach Feierabend umbauen'),
  outdoorAuto: t('Draußen richtet sich alles mit der Ausbaustufe ein (🏢 Ausbau)'),
  passFixed: t('Der Küchenpass gehört fest zur Küche – verschieben geht, verkaufen nicht'),
  invalid: t('Gerade nicht möglich'),
  menuFull: t('Die Karte ist voll (max. 8 Gerichte)'),
  known: t('Rezept schon bekannt'),
  lastMain: t('Mindestens ein Hauptgericht muss bleiben'),
  locked: t('Diese Fläche gehört dir noch nicht (🏢 Ausbau)'),
  storage: t('Das ist noch Lager, nicht dein Gastraum'),
  maxLevel: t('Schon voll ausgebaut'),
  winter: t('Im Winter gibt es keine Terrassen-Genehmigung'),
  needsTerrace: t('Erst die Terrasse einrichten'),
  needsCellar: t('Erst den Keller ausbauen'),
  hours: t('Öffnungszeiten ungültig (mind. 6 Stunden)'),
};

/**
 * Error text with the concrete way forward where there is one (level goals
 * left, back room, moving) – a bare "too small" leaves the player stuck.
 */
export function errorText(state: SimState, err: CommandError): string {
  const level = state.career.level;
  const backroomLevel = unlockLevel('annex');
  switch (err) {
    case 'tableLimit': {
      const max = levelInfo(state).maxTables;
      const next = LEVELS[level];
      if (!next) return ERROR_TEXT.tableLimit;
      return t('Auf Stufe {level} sind {max} Tische erlaubt. Mehr ab {state}', { level, max, state: pathToLevel(state, level + 1) });
    }
    case 'storage':
      if (state.premises !== 'small') return ERROR_TEXT.storage;
      if (hasBackroom(state)) return t('Das ist Lager. Mehr Platz gibt es mit dem Umzug{umzug}', { umzug: level >= MOVE_LEVEL ? t(' (★ → Umzug)') : t(' ab {level}', { level: pathToLevel(state, MOVE_LEVEL) }) });
      if (level >= backroomLevel) return t('Das ist Lager – mit dem Hinterzimmer wird es dein Raum (🏢 Ausbau → Ladenlokal nebenan)');
      return t('Das ist Lager. Ein Hinterzimmer gibt es ab {state}', { state: pathToLevel(state, backroomLevel) });
    case 'needsMove':
      return level >= MOVE_LEVEL ? t('Dafür ist das Ladenlokal zu klein – erst umziehen (★ → Umzug)') : t('Dafür ist das Ladenlokal zu klein. Umziehen kannst du ab {state}', { state: pathToLevel(state, MOVE_LEVEL) });
    case 'levelLocked':
      return `${ERROR_TEXT.levelLocked.split(' (')[0]} – ${remainingPath(state) || t('Ziele unter ★')}`;
    default:
      return ERROR_TEXT[err];
  }
}

/**
 * Furniture nobody can reach may still count as "in use" (a dirty table no one
 * can clear, a waiter who never arrives) – the player must be able to move it
 * anyway, or a blocked room could never be fixed. Free it first.
 */
function freeIfBlocked(state: SimState, id: number): void {
  if (!blockedObjects(state).some((o) => o.id === id)) return;
  state.dirtyTables = state.dirtyTables.filter((t) => t !== id);
  state.tasks = state.tasks.filter((t) => !(t.kind === 'clean' && t.ref === id));
  for (const s of state.staff) {
    if (s.targetId !== id) continue;
    const t = state.tasks.find((x) => x.id === s.taskId);
    if (t) t.assignee = 0;
    s.taskId = 0;
    s.targetId = 0;
    s.timer = 0;
    s.path = [];
  }
  for (const o of state.orders) if (o.pickupId === id) o.pickupId = 0;
  for (const g of state.groups) {
    if (g.tableId !== id) continue;
    // Not seated yet: look for another table. Seated (unlikely here): they leave without paying.
    if (g.phase === 'waiting') g.tableId = 0;
    else startLeaving(state, g, false);
  }
}
