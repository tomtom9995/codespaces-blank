import * as THREE from 'three';
import { footprint } from '../sim/catalog';
import type { PlacedObject } from '../sim/state';
import { createObjectMesh } from './meshes';
import { PALETTE } from './palette';

/** Keeps one mesh per placed object in sync with the sim's object list. */
export class ObjectLayer {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<number, THREE.Group>();

  sync(objects: readonly PlacedObject[]): void {
    const seen = new Set<number>();
    for (const o of objects) {
      seen.add(o.id);
      if (this.meshes.has(o.id)) continue;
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
    }
  }
}

export function placeMesh(mesh: THREE.Object3D, o: Pick<PlacedObject, 'type' | 'x' | 'z' | 'rot'>): void {
  const { w, d } = footprint(o.type, o.rot);
  mesh.position.set(o.x + w / 2, 0, o.z + d / 2);
  mesh.rotation.y = (o.rot * Math.PI) / 2;
}

/** Translucent green/red preview of an object in build mode. */
export class Ghost {
  readonly group = new THREE.Group();
  private mesh: THREE.Group | null = null;
  private key = '';
  private readonly ok = new THREE.MeshBasicMaterial({
    color: PALETTE.ghostOk,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  private readonly bad = new THREE.MeshBasicMaterial({
    color: PALETTE.ghostBad,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  private readonly pad: THREE.Mesh;

  constructor() {
    this.pad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.ok);
    this.pad.position.y = 0.015;
    this.group.add(this.pad);
    this.group.visible = false;
  }

  show(o: Pick<PlacedObject, 'type' | 'x' | 'z' | 'rot'>, valid: boolean): void {
    const key = o.type;
    if (key !== this.key) {
      if (this.mesh) this.group.remove(this.mesh);
      this.mesh = createObjectMesh(o.type);
      this.mesh.traverse((c) => {
        if (c instanceof THREE.Mesh) c.castShadow = false;
      });
      this.group.add(this.mesh);
      this.key = key;
    }
    const m = valid ? this.ok : this.bad;
    this.mesh?.traverse((c) => {
      if (c instanceof THREE.Mesh) c.material = m;
    });
    this.pad.material = m;
    if (this.mesh) placeMesh(this.mesh, o);
    const { w, d } = footprint(o.type, o.rot);
    this.pad.scale.set(w, 1, d);
    this.pad.position.set(o.x + w / 2, 0.015, o.z + d / 2);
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
