import { CANVAS_FONT } from './fonts';
import * as THREE from 'three';
import { footprint } from '../sim/catalog';
import type { PlacedObject } from '../sim/state';
import { CATALOG } from '../sim/catalog';
import { contactShadow } from './contact';
import { createObjectMesh } from './meshes';
import { buildBatch } from './merge';
import { ModelLibrary } from './models';
import { PALETTE } from './palette';

/** Keeps one mesh per placed object in sync with the sim's object list. */
/** Layer of the per-object pick meshes: raycast, but never drawn. */
export const PICK_LAYER = 1;

/** Moves an object's meshes to the pick layer; lights stay drawn. */
function toPickLayer(root: THREE.Object3D): void {
  root.traverse((o) => {
    // Lights and sprites (lock icons) stay drawn; meshes are drawn via the batch.
    if (!(o as THREE.Light).isLight && !(o as THREE.Sprite).isSprite) o.layers.set(PICK_LAYER);
  });
}

export class ObjectLayer {
  readonly group = new THREE.Group();
  /** One group per placed object (pick layer only); raycast this. */
  readonly pickRoot = new THREE.Group();
  /** What is actually drawn: all objects merged into one mesh per material. */
  private readonly batch = new THREE.Group();
  private dirty = false;
  private readonly meshes = new Map<number, THREE.Group>();
  private readonly placed = new Map<number, string>();
  private hiddenIds = new Set<number>();
  readonly models = new ModelLibrary();

  /** Replaces the procedural parts with a GLB model once it has loaded (if one exists). */
  private swapInModel(mesh: THREE.Group, type: PlacedObject['type']): void {
    void this.models.get(type).then((model) => {
      if (!model || !mesh.parent) return;
      for (const child of [...mesh.children]) {
        if (child.userData.noPick || child.name === 'lampLight' || child.name === 'tierTrim') continue; // keep contact shadow + light
        mesh.remove(child);
      }
      mesh.add(model);
      toPickLayer(model);
      this.dirty = true;
    });
  }

  /** Real point lights in floor lamps (quality "high" only). */
  private lampLights = false;

  setLampLights(on: boolean): void {
    if (on === this.lampLights) return;
    this.lampLights = on;
    for (const mesh of this.meshes.values()) {
      if (mesh.userData.type !== 'lamp') continue;
      const light = mesh.getObjectByName('lampLight');
      if (on && !light) addLampLight(mesh);
      if (!on && light) mesh.remove(light);
    }
  }

  /** Lamp brightness follows the time of day (0 = day, 1 = night). */
  updateLamps(level: number): void {
    if (!this.lampLights) return;
    for (const mesh of this.meshes.values()) {
      const light = mesh.getObjectByName('lampLight') as THREE.PointLight | undefined;
      if (light) light.intensity = 0.4 + level * 5;
    }
  }

  /** Hides objects while they are being dragged (a table with its chairs). */
  setHidden(ids: number | readonly number[]): void {
    const next = new Set(typeof ids === 'number' ? (ids ? [ids] : []) : ids);
    for (const id of this.hiddenIds) {
      const m = this.meshes.get(id);
      if (m && !next.has(id)) m.visible = true;
    }
    for (const id of next) {
      const m = this.meshes.get(id);
      if (m) m.visible = false;
    }
    this.hiddenIds = next;
    this.dirty = true;
  }

  constructor() {
    this.group.add(this.pickRoot, this.batch);
  }

  /** Rebuilds the merged draw batch after changes (call once per frame). */
  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    buildBatch(this.pickRoot, this.batch);
  }

  sync(objects: readonly PlacedObject[]): void {
    const seen = new Set<number>();
    for (const o of objects) {
      seen.add(o.id);
      const key = `${o.x},${o.z},${o.rot},${o.locked ? 1 : 0}`;
      const existing = this.meshes.get(o.id);
      // Unlocking a fixture rebuilds its mesh in full colour.
      if (existing && ((existing.userData.locked ? 1 : 0) !== (o.locked ? 1 : 0) || (existing.userData.tier ?? 0) !== (o.tier ?? 0))) {
        this.pickRoot.remove(existing);
        this.meshes.delete(o.id);
      } else if (existing) {
        if (this.placed.get(o.id) !== key) {
          placeMesh(existing, o);
          this.placed.set(o.id, key);
          this.dirty = true;
        }
        continue;
      }
      this.placed.set(o.id, key);
      const mesh = createObjectMesh(o.type, o.tier ?? 0);
      mesh.userData.objectId = o.id;
      mesh.userData.locked = !!o.locked;
      mesh.userData.tier = o.tier ?? 0;
      if (o.locked) {
        // Not bought yet: a pale, see-through placeholder with a lock.
        mesh.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            (c as THREE.Mesh).material = LOCKED_MAT;
            c.castShadow = false;
          }
        });
        const lock = new THREE.Sprite(lockMaterial());
        lock.position.y = 1.6;
        lock.scale.set(0.5, 0.5, 0.5);
        lock.userData.noPick = true;
        mesh.add(lock);
      } else {
        addContactShadow(mesh, o.type);
        if (o.type === 'lamp' && this.lampLights) addLampLight(mesh);
        this.swapInModel(mesh, o.type);
      }
      placeMesh(mesh, o);
      this.meshes.set(o.id, mesh);
      toPickLayer(mesh);
      this.pickRoot.add(mesh);
      this.dirty = true;
    }
    for (const [id, mesh] of this.meshes) {
      if (seen.has(id)) continue;
      const light = mesh.getObjectByName('lampLight');
      if (light) mesh.remove(light);
      this.pickRoot.remove(mesh);
      this.meshes.delete(id);
      this.dirty = true;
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

/** Footprint-sized soft shadow; tables and big pieces get a stronger one. */
function addContactShadow(mesh: THREE.Group, type: PlacedObject['type']): void {
  const def = CATALOG[type];
  const strong = type === 'table2' || type === 'table4' || type === 'counter' || type === 'stove' || type === 'aquarium';
  const pad = type === 'chair' ? 1.0 : type === 'plant' || type === 'lamp' || type === 'heater' || type === 'parasol' ? 0.8 : 1.2;
  mesh.add(contactShadow(def.w * pad, def.d * pad, strong ? 0.6 : 0.45));
}

const MAX_LAMP_LIGHTS = 8;
let lampLightCount = 0;

/** Warm point light inside a floor lamp shade (capped for performance). */
function addLampLight(mesh: THREE.Group): void {
  if (lampLightCount >= MAX_LAMP_LIGHTS) return;
  const light = new THREE.PointLight(0xffc27a, 2, 4.5, 2);
  light.name = 'lampLight';
  light.position.set(0, 1.35, 0);
  mesh.add(light);
  lampLightCount++;
  light.addEventListener('removed', () => {
    lampLightCount--;
  });
}

/** Shared look of fixtures that are not bought yet. */
const LOCKED_MAT = new THREE.MeshStandardMaterial({ color: 0xd9d2c8, transparent: true, opacity: 0.45, roughness: 0.9, depthWrite: false });

let lockMat: THREE.SpriteMaterial | null = null;
function lockMaterial(): THREE.SpriteMaterial {
  if (lockMat) return lockMat;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(255,250,242,0.95)';
    ctx.beginPath();
    ctx.arc(32, 32, 29, 0, Math.PI * 2);
    ctx.fill();
    // The icon font is monochrome and takes the fill colour.
    ctx.fillStyle = '#4a3a32';
    ctx.font = `600 34px ${CANVAS_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🔒', 32, 35);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  lockMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  return lockMat;
}
