import * as THREE from 'three';
import { CATALOG, type ObjectType } from '../sim/catalog';
import { PALETTE } from './palette';

/** Shared flat-shaded materials, one per colour. */
const materials = new Map<number, THREE.MeshStandardMaterial>();
export function mat(color: number): THREE.MeshStandardMaterial {
  let m = materials.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true });
    materials.set(color, m);
  }
  return m;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const g = cached(`box${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(rt: number, rb: number, h: number, color: number, x = 0, y = 0, z = 0, seg = 8): THREE.Mesh {
  const g = cached(`cyl${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function ico(r: number, color: number, x: number, y: number, z: number): THREE.Mesh {
  const g = cached(`ico${r}`, () => new THREE.IcosahedronGeometry(r, 0));
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/**
 * Builds a low-poly mesh for an object at rotation 0, centred on its footprint
 * (x extent = def.w, z extent = def.d), standing on y = 0. Chairs face +z.
 */
export function createObjectMesh(type: ObjectType): THREE.Group {
  const def = CATALOG[type];
  const g = new THREE.Group();
  const W = def.w;
  const D = def.d;
  switch (type) {
    case 'table2':
    case 'table4': {
      const topW = W - 0.12;
      const topD = D - 0.12;
      g.add(box(topW, 0.08, topD, PALETTE.tableTop, 0, 0.62));
      g.add(box(topW - 0.1, 0.03, topD - 0.1, PALETTE.cloth, 0, 0.7));
      const lx = topW / 2 - 0.1;
      const lz = topD / 2 - 0.1;
      for (const [x, z] of [
        [-lx, -lz],
        [lx, -lz],
        [-lx, lz],
        [lx, lz],
      ] as const) {
        g.add(box(0.07, 0.62, 0.07, PALETTE.wood, x, 0, z));
      }
      // Small vase as a centrepiece.
      g.add(cyl(0.05, 0.06, 0.12, PALETTE.pot, 0, 0.73, 0, 6));
      g.add(ico(0.06, PALETTE.seat, 0, 0.88, 0));
      break;
    }
    case 'chair': {
      g.add(box(0.48, 0.07, 0.48, PALETTE.seat, 0, 0.38));
      g.add(box(0.48, 0.5, 0.07, PALETTE.wood, 0, 0.45, -0.21));
      for (const [x, z] of [
        [-0.19, -0.19],
        [0.19, -0.19],
        [-0.19, 0.19],
        [0.19, 0.19],
      ] as const) {
        g.add(box(0.06, 0.38, 0.06, PALETTE.woodDark, x, 0, z));
      }
      break;
    }
    case 'stove': {
      g.add(box(W - 0.08, 0.86, D - 0.12, PALETTE.steel, 0, 0));
      g.add(box(W - 0.08, 0.04, D - 0.12, PALETTE.steelDark, 0, 0.86));
      for (const x of [-0.5, 0.5]) {
        for (const z of [-0.16, 0.16]) g.add(cyl(0.12, 0.12, 0.03, PALETTE.burner, x * (W / 2), 0.9, z, 10));
      }
      g.add(box(W - 0.3, 0.2, 0.04, PALETTE.steelDark, 0, 0.3, (D - 0.12) / 2));
      // A pot on the stove.
      g.add(cyl(0.15, 0.13, 0.2, PALETTE.steelDark, -W / 4, 0.93, 0.05, 10));
      break;
    }
    case 'counter': {
      g.add(box(W - 0.06, 0.9, D - 0.2, PALETTE.counter, 0, 0));
      g.add(box(W, 0.07, D - 0.1, PALETTE.counterTop, 0, 0.9));
      g.add(cyl(0.16, 0.16, 0.02, PALETTE.cloth, 0.4, 0.97, 0, 12));
      break;
    }
    case 'plant': {
      g.add(cyl(0.2, 0.15, 0.36, PALETTE.pot, 0, 0, 0, 8));
      g.add(ico(0.3, PALETTE.leaf, 0, 0.62, 0));
      g.add(ico(0.2, PALETTE.leafDark, 0.12, 0.85, 0.05));
      g.add(ico(0.17, PALETTE.leaf, -0.1, 0.92, -0.08));
      break;
    }
  }
  g.userData.type = type;
  return g;
}

/** World-space centre of an object footprint. */
export function footprintCenter(x: number, z: number, w: number, d: number): THREE.Vector3 {
  return new THREE.Vector3(x + w / 2, 0, z + d / 2);
}
