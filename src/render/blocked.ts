import * as THREE from 'three';
import { footprint } from '../sim/catalog';
import type { PlacedObject } from '../sim/state';

/** Pulsing red pads under furniture nobody can reach (blocked walkways). */
export class BlockedMarkers {
  readonly group = new THREE.Group();
  private readonly pads: THREE.Mesh[] = [];
  private readonly geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly mat = new THREE.MeshBasicMaterial({ color: 0xe0402f, transparent: true, opacity: 0.5, depthWrite: false });
  private key = '';

  set(objects: readonly PlacedObject[]): void {
    const key = objects.map((o) => `${o.id}:${o.x}:${o.z}:${o.rot}`).join();
    if (key === this.key) return;
    this.key = key;
    objects.forEach((o, i) => {
      let pad = this.pads[i];
      if (!pad) {
        pad = new THREE.Mesh(this.geo, this.mat);
        pad.renderOrder = 2;
        this.pads.push(pad);
        this.group.add(pad);
      }
      const { w, d } = footprint(o.type, o.rot);
      pad.scale.set(w + 0.2, 1, d + 0.2);
      pad.position.set(o.x + w / 2, 0.03, o.z + d / 2);
      pad.visible = true;
    });
    for (let i = objects.length; i < this.pads.length; i++) this.pads[i]!.visible = false;
  }

  update(time: number): void {
    this.mat.opacity = 0.3 + 0.25 * (0.5 + 0.5 * Math.sin(time * 5));
  }
}
