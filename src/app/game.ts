import { appealText, spotAppeal, tableAppeal } from '../sim/appeal';
import { TIERABLE, TIER_MARK, TIER_NAMES, objectValue, tierEffect, tierOf, tierUnlocked, unlockHint, upgradeCost, type Tier } from '../sim/furnish';
import { t } from '../i18n';
import { CATALOG, footprint, isTable, type ObjectType, type Rotation } from '../sim/catalog';
import { errorText, applyCommand, type Command, type CommandResult } from '../sim/commands';
import { DIRS, cellOf } from '../sim/grid';
import { snapSpot, type Spot } from '../sim/placement';
import type { SimState } from '../sim/state';
import { FIXTURE_LEVEL } from '../sim/fixtures';
import { canMoveGroup, canPlace, canPlaceSet, moveGroupOf, objectAt, objectById, planGroupMove, setParts, type SetPart } from '../sim/world';
import type { View } from '../render/renderer';
import { itemCost, itemName, type BuildBar, type BuildItem } from '../ui/buildBar';
import { formatMoney, formatSigned } from '../ui/format';

export type Mode = 'play' | 'build';

export interface GameUi {
  buildBar: BuildBar;
  selection: {
    show(t: string, i: string, sell: string | null, up?: { label: string; note: string; ok: boolean } | null): void;
    setMoving(moving: boolean): void;
    hide(): void;
  };
  toast(text: string): void;
  setMode(mode: Mode): void;
  play?(sound: 'place' | 'sell' | 'error'): void;
  /** A person was tapped; return true when handled (e.g. staff card opened). */
  personTapped?(id: number): boolean;
}

interface Cell {
  x: number;
  z: number;
}

/**
 * Glue between input, UI and the sim.
 *
 * Build mode: pick an item, then **tap** a spot to place it immediately, or
 * **press and hold** to aim with a live preview and release to place.
 * Play mode: tap furniture to select it (rotate / move / sell), or press and
 * hold furniture to pick it up and drag it somewhere else.
 */
export class GameController {
  mode: Mode = 'play';
  selectedId = 0;
  item: BuildItem | null = null;
  rot: Rotation = 0;
  /** Ids placed in this build session, newest last (for undo). */
  private history: number[][] = [];
  /** Object being moved (via the card or a hold-drag). */
  private movingId = 0;
  private moveRot: Rotation = 0;

  constructor(
    readonly sim: SimState,
    readonly view: View,
    private readonly ui: GameUi,
  ) {}

  command(cmd: Command): CommandResult {
    const r = applyCommand(this.sim, cmd);
    if (!r.ok) {
      this.ui.toast(errorText(this.sim, r.error));
      this.ui.play?.('error');
    }
    return r;
  }

  setMode(mode: Mode): void {
    this.mode = mode;
    this.view.lot.setBuildLabels(mode === 'build');
    this.deselect();
    this.item = null;
    this.fillMode = false;
    this.ui.buildBar.setFill(false);
    this.rot = 0;
    this.history = [];
    this.view.ghost.hide();
    this.view.marker.visible = false;
    this.ui.buildBar.setSelected(null);
    this.ui.buildBar.show(mode === 'build');
    this.ui.buildBar.setUndo(false);
    this.ui.buildBar.setHint(t('Wähle etwas aus – dann auf den Boden tippen.'));
    this.ui.setMode(mode);
  }

  private cellAt(sx: number, sy: number): Cell | null {
    const hit = this.view.rig.pickGround(sx, sy);
    return hit ? { x: Math.floor(hit.x), z: Math.floor(hit.z) } : null;
  }

  // ---------------------------------------------------------------- build mode

  /** PL-2: fill tool – the next tap fills the free area under the finger with tables. */
  fillMode = false;

  toggleFill(): void {
    this.fillMode = !this.fillMode;
    this.item = null;
    this.view.ghost.hide();
    this.ui.buildBar.setSelected(null);
    this.ui.buildBar.setFill(this.fillMode);
    this.ui.buildBar.setHint(this.fillMode ? t('Tippe auf eine freie Fläche – sie wird mit Tischen gefüllt.') : t('Wähle etwas aus – dann auf den Boden tippen.'));
  }

  private fillAt(cell: Cell): void {
    const r = this.command({ type: 'fillArea', x: cell.x, z: cell.z });
    if (!r.ok) return;
    this.history.push(r.ids ?? []);
    this.ui.buildBar.setUndo(true);
    this.ui.play?.('place');
    this.view.objects.sync(this.sim.objects);
    const n = r.id ?? 0;
    this.ui.buildBar.setHint(n === 1 ? t('1 Tisch aufgestellt – „Zurück“ nimmt ihn wieder weg.') : t('{n} Tische aufgestellt – „Zurück“ nimmt sie wieder weg.', { n }), 'ok');
  }

  selectItem(item: BuildItem): void {
    if (this.fillMode) {
      this.fillMode = false;
      this.ui.buildBar.setFill(false);
    }
    this.item = item;
    this.rot = 0;
    this.ui.buildBar.setSelected(item);
    const hint = { name: itemName(item), cost: formatMoney(itemCost(item)) };
    this.ui.buildBar.setHint(
      this.aimLift > 0 ? t('{name} ({cost}): antippen = platzieren · halten = zielen', hint) : t('{name} ({cost}): klicken = platzieren', hint),
    );
    this.view.ghost.hide();
  }

  /** Parts and validity of the current item anchored at a tapped cell. */
  private plan(cell: Cell): { parts: SetPart[]; err: ReturnType<typeof canPlace>; anchor: Spot } | null {
    const item = this.item;
    if (!item) return null;
    // PL-1: if the spot does not fit, snap to the nearest one that does (turned if needed).
    if (item.kind === 'set') {
      const check = (x: number, z: number, r: Rotation) => canPlaceSet(this.sim, item.id, x, z, r);
      const spot = snapSpot(cell.x, cell.z, this.rot, check);
      const a = spot ?? { x: cell.x, z: cell.z, rot: this.rot, snapped: false };
      return { parts: setParts(item.id, a.x, a.z, a.rot), err: spot ? null : check(cell.x, cell.z, this.rot), anchor: a };
    }
    const type = item.type;
    const { w, d } = footprint(type, this.rot);
    const x0 = cell.x - Math.floor((w - 1) / 2);
    const z0 = cell.z - Math.floor((d - 1) / 2);
    const chair = type === 'chair';
    const rotAt = (x: number, z: number, r: Rotation) => (chair ? (this.chairFacing(x, z) ?? r) : r);
    const check = (x: number, z: number, r: Rotation) => canPlace(this.sim, type, x, z, rotAt(x, z, r));
    const spot = snapSpot(x0, z0, this.rot, check, !chair && w !== d);
    const a = spot ?? { x: x0, z: z0, rot: this.rot, snapped: false };
    const rot = rotAt(a.x, a.z, a.rot);
    return { parts: [{ type, x: a.x, z: a.z, rot }], err: spot ? null : check(x0, z0, this.rot), anchor: { ...a, rot } };
  }

  private preview(cell: Cell): void {
    const p = this.plan(cell);
    if (!p) return;
    this.view.ghost.showParts(p.parts, p.err === null);
    // PL-3: how popular the spot will be.
    const tp = p.parts.find((x) => isTable(x.type));
    const fp = tp ? footprint(tp.type, tp.rot) : null;
    const appeal = tp && fp && !p.err ? appealText(spotAppeal(this.sim, tp.x, tp.z, fp.w, fp.d)) : '';
    const msg = p.err ? errorText(this.sim, p.err) : p.anchor.snapped ? t('Eingerastet – loslassen zum Platzieren') : t('Loslassen zum Platzieren');
    this.ui.buildBar.setHint(appeal ? `${msg} · ${appeal}` : msg, p.err ? 'bad' : 'ok');
  }

  private placeAt(cell: Cell): void {
    const p = this.plan(cell);
    const item = this.item;
    if (!p || !item) return;
    if (p.err) {
      this.view.ghost.showParts(p.parts, false);
      this.ui.buildBar.setHint(errorText(this.sim, p.err), 'bad');
      this.ui.play?.('error');
      return;
    }
    const first = p.parts[0];
    const r =
      item.kind === 'set'
        ? this.command({ type: 'placeSet', set: item.id, x: p.anchor.x, z: p.anchor.z, rot: p.anchor.rot })
        : first
          ? this.command({ type: 'place', object: first.type, x: first.x, z: first.z, rot: first.rot })
          : null;
    if (!r || !r.ok) return;
    const ids = r.ids ?? (r.id ? [r.id] : []);
    this.history.push(ids);
    this.ui.buildBar.setUndo(true);
    this.ui.play?.('place');
    this.view.ghost.hide();
    this.view.objects.sync(this.sim.objects);
    if (first) this.view.floating.spawn(formatSigned(-itemCost(item)), first.x, first.z, '#a5322a');
    this.ui.buildBar.setHint(
      this.aimLift > 0 ? t('{name} platziert – weiter tippen für noch eins.', { name: itemName(item) }) : t('{name} platziert – weiter klicken für noch eins.', { name: itemName(item) }),
      'ok',
    );
  }

  rotate(): void {
    if (this.movingId) {
      this.moveRot = ((this.moveRot + 1) % 4) as Rotation;
      return;
    }
    this.rot = ((this.rot + 1) % 4) as Rotation;
    this.ui.buildBar.setHint(this.aimLift > 0 ? t('Gedreht ({deg}°) – tippen zum Platzieren.', { deg: this.rot * 90 }) : t('Gedreht ({deg}°) – klicken zum Platzieren.', { deg: this.rot * 90 }));
  }

  undo(): void {
    const ids = this.history.pop();
    if (!ids) return;
    const r = this.command({ type: 'undoPlace', ids });
    if (r.ok) {
      this.ui.play?.('sell');
      this.view.objects.sync(this.sim.objects);
      this.ui.buildBar.setHint(t('Rückgängig gemacht – Geld zurück.'));
    } else this.history.push(ids);
    this.ui.buildBar.setUndo(this.history.length > 0);
  }

  /** Rotation so a chair at (x, z) faces an adjacent table, if any. */
  private chairFacing(x: number, z: number): Rotation | null {
    const rotFor = (dx: number, dz: number): Rotation => (dz === 1 ? 0 : dx === 1 ? 1 : dz === -1 ? 2 : 3);
    for (const d of DIRS) {
      const o = objectAt(this.sim, x + d.x, z + d.z);
      if (o && isTable(o.type)) return rotFor(d.x, d.z);
    }
    return null;
  }

  // ---------------------------------------------------------------- input

  tap(sx: number, sy: number): void {
    const cell = this.cellAt(sx, sy);
    if (this.mode === 'build') {
      if (this.fillMode) {
        if (cell) this.fillAt(cell);
        return;
      }
      if (!this.item) {
        this.ui.toast(t('Wähle zuerst etwas aus der Leiste'));
        return;
      }
      if (cell) this.placeAt(cell);
      return;
    }
    if (this.movingId && cell) {
      this.dropMoving(cell);
      return;
    }
    // Tap on a person: the camera follows them.
    const person = this.view.pickPerson(sx, sy);
    if (person) {
      this.deselect();
      if (this.ui.personTapped?.(person)) return;
      this.view.rig.follow(() => this.view.people.positionOf(person));
      this.ui.toast(t('🎥 Kamera folgt – zum Beenden wischen'));
      return;
    }
    const id = this.view.pickObject(sx, sy) || (cell ? (objectAt(this.sim, cell.x, cell.z)?.id ?? 0) : 0);
    if (id) this.select(id);
    else this.deselect();
  }

  /** Press-and-hold: aim in build mode, pick up furniture in play mode. */
  holdStart(sx: number, sy: number): boolean {
    const cell = this.cellAt(sx, sy);
    if (this.mode === 'build') {
      const aim = this.cellAt(sx, sy - this.aimLift) ?? cell;
      if (!this.item || !aim) return false;
      this.preview(aim);
      return true;
    }
    const id = this.view.pickObject(sx, sy) || (cell ? (objectAt(this.sim, cell.x, cell.z)?.id ?? 0) : 0);
    const o = id ? objectById(this.sim, id) : undefined;
    if (!o) return false;
    this.select(id);
    this.startMove(id);
    const aim = this.cellAt(sx, sy - this.aimLift) ?? cell;
    if (aim) this.previewMove(aim);
    return true;
  }

  /** PL-1: while aiming with a finger the piece floats this many pixels above it, so the finger does not hide it. */
  aimLift = 0;

  holdMove(sx: number, sy: number): void {
    const cell = this.cellAt(sx, sy - this.aimLift);
    if (!cell) return;
    if (this.mode === 'build') this.preview(cell);
    else if (this.movingId) this.previewMove(cell);
  }

  holdEnd(sx: number, sy: number): void {
    const cell = this.cellAt(sx, sy - this.aimLift);
    if (this.mode === 'build') {
      if (cell) this.placeAt(cell);
      else this.view.ghost.hide();
      return;
    }
    if (this.movingId && cell) this.dropMoving(cell);
  }

  holdCancel(): void {
    this.view.ghost.hide();
    if (this.movingId) this.stopMove();
  }

  // ---------------------------------------------------------------- moving

  startMove(id: number): void {
    const o = objectById(this.sim, id);
    if (!o) return;
    this.movingId = id;
    this.moveRot = o.rot;
    // A table is moved together with its chairs.
    this.view.objects.setHidden(moveGroupOf(this.sim, id));
    this.ui.selection.setMoving(true);
  }

  private moveTarget(cell: Cell): { type: ObjectType; x: number; z: number; rot: Rotation } | null {
    const o = objectById(this.sim, this.movingId);
    if (!o) return null;
    const { w, d } = footprint(o.type, this.moveRot);
    return { type: o.type, x: cell.x - Math.floor((w - 1) / 2), z: cell.z - Math.floor((d - 1) / 2), rot: this.moveRot };
  }

  private previewMove(cell: Cell): void {
    const target = this.moveTarget(cell);
    if (!target) return;
    const parts = planGroupMove(this.sim, this.movingId, target.x, target.z, target.rot);
    const err = canMoveGroup(this.sim, parts);
    this.view.ghost.showParts(parts, err === null);
    this.ui.buildBar.setHint?.(err ? errorText(this.sim, err) : t('Loslassen zum Abstellen'), err ? 'bad' : 'ok');
  }

  private dropMoving(cell: Cell): void {
    const t = this.moveTarget(cell);
    const id = this.movingId;
    if (!t) return this.stopMove();
    const r = this.command({ type: 'move', id, x: t.x, z: t.z, rot: t.rot });
    if (r.ok) {
      this.ui.play?.('place');
      this.view.objects.sync(this.sim.objects);
    }
    this.stopMove();
    if (r.ok) this.select(id);
  }

  private stopMove(): void {
    this.movingId = 0;
    this.view.ghost.hide();
    this.view.objects.setHidden(0);
    this.ui.selection.setMoving(false);
  }

  /** Card buttons. */
  moveSelected(): void {
    if (!this.selectedId) return;
    if (this.movingId) return this.stopMove();
    this.startMove(this.selectedId);
    this.ui.toast(t('Tippe auf den neuen Platz'));
  }

  rotateSelected(): void {
    const o = objectById(this.sim, this.selectedId);
    if (!o) return;
    const rot = ((o.rot + 1) % 4) as Rotation;
    const r = this.command({ type: 'move', id: o.id, x: o.x, z: o.z, rot });
    if (r.ok) {
      this.view.objects.sync(this.sim.objects);
      this.select(o.id);
    }
  }

  // ---------------------------------------------------------------- selection

  select(id: number): void {
    const o = objectById(this.sim, id);
    if (!o) return this.deselect();
    this.selectedId = id;
    const def = CATALOG[o.type];
    const { w, d } = footprint(o.type, o.rot);
    this.view.outline.show(o.x, o.z, w, d);
    const refund = Math.floor(objectValue(o) / 2);
    const base = def.seats ? t('{n} Plätze', { n: def.seats }) : def.ambience ? t('Ambiente +{n}', { n: def.ambience }) : t('Wert {cost}', { cost: formatMoney(def.cost) });
    if (o.locked) {
      const lvl = FIXTURE_LEVEL[o.type] ?? 1;
      const ready = this.sim.career.level >= lvl;
      const info = ready ? t('{base} · fest eingebaut, nur noch freischalten', { base: def.hint ?? base }) : t('{base} · 🔒 ab Stufe {lvl}', { base: def.hint ?? base, lvl });
      this.ui.selection.show(`🔒 ${def.icon} ${def.name}`, info, ready ? t('Freischalten {cost}', { cost: formatMoney(def.cost) }) : t('Ab Stufe {lvl}', { lvl }));
      return;
    }
    if (o.auto) {
      this.ui.selection.show(`${def.icon} ${def.name}`, t('Gehört zur Ausbaustufe draußen (🏢 Ausbau) – richtet sich von selbst ein'), null);
      return;
    }
    if (o.type === 'counter') {
      this.ui.selection.show(`${def.icon} ${def.name}`, t('Hier holen die Kellner das Essen ab. Gehört fest zur Küche – verschieben geht, verkaufen nicht.'), null);
      return;
    }
    // Drag & drop hint: hold to pick up; a table takes its chairs along.
    const info = isTable(o.type) ? t('{base} · gedrückt halten & ziehen zum Verschieben (mit Stühlen)', { base }) : t('{base} · gedrückt halten & ziehen zum Verschieben', { base });
    const tier = tierOf(o);
    const name = tier > 0 ? `${def.icon} ${def.name} ${TIER_MARK[tier]}` : `${def.icon} ${def.name}`;
    const cost = upgradeCost(o);
    let up: { label: string; note: string; ok: boolean } | null = null;
    if (cost !== null) {
      const next = (tier + 1) as Tier;
      const open = tierUnlocked(this.sim, next);
      up = {
        label: t('⬆ {tier} {mark} · {cost}', { tier: TIER_NAMES[next] ?? '', mark: TIER_MARK[next] ?? '', cost: formatMoney(cost) }),
        note: open ? tierEffect(o.type, next) : unlockHint(next),
        ok: open,
      };
    }
    const withAppeal = isTable(o.type) ? `${appealText(tableAppeal(this.sim, o))} · ${info}` : info;
    const tierInfo = TIERABLE.includes(o.type) ? t('{tier} · {info}', { tier: TIER_NAMES[tier] ?? '', info: withAppeal }) : withAppeal;
    this.ui.selection.show(name, tierInfo, t('Verkaufen +{refund}', { refund: formatMoney(refund) }), up);
  }

  /**
   * PL-1: screen point for the turn knob next to the selected piece (its
   * front right corner, a little above the floor), or null when nothing can be turned.
   */
  knobPoint(): { x: number; y: number } | null {
    if (!this.selectedId || this.movingId) return null;
    const o = objectById(this.sim, this.selectedId);
    if (!o || o.locked || o.auto) return null;
    const { w, d } = footprint(o.type, o.rot);
    return this.view.rig.toScreen(o.x + w, 0.4, o.z + d);
  }

  upgradeSelected(): void {
    if (!this.selectedId) return;
    const r = this.command({ type: 'upgrade', id: this.selectedId });
    if (r.ok) {
      this.ui.play?.('place');
      this.view.objects.sync(this.sim.objects);
      this.select(this.selectedId);
    }
  }

  deselect(): void {
    if (this.movingId) this.stopMove();
    this.selectedId = 0;
    this.view.outline.hide();
    this.ui.selection.hide();
  }

  sellSelected(): void {
    if (!this.selectedId) return;
    const o = objectById(this.sim, this.selectedId);
    if (o?.locked) {
      // Fixture: the button unlocks it.
      const r = this.command({ type: 'unlockFixture', id: o.id });
      if (r.ok) {
        this.ui.play?.('place');
        this.ui.toast(`${CATALOG[o.type].icon} ${CATALOG[o.type].name} freigeschaltet`);
        this.view.objects.sync(this.sim.objects);
        this.select(o.id);
      }
      return;
    }
    const r = this.command({ type: 'sell', id: this.selectedId });
    if (r.ok) {
      this.ui.play?.('sell');
      this.view.objects.sync(this.sim.objects);
      this.deselect();
    }
  }

  get entranceCell() {
    return cellOf(this.sim.grid, this.sim.entrance);
  }
}
