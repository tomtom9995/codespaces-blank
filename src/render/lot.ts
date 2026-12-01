import * as THREE from 'three';
import { LAYOUTS } from '../sim/content';
import { DOOR_X, MAIN_D, MAIN_W, type SimState } from '../sim/state';
import { GARDEN_DOOR_Z, outdoorOpen, zoneAt, zoneOwned } from '../sim/zones';
import { mat } from './meshes';
import { PALETTE } from './palette';

const OUT = {
  sidewalk: 0xd6d0c6,
  sidewalkB: 0xccc5ba,
  deck: 0xc89b6d,
  deckB: 0xbd8f61,
  grass: 0x9cc77f,
  grassB: 0x93be76,
  gravel: 0xc9bca6,
  asphalt: 0x8d8f94,
  fence: 0x8a6a4c,
  hedge: 0x6fa463,
  lockTint: 0xb9b3a8,
};

/**
 * Ground, walls and outdoor areas of the lot. Rebuilt whenever ownership,
 * weather or the floor plan changes.
 */
export class LotLayer {
  readonly group = new THREE.Group();
  private key = '';

  update(sim: SimState): void {
    const e = sim.expansions;
    const key = `${sim.layout}|${e.terrace.level}|${e.garden.level}|${outdoorOpen(sim, 'terrace')}|${outdoorOpen(sim, 'garden')}`;
    if (key === this.key) return;
    this.key = key;
    this.group.clear();
    this.build(sim);
  }

  private build(sim: SimState): void {
    const { width, depth } = sim.grid;
    const g = this.group;

    // Surrounding ground and base slab.
    const ground = new THREE.Mesh(new THREE.BoxGeometry(width + 14, 0.2, depth + 16), mat(0xe2d8c8));
    ground.position.set(width / 2, -0.32, depth / 2 + 3);
    ground.receiveShadow = true;
    g.add(ground);
    const street = new THREE.Mesh(new THREE.BoxGeometry(width + 14, 0.05, 4.5), mat(OUT.asphalt));
    street.position.set(width / 2, -0.2, depth + 6.8);
    street.receiveShadow = true;
    g.add(street);
    for (let x = -6; x < width + 7; x += 2.4) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.051, 0.12), mat(0xf3efe6));
      dash.position.set(x, -0.17, depth + 6.8);
      g.add(dash);
    }

    // Tiles: one InstancedMesh, colour per cell.
    const tileGeo = new THREE.BoxGeometry(0.97, 0.08, 0.97);
    tileGeo.translate(0, -0.04, 0);
    const tiles = new THREE.InstancedMesh(tileGeo, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), width * depth);
    tiles.receiveShadow = true;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    let i = 0;
    for (let z = 0; z < depth; z++) {
      for (let x = 0; x < width; x++) {
        const zone = zoneAt(x, z);
        const even = (x + z) % 2 === 0;
        let color: number;
        let y = 0;
        if (zone === 'main') color = even ? PALETTE.floorA : PALETTE.floorB;
        else if (zone === 'aisle') color = even ? OUT.sidewalk : OUT.sidewalkB;
        else if (zone === 'terrace') color = zoneOwned(sim, x, z) ? (x % 2 === 0 ? OUT.deck : OUT.deckB) : even ? OUT.sidewalk : OUT.sidewalkB;
        else if (zone === 'garden') color = zoneOwned(sim, x, z) ? (even ? OUT.grass : OUT.grassB) : OUT.gravel;
        else {
          color = OUT.sidewalk;
          y = -0.01;
        }
        m.makeTranslation(x + 0.5, y, z + 0.5);
        tiles.setMatrixAt(i, m);
        tiles.setColorAt(i, c.set(color));
        i++;
      }
    }
    tiles.instanceMatrix.needsUpdate = true;
    if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
    g.add(tiles);

    const slab = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.5, depth + 0.4), mat(PALETTE.base));
    slab.position.set(width / 2, -0.33, depth / 2);
    slab.receiveShadow = true;
    g.add(slab);

    // Walls of the main room: tall at the back, low (cut-away) where the camera looks in.
    const wall = (x: number, z: number, w: number, d: number, h: number, color = PALETTE.wall) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
      mesh.position.set(x + w / 2, h / 2 - 0.08, z + d / 2);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.1, d + 0.02), mat(PALETTE.wallTrim));
      trim.position.set(x + w / 2, h - 0.08, z + d / 2);
      g.add(trim);
    };
    const t = 0.2;
    const H = 1.7;
    const low = 0.55;
    wall(-t, -t, MAIN_W + t, t, H); // back
    wall(-t, 0, t, MAIN_D, H); // left
    // Windows in the back wall.
    for (const wx of [2.5, 6, 9.5]) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.7, 0.05),
        new THREE.MeshStandardMaterial({ color: 0xbfe0f0, emissive: 0x9fd0ea, emissiveIntensity: 0.35, roughness: 0.2 }),
      );
      win.position.set(wx, 0.95, 0.01);
      g.add(win);
    }
    // Front (to the terrace) with the door gap.
    wall(0, MAIN_D - t / 2, DOOR_X, t, low);
    wall(DOOR_X + 1, MAIN_D - t / 2, MAIN_W - DOOR_X - 1, t, low);
    // Right side (to the garden) with the side door.
    wall(MAIN_W - t / 2, 0, t, GARDEN_DOOR_Z, low);
    wall(MAIN_W - t / 2, GARDEN_DOOR_Z + 1, t, MAIN_D - GARDEN_DOOR_Z - 1, low);
    // Door frames.
    const post = (x: number, z: number) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.45, 0.12), mat(PALETTE.wallTrim));
      p.position.set(x, 0.64, z);
      p.castShadow = true;
      g.add(p);
    };
    post(DOOR_X, MAIN_D);
    post(DOOR_X + 1, MAIN_D);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.12, 0.14), mat(PALETTE.wallTrim));
    beam.position.set(DOOR_X + 0.5, 1.38, MAIN_D);
    g.add(beam);
    const mat2 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.03, 0.6), mat(PALETTE.door));
    mat2.position.set(DOOR_X + 0.5, 0.015, MAIN_D - 0.45);
    g.add(mat2);

    // Floor plan: pillars, wall blocks, chimney.
    for (const b of LAYOUTS[sim.layout].blocks) {
      if (b.kind === 'pillar') {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 2.2, 10), mat(PALETTE.wall));
        p.position.set(b.x + 0.5, 1.02, b.z + 0.5);
        p.castShadow = true;
        p.receiveShadow = true;
        g.add(p);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.8), mat(PALETTE.wallTrim));
        cap.position.set(b.x + 0.5, 0.05, b.z + 0.5);
        g.add(cap);
      } else if (b.kind === 'chimney') {
        wall(b.x + 0.05, b.z, b.w - 0.1, b.d, 1.25, 0xb36b4e);
        const fire = new THREE.Mesh(
          new THREE.BoxGeometry(b.w * 0.5, 0.4, 0.1),
          new THREE.MeshStandardMaterial({ color: 0xff9a4a, emissive: 0xff7a2a, emissiveIntensity: 1.2 }),
        );
        fire.position.set(b.x + b.w / 2, 0.3, b.z + b.d + 0.01);
        g.add(fire);
      } else {
        wall(b.x, b.z, b.w, b.d, b.x === 0 || b.z === 0 ? H : 1.05);
      }
    }

    // Garden: fence + hedges when owned, a construction fence otherwise.
    const gardenOwnedTo = MAIN_W + [0, 4, 8][sim.expansions.garden.level]!;
    if (sim.expansions.garden.level > 0) {
      const fence = (x: number, z: number, w: number, d: number) => {
        const f = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), mat(OUT.fence));
        f.position.set(x + w / 2, 0.17, z + d / 2);
        f.castShadow = true;
        g.add(f);
      };
      fence(MAIN_W, -0.15, gardenOwnedTo - MAIN_W, 0.1);
      fence(gardenOwnedTo - 0.05, 0, 0.1, MAIN_D);
      fence(MAIN_W, MAIN_D - 0.05, gardenOwnedTo - MAIN_W, 0.1);
      // A tree in the back corner.
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.4, 6), mat(0x8a6a4c));
      trunk.position.set(gardenOwnedTo - 0.8, 0.62, 0.8);
      trunk.castShadow = true;
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 0), mat(OUT.hedge));
      crown.position.set(gardenOwnedTo - 0.8, 1.8, 0.8);
      crown.castShadow = true;
      g.add(trunk, crown);
    }
    this.addSign(sim, 'garden', gardenOwnedTo);
    this.addSign(sim, 'terrace', 0);
  }

  private addSign(sim: SimState, zone: 'terrace' | 'garden', gardenOwnedTo: number): void {
    const lvl = zone === 'terrace' ? sim.expansions.terrace.level : sim.expansions.garden.level;
    let text: string | null = null;
    if (lvl === 0) text = zone === 'terrace' ? '🔒 Terrasse · 🏢 Ausbau' : '🔒 Biergarten · 🏢 Ausbau';
    else if (!outdoorOpen(sim, zone)) text = zone === 'terrace' ? '⛔ Terrasse geschlossen' : '⛔ Biergarten zu';
    if (!text) return;
    const sprite = labelSprite(text);
    if (zone === 'terrace') sprite.position.set(3, 1.1, MAIN_D + 1.2);
    else sprite.position.set(lvl === 0 ? MAIN_W + 4 : (MAIN_W + gardenOwnedTo) / 2, 1.3, 6);
    this.group.add(sprite);
  }
}

export function labelSprite(text: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(255,250,242,0.92)';
    ctx.beginPath();
    ctx.roundRect?.(4, 4, 504, 88, 40);
    ctx.fill();
    ctx.fillStyle = '#4a3a32';
    ctx.font = 'bold 40px -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 50);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  s.renderOrder = 12;
  s.scale.set(3.6, 0.68, 1);
  return s;
}
