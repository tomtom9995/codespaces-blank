import * as THREE from 'three';
import { PALETTE } from './palette';

/**
 * Tile floor as a single InstancedMesh (one draw call), plus a raised base
 * slab and two low back walls for the diorama look. Cell (x, z) has its
 * centre at world (x + 0.5, 0, z + 0.5).
 */
export function createFloor(width: number, depth: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'floor';

  const tileGeo = new THREE.BoxGeometry(0.96, 0.08, 0.96);
  tileGeo.translate(0, -0.04, 0);
  const tileMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, flatShading: true });
  const tiles = new THREE.InstancedMesh(tileGeo, tileMat, width * depth);
  tiles.name = 'tiles';
  tiles.receiveShadow = true;
  const m = new THREE.Matrix4();
  const colorA = new THREE.Color(PALETTE.floorA);
  const colorB = new THREE.Color(PALETTE.floorB);
  let i = 0;
  for (let z = 0; z < depth; z++) {
    for (let x = 0; x < width; x++) {
      m.makeTranslation(x + 0.5, 0, z + 0.5);
      tiles.setMatrixAt(i, m);
      tiles.setColorAt(i, (x + z) % 2 === 0 ? colorA : colorB);
      i++;
    }
  }
  tiles.instanceMatrix.needsUpdate = true;
  if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
  group.add(tiles);

  // Base slab under the tiles.
  const baseMat = new THREE.MeshStandardMaterial({ color: PALETTE.base, roughness: 1, flatShading: true });
  const base = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.5, depth + 0.4), baseMat);
  base.position.set(width / 2, -0.33, depth / 2);
  base.receiveShadow = true;
  group.add(base);

  // Two low back walls (far side from the iso camera: x = 0 and z = 0).
  const wallMat = new THREE.MeshStandardMaterial({ color: PALETTE.wall, roughness: 0.95, flatShading: true });
  const trimMat = new THREE.MeshStandardMaterial({ color: PALETTE.wallTrim, roughness: 0.9, flatShading: true });
  const wallH = 1.6;
  const t = 0.2;
  const addWall = (w: number, d: number, x: number, z: number) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), wallMat);
    wall.position.set(x, wallH / 2 - 0.08, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.12, d + 0.02), trimMat);
    trim.position.set(x, wallH - 0.08, z);
    trim.castShadow = true;
    group.add(trim);
  };
  addWall(width + t, t, width / 2 - t / 2, -t / 2);
  addWall(t, depth, -t / 2, depth / 2);

  return group;
}

/** Thin outline marking a selected cell. */
export function createCellMarker(): THREE.Mesh {
  const geo = new THREE.RingGeometry(0.36, 0.46, 4, 1);
  geo.rotateZ(Math.PI / 4);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: PALETTE.select, transparent: true, opacity: 0.9 });
  const marker = new THREE.Mesh(geo, mat);
  marker.name = 'cell-marker';
  marker.position.y = 0.01;
  marker.scale.setScalar(1.35);
  marker.visible = false;
  return marker;
}

/** Door mat on the entrance cell plus two small door posts at the front edge. */
export function createDoormat(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: PALETTE.door, roughness: 1, flatShading: true });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.03, 0.8), mat);
  mesh.position.set(x + 0.5, 0.015, z + 0.5);
  mesh.receiveShadow = true;
  g.add(mesh);
  const postMat = new THREE.MeshStandardMaterial({ color: PALETTE.wallTrim, roughness: 0.9, flatShading: true });
  for (const dx of [0.02, 0.98]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 0.1), postMat);
    post.position.set(x + dx, 0.62, z + 1.02);
    post.castShadow = true;
    g.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.12, 0.12), postMat);
  beam.position.set(x + 0.5, 1.36, z + 1.02);
  beam.castShadow = true;
  g.add(beam);
  return g;
}
