import { CANVAS_FONT } from './fonts';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CharacterModel } from './models';
import { contactShadow } from './contact';
import { mat } from './meshes';
import { skinify } from './skinify';
import { PALETTE } from './palette';

/** Render-side description of a person (guest or staff), built from sim state each frame. */
export interface PersonView {
  id: number;
  x: number;
  z: number;
  px: number;
  pz: number;
  shirt: number;
  /** Optional accessory. */
  outfit: 'guest' | 'waiter' | 'cook' | 'host' | 'bartender' | 'delivery';
  /** Sitting on a chair; `faceRot` gives the direction (0:+z,1:+x,2:-z,3:-x). */
  sitting: boolean;
  faceRot: number;
  /** Status icon above the head (emoji), or '' for none. */
  icon: string;
  /** Working / eating: a small idle bob. */
  busy: boolean;
  /** 0..1 urgency tint for the icon background (1 = about to leave). */
  urgency: number;
}

const bodyGeo = new THREE.CapsuleGeometry(0.17, 0.22, 4, 10);
const legGeo = new THREE.CapsuleGeometry(0.06, 0.22, 3, 6).translate(0, -0.14, 0);
const armGeo = new THREE.CapsuleGeometry(0.05, 0.2, 3, 6).translate(0, -0.12, 0);
const headGeo = new THREE.SphereGeometry(0.15, 10, 8);
const eyeGeo = new THREE.SphereGeometry(0.022, 6, 4);
const mouthGeo = new THREE.BoxGeometry(0.06, 0.012, 0.01);
const hatGeo = new THREE.CylinderGeometry(0.13, 0.11, 0.18, 8);
const apronGeo = new THREE.BoxGeometry(0.26, 0.28, 0.04);

interface Actor {
  root: THREE.Group;
  shadow: THREE.Mesh;
  /** Procedural limbs (null when an animated model is used). */
  legs: [THREE.Object3D, THREE.Object3D] | null;
  arms: [THREE.Object3D, THREE.Object3D] | null;
  /** Animated model: mixer, actions by clip name, current clip. */
  mixer: THREE.AnimationMixer | null;
  actions: Map<string, THREE.AnimationAction>;
  clip: string;
  icon: THREE.Sprite;
  iconKey: string;
  /** When the current bubble appeared (for its pop-in). */
  iconAt: number;
  heading: number;
  phase: number;
  /** Position from the sim this frame (cell centre), before stepping aside. */
  baseX: number;
  baseZ: number;
  /** Eased sidestep offset so people do not walk through each other. */
  offX: number;
  offZ: number;
  sitting: boolean;
  moving: boolean;
}

/** Pool of low-poly people with walk bob, sitting pose and status icons. */
export class PeopleLayer {
  readonly group = new THREE.Group();
  private readonly actors = new Map<number, Actor>();
  private readonly tmp = new THREE.Vector3();
  private character: CharacterModel | null = null;
  private camera: THREE.Camera | null = null;
  private readonly frustum = new THREE.Frustum();
  private readonly projScreen = new THREE.Matrix4();
  private lastTime = -1;

  /** Switch to the animated GLB character (existing people are rebuilt). */
  setCharacter(model: CharacterModel): void {
    this.character = model;
    for (const a of this.actors.values()) this.group.remove(a.root);
    this.actors.clear();
  }

  /** Id of the person hit by a ray (0 = none). */
  pick(ray: THREE.Raycaster): number {
    const hit = ray.intersectObject(this.group, true).find((h) => !(h.object instanceof THREE.Sprite));
    if (!hit) return 0;
    for (const [id, a] of this.actors) {
      let o: THREE.Object3D | null = hit.object;
      while (o && o !== a.root) o = o.parent;
      if (o) return id;
    }
    return 0;
  }

  /** Current world position of a person (for the follow camera). */
  positionOf(id: number): THREE.Vector3 | null {
    const a = this.actors.get(id);
    return a ? a.root.position.clone() : null;
  }

  /** Camera for visibility checks: off-screen people do not animate. */
  setCamera(camera: THREE.Camera): void {
    this.camera = camera;
  }

  update(people: readonly PersonView[], alpha: number, time: number): void {
    const dt = this.lastTime < 0 ? 0 : Math.min(0.1, time - this.lastTime);
    this.lastTime = time;
    if (this.camera) {
      this.projScreen.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
      this.frustum.setFromProjectionMatrix(this.projScreen);
    }
    const seen = new Set<number>();
    for (const p of people) {
      seen.add(p.id);
      let a = this.actors.get(p.id);
      if (!a) {
        a = this.create(p);
        this.actors.set(p.id, a);
        this.group.add(a.root);
      }
      const x = p.px + (p.x - p.px) * alpha;
      const z = p.pz + (p.z - p.pz) * alpha;
      const dx = p.x - p.px;
      const dz = p.z - p.pz;
      const moving = Math.abs(dx) + Math.abs(dz) > 1e-4;
      if (moving) a.heading = Math.atan2(dx, dz);
      if (p.sitting) a.heading = (p.faceRot * Math.PI) / 2;
      // Smooth turn.
      let diff = a.heading - a.root.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      a.root.rotation.y += diff * 0.3;

      const bob = moving
        ? Math.abs(Math.sin(time * 11 + a.phase)) * 0.05
        : p.busy
          ? Math.abs(Math.sin(time * 6 + a.phase)) * 0.03
          : 0;
      a.root.position.set(x + 0.5, (p.sitting ? 0.12 : 0) + bob, z + 0.5);
      a.baseX = x + 0.5;
      a.baseZ = z + 0.5;
      a.sitting = p.sitting;
      a.moving = moving;
      // Keep the contact shadow on the floor while the body bobs or sits.
      a.shadow.position.y = 0.014 - a.root.position.y;
      if (a.mixer) {
        // Animated model: pick the clip, animate only if visible.
        const want = moving ? 'Walk' : p.sitting ? (p.busy ? 'Eat' : 'Sit') : 'Idle';
        if (want !== a.clip) {
          const next = a.actions.get(want);
          const prev = a.actions.get(a.clip);
          if (next) {
            next.reset().fadeIn(0.25).play();
            prev?.fadeOut(0.25);
            a.clip = want;
          }
        }
        if (!this.camera || this.frustum.containsPoint(a.root.position)) a.mixer.update(dt);
      } else if (a.legs && a.arms) {
      // Legs swing while walking, bend when sitting; arms counter-swing.
      const swing = moving ? Math.sin(time * 11 + a.phase) * 0.7 : 0;
      a.legs[0].rotation.x = p.sitting ? -1.4 : swing;
      a.legs[1].rotation.x = p.sitting ? -1.4 : -swing;
      if (p.sitting && p.busy) {
        // Eating: fork to the mouth, other hand on the table.
        a.arms[0].rotation.x = -1.5 + Math.sin(time * 4 + a.phase) * 0.45;
        a.arms[1].rotation.x = -0.9;
      } else if (p.sitting) {
        a.arms[0].rotation.x = -0.7;
        a.arms[1].rotation.x = -0.7;
      } else {
        a.arms[0].rotation.x = p.busy && !moving ? -0.9 + Math.sin(time * 6) * 0.2 : -swing * 0.8;
        a.arms[1].rotation.x = swing * 0.8;
      }
      }

      if (p.icon !== a.iconKey) {
        a.iconKey = p.icon;
        a.iconAt = time;
        a.icon.visible = p.icon !== '';
        if (p.icon) a.icon.material = iconMaterial(p.icon);
      }
      if (a.icon.visible) {
        // A new bubble pops in with a little overshoot.
        const age = time - a.iconAt;
        const pop = age < 0.35 ? Math.sin((age / 0.35) * Math.PI) * 0.18 + Math.min(1, age / 0.12) - 1 : 0;
        const s = (0.6 + p.urgency * 0.12 * (1 + Math.sin(time * 8))) * (1 + pop);
        a.icon.scale.set(s, s, s);
        a.icon.position.y = 1.4 + Math.sin(time * 3 + a.phase) * 0.03;
      }
    }
    for (const [id, a] of this.actors) {
      if (seen.has(id)) continue;
      this.group.remove(a.root);
      this.actors.delete(id);
    }
    this.separate();
    void this.tmp;
  }

  /** Other people to keep clear of (e.g. guests waiting in the queue, for passers-by). */
  private obstacles: (() => readonly { x: number; z: number }[]) | null = null;

  setObstacles(fn: () => readonly { x: number; z: number }[]): void {
    this.obstacles = fn;
  }

  /** Where the standing/walking people are (for other layers to avoid). */
  positions(): { x: number; z: number }[] {
    const out: { x: number; z: number }[] = [];
    for (const a of this.actors.values()) if (!a.sitting) out.push({ x: a.root.position.x, z: a.root.position.z });
    return out;
  }

  /**
   * Stepping aside: people closer than a shoulder width push each other apart.
   * Walkers sidestep (perpendicular to where they go) instead of being pushed
   * back. Purely visual – the simulation is unchanged.
   */
  private separate(): void {
    const R = 0.55;
    const list = [...this.actors.values()].filter((a) => !a.sitting);
    const others = this.obstacles?.() ?? [];
    for (const a of list) {
      let px = 0;
      let pz = 0;
      const push = (bx: number, bz: number, weight: number, tie: number) => {
        let dx = a.baseX - bx;
        let dz = a.baseZ - bz;
        let d = Math.hypot(dx, dz);
        if (d >= R) return;
        if (d < 1e-3) {
          // Same spot: step to the side, direction decided by who is who.
          dx = Math.cos(a.heading) * tie;
          dz = -Math.sin(a.heading) * tie;
          d = 1;
        }
        const k = ((R - d) / R) * weight;
        px += (dx / d) * k;
        pz += (dz / d) * k;
      };
      for (const b of list) if (b !== a) push(b.baseX, b.baseZ, 0.5, a.phase > b.phase ? 1 : -1);
      for (const o of others) push(o.x, o.z, 1, 1);
      if (a.moving) {
        // Keep going forward: only the sideways part of the push.
        const fx = Math.sin(a.heading);
        const fz = Math.cos(a.heading);
        const along = px * fx + pz * fz;
        // Mostly sideways; a little front/back keeps people in a line apart.
        px -= along * fx * 0.6;
        pz -= along * fz * 0.6;
      }
      const len = Math.hypot(px, pz);
      const max = 0.42;
      if (len > max) {
        px = (px / len) * max;
        pz = (pz / len) * max;
      }
      a.offX += (px - a.offX) * 0.3;
      a.offZ += (pz - a.offZ) * 0.3;
      a.root.position.x = a.baseX + a.offX;
      a.root.position.z = a.baseZ + a.offZ;
    }
  }

  private create(p: PersonView): Actor {
    const shirt =
      p.outfit === 'cook' ? 0xfdfbf7 : p.outfit === 'waiter' ? 0x3d4452 : p.outfit === 'host' ? 0x8e3b46 : p.outfit === 'bartender' ? 0x1f2a24 : p.outfit === 'delivery' ? 0xe9732e : p.shirt;
    if (this.character) return this.createAnimated(p, shirt, this.character);
    const root = new THREE.Group();
    // Body parts live in `figure`, which becomes one skinned mesh (pivots stay animatable).
    const figure = new THREE.Group();
    root.add(figure);
    const body = new THREE.Mesh(bodyGeo, mat(shirt));
    body.position.y = 0.52;
    body.castShadow = true;
    figure.add(body);
    const trousers = mat(p.outfit === 'guest' ? 0x4a4f63 : 0x2f3340);
    const legs = [-0.08, 0.08].map((dx) => {
      const pivot = new THREE.Group();
      pivot.position.set(dx, 0.33, 0);
      const leg = new THREE.Mesh(legGeo, trousers);
      leg.castShadow = true;
      pivot.add(leg);
      figure.add(pivot);
      return pivot;
    }) as unknown as [THREE.Object3D, THREE.Object3D];
    const arms = [-0.21, 0.21].map((dx) => {
      const pivot = new THREE.Group();
      pivot.position.set(dx, 0.68, 0);
      const arm = new THREE.Mesh(armGeo, mat(shirt));
      pivot.add(arm);
      figure.add(pivot);
      return pivot;
    }) as unknown as [THREE.Object3D, THREE.Object3D];
    const head = new THREE.Mesh(headGeo, mat(PALETTE.skin));
    head.position.y = 0.92;
    head.castShadow = true;
    figure.add(head);
    // A hint of a face: two eyes and a little mouth.
    for (const dx of [-0.055, 0.055]) {
      const eye = new THREE.Mesh(eyeGeo, mat(0x2a2224));
      eye.position.set(dx, 0.95, 0.135);
      figure.add(eye);
    }
    const mouth = new THREE.Mesh(mouthGeo, mat(0x9a4a44));
    mouth.position.set(0, 0.88, 0.142);
    figure.add(mouth);
    skinify(figure, (m) => m.color);
    addAccessories(root, p.outfit);
    const shadow = contactShadow(0.6, 0.6, 0.5);
    root.add(shadow);
    const icon = new THREE.Sprite();
    icon.visible = false;
    icon.renderOrder = 10;
    root.add(icon);
    void body;
    return {
      root,
      shadow,
      legs,
      arms,
      mixer: null,
      actions: new Map(),
      clip: '',
      icon,
      iconKey: '',
      iconAt: 0,
      heading: 0,
      phase: (p.id * 1.7) % 6.28,
      baseX: 0,
      baseZ: 0,
      offX: 0,
      offZ: 0,
      sitting: false,
      moving: false,
    };
  }

  /** Person from the animated GLB: tinted shirt, accessories, one mixer per person. */
  private createAnimated(p: PersonView, shirt: number, model: CharacterModel): Actor {
    const root = new THREE.Group();
    const body = cloneSkinned(model.scene) as THREE.Group;
    const shirtColor = new THREE.Color(shirt);
    const staffTrousers = new THREE.Color(0x2f3340);
    const recolor = (m: THREE.MeshStandardMaterial): THREE.Color =>
      m.name === 'Shirt' ? shirtColor : m.name === 'Trousers' && p.outfit !== 'guest' ? staffTrousers : m.color;
    // One skinned mesh per person (one draw call); falls back to tinted parts.
    if (!skinify(body, recolor)) {
      body.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const m = o.material as THREE.MeshStandardMaterial;
        if (m.name === 'Shirt' || (m.name === 'Trousers' && p.outfit !== 'guest')) {
          o.material = m.clone();
          (o.material as THREE.MeshStandardMaterial).color.copy(recolor(m));
        }
      });
    }
    root.add(body);
    addAccessories(root, p.outfit);
    const shadow = contactShadow(0.6, 0.6, 0.5);
    root.add(shadow);
    const icon = new THREE.Sprite();
    icon.visible = false;
    icon.renderOrder = 10;
    root.add(icon);
    const mixer = new THREE.AnimationMixer(body);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of model.animations) actions.set(clip.name, mixer.clipAction(clip));
    const idle = actions.get('Idle');
    idle?.play();
    // Desynchronise the people a little.
    mixer.setTime((p.id * 0.37) % 2);
    return {
      root,
      shadow,
      legs: null,
      arms: null,
      mixer,
      actions,
      clip: idle ? 'Idle' : '',
      icon,
      iconKey: '',
      iconAt: 0,
      heading: 0,
      phase: (p.id * 1.7) % 6.28,
      baseX: 0,
      baseZ: 0,
      offX: 0,
      offZ: 0,
      sitting: false,
      moving: false,
    };
  }
}

/** Chef's hat, waiter's apron, host's bow tie. */
function addAccessories(root: THREE.Group, outfit: PersonView['outfit']): void {
  if (outfit === 'cook') {
    const hat = new THREE.Mesh(hatGeo, mat(0xffffff));
    hat.position.y = 1.1;
    root.add(hat);
  }
  if (outfit === 'host') {
    const bow = new THREE.Mesh(apronGeo, mat(0xd4af5a));
    bow.scale.set(0.5, 0.25, 1);
    bow.position.set(0, 0.74, 0.16);
    root.add(bow);
  }
  if (outfit === 'waiter') {
    const apron = new THREE.Mesh(apronGeo, mat(0xfdfbf7));
    apron.position.set(0, 0.42, 0.17);
    root.add(apron);
  }
}

const iconMats = new Map<string, THREE.SpriteMaterial>();

/**
 * Bubble colour per symbol, so a glance at the room tells the mood: red is
 * trouble, green is happy or paying, amber is waiting, blue is ordering,
 * orange is food and kitchen work.
 */
const BUBBLE_COLOR: Record<string, string> = {
  '😠': '#d9473b',
  '😤': '#d9473b',
  '😖': '#d9473b',
  '🥵': '#e9732e',
  '😊': '#3da35d',
  '😋': '#3da35d',
  '💶': '#3da35d',
  '⏳': '#e0a526',
  '✋': '#3f7fd1',
  '📝': '#3f7fd1',
  '🍽': '#e9732e',
  '🍲': '#e9732e',
  '🔥': '#e0562b',
  '🧽': '#2f9c9a',
  '☕': '#8a5a3c',
};

/** Symbol in a coloured speech bubble, rendered once to a canvas texture per icon. */
export function iconMaterial(emoji: string): THREE.SpriteMaterial {
  let m = iconMats.get(emoji);
  if (m) return m;
  const size = 96;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const r = size / 2 - 10;
    const cx = size / 2;
    const cy = size / 2 - 4;
    // Bubble with a small tail pointing down at the person.
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.moveTo(cx - 9, cy + r - 3);
    ctx.lineTo(cx, cy + r + 10);
    ctx.lineTo(cx + 9, cy + r - 3);
    ctx.closePath();
    ctx.fillStyle = BUBBLE_COLOR[emoji] ?? '#4a3a32';
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#fffaf2';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    // The icon font is monochrome: it takes the fill colour (white on colour).
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 ${size * 0.44}px ${CANVAS_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, cx, cy + 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  m = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  iconMats.set(emoji, m);
  return m;
}
