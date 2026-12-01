import { CATALOG, footprint, isTable, type ObjectType, type Rotation } from '../sim/catalog';
import { ERROR_TEXT, applyCommand, type Command, type CommandResult } from '../sim/commands';
import { DIRS, cellOf } from '../sim/grid';
import type { SimState } from '../sim/state';
import { canPlace, objectAt, objectById } from '../sim/world';
import type { View } from '../render/renderer';
import type { BuildBar } from '../ui/buildBar';
import { formatMoney } from '../ui/format';

export type Mode = 'play' | 'build';

interface BuildState {
  type: ObjectType | null;
  rot: Rotation;
  /** Footprint anchor (top-left cell), or null before the first tap. */
  x: number | null;
  z: number | null;
}

export interface GameUi {
  buildBar: BuildBar;
  selection: { show(t: string, i: string, sell: string | null): void; hide(): void };
  toast(text: string): void;
  setMode(mode: Mode): void;
  play?(sound: 'place' | 'sell' | 'error'): void;
}

/** Glue between input, UI and the sim: modes, selection, build preview. */
export class GameController {
  mode: Mode = 'play';
  selectedId = 0;
  build: BuildState = { type: null, rot: 0, x: null, z: null };

  constructor(
    readonly sim: SimState,
    readonly view: View,
    private readonly ui: GameUi,
  ) {}

  command(cmd: Command): CommandResult {
    const r = applyCommand(this.sim, cmd);
    if (!r.ok) {
      this.ui.toast(ERROR_TEXT[r.error]);
      this.ui.play?.('error');
    }
    return r;
  }

  setMode(mode: Mode): void {
    this.mode = mode;
    this.deselect();
    this.build = { type: null, rot: 0, x: null, z: null };
    this.view.ghost.hide();
    this.view.marker.visible = false;
    this.ui.buildBar.setSelected(null);
    this.ui.buildBar.show(mode === 'build');
    this.refreshPreview();
    this.ui.setMode(mode);
  }

  tap(sx: number, sy: number): void {
    const hit = this.view.rig.pickGround(sx, sy);
    const cx = hit ? Math.floor(hit.x) : -1;
    const cz = hit ? Math.floor(hit.z) : -1;
    if (this.mode === 'build') {
      if (!this.build.type) {
        this.ui.toast('Wähle zuerst ein Objekt');
        return;
      }
      const { w, d } = footprint(this.build.type, this.build.rot);
      // Centre multi-cell footprints on the tapped cell.
      this.build.x = cx - Math.floor((w - 1) / 2);
      this.build.z = cz - Math.floor((d - 1) / 2);
      if (this.build.type === 'chair') this.build.rot = this.chairFacing(cx, cz) ?? this.build.rot;
      this.refreshPreview();
      return;
    }
    const id = this.view.pickObject(sx, sy) || (objectAt(this.sim, cx, cz)?.id ?? 0);
    if (id) this.select(id);
    else this.deselect();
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

  selectBuildType(type: ObjectType): void {
    this.build.type = type;
    this.build.rot = 0;
    this.ui.buildBar.setSelected(type);
    this.refreshPreview();
  }

  rotate(): void {
    this.build.rot = ((this.build.rot + 1) % 4) as Rotation;
    this.refreshPreview();
  }

  cancelPreview(): void {
    this.build.x = null;
    this.build.z = null;
    this.refreshPreview();
  }

  confirmPlace(): void {
    const b = this.build;
    if (!b.type || b.x === null || b.z === null) return;
    const r = this.command({ type: 'place', object: b.type, x: b.x, z: b.z, rot: b.rot });
    if (r.ok) {
      this.ui.play?.('place');
      this.view.objects.sync(this.sim.objects);
      // Keep the type selected for quick repeated placement, clear the spot.
      b.x = null;
      b.z = null;
    }
    this.refreshPreview();
  }

  refreshPreview(): void {
    const b = this.build;
    const bar = this.ui.buildBar;
    bar.setAffordable(this.sim.cash);
    if (this.mode !== 'build' || !b.type) {
      this.view.ghost.hide();
      bar.setPreview('none', 'Wähle ein Objekt und tippe auf den Boden');
      return;
    }
    if (b.x === null || b.z === null) {
      this.view.ghost.hide();
      bar.setPreview('none', `${CATALOG[b.type].name}: tippe auf den Boden`);
      return;
    }
    const err = canPlace(this.sim, b.type, b.x, b.z, b.rot);
    this.view.ghost.show({ type: b.type, x: b.x, z: b.z, rot: b.rot }, err === null);
    bar.setPreview(
      err ? 'bad' : 'ok',
      err ? ERROR_TEXT[err] : `${CATALOG[b.type].name} für ${formatMoney(CATALOG[b.type].cost)} platzieren?`,
    );
  }

  select(id: number): void {
    const o = objectById(this.sim, id);
    if (!o) return this.deselect();
    this.selectedId = id;
    const def = CATALOG[o.type];
    const { w, d } = footprint(o.type, o.rot);
    this.view.outline.show(o.x, o.z, w, d);
    const refund = Math.floor(def.cost / 2);
    const info = def.seats ? `${def.seats} Plätze` : `Wert ${formatMoney(def.cost)}`;
    this.ui.selection.show(`${def.icon} ${def.name}`, info, `Verkaufen +${formatMoney(refund)}`);
  }

  deselect(): void {
    this.selectedId = 0;
    this.view.outline.hide();
    this.ui.selection.hide();
  }

  sellSelected(): void {
    if (!this.selectedId) return;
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
