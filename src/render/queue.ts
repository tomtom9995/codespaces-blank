import { t } from '../i18n';
import { CANVAS_FONT } from './fonts';
import * as THREE from 'three';
import { PALETTE } from './palette';

/**
 * Sidewalk in front of the door plus a sign above the waiting line showing
 * how many groups/guests wait and how impatient they are.
 */
export class QueueLayer {
  readonly group = new THREE.Group();
  private readonly sign: THREE.Sprite;
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly texture: THREE.CanvasTexture;
  private key = '';

  constructor(doorX: number, doorZ: number, length: number) {
    void length;
    this.canvas.width = 320;
    this.canvas.height = 112;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, depthTest: false, transparent: true }));
    this.sign.renderOrder = 15;
    this.sign.scale.set(2.3, 0.8, 1);
    this.sign.position.set(doorX + 2.6, 2.1, doorZ + 3.6);
    this.sign.visible = false;
    this.group.add(this.sign);
    void PALETTE;
  }

  /** `urgency` 0..1 = how close the most impatient waiting group is to leaving. */
  update(groups: number, guests: number, urgency: number, full: boolean): void {
    this.sign.visible = groups > 0;
    const level = urgency > 0.7 ? 2 : urgency > 0.4 ? 1 : 0;
    const key = `${groups}|${guests}|${level}|${full}`;
    if (key === this.key || !this.ctx) return;
    this.key = key;
    const c = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    c.clearRect(0, 0, W, H);
    const colors = ['#5fbf7f', '#f0b440', '#ee7b6c'];
    c.fillStyle = 'rgba(255,250,242,0.96)';
    roundRect(c, 4, 4, W - 8, H - 8, 26);
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = colors[level] ?? '#5fbf7f';
    c.stroke();
    c.fillStyle = '#4a3a32';
    c.font = `bold 40px ${CANVAS_FONT}`;
    c.textBaseline = 'middle';
    c.fillText(groups === 1 ? t('🚶 1 Gruppe') : t('🚶 {n} Gruppen', { n: groups }), 22, 40);
    c.font = `600 28px ${CANVAS_FONT}`;
    c.fillStyle = '#7a675c';
    c.fillText(full ? t('{n} Gäste · Schlange voll!', { n: guests }) : t('{n} Gäste warten', { n: guests }), 24, 84);
    this.texture.needsUpdate = true;
  }
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
