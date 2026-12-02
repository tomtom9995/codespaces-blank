import * as THREE from 'three/webgpu';
import { tablePopularity } from '../sim/heat';
import type { SimState } from '../sim/state';
import { footprintCells } from '../sim/world';

const PX = 8;

/**
 * Heatmap overlay on the floor: waiters' walking paths (warm colours) and the
 * tables' popularity (green = popular, blue = avoided). Off by default.
 */
export class HeatmapLayer {
  readonly group = new THREE.Group();
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly mesh: THREE.Mesh;

  constructor(width: number, depth: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width * PX;
    this.canvas.height = depth * PX;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false, toneMapped: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2), material);
    this.mesh.position.set(width / 2, 0.035, depth / 2);
    this.mesh.renderOrder = 2;
    this.group.add(this.mesh);
    this.group.visible = false;
  }

  get visible(): boolean {
    return this.group.visible;
  }

  setVisible(on: boolean, sim?: SimState): void {
    this.group.visible = on;
    if (on && sim) this.update(sim);
  }

  /** Redraws from the sim's heat data (call every second or so while visible). */
  update(sim: SimState): void {
    if (!this.group.visible) return;
    const { width, depth } = sim.grid;
    const c = this.ctx;
    c.clearRect(0, 0, width * PX, depth * PX);
    const walk = sim.heat?.walk ?? [];
    // Scale to the busy cells, not the single hottest one (the pass).
    const hot = walk.filter((v) => v > 0).sort((a, b) => a - b);
    const max = Math.max(1, hot[Math.floor(hot.length * 0.9)] ?? 1);
    for (let i = 0; i < walk.length; i++) {
      const t = Math.min(1, (walk[i] ?? 0) / max);
      if (t < 0.06) continue;
      // Yellow → orange → red, more opaque where waiters walk a lot.
      const hue = 55 - 50 * Math.min(1, t * 1.4);
      c.fillStyle = `hsla(${hue}, 95%, 52%, ${0.3 + 0.55 * Math.sqrt(t)})`;
      c.fillRect((i % width) * PX, Math.floor(i / width) * PX, PX, PX);
    }
    for (const t of tablePopularity(sim)) {
      if (t.kind === 'normal') continue;
      const o = sim.objects.find((x) => x.id === t.tableId);
      if (!o) continue;
      c.fillStyle = t.kind === 'popular' ? 'rgba(46, 184, 92, 0.85)' : 'rgba(64, 120, 235, 0.85)';
      for (const cell of footprintCells(sim, o.type, o.x, o.z, o.rot) ?? []) {
        c.fillRect((cell % width) * PX + 1, Math.floor(cell / width) * PX + 1, PX - 2, PX - 2);
      }
    }
    this.texture.needsUpdate = true;
  }
}
