import * as THREE from 'three';
import { formatHour } from '../sim/calendar';
import type { SimState } from '../sim/state';
import { objectById } from '../sim/world';
import { footprint } from '../sim/catalog';

/** Little "Reserviert 19:30" cards floating above held tables. */
export class ReservationSigns {
  readonly group = new THREE.Group();
  private readonly sprites = new Map<number, THREE.Sprite>();

  update(sim: SimState): void {
    const live = new Set<number>();
    for (const r of sim.reservations) {
      if ((r.status !== 'held' && r.status !== 'arrived') || !r.tableId) continue;
      const t = objectById(sim, r.tableId);
      if (!t) continue;
      live.add(r.id);
      let sp = this.sprites.get(r.id);
      if (!sp) {
        sp = card(`📅 ${formatHour(r.hour)}`);
        this.sprites.set(r.id, sp);
        this.group.add(sp);
      }
      const { w, d } = footprint(t.type, t.rot);
      sp.position.set(t.x + w / 2, 1.15, t.z + d / 2);
    }
    for (const [id, sp] of this.sprites) {
      if (live.has(id)) continue;
      this.group.remove(sp);
      sp.material.map?.dispose();
      sp.material.dispose();
      this.sprites.delete(id);
    }
  }
}

function card(text: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#fffaf2';
    ctx.strokeStyle = '#c98a1e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect?.(4, 4, 248, 72, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7a5310';
    ctx.font = 'bold 38px -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 42);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  s.scale.set(1.3, 0.4, 1);
  s.renderOrder = 11;
  return s;
}
