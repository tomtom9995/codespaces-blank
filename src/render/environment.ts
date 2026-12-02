import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';

type Slot = 'day' | 'sunset';
const FILES: Record<Slot, string> = { day: './hdri/day_1k.hdr', sunset: './hdri/sunset_1k.hdr' };

/**
 * Image-based lighting from small CC0 HDRIs (Poly Haven, ≤ 1k): a daytime sky
 * and a sunset. Used only as scene.environment (soft light + reflections);
 * the stylised gradient background stays. Falls back to the procedural room
 * environment that is already set when a file cannot be loaded.
 */
export class EnvironmentLight {
  private readonly loader = new HDRLoader();
  private readonly cache = new Map<Slot, Promise<THREE.DataTexture | null>>();
  private slot: Slot | null = null;
  private enabled = true;

  constructor(private readonly scene: THREE.Scene) {}

  private load(slot: Slot): Promise<THREE.DataTexture | null> {
    let p = this.cache.get(slot);
    if (!p) {
      p = this.loader
        .loadAsync(FILES[slot])
        .then((t) => {
          t.mapping = THREE.EquirectangularReflectionMapping;
          return t;
        })
        .catch((err: unknown) => {
          console.warn(`HDRI ${FILES[slot]} nicht geladen – Fallback bleibt aktiv`, err);
          return null;
        });
      this.cache.set(slot, p);
    }
    return p;
  }

  /** Loads the HDRI for this hour up front (loading screen); resolves even on failure. */
  async preload(hour: number): Promise<void> {
    if (!this.enabled) return;
    await this.load(hour >= 17.5 || hour < 7 ? 'sunset' : 'day');
  }

  /** Low quality skips the HDRI download entirely. */
  setEnabled(on: boolean): void {
    this.enabled = on;
  }

  /**
   * Picks the HDRI for the hour and sets the intensity: brighter at noon, a warm
   * sunset in the evening, very dim at night. `sun` is the current sun intensity.
   */
  update(hour: number, sun: number): void {
    const slot: Slot = hour >= 17.5 || hour < 7 ? 'sunset' : 'day';
    const night = hour >= 21.5 || hour < 6;
    this.scene.environmentIntensity = night ? 0.05 : 0.08 + Math.min(0.14, sun * 0.05);
    if (!this.enabled || slot === this.slot) return;
    this.slot = slot;
    void this.load(slot).then((tex) => {
      if (tex && this.slot === slot) this.scene.environment = tex;
    });
  }
}
