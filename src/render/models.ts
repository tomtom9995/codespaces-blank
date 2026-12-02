import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { CATALOG, type ObjectType } from '../sim/catalog';

export interface ModelEntry {
  /** Path relative to public/models. */
  file: string;
  /** Extra rotation so the model faces +z like the procedural meshes. */
  rotationY?: number;
  /** Fit: scale the model into the object's footprint (default) or keep its size. */
  fit?: 'footprint' | 'none';
}

/**
 * Object type → GLB model. Only files listed in public/models/manifest.json are
 * loaded; everything else keeps the procedural fallback from meshes.ts.
 * Suggested CC0 sources are listed in PLAN.md (G1c).
 */
export const MODEL_REGISTRY: Partial<Record<ObjectType, ModelEntry>> = {
  table2: { file: 'furniture/table2.glb' },
  table4: { file: 'furniture/table4.glb' },
  chair: { file: 'furniture/chair.glb' },
  stove: { file: 'kitchen/stove.glb' },
  counter: { file: 'kitchen/counter.glb' },
  plant: { file: 'decor/plant.glb' },
  lamp: { file: 'decor/lamp.glb' },
  shelf: { file: 'decor/shelf.glb' },
  aquarium: { file: 'decor/aquarium.glb' },
  fountain: { file: 'decor/fountain.glb' },
  parasol: { file: 'outdoor/parasol.glb' },
  heater: { file: 'outdoor/heater.glb' },
};

const BASE = './models/';

/** Loads and caches models; resolves to null when a model is not available. */
export class ModelLibrary {
  private manifest: Promise<Set<string>> | null = null;
  private readonly cache = new Map<string, Promise<THREE.Group | null>>();
  private readonly loader: GLTFLoader;

  constructor() {
    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
  }

  /**
   * Enables KTX2/Basis textures (KHR_texture_basisu). The transcoder in
   * public/basis/ is only downloaded when a model actually uses KTX2.
   */
  enableKtx2(renderer: unknown): void {
    const ktx2 = new KTX2Loader().setTranscoderPath('./basis/');
    try {
      ktx2.detectSupport(renderer as never);
      this.loader.setKTX2Loader(ktx2);
    } catch (err) {
      console.warn('KTX2 nicht verfügbar', err);
    }
  }

  private available(): Promise<Set<string>> {
    if (!this.manifest) {
      this.manifest = fetch(`${BASE}manifest.json`)
        .then((r) => (r.ok ? (r.json() as Promise<{ files?: string[] }>) : { files: [] }))
        .then((m) => new Set(m.files ?? []))
        .catch(() => new Set<string>());
    }
    return this.manifest;
  }

  /** The animated character (null if not in the manifest). Clone it per person. */
  async getCharacter(): Promise<CharacterModel | null> {
    const files = await this.available();
    if (!files.has(PEOPLE_MODEL)) return null;
    try {
      const gltf = await this.loader.loadAsync(BASE + PEOPLE_MODEL);
      gltf.scene.traverse((o) => {
        if (o instanceof THREE.Mesh) o.castShadow = true;
      });
      return { scene: gltf.scene, animations: gltf.animations };
    } catch (err) {
      console.warn('Figuren-Modell nicht geladen – prozedurale Figuren bleiben', err);
      return null;
    }
  }

  /** A fresh clone of the model for this object type, normalised to its footprint, or null. */
  async get(type: ObjectType): Promise<THREE.Group | null> {
    const entry = MODEL_REGISTRY[type];
    if (!entry) return null;
    const files = await this.available();
    if (!files.has(entry.file)) return null;
    let p = this.cache.get(entry.file);
    if (!p) {
      p = this.loader
        .loadAsync(BASE + entry.file)
        .then((gltf) => normalise(gltf.scene, type, entry))
        .catch((err: unknown) => {
          console.warn(`Modell ${entry.file} konnte nicht geladen werden`, err);
          return null;
        });
      this.cache.set(entry.file, p);
    }
    const model = await p;
    return model ? model.clone(true) : null;
  }
}

/** Animated character model shared by guests, staff and pedestrians. */
export const PEOPLE_MODEL = 'people/person.glb';

export interface CharacterModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

/** Centres the model on its footprint, puts it on y = 0 and scales it to fit. */
function normalise(scene: THREE.Group, type: ObjectType, entry: ModelEntry): THREE.Group {
  const root = new THREE.Group();
  const inner = scene;
  inner.rotation.y = entry.rotationY ?? 0;
  root.add(inner);
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  if ((entry.fit ?? 'footprint') === 'footprint' && size.x > 0 && size.z > 0) {
    const def = CATALOG[type];
    const s = Math.min((def.w * 0.92) / size.x, (def.d * 0.92) / size.z);
    inner.scale.setScalar(s);
    inner.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  } else {
    inner.position.set(-center.x, -box.min.y, -center.z);
  }
  inner.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return root;
}
