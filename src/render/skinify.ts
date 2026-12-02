import * as THREE from 'three';
import { floatGeometry } from './floatGeometry';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Turns a model made of rigid, node-animated parts (one mesh per limb) into a
 * single skinned mesh: every part becomes a bone with weight 1, material
 * colours move into vertex colours. One draw call per person instead of ~9,
 * and the existing animation clips still work (bones keep the node names).
 *
 * `colorOf` may override a part's colour (e.g. the shirt). Returns false and
 * leaves the model untouched when it has textures or is already skinned.
 */
export function skinify(body: THREE.Object3D, colorOf: (m: THREE.MeshStandardMaterial) => THREE.Color): boolean {
  const meshes: THREE.Mesh[] = [];
  let ok = true;
  body.traverse((o) => {
    const m = o as THREE.Mesh;
    if ((m as unknown as THREE.SkinnedMesh).isSkinnedMesh) ok = false;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (Array.isArray(m.material) || mat.map || !mat.color) ok = false;
    meshes.push(m);
  });
  if (!ok || meshes.length < 2) return false;

  body.updateMatrixWorld(true);
  const toBody = body.matrixWorld.clone().invert();
  const tmp = new THREE.Matrix4();
  const bones: THREE.Bone[] = [];
  const geos: THREE.BufferGeometry[] = [];
  let roughness = 0;
  meshes.forEach((m, i) => {
    const mat = m.material as THREE.MeshStandardMaterial;
    roughness += mat.roughness;
    const g = floatGeometry(m.geometry);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.clearGroups();
    g.applyMatrix4(tmp.multiplyMatrices(toBody, m.matrixWorld));
    const n = g.attributes.position!.count;
    const c = colorOf(mat);
    const colors = new Float32Array(n * 3);
    const index = new Uint16Array(n * 4);
    const weight = new Float32Array(n * 4);
    for (let v = 0; v < n; v++) {
      colors.set([c.r, c.g, c.b], v * 3);
      index[v * 4] = i;
      weight[v * 4] = 1;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    geos.push(g);

    // The part's node becomes a bone (same name and transform, children move over).
    const bone = new THREE.Bone();
    bone.name = m.name;
    bone.position.copy(m.position);
    bone.quaternion.copy(m.quaternion);
    bone.scale.copy(m.scale);
    const parent = m.parent!;
    parent.add(bone);
    for (const child of [...m.children]) bone.add(child);
    parent.remove(m);
    bones.push(bone);
  });

  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (!merged) return false;
  const skinned = new THREE.SkinnedMesh(merged, sharedMaterial(roughness / meshes.length));
  skinned.name = 'skinned';
  skinned.castShadow = true;
  body.add(skinned);
  body.updateMatrixWorld(true);
  skinned.bind(new THREE.Skeleton(bones));
  return true;
}

const materials = new Map<number, THREE.MeshStandardMaterial>();
function sharedMaterial(roughness: number): THREE.MeshStandardMaterial {
  const key = Math.round(roughness * 20);
  let m = materials.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: key / 20, metalness: 0 });
    materials.set(key, m);
  }
  return m;
}
