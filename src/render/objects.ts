import * as THREE from 'three';
import { footprint } from '../sim/catalog';
import type { PlacedObject } from '../sim/state';
import { createObjectMesh } from './meshes';
import { PALETTE } from './palette';

/** Keeps one mesh per placed object in sync with the sim's object list. */
export class ObjectLayer {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<number, THREE.Group>();
  private readonly placed = new Map<number, string>();
  private hiddenId = 0;

  /** Hides one object (while it is being dragged). */
  setHidden(id: number): void {
    if (this.hiddenId) {
      const m = this.meshes.get(this.hiddenId);
      if (m) m.visible = true;
    }
    this.hiddenId = id;
    const m = this.meshes.get(id);
    if (m) m.visible = false;
  }

  sync(objects: readonly PlacedObject[]): void {
    const seen = new Set<number>();
    for (const o of objects) {
      seen.add(o.id);
      const key = `${o.x},${o.z},${o.rot}`;
      const existing = this.meshes.get(o.id);
      if (existing) {
        if (this.placed.get(o.id) !== key) {
          placeMesh(existing, o);
          this.placed.set(o.id, key);
        }
        continue;
      }
      this.placed.set(o.id, key);
      const mesh = createObjectMesh(o.type);
      mesh.userData.objectId = o.id;
      placeMesh(mesh, o);
      this.meshes.set(o.id, mesh);
      this.group.add(mesh);
    }
    for (const [id, mesh] of this.meshes) {
      if (seen.has(id)) continue;
      this.group.remove(mesh);
      this.meshes.delete(id);
      this.placed.delete(id);
    }
  }
}

export function placeMesh(mesh: THREE.Object3D, o: Pick<PlacedObject, 'type' | 'x' | 'z' | 'rot'>): void {
  const { w, d } = footprint(o.type, o.rot);
  mesh.position.set(o.x + w / 2, 0, o.z + d / 2);
  mesh.rotation.y = (o.rot * Math.PI) / 2;
}

type Part = Pick<PlacedObject, 'type' | 'x' | 'z' | 'rot'>;

/** Translucent green/red preview of one object or a whole table set. */
export class Ghost {
  readonly group = new THREE.Group();
  private meshes: THREE.Group[] = [];
  private pads: THREE.Mesh[] = [];
  private key = '';
  private readonly ok = new THREE.MeshBasicMaterial({
    color: PALETTE.ghostOk,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  private readonly bad = new THREE.MeshBasicMaterial({
    color: PALETTE.ghostBad,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  private readonly padGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  constructor() {
    this.group.visible = false;
  }

  show(o: Part, valid: boolean): void {
    this.showParts([o], valid);
  }

  showParts(parts: readonly Part[], valid: boolean): void {
    const key = parts.map((p) => p.type).join();
    if (key !== this.key) {
      this.group.clear();
      this.meshes = parts.map((p) => {
        const m = createObjectMesh(p.type);
        m.traverse((c) => {
          if (c instanceof THREE.Mesh) c.castShadow = false;
        });
        this.group.add(m);
        return m;
      });
      this.pads = parts.map(() => {
        const pad = new THREE.Mesh(this.padGeo, this.ok);
        this.group.add(pad);
        return pad;
      });
      this.key = key;
    }
    const m = valid ? this.ok : this.bad;
    parts.forEach((p, i) => {
      const mesh = this.meshes[i];
      const pad = this.pads[i];
      if (!mesh || !pad) return;
      mesh.traverse((c) => {
        if (c instanceof THREE.Mesh) c.material = m;
      });
      placeMesh(mesh, p);
      const { w, d } = footprint(p.type, p.rot);
      pad.material = m;
      pad.scale.set(w, 1, d);
      pad.position.set(p.x + w / 2, 0.02, p.z + d / 2);
    });
    this.group.visible = true;
  }

  hide(): void {
    this.group.visible = false;
  }
}

/** Rectangular outline around a selected object. */
export class SelectionOutline {
  readonly group = new THREE.Group();
  private readonly bars: THREE.Mesh[] = [];

  constructor() {
    const m = new THREE.MeshBasicMaterial({ color: PALETTE.select });
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 1), m);
      this.bars.push(bar);
      this.group.add(bar);
    }
    this.group.visible = false;
  }

  show(x: number, z: number, w: number, d: number): void {
    const t = 0.07;
    const y = 0.02;
    const [top, bottom, left, right] = this.bars as [THREE.Mesh, THREE.Mesh, THREE.Mesh, THREE.Mesh];
    top.scale.set(w + t, 1, t);
    top.position.set(x + w / 2, y, z);
    bottom.scale.set(w + t, 1, t);
    bottom.position.set(x + w / 2, y, z + d);
    left.scale.set(t, 1, d + t);
    left.position.set(x, y, z + d / 2);
    right.scale.set(t, 1, d + t);
    right.position.set(x + w, y, z + d / 2);
    this.group.visible = true;
  }

  hide(): void {
    this.group.visible = false;
  }
}
