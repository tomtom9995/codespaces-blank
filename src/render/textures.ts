import * as THREE from 'three';
import type { ThemeId } from '../sim/content';

/** Procedural canvas textures (no external assets). Cached per key. */
const cache = new Map<string, THREE.CanvasTexture>();

function make(key: string, size: number, draw: (c: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, size);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

/** Deterministic pseudo-random for texture noise. */
function rnd(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hex(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

function shade(color: number, f: number): string {
  const r = Math.min(255, Math.max(0, ((color >> 16) & 255) * f));
  const g = Math.min(255, Math.max(0, ((color >> 8) & 255) * f));
  const b = Math.min(255, Math.max(0, (color & 255) * f));
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

/** Wooden planks: 4 planks per tile, staggered joints, grain. */
export function planks(a: number, b: number): THREE.CanvasTexture {
  return make(`planks${a}${b}`, 256, (c, s) => {
    const r = rnd(7);
    const n = 4;
    const h = s / n;
    for (let i = 0; i < n; i++) {
      const base = i % 2 ? a : b;
      c.fillStyle = shade(base, 0.9 + r() * 0.16);
      c.fillRect(0, i * h, s, h);
      // A few knots.
      for (let k = 0; k < 2; k++) {
        c.fillStyle = shade(base, 0.75);
        c.beginPath();
        c.ellipse(r() * s, i * h + h * (0.3 + r() * 0.4), 4 + r() * 4, 2 + r() * 2, 0, 0, Math.PI * 2);
        c.fill();
      }
      for (let g = 0; g < 14; g++) {
        c.strokeStyle = shade(base, 0.86 + r() * 0.1);
        c.lineWidth = 1;
        c.beginPath();
        const y = i * h + r() * h;
        c.moveTo(0, y);
        c.bezierCurveTo(s * 0.3, y + r() * 4 - 2, s * 0.6, y + r() * 4 - 2, s, y + r() * 3 - 1.5);
        c.stroke();
      }
      c.fillStyle = shade(base, 0.6);
      c.fillRect(0, i * h, s, 2);
      const joint = (i % 2 ? 0.35 : 0.8) * s;
      c.fillRect(joint, i * h, 2, h);
    }
  });
}

/** Square tiles with grout. */
export function tiles(a: number, b: number, checker: boolean): THREE.CanvasTexture {
  return make(`tiles${a}${b}${checker}`, 256, (c, s) => {
    const r = rnd(3);
    const n = 2;
    const t = s / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const base = checker ? ((x + y) % 2 ? a : b) : a;
        // Slight variation per tile, now and then a noticeably different one.
        c.fillStyle = shade(base, r() < 0.15 ? 0.88 + r() * 0.05 : 0.95 + r() * 0.08);
        c.fillRect(x * t, y * t, t, t);
        const g = c.createLinearGradient(x * t, y * t, x * t + t, y * t + t);
        g.addColorStop(0, 'rgba(255,255,255,0.08)');
        g.addColorStop(1, 'rgba(0,0,0,0.05)');
        c.fillStyle = g;
        c.fillRect(x * t, y * t, t, t);
      }
    }
    c.fillStyle = checker ? 'rgba(40,30,30,0.35)' : shade(b, 0.8);
    for (let i = 0; i <= n; i++) {
      c.fillRect(i * t - 1.5, 0, 3, s);
      c.fillRect(0, i * t - 1.5, s, 3);
    }
  });
}

export function floorTexture(theme: ThemeId, a: number, b: number): THREE.CanvasTexture {
  if (theme === 'landhaus') return planks(a, b);
  if (theme === 'nacht') return planks(a, b);
  if (theme === 'retro') return tiles(a, b, true);
  return tiles(a, b, false);
}

export function grass(): THREE.CanvasTexture {
  return make('grass', 256, (c, s) => {
    const r = rnd(11);
    c.fillStyle = '#8fbf72';
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 2200; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(70,120,50,0.25)' : 'rgba(190,220,140,0.22)';
      c.fillRect(r() * s, r() * s, 2, 3 + r() * 4);
    }
  });
}

export function pavers(): THREE.CanvasTexture {
  return make('pavers', 256, (c, s) => {
    const r = rnd(5);
    c.fillStyle = '#b9b2a6';
    c.fillRect(0, 0, s, s);
    const rows = 4;
    const h = s / rows;
    for (let y = 0; y < rows; y++) {
      const off = y % 2 ? h : 0;
      for (let x = -1; x < 3; x++) {
        c.fillStyle = shade(0xd6d0c6, 0.92 + r() * 0.1);
        c.fillRect(x * 2 * h + off + 2, y * h + 2, 2 * h - 4, h - 4);
      }
    }
  });
}

export function asphalt(): THREE.CanvasTexture {
  return make('asphalt', 256, (c, s) => {
    const r = rnd(9);
    c.fillStyle = '#6f7277';
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 3000; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      c.fillRect(r() * s, r() * s, 2, 2);
    }
  });
}

export function gravel(): THREE.CanvasTexture {
  return make('gravel', 256, (c, s) => {
    const r = rnd(13);
    c.fillStyle = '#c8bba4';
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 1800; i++) {
      c.fillStyle = shade(0xc8bba4, 0.75 + r() * 0.4);
      c.beginPath();
      c.arc(r() * s, r() * s, 1 + r() * 2.5, 0, Math.PI * 2);
      c.fill();
    }
  });
}

/** Vertical sky gradient for the background. */
export function skyTexture(top: number, bottom: number): THREE.CanvasTexture {
  const key = `sky${top}${bottom}`;
  return make(key, 64, (c, s) => {
    const g = c.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, hex(top));
    g.addColorStop(1, hex(bottom));
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  });
}
