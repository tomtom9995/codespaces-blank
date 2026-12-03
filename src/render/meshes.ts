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

/** Emissive materials whose glow follows the time of day (lamps, windows, neon). */
export const glowMaterials = new Set<THREE.MeshStandardMaterial>();

export function glowMat(color: number, base = 1.2): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: base * 0.3, flatShading: true });
  m.userData.glowBase = base;
  glowMaterials.add(m);
  return m;
}

/** Called each frame by the renderer with 0 (day) … 1 (night). */
export function updateGlow(level: number): void {
  for (const m of glowMaterials) {
    const base = (m.userData.glowBase as number | undefined) ?? 1;
    m.emissiveIntensity = base * (0.25 + 0.75 * level);
  }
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
export function createObjectMesh(type: ObjectType, tier = 0): THREE.Group {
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
      // Pot with lid, and a pan with a handle.
      g.add(cyl(0.15, 0.13, 0.22, PALETTE.steelDark, -W / 4, 0.92, 0.05, 12));
      g.add(cyl(0.16, 0.16, 0.03, 0x9aa3ad, -W / 4, 1.14, 0.05, 12));
      g.add(cyl(0.17, 0.14, 0.06, 0x2b2f36, W / 4, 0.92, -0.05, 12));
      g.add(box(0.28, 0.03, 0.05, 0x2b2f36, W / 4 + 0.3, 0.94, -0.05));
      // Extractor hood above.
      g.add(box(W - 0.2, 0.18, D * 0.6, PALETTE.steel, 0, 1.75, -0.1));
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
    case 'lamp': {
      g.add(cyl(0.16, 0.2, 0.06, PALETTE.woodDark, 0, 0, 0, 10));
      g.add(cyl(0.03, 0.03, 1.3, PALETTE.woodDark, 0, 0.06, 0, 6));
      const shade = cyl(0.14, 0.24, 0.3, PALETTE.lampShade, 0, 1.3, 0, 10);
      shade.material = glowMat(PALETTE.lampShade);
      g.add(shade);
      break;
    }
    case 'shelf': {
      // Open bookshelf facing +z, back panel at -z.
      g.add(box(0.9, 1.5, 0.06, PALETTE.woodDark, 0, 0, -0.4));
      for (const x of [-0.42, 0.42]) g.add(box(0.06, 1.5, 0.42, PALETTE.wood, x, 0, -0.2));
      for (const y of [0, 0.38, 0.76, 1.14, 1.47]) g.add(box(0.84, 0.04, 0.42, PALETTE.wood, 0, y, -0.2));
      for (const y of [0.04, 0.42, 0.8, 1.18]) {
        g.add(box(0.16, 0.28, 0.26, PALETTE.books, -0.26, y, -0.24));
        g.add(box(0.1, 0.24, 0.26, PALETTE.seat, -0.1, y, -0.24));
        g.add(box(0.14, 0.3, 0.26, PALETTE.counter, 0.06, y, -0.24));
        g.add(box(0.12, 0.22, 0.26, PALETTE.lampShade, 0.24, y, -0.24));
      }
      break;
    }
    case 'aquarium': {
      g.add(box(W - 0.15, 0.6, D - 0.3, PALETTE.woodDark, 0, 0));
      const tank = box(W - 0.2, 0.7, D - 0.35, PALETTE.water, 0, 0.6);
      tank.material = new THREE.MeshStandardMaterial({ color: PALETTE.water, transparent: true, opacity: 0.6, roughness: 0.2 });
      g.add(tank);
      g.add(ico(0.07, 0xf2a03d, -0.3, 0.95, 0));
      g.add(ico(0.06, 0xe5634f, 0.25, 1.05, 0.05));
      g.add(ico(0.05, 0xf6d186, 0.05, 0.8, -0.05));
      g.add(box(W - 0.15, 0.05, D - 0.3, PALETTE.woodDark, 0, 1.3));
      break;
    }
    case 'bar': {
      // Long bar: dark wood front, light top, taps, a back shelf with bottles, two stools.
      g.add(box(W - 0.1, 1.0, D - 0.35, PALETTE.woodDark, 0, 0, 0.05));
      g.add(box(W, 0.07, D - 0.25, PALETTE.counterTop, 0, 1.0, 0.05));
      for (const x of [-0.5, -0.3]) g.add(box(0.05, 0.28, 0.05, 0xb08a3e, x, 1.07, -0.1));
      g.add(box(W - 0.3, 0.05, 0.18, PALETTE.wood, 0, 1.45, -0.38));
      [0x2f8a4c, 0x8e3b46, 0xc9a24a, 0x4a7fb5, 0xd0654f, 0x2f8a4c].forEach((c, i) => g.add(box(0.08, 0.24, 0.08, c, -1.05 + i * 0.42, 1.5, -0.38)));
      for (const x of [-0.8, 0.8]) {
        g.add(cyl(0.16, 0.16, 0.05, PALETTE.seat, x, 0.68, 0.42, 10));
        g.add(cyl(0.03, 0.03, 0.68, PALETTE.woodDark, x, 0, 0.42, 6));
      }
      break;
    }
    case 'fountain': {
      g.add(cyl(0.85, 0.9, 0.35, PALETTE.stone, 0, 0, 0, 12));
      const pool = cyl(0.75, 0.75, 0.05, PALETTE.water, 0, 0.32, 0, 12);
      pool.material = new THREE.MeshStandardMaterial({ color: PALETTE.water, transparent: true, opacity: 0.8, roughness: 0.2 });
      g.add(pool);
      g.add(cyl(0.12, 0.16, 0.8, PALETTE.stone, 0, 0.35, 0, 8));
      g.add(cyl(0.35, 0.2, 0.12, PALETTE.stone, 0, 1.1, 0, 10));
      g.add(ico(0.12, PALETTE.water, 0, 1.3, 0));
      break;
    }
  }
  g.userData.type = type;
  if (tier > 0) addTierTrim(g, type, tier, W, D);
  return g;
}

/** World-space centre of an object footprint. */
export function footprintCenter(x: number, z: number, w: number, d: number): THREE.Vector3 {
  return new THREE.Vector3(x + w / 2, 0, z + d / 2);
}

const GOLD = 0xd4af5a;
const COPPER = 0xc0703a;
const WINE = 0x8c2f39;

/** Furnishing tiers (AS-1): a long white cloth, then a runner and a candle; copper and brass in the kitchen. */
function addTierTrim(parent: THREE.Group, type: ObjectType, tier: number, W: number, D: number): void {
  const g = new THREE.Group();
  g.name = 'tierTrim';
  parent.add(g);
  switch (type) {
    case 'table2':
    case 'table4': {
      const topW = W - 0.12;
      const topD = D - 0.12;
      g.add(box(topW + 0.04, 0.24, topD + 0.04, 0xffffff, 0, 0.48));
      if (tier >= 2) {
        g.add(box(topW + 0.06, 0.015, 0.22, WINE, 0, 0.72));
        g.add(cyl(0.05, 0.06, 0.04, GOLD, topW / 4, 0.73, 0, 8));
        g.add(cyl(0.025, 0.025, 0.16, 0xfff4d6, topW / 4, 0.77, 0, 6));
      }
      break;
    }
    case 'stove':
      g.add(box(W - 0.06, 0.05, 0.05, tier >= 2 ? GOLD : COPPER, 0, 0.7, (D - 0.12) / 2 + 0.02));
      if (tier >= 2) g.add(cyl(0.12, 0.1, 0.16, COPPER, 0, 0.92, 0.12, 12));
      break;
    case 'plant':
    case 'lamp':
      g.add(cyl(0.23, 0.23, 0.05, tier >= 2 ? GOLD : COPPER, 0, 0, 0, 10));
      break;
    default:
      break;
  }
}
