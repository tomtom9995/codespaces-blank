import * as THREE from 'three';
import { footprint } from '../sim/catalog';
import type { SimState } from '../sim/state';
import { computeSeating, objectById } from '../sim/world';
import { mat } from './meshes';

const MAX = 160;
const DISH_COLORS: Record<string, number> = {
  soup: 0xe0553f,
  pasta: 0xf2c14e,
  schnitzel: 0xc9894a,
  tiramisu: 0xf3e2c4,
};
/** Unit vectors for chair facing 0..3 (+z, +x, -z, -x). */
const FACE = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

/** Plates with food on tables of eating guests, leftovers on dirty tables (instanced). */
export class PlatesLayer {
  readonly group = new THREE.Group();
  private readonly plates: THREE.InstancedMesh;
  private readonly food: THREE.InstancedMesh;
  /** Table setting at every seat: glass, fork, knife (plates share `plates`). */
  private readonly glasses: THREE.InstancedMesh;
  private readonly cutlery: THREE.InstancedMesh;
  private seatKey = '';
  private seats: { chairId: number; tableId: number; x: number; z: number; rot: number }[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly c = new THREE.Color();

  constructor() {
    this.plates = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.12, 0.03, 12), mat(0xffffff), MAX);
    this.food = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.095, 0), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.8 }), MAX);
    this.food.setColorAt(0, this.c.set(0xffffff));
    this.glasses = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.04, 0.035, 0.12, 8),
      new THREE.MeshStandardMaterial({ color: 0xdff1f8, roughness: 0.1, transparent: true, opacity: 0.7 }),
      MAX,
    );
    this.cutlery = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.01, 0.18), mat(0xc9ced4), MAX * 2);
    this.plates.count = 0;
    this.food.count = 0;
    this.glasses.count = 0;
    this.cutlery.count = 0;
    this.plates.castShadow = this.glasses.castShadow = true;
    this.group.add(this.plates, this.food, this.glasses, this.cutlery);
  }

  /** Seats (chair next to a table) – recomputed only when furniture changes. */
  private refreshSeats(sim: SimState): void {
    let key = '';
    for (const o of sim.objects) if (o.type === 'chair' || o.type === 'table2' || o.type === 'table4') key += `${o.id}:${o.x},${o.z},${o.rot};`;
    if (key === this.seatKey) return;
    this.seatKey = key;
    this.seats = [];
    for (const t of computeSeating(sim)) {
      for (const chairId of t.chairIds) {
        const ch = objectById(sim, chairId);
        if (!ch) continue;
        const [fx, fz] = FACE[ch.rot] ?? FACE[0];
        this.seats.push({ chairId, tableId: t.tableId, x: ch.x + 0.5 + fx * 0.72, z: ch.z + 0.5 + fz * 0.72, rot: ch.rot });
      }
    }
  }

  update(sim: SimState): void {
    this.refreshSeats(sim);
    let n = 0;
    let f = 0;
    let gl = 0;
    let cu = 0;
    // Laid tables: every seat of a clean table gets plate, glass and cutlery.
    const dirty = new Set(sim.dirtyTables);
    const eatingSeats = new Set<number>();
    const groups0 = new Map(sim.groups.map((g) => [g.id, g]));
    for (const guest of sim.guests) {
      const g = groups0.get(guest.groupId);
      if (g && (g.phase === 'eating' || g.phase === 'paying') && guest.seatId) eatingSeats.add(guest.seatId);
    }
    for (const seat of this.seats) {
      if (dirty.has(seat.tableId) || n >= MAX - 2) continue;
      const [fx, fz] = FACE[seat.rot] ?? FACE[0];
      // Side vector (perpendicular to the facing direction) for glass and cutlery.
      const sx = -fz;
      const sz = fx;
      if (!eatingSeats.has(seat.chairId)) {
        this.m.makeTranslation(seat.x, 0.74, seat.z);
        this.plates.setMatrixAt(n++, this.m);
      }
      this.m.makeTranslation(seat.x + sx * 0.24 + fx * 0.12, 0.79, seat.z + sz * 0.24 + fz * 0.12);
      this.glasses.setMatrixAt(gl++, this.m);
      for (const side of [-1, 1]) {
        this.m.makeRotationY(fx !== 0 ? Math.PI / 2 : 0);
        this.m.setPosition(seat.x + sx * 0.21 * side, 0.735, seat.z + sz * 0.21 * side);
        this.cutlery.setMatrixAt(cu++, this.m);
      }
    }
    const groups = new Map(sim.groups.map((g) => [g.id, g]));
    for (const guest of sim.guests) {
      if (n >= MAX) break;
      const g = groups.get(guest.groupId);
      if (!g || (g.phase !== 'eating' && g.phase !== 'paying') || !guest.seatId) continue;
      const chair = objectById(sim, guest.seatId);
      if (!chair) continue;
      const [fx, fz] = FACE[chair.rot] ?? FACE[0];
      const x = chair.x + 0.5 + fx * 0.72;
      const z = chair.z + 0.5 + fz * 0.72;
      this.m.makeTranslation(x, 0.74, z);
      this.plates.setMatrixAt(n++, this.m);
      if (g.phase === 'eating') {
        const dish = g.dishes[g.memberIds.indexOf(guest.id)] ?? '';
        this.m.makeTranslation(x, 0.81, z);
        this.food.setMatrixAt(f, this.m);
        this.food.setColorAt(f++, this.c.set(DISH_COLORS[dish] ?? 0xffffff));
      }
    }
    for (const id of sim.dirtyTables) {
      const t = objectById(sim, id);
      if (!t || n + 2 > MAX) continue;
      const { w, d } = footprint(t.type, t.rot);
      for (const off of [-0.15, 0.15]) {
        this.m.makeTranslation(t.x + w / 2 + off, 0.74, t.z + d / 2 + off * 0.5);
        this.plates.setMatrixAt(n++, this.m);
      }
    }
    this.plates.count = n;
    this.food.count = f;
    this.glasses.count = gl;
    this.cutlery.count = cu;
    this.plates.instanceMatrix.needsUpdate = true;
    this.food.instanceMatrix.needsUpdate = true;
    this.glasses.instanceMatrix.needsUpdate = true;
    this.cutlery.instanceMatrix.needsUpdate = true;
    if (this.food.instanceColor) this.food.instanceColor.needsUpdate = true;
  }
}
