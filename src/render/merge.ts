import * as THREE from 'three';
import { floatGeometry } from './floatGeometry';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

interface Bucket {
  material: THREE.Material;
  /** Material colours go into a vertex colour attribute (shared material). */
  colorize: boolean;
  cast: boolean;
  receive: boolean;
  renderOrder: number;
  meshes: THREE.Mesh[];
}

function mergeable(m: THREE.Mesh): m is THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  return (
    m.isMesh &&
    !(m as unknown as THREE.SkinnedMesh).isSkinnedMesh &&
    !(m as unknown as THREE.InstancedMesh).isInstancedMesh &&
    !m.userData.keep &&
    !Array.isArray(m.material) &&
    m.geometry.morphAttributes.position === undefined
  );
}

const vcMaterials = new Map<string, THREE.MeshStandardMaterial>();

/** Plain coloured standard material (no texture, no glow, opaque) → shared vertex-colour twin. */
function vertexColorTwin(m: THREE.Material): THREE.MeshStandardMaterial | null {
  const s = m as THREE.MeshStandardMaterial;
  if (!s.isMeshStandardMaterial || (s as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) return null;
  if (s.map || s.normalMap || s.roughnessMap || s.transparent || s.vertexColors || s.alphaTest > 0) return null;
  if (s.emissive.getHex() !== 0 || s.side !== THREE.FrontSide) return null;
  const key = `${s.roughness.toFixed(2)}|${s.metalness.toFixed(2)}|${s.flatShading}`;
  let t = vcMaterials.get(key);
  if (!t) {
    t = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: s.roughness, metalness: s.metalness, flatShading: s.flatShading });
    vcMaterials.set(key, t);
  }
  return t;
}

/** Groups the mergeable, visible meshes below `root` by material, shadow flags and attribute layout. */
function collect(root: THREE.Object3D, skip: ReadonlySet<THREE.Object3D>, colorize = true): Map<string, Bucket> {
  const buckets = new Map<string, Bucket>();
  const visit = (o: THREE.Object3D): void => {
    for (const c of o.children) {
      if (skip.has(c) || !c.visible) continue;
      const m = c as THREE.Mesh;
      if (mergeable(m)) {
        const attrs = Object.keys(m.geometry.attributes).sort().join(',');
        const twin = colorize ? vertexColorTwin(m.material) : null;
        const material = twin ?? m.material;
        const key = `${material.uuid}|${m.castShadow}|${m.receiveShadow}|${m.renderOrder}|${attrs}`;
        const b = buckets.get(key) ?? {
          material,
          colorize: twin !== null,
          cast: m.castShadow,
          receive: m.receiveShadow,
          renderOrder: m.renderOrder,
          meshes: [],
        };
        buckets.set(key, b);
        b.meshes.push(m);
      }
      visit(c);
    }
  };
  visit(root);
  return buckets;
}

/** One mesh from many, in the space given by `inverse` (world → target local). */
function mergeBucket(b: Bucket, inverse: THREE.Matrix4): THREE.Mesh | null {
  const tmp = new THREE.Matrix4();
  const geos = b.meshes.map((m) => {
    const g = floatGeometry(m.geometry);
    g.clearGroups();
    g.applyMatrix4(tmp.multiplyMatrices(inverse, m.matrixWorld));
    if (b.colorize) {
      const c = (m.material as THREE.MeshStandardMaterial).color;
      const n = g.attributes.position!.count;
      const colors = new Float32Array(n * 3);
      for (let v = 0; v < n; v++) colors.set([c.r, c.g, c.b], v * 3);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    return g;
  });
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (!merged) return null;
  merged.computeBoundingSphere();
  const mesh = new THREE.Mesh(merged, b.material);
  mesh.castShadow = b.cast;
  mesh.receiveShadow = b.receive;
  mesh.renderOrder = b.renderOrder;
  mesh.name = 'merged';
  return mesh;
}

/**
 * Merges the static meshes below `root` into one mesh per material (and shadow
 * flags), in `root`'s local space. Cuts draw calls for scenery a lot.
 *
 * Not merged: nodes in `skip` (and everything below them), skinned/instanced
 * meshes, meshes with `userData.keep`, sprites, lights and other non-meshes.
 * Returns the number of meshes that were merged away.
 */
export function mergeStatic(root: THREE.Object3D, skip: ReadonlySet<THREE.Object3D> = new Set()): number {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  let removed = 0;
  for (const b of collect(root, skip).values()) {
    if (b.meshes.length < 2 && !b.colorize) continue;
    const mesh = mergeBucket(b, inverse);
    if (!mesh) continue;
    for (const m of b.meshes) m.removeFromParent();
    root.add(mesh);
    removed += b.meshes.length - 1;
  }
  pruneEmpty(root, skip);
  return removed;
}

/**
 * Builds merged copies of everything visible below `source` into `target`
 * (cleared first). The source stays as it is, e.g. for picking.
 */
export function buildBatch(source: THREE.Object3D, target: THREE.Group): void {
  for (const c of target.children) (c as THREE.Mesh).geometry?.dispose();
  target.clear();
  source.updateMatrixWorld(true);
  target.updateMatrixWorld(true);
  const inverse = target.matrixWorld.clone().invert();
  for (const b of collect(source, new Set()).values()) {
    const mesh = mergeBucket(b, inverse);
    if (mesh) target.add(mesh);
  }
}

/** Removes groups that ended up without any children. */
function pruneEmpty(o: THREE.Object3D, skip: ReadonlySet<THREE.Object3D>): void {
  for (const c of [...o.children]) {
    if (skip.has(c)) continue;
    pruneEmpty(c, skip);
    if ((c.type === 'Group' || c.type === 'Object3D') && c.children.length === 0) c.removeFromParent();
  }
}
