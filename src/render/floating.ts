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
    c.width = 384;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.font = '900 84px -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      // Dark outline so the amount reads on any floor.
      ctx.lineWidth = 16;
      ctx.strokeStyle = 'rgba(35,25,20,0.92)';
      ctx.strokeText(text, 192, 66);
      ctx.fillStyle = color === '#2f8a4c' ? '#7ff0a0' : color === '#a5322a' ? '#ff9a8a' : color;
      ctx.fillText(text, 192, 66);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }),
    );
    sprite.renderOrder = 20;
    sprite.scale.set(0, 0, 1);
    sprite.position.set(x + 0.5, 1.4, z + 0.5);
    this.group.add(sprite);
    this.items.push({ sprite, age: 0 });
  }

  update(dt: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const f = this.items[i] as Floater;
      f.age += dt;
      f.sprite.position.y += dt * 0.8;
      // Pop: overshoot to 125 % in 0.18 s, settle to 100 %.
      const t = f.age;
      const pop = t < 0.18 ? (t / 0.18) * 1.25 : t < 0.32 ? 1.25 - ((t - 0.18) / 0.14) * 0.25 : 1;
      f.sprite.scale.set(2.4 * pop, 0.8 * pop, 1);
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
