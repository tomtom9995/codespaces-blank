import * as THREE from 'three';

/**
 * Fake ambient occlusion: soft dark blobs under furniture and people, and
 * dark gradients along wall bases. Cheap (one shared texture/material).
 */
let blobTex: THREE.CanvasTexture | null = null;
let edgeTex: THREE.CanvasTexture | null = null;

function blobTexture(): THREE.CanvasTexture {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,0.85)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
}

function edgeTexture(): THREE.CanvasTexture {
  if (edgeTex) return edgeTex;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(0,0,0,0.6)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 64);
  }
  edgeTex = new THREE.CanvasTexture(c);
  return edgeTex;
}

const blobMats = new Map<number, THREE.MeshBasicMaterial>();
function blobMat(opacity: number): THREE.MeshBasicMaterial {
  const key = Math.round(opacity * 20);
  let m = blobMats.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: key / 20, toneMapped: false });
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    blobMats.set(key, m);
  }
  return m;
}

const planeGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/** Soft contact shadow of size w × d (world units), lying at y = 0.01. */
export function contactShadow(w: number, d: number, opacity = 0.55): THREE.Mesh {
  const m = new THREE.Mesh(planeGeo, blobMat(opacity));
  m.scale.set(w, 1, d);
  m.position.y = 0.012;
  m.renderOrder = 1;
  m.userData.noPick = true;
  return m;
}

/**
 * Darkening strip along the inside of a wall. `dir` is the direction pointing
 * away from the wall into the room.
 */
export function wallOcclusion(x: number, z: number, length: number, dir: 'x+' | 'x-' | 'z+' | 'z-', depth = 0.7): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ map: edgeTexture(), transparent: true, depthWrite: false, opacity: 0.55, toneMapped: false });
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 1;
  // Texture V runs 0 (dark) → 1 (clear); orient it away from the wall.
  if (dir === 'z+') {
    m.scale.set(length, 1, depth);
    m.rotation.y = Math.PI;
    m.position.set(x + length / 2, 0.011, z + depth / 2);
  } else if (dir === 'z-') {
    m.scale.set(length, 1, depth);
    m.position.set(x + length / 2, 0.011, z - depth / 2);
  } else if (dir === 'x+') {
    m.scale.set(length, 1, depth);
    m.rotation.y = -Math.PI / 2;
    m.position.set(x + depth / 2, 0.011, z + length / 2);
  } else {
    m.scale.set(length, 1, depth);
    m.rotation.y = Math.PI / 2;
    m.position.set(x - depth / 2, 0.011, z + length / 2);
  }
  return m;
}
