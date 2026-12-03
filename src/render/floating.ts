import { CANVAS_FONT } from './fonts';
import * as THREE from 'three';

interface Floater {
  sprite: THREE.Sprite;
  age: number;
}

const LIFETIME = 1.4;

const MAX = 24;

/**
 * Rising, fading text labels such as "+12 €".
 * Sprites, canvases and textures are pooled and redrawn: creating and disposing
 * textures per label breaks the WebGPU renderer's bindings (frozen scene).
 */
export class FloatingTexts {
  readonly group = new THREE.Group();
  private readonly items: Floater[] = [];
  private readonly pool: { sprite: THREE.Sprite; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture }[] = [];

  private take(): (typeof this.pool)[number] | null {
    const free = this.pool.find((p) => !p.sprite.visible);
    if (free) return free;
    if (this.pool.length >= MAX) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 128;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }));
    sprite.renderOrder = 20;
    sprite.visible = false;
    this.group.add(sprite);
    const entry = { sprite, canvas, tex };
    this.pool.push(entry);
    return entry;
  }

  spawn(text: string, x: number, z: number, color = '#2f8a4c'): void {
    const slot = this.take();
    if (!slot) return;
    const ctx = slot.canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 384, 128);
      ctx.font = `900 84px ${CANVAS_FONT}`;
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
    slot.tex.needsUpdate = true;
    const sprite = slot.sprite;
    sprite.material.opacity = 1;
    sprite.scale.set(0.001, 0.001, 1);
    sprite.position.set(x + 0.5, 1.4, z + 0.5);
    sprite.visible = true;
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
      f.sprite.scale.set(2.4 * Math.max(0.001, pop), 0.8 * Math.max(0.001, pop), 1);
      f.sprite.material.opacity = Math.max(0, 1 - (f.age / LIFETIME) ** 2);
      if (f.age >= LIFETIME) {
        f.sprite.visible = false;
        this.items.splice(i, 1);
      }
    }
  }
}
