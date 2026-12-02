import * as THREE from 'three';
import { glowMat } from './meshes';

interface Coin {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  spin: number;
}

const MAX_COINS = 48;
const LIFE = 1.1;

/** Little golden coins bursting up from a table when a group pays (pooled). */
export class CoinBursts {
  readonly group = new THREE.Group();
  private readonly coins: Coin[] = [];
  private readonly geo = new THREE.CylinderGeometry(0.07, 0.07, 0.015, 14).rotateX(Math.PI / 2);
  private readonly mat = glowMat(0xffc94a, 0.6);
  private seed = 7;

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** Burst size grows with the amount (3–8 coins). */
  burst(x: number, z: number, amount: number): void {
    const n = Math.max(3, Math.min(8, Math.round(amount / 8)));
    for (let i = 0; i < n; i++) {
      let c = this.coins.find((k) => !k.mesh.visible);
      if (!c) {
        if (this.coins.length >= MAX_COINS) return;
        const mesh = new THREE.Mesh(this.geo, this.mat);
        mesh.castShadow = true;
        c = { mesh, vel: new THREE.Vector3(), age: 0, spin: 0 };
        this.coins.push(c);
        this.group.add(mesh);
      }
      const a = this.rand() * Math.PI * 2;
      const r = 0.6 + this.rand() * 0.8;
      c.mesh.position.set(x + 0.5, 0.85, z + 0.5);
      c.vel.set(Math.cos(a) * r, 2.6 + this.rand() * 1.2, Math.sin(a) * r);
      c.age = 0;
      c.spin = 8 + this.rand() * 8;
      c.mesh.scale.setScalar(1);
      c.mesh.visible = true;
    }
  }

  update(dt: number): void {
    for (const c of this.coins) {
      if (!c.mesh.visible) continue;
      c.age += dt;
      if (c.age >= LIFE) {
        c.mesh.visible = false;
        continue;
      }
      c.vel.y -= 7 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.y += c.spin * dt;
      // Shrink away at the end.
      const t = c.age / LIFE;
      c.mesh.scale.setScalar(t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1);
    }
  }
}
