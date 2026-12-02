import * as THREE from 'three';
import { mergeStatic } from './merge';
import { glowMat, mat } from './meshes';

const COLORS = [0xd9534f, 0x4f86c6, 0xf2c14e, 0x6fbf73, 0xf4f1ea, 0x3d4452, 0xe8873a];

interface Car {
  root: THREE.Group;
  lane: 0 | 1;
  speed: number;
  x: number;
}

/** Procedural cars driving along the street in both directions (render only). */
export class Traffic {
  readonly group = new THREE.Group();
  private readonly cars: Car[] = [];
  private readonly minX = -34;
  private readonly maxX = 54;

  constructor(private readonly streetZ: number) {
    for (let i = 0; i < 6; i++) {
      const lane = (i % 2) as 0 | 1;
      const car = this.makeCar(COLORS[i % COLORS.length] ?? 0xd9534f, i);
      const x = this.minX + ((i * 37) % (this.maxX - this.minX));
      car.rotation.y = lane === 0 ? Math.PI / 2 : -Math.PI / 2;
      this.group.add(car);
      this.cars.push({ root: car, lane, speed: 3.2 + (i % 3) * 0.9, x });
    }
  }

  private makeCar(color: number, seed: number): THREE.Group {
    const g = new THREE.Group();
    const van = seed % 4 === 3;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, van ? 0.75 : 0.45, van ? 2.2 : 1.9), mat(color));
    body.position.y = van ? 0.55 : 0.4;
    body.castShadow = true;
    g.add(body);
    if (!van) {
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.38, 1.0), mat(0x2b3240));
      cabin.position.set(0, 0.8, -0.1);
      cabin.castShadow = true;
      g.add(cabin);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.05, 0.9), mat(color));
      roof.position.set(0, 1.0, -0.1);
      g.add(roof);
    }
    const wheelGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 10).rotateZ(Math.PI / 2);
    for (const [x, z] of [
      [-0.46, 0.6],
      [0.46, 0.6],
      [-0.46, -0.6],
      [0.46, -0.6],
    ] as const) {
      const w = new THREE.Mesh(wheelGeo, mat(0x1d1f24));
      w.position.set(x, 0.18, z);
      g.add(w);
    }
    // Head- and taillights glow at night (shared glow materials).
    const head = glowMat(0xfff4d0, 2.2);
    const tail = glowMat(0xff4a3a, 1.6);
    const len = van ? 1.1 : 0.95;
    for (const x of [-0.3, 0.3]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.04), head);
      h.position.set(x, 0.45, len);
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.04), tail);
      t.position.set(x, 0.45, -len);
      g.add(h, t);
    }
    // One mesh for the body parts (vertex colours) + the two light materials.
    for (const c of g.children) c.castShadow = c !== g.children[0] ? (c as THREE.Mesh).material !== head && (c as THREE.Mesh).material !== tail : true;
    mergeStatic(g);
    return g;
  }

  update(dt: number): void {
    const span = this.maxX - this.minX;
    for (const c of this.cars) {
      const dir = c.lane === 0 ? 1 : -1;
      c.x += dir * c.speed * dt;
      if (c.x > this.maxX) c.x -= span;
      if (c.x < this.minX) c.x += span;
      c.root.position.set(c.x, -0.1, this.streetZ + (c.lane === 0 ? 3.4 : 1.4));
    }
  }
}
