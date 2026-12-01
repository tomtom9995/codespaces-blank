import * as THREE from 'three';
import { footprint } from '../sim/catalog';
import type { SimState } from '../sim/state';
import { objectById } from '../sim/world';
import { mat } from './meshes';

const MAX = 96;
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
  private readonly m = new THREE.Matrix4();
  private readonly c = new THREE.Color();

  constructor() {
    this.plates = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.12, 0.03, 12), mat(0xffffff), MAX);
    this.food = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.095, 0), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.8 }), MAX);
    this.food.setColorAt(0, this.c.set(0xffffff));
    this.plates.count = 0;
    this.food.count = 0;
    this.group.add(this.plates, this.food);
  }

  update(sim: SimState): void {
    let n = 0;
    let f = 0;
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
    this.plates.instanceMatrix.needsUpdate = true;
    this.food.instanceMatrix.needsUpdate = true;
    if (this.food.instanceColor) this.food.instanceColor.needsUpdate = true;
  }
}
