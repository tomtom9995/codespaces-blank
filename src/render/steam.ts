import * as THREE from 'three';
import type { SimState } from '../sim/state';
import { objectById } from '../sim/world';
import { footprint } from '../sim/catalog';

interface Puff {
  sprite: THREE.Sprite;
  age: number;
  life: number;
  vx: number;
}

let tex: THREE.CanvasTexture | null = null;
function puffTexture(): THREE.CanvasTexture {
  if (tex) return tex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  tex = new THREE.CanvasTexture(c);
  return tex;
}

const MAX_PUFFS = 60;

/** Steam rising from stoves while a cook is cooking there. */
export class SteamLayer {
  readonly group = new THREE.Group();
  private readonly pool: Puff[] = [];
  private acc = 0;
  private seed = 1;

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  update(sim: SimState, dt: number): void {
    // Active stoves: a cook in the "work" stage of a cook task.
    const stoves: THREE.Vector3[] = [];
    const tasks = new Map(sim.tasks.map((t) => [t.id, t]));
    for (const s of sim.staff) {
      const t = s.taskId ? tasks.get(s.taskId) : undefined;
      if (!t || t.kind !== 'cook' || s.stage !== 'work' || s.timer <= 0) continue;
      const o = objectById(sim, s.targetId);
      if (!o) continue;
      const { w, d } = footprint(o.type, o.rot);
      stoves.push(new THREE.Vector3(o.x + w / 2, 1.1, o.z + d / 2));
    }
    this.acc += dt * stoves.length * 7;
    while (this.acc >= 1 && stoves.length > 0) {
      this.acc -= 1;
      const at = stoves[Math.floor(this.rand() * stoves.length)];
      if (at) this.emit(at);
    }
    if (stoves.length === 0) this.acc = 0;
    for (const p of this.pool) {
      if (!p.sprite.visible) continue;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.sprite.visible = false;
        continue;
      }
      p.sprite.position.y += dt * 0.6;
      p.sprite.position.x += p.vx * dt;
      const s = 0.25 + t * 0.6;
      p.sprite.scale.set(s, s, 1);
      p.sprite.material.opacity = 0.45 * (1 - t) * Math.min(1, t * 5);
    }
  }

  private emit(at: THREE.Vector3): void {
    let p = this.pool.find((x) => !x.sprite.visible);
    if (!p) {
      if (this.pool.length >= MAX_PUFFS) return;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), transparent: true, depthWrite: false }));
      p = { sprite, age: 0, life: 1, vx: 0 };
      this.pool.push(p);
      this.group.add(sprite);
    }
    p.age = 0;
    p.life = 1.2 + this.rand() * 0.8;
    p.vx = (this.rand() - 0.5) * 0.3;
    p.sprite.position.set(at.x + (this.rand() - 0.5) * 0.8, at.y, at.z + (this.rand() - 0.5) * 0.3);
    p.sprite.visible = true;
  }
}
