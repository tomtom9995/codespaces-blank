import * as THREE from 'three';

interface Floater {
  sprite: THREE.Sprite;
  age: number;
}

const LIFETIME = 1.4;

/** Rising, fading text labels such as "+12 €". */
export class FloatingTexts {
  readonly group = new THREE.Group();
  private readonly items: Floater[] = [];

  spawn(text: string, x: number, z: number, color = '#2f8a4c'): void {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 96;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.font = 'bold 56px -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(255,250,242,0.95)';
      ctx.strokeText(text, 128, 50);
      ctx.fillStyle = color;
      ctx.fillText(text, 128, 50);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sprite.renderOrder = 20;
    sprite.scale.set(1.6, 0.6, 1);
    sprite.position.set(x + 0.5, 1.4, z + 0.5);
    this.group.add(sprite);
    this.items.push({ sprite, age: 0 });
  }

  update(dt: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const f = this.items[i] as Floater;
      f.age += dt;
      f.sprite.position.y += dt * 0.9;
      f.sprite.material.opacity = Math.max(0, 1 - (f.age / LIFETIME) ** 2);
      if (f.age >= LIFETIME) {
        this.group.remove(f.sprite);
        f.sprite.material.map?.dispose();
        f.sprite.material.dispose();
        this.items.splice(i, 1);
      }
    }
  }
}
