import * as THREE from 'three';
import { DOOR_X, FOYER, FOYER_FURNITURE, MAIN_D, MAIN_W } from '../sim/state';
import { RESTROOM_DOORS } from '../sim/zones';
import { contactShadow } from './contact';
import { glowMat, mat } from './meshes';
import { PALETTE } from './palette';
import { CANVAS_FONT } from './fonts';
import { t } from '../i18n';

function box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, cast = true): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  return mesh;
}

/** Small canvas label (e.g. "WC") as a flat plate. */
function plate(text: string, w: number, h: number, bg: string, fg: string): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = Math.round((128 * h) / w);
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = fg;
    ctx.font = `bold ${Math.round(c.height * 0.6)}px ${CANVAS_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
}

/**
 * The foyer behind the door: a runner carpet, the host's reception desk with
 * a lamp and the reservation book, and a cloakroom with coats and umbrellas.
 */
export function buildFoyer(g: THREE.Group): void {
  // Carpet with a golden border (two flat layers).
  const border = new THREE.Mesh(new THREE.PlaneGeometry(FOYER.w - 0.1, FOYER.d - 0.1).rotateX(-Math.PI / 2), mat(0xc9a24a));
  border.position.set(FOYER.x + FOYER.w / 2, 0.006, FOYER.z + FOYER.d / 2);
  border.receiveShadow = true;
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(FOYER.w - 0.3, FOYER.d - 0.3).rotateX(-Math.PI / 2), mat(0x8e2f36));
  carpet.position.set(FOYER.x + FOYER.w / 2, 0.009, FOYER.z + FOYER.d / 2);
  carpet.receiveShadow = true;
  g.add(border, carpet);

  for (const f of FOYER_FURNITURE) {
    const cx = f.x + 0.5;
    const cz = f.z + 0.5;
    const shadow = contactShadow(1.1, 1.1, 0.5);
    shadow.position.x = cx;
    shadow.position.z = cz;
    g.add(shadow);
    if (f.kind === 'reception') {
      // Desk facing the door path, with a brass lamp and an open book.
      g.add(box(0.8, 0.95, 0.55, mat(PALETTE.wood), cx, 0.475, cz));
      g.add(box(0.9, 0.05, 0.65, mat(0x3d2a20), cx, 0.97, cz));
      g.add(box(0.3, 0.03, 0.22, mat(0xfdfbf7), cx + 0.12, 1.01, cz + 0.05));
      g.add(box(0.03, 0.28, 0.03, mat(0xb08a3e), cx - 0.25, 1.12, cz - 0.1));
      g.add(box(0.16, 0.08, 0.16, glowMat(0xffd27a, 1.4), cx - 0.25, 1.28, cz - 0.1));
    } else {
      // Coat stand with three coats and an umbrella stand.
      g.add(box(0.06, 1.6, 0.06, mat(0x3d2a20), cx - 0.15, 0.8, cz - 0.1));
      g.add(box(0.36, 0.05, 0.36, mat(0x3d2a20), cx - 0.15, 0.03, cz - 0.1));
      [0x3d4452, 0x8e3b46, 0xc9a24a].forEach((c, i) => {
        const a = (i / 3) * Math.PI * 2;
        g.add(box(0.22, 0.55, 0.12, mat(c), cx - 0.15 + Math.cos(a) * 0.14, 1.2, cz - 0.1 + Math.sin(a) * 0.14));
      });
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.45, 10), mat(0x5c6b5a));
      stand.position.set(cx + 0.2, 0.225, cz + 0.15);
      stand.castShadow = true;
      g.add(stand);
      g.add(box(0.02, 0.6, 0.02, mat(0x2b3240), cx + 0.18, 0.55, cz + 0.13));
    }
  }

  // "Bitte warten – Sie werden platziert" stand at the edge of the carpet.
  const sign = plate(t('Bitte warten'), 0.5, 0.18, '#3d2a20', '#f3e6c8');
  sign.position.set(DOOR_X + 1.35, 0.95, MAIN_D - 2.6);
  sign.rotation.y = -Math.PI / 2;
  g.add(sign);
  g.add(box(0.03, 0.9, 0.03, mat(0xb08a3e), DOOR_X + 1.38, 0.45, MAIN_D - 2.6));
}

/** Two restroom doors on the inner face of the left wall (part of the wall group). */
export function buildRestrooms(wall: THREE.Group, zs: readonly number[] = RESTROOM_DOORS): void {
  const door = mat(0x6b4a35);
  const frame = mat(PALETTE.wallTrim);
  ['WC 🚹', 'WC 🚺'].forEach((label, i) => {
    const z = zs[i] ?? 10 + i;
    wall.add(box(0.06, 1.45, 0.8, frame, 0.02, 0.72, z, false));
    wall.add(box(0.06, 1.35, 0.68, door, 0.05, 0.68, z, false));
    wall.add(box(0.05, 0.05, 0.12, mat(0xb08a3e), 0.1, 0.7, z + 0.22, false));
    const p = plate(label, 0.5, 0.18, '#fdfbf7', '#3d2a20');
    p.rotation.y = Math.PI / 2;
    p.position.set(0.09, 1.2, z);
    wall.add(p);
  });
}

/**
 * Cellar entrance on the street corner next to the building: a stairwell going
 * down with a railing. Locked sign until dug, a glowing "CLUB" sign once the
 * club is open.
 */
export function buildCellarEntrance(g: THREE.Group, dug: boolean, club: boolean): void {
  const x0 = MAIN_W + 0.6;
  const z0 = MAIN_D + 0.4;
  const stone = mat(0x8d867c);
  // Low wall around the opening.
  g.add(box(2.2, 0.35, 0.12, stone, x0 + 1.1, 0.17, z0));
  g.add(box(0.12, 0.35, 1.4, stone, x0, 0.17, z0 + 0.7));
  g.add(box(0.12, 0.35, 1.4, stone, x0 + 2.2, 0.17, z0 + 0.7));
  if (!dug) {
    // Boarded-up cellar hatch.
    g.add(box(2.0, 0.06, 1.3, mat(0x6b4a35), x0 + 1.1, 0.04, z0 + 0.7));
    for (const dx of [0.4, 1.1, 1.8]) g.add(box(0.1, 0.07, 1.3, mat(0x4e3526), x0 + dx, 0.08, z0 + 0.7));
  } else {
    // Dark stairwell with steps going down.
    g.add(box(2.0, 0.02, 1.3, mat(0x1d1a1f), x0 + 1.1, 0.005, z0 + 0.7, false));
    for (let i = 0; i < 4; i++) g.add(box(2.0, 0.05, 0.25, mat(0x5d5751), x0 + 1.1, 0.02 - i * 0.002, z0 + 0.2 + i * 0.3, false));
    // Railing.
    const rail = mat(0x2b3240);
    for (const dx of [0, 2.2]) {
      g.add(box(0.05, 0.55, 0.05, rail, x0 + dx, 0.6, z0 + 0.1));
      g.add(box(0.05, 0.55, 0.05, rail, x0 + dx, 0.6, z0 + 1.3));
      g.add(box(0.04, 0.04, 1.25, rail, x0 + dx, 0.88, z0 + 0.7));
    }
  }
  // Sign on a post: locked / cellar / club (neon).
  g.add(box(0.06, 1.6, 0.06, mat(0x2b3240), x0 + 2.4, 0.8, z0));
  const text = club ? 'CLUB' : dug ? t('Keller') : t('🔒 Keller');
  const sign = plate(text, 0.9, 0.32, club ? '#1a1030' : '#3d2a20', club ? '#ff5ad1' : '#f3e6c8');
  if (club) {
    // Neon: the label itself glows.
    const m = sign.material as THREE.MeshStandardMaterial;
    m.emissiveMap = m.map;
    m.emissive = new THREE.Color(0xffffff);
    m.emissiveIntensity = 0.9;
  }
  sign.position.set(x0 + 2.4, 1.5, z0 + 0.05);
  g.add(sign);
}
