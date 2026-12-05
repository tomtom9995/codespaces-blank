import { GLAZING } from '../sim/appeal';
import * as THREE from 'three';
import { mergeStatic } from './merge';
import { buildCellarEntrance, buildFoyer, buildRestrooms } from './foyer';
import { LAYOUTS } from '../sim/content';
import { DOOR_X, MAIN_D, MAIN_W, type SimState } from '../sim/state';
import { GARDEN_DOOR_Z, gardenCols, outdoorOpen, terraceRows, premisesKey, premisesRect } from '../sim/zones';
import type { CameraRig } from './cameraRig';
import { contactShadow, wallOcclusion } from './contact';
import { glowMat, mat } from './meshes';
import { PALETTE } from './palette';
import { asphalt, floorTexture, grass, gravel, pavers, planks } from './textures';
import { CANVAS_FONT } from './fonts';
import { t } from '../i18n';

type Side = 'back' | 'left' | 'front' | 'right';
const NORMALS: Record<Side, [number, number]> = { back: [0, -1], left: [-1, 0], front: [0, 1], right: [1, 0] };
const WALL_H = 1.9;
const CUT = 0.22;

/**
 * Ground, room walls, outdoor areas and the street. Walls facing the camera
 * fold down (cut-away dollhouse view) as the view rotates.
 */
/** Windbreak glass on the weatherproof terrace. */
let glass: THREE.MeshStandardMaterial | null = null;
function glassMat(): THREE.MeshStandardMaterial {
  glass ??= new THREE.MeshStandardMaterial({ color: 0xd6ecf2, transparent: true, opacity: 0.35, roughness: 0.1, depthWrite: false });
  return glass;
}

export class LotLayer {
  readonly group = new THREE.Group();
  private key = '';
  private walls: { side: Side; group: THREE.Group; level: number }[] = [];
  /** Shared material of the window light patches; brightness follows the day. */
  private readonly sunPatchMat = new THREE.MeshBasicMaterial({
    color: 0xfff1c8,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  /** `lamps` 0 = day … 1 = night, `sun` = sun intensity: window light fades at night and in bad weather. */
  setDaylight(lamps: number, sun: number): void {
    // Strong sun → bright patches; overcast/rain or evening → they fade.
    this.sunPatchMat.opacity = 0.22 * Math.max(0, 1 - lamps * 1.6) * Math.min(1, sun / 2.6);
  }

  /** Hints that only matter while building (locked areas, storage) are hidden in play mode. */
  private buildLabels = false;
  setBuildLabels(on: boolean): void {
    this.buildLabels = on;
    this.group.traverse((o) => {
      if (o.userData.buildOnly) o.visible = on;
    });
  }
  private buildOnly(sprite: THREE.Sprite): THREE.Sprite {
    sprite.userData.buildOnly = true;
    sprite.visible = this.buildLabels;
    return sprite;
  }

  update(sim: SimState): void {
    const e = sim.expansions;
    const key = `${sim.layout}|${sim.setup.theme}|${e.terrace.level}|${e.garden.level}|${outdoorOpen(sim, 'terrace')}|${outdoorOpen(sim, 'garden')}|${e.cellar.dug}|${e.cellar.club}|${premisesKey(sim)}|${sim.setup.location}`;
    if (key === this.key) return;
    this.key = key;
    this.group.clear();
    this.walls = [];
    this.build(sim);
  }

  /** Animates walls up/down depending on where the camera looks from. */
  updateWalls(rig: CameraRig, dt: number): void {
    const v = rig.viewDir();
    const k = 1 - Math.exp(-dt * 8);
    for (const w of this.walls) {
      const [nx, nz] = NORMALS[w.side];
      const target = v.x * nx + v.y * nz > 0.2 ? CUT : 1;
      w.level += (target - w.level) * k;
      w.group.scale.y = w.level;
      // The cap keeps a constant height.
      for (const c of w.group.children) if (c.userData.capTrim) c.scale.y = 1 / Math.max(0.05, w.level);
    }
  }

  private plane(w: number, d: number, x: number, z: number, tex: THREE.Texture, rx: number, rz: number, y = 0): THREE.Mesh {
    const t = tex.clone();
    t.needsUpdate = true;
    t.repeat.set(rx, rz);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }),
    );
    m.position.set(x + w / 2, y, z + d / 2);
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  private build(sim: SimState): void {
    const { width, depth } = sim.grid;
    const g = this.group;
    const e = sim.expansions;

    // --- Ground: pavement around, sidewalk in front, street beyond the queue.
    // Wide ground so the scene never ends in emptiness; fog fades the edge.
    this.plane(220, 220, -100, -100, pavers(), 110, 110, -0.12);
    const streetZ = depth + 7.5;
    this.plane(220, 5, -100, streetZ, asphalt(), 55, 1.25, -0.1);
    for (let x = -60; x < 80; x += 3) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.02, 0.15), mat(0xf3efe6));
      dash.position.set(x, -0.09, streetZ + 2.5);
      g.add(dash);
    }
    const curb = new THREE.Mesh(new THREE.BoxGeometry(220, 0.14, 0.25), mat(0xbdb5a8));
    curb.position.set(10, -0.06, streetZ);
    g.add(curb);

    // --- Lot slab.
    const slab = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.3, depth + 0.3), mat(PALETTE.base));
    slab.position.set(width / 2, -0.16, depth / 2);
    slab.receiveShadow = true;
    g.add(slab);

    // --- Main room floor (1 texture tile per cell).
    this.plane(MAIN_W, MAIN_D, 0, 0, floorTexture(sim.setup.theme, PALETTE.floorA, PALETTE.floorB), MAIN_W / 2, MAIN_D / 2, 0.001);

    // --- Terrace rows and aisle.
    const tRows = terraceRows(e.terrace.level);
    const restRows = depth - MAIN_D - tRows;
    if (tRows > 0) {
      const deck = planks(0xc89b6d, 0xb98a5c);
      this.plane(DOOR_X, tRows, 0, MAIN_D, deck, DOOR_X / 2, tRows / 2, 0.02);
      this.plane(MAIN_W - DOOR_X - 1, tRows, DOOR_X + 1, MAIN_D, deck, (MAIN_W - DOOR_X - 1) / 2, tRows / 2, 0.02);
    }
    if (restRows > 0) this.plane(MAIN_W, restRows, 0, MAIN_D + tRows, pavers(), MAIN_W / 2, restRows / 2, 0.005);
    this.plane(1, tRows, DOOR_X, MAIN_D, pavers(), 0.5, tRows / 2, 0.006);

    // --- Garden.
    const gCols = gardenCols(e.garden.level);
    if (gCols > 0) this.plane(gCols, MAIN_D, MAIN_W, 0, grass(), gCols / 2, MAIN_D / 2, 0.01);
    if (width - MAIN_W - gCols > 0) this.plane(width - MAIN_W - gCols, MAIN_D, MAIN_W + gCols, 0, gravel(), (width - MAIN_W - gCols) / 2, MAIN_D / 2, 0.005);
    this.plane(width - MAIN_W, depth - MAIN_D, MAIN_W, MAIN_D, pavers(), (width - MAIN_W) / 2, (depth - MAIN_D) / 2, 0.005);

    this.buildWalls(sim);
    const rect = premisesRect(sim);
    if (rect) this.buildStorage(rect);
    buildFoyer(g);
    const leftWall = this.walls.find((w) => w.side === 'left');
    if (leftWall) buildRestrooms(leftWall.group);
    this.buildStructure(sim);
    // Fake AO: darker floor along the inside of the walls.
    g.add(
      wallOcclusion(0, 0, MAIN_W, 'z+'),
      wallOcclusion(0, 0, MAIN_D, 'x+'),
      wallOcclusion(0, MAIN_D, MAIN_W, 'z-', 0.45),
      wallOcclusion(MAIN_W, 0, MAIN_D, 'x-', 0.45),
    );
    this.buildOutdoor(sim, gCols, tRows);
    this.buildSurroundings(sim);
    this.addSign(sim, 'garden', MAIN_W + gCols);
    this.addSign(sim, 'terrace', 0);
    buildCellarEntrance(g, sim.expansions.cellar.dug, sim.expansions.cellar.club);
    // Static scenery → one mesh per material; walls merge on their own (they animate).
    const wallGroups = new Set<THREE.Object3D>(this.walls.map((w) => w.group));
    mergeStatic(g, wallGroups);
    for (const w of wallGroups) mergeStatic(w);
  }

  private buildWalls(_sim: SimState): void {
    const wallMat = mat(PALETTE.wall);
    const trimMat = mat(PALETTE.wallTrim);
    const windowMat = glowMat(0xffe3a8, 0.9);
    const panelMat = mat(PALETTE.wood);
    const t = 0.2;
    const make = (side: Side, segments: [number, number][], windows: number[]) => {
      const grp = new THREE.Group();
      for (const [a, b] of segments) {
        const len = b - a;
        const horizontal = side === 'back' || side === 'front';
        const geo = new THREE.BoxGeometry(horizontal ? len : t, WALL_H, horizontal ? t : len);
        geo.translate(0, WALL_H / 2, 0);
        const m = new THREE.Mesh(geo, wallMat);
        const fixed = side === 'back' ? -t / 2 : side === 'left' ? -t / 2 : side === 'front' ? MAIN_D : MAIN_W;
        if (horizontal) m.position.set(a + len / 2, -0.02, fixed);
        else m.position.set(fixed, -0.02, a + len / 2);
        m.castShadow = true;
        m.receiveShadow = true;
        grp.add(m);
        // Cap trim: anchored at its top so it keeps its height when the wall is cut down
        // (a squashed 2 cm strip flickers when zooming).
        const trimGeo = new THREE.BoxGeometry(horizontal ? len + 0.02 : t + 0.04, 0.1, horizontal ? t + 0.04 : len + 0.02);
        trimGeo.translate(0, -0.05, 0);
        const trim = new THREE.Mesh(trimGeo, trimMat);
        trim.position.copy(m.position);
        trim.position.y += WALL_H;
        trim.userData.keep = true;
        trim.userData.capTrim = true;
        grp.add(trim);
        const base = new THREE.Mesh(
          new THREE.BoxGeometry(horizontal ? len : t + 0.03, 0.14, horizontal ? t + 0.03 : len).translate(0, 0.07, 0),
          trimMat,
        );
        base.position.copy(m.position);
        grp.add(base);
        // Wooden wainscoting on the inner face with a top rail.
        const inner = side === 'back' || side === 'left' ? 1 : -1;
        const off = t / 2 + 0.015;
        const panel = new THREE.Mesh(
          new THREE.BoxGeometry(horizontal ? len : 0.03, 0.75, horizontal ? 0.03 : len).translate(0, 0.375, 0),
          panelMat,
        );
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(horizontal ? len : 0.06, 0.06, horizontal ? 0.06 : len).translate(0, 0.78, 0),
          trimMat,
        );
        for (const piece of [panel, rail]) {
          piece.position.copy(m.position);
          if (horizontal) piece.position.z += inner * off;
          else piece.position.x += inner * off;
          piece.receiveShadow = true;
          grp.add(piece);
        }
      }
      for (const w of windows) {
        const horizontal = side === 'back' || side === 'front';
        const win = new THREE.Mesh(new THREE.BoxGeometry(horizontal ? 1.9 : 0.24, 0.85, horizontal ? 0.24 : 1.9).translate(0, 1.27, 0), windowMat);
        const fixed = side === 'back' ? -0.1 : side === 'left' ? -0.1 : side === 'front' ? MAIN_D : MAIN_W;
        if (horizontal) win.position.set(w, -0.02, fixed);
        else win.position.set(fixed, -0.02, w);
        grp.add(win);
      }
      this.group.add(grp);
      this.walls.push({ side, group: grp, level: side === 'back' || side === 'left' ? 1 : CUT });
      // Sunlight falling through the windows onto the floor (daytime only).
      if (side === 'back' || side === 'left') {
        for (const w of windows) {
          const patch = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.6).rotateX(-Math.PI / 2), this.sunPatchMat);
          if (side === 'back') patch.position.set(w + 0.4, 0.015, 1.0);
          else {
            patch.rotation.y = Math.PI / 2;
            patch.position.set(1.0, 0.015, w + 0.4);
          }
          this.group.add(patch);
        }
      }
    };
    make('back', [[-0.2, MAIN_W + 0.1]], [...GLAZING.back]);
    make('left', [[0, MAIN_D]], [...GLAZING.left]);
    make('front', [
      [-0.2, DOOR_X],
      [DOOR_X + 1, MAIN_W + 0.1],
    ], [...GLAZING.front]);
    make('right', [
      [0, GARDEN_DOOR_Z],
      [GARDEN_DOOR_Z + 1, MAIN_D],
    ], [...GLAZING.right]);

    // Wall sconces (glow in the evening) between the windows.
    const sconce = glowMat(0xffd08a, 1.6);
    const back = this.walls.find((w) => w.side === 'back')?.group;
    const left = this.walls.find((w) => w.side === 'left')?.group;
    for (const x of [4.25, 7.75]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.1), sconce);
      m.position.set(x, 1.45, 0.06);
      back?.add(m);
    }
    for (const z of [5.5]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.22), sconce);
      m.position.set(0.06, 1.45, z);
      left?.add(m);
    }

    // Door frame + awning over the entrance.
    const frame = mat(PALETTE.wallTrim);
    for (const dx of [0, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.3), frame);
      p.position.set(DOOR_X + dx, 0.73, MAIN_D);
      p.castShadow = true;
      this.group.add(p);
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.9), mat(PALETTE.seat));
    awning.position.set(DOOR_X + 0.5, 1.55, MAIN_D + 0.35);
    awning.rotation.x = 0.25;
    awning.castShadow = true;
    this.group.add(awning);
    const doormat = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.02, 0.6), mat(PALETTE.door));
    doormat.position.set(DOOR_X + 0.5, 0.012, MAIN_D - 0.45);
    this.group.add(doormat);
  }

  /**
   * Starter shop: inner walls close off the storage (back and right part of the
   * building). They cut away like the outer walls; the storage shows crates.
   */
  private buildStorage({ x1, z0 }: { x1: number; z0: number }): void {
    const g = this.group;
    const wallMat = mat(PALETTE.wall);
    const trimMat = mat(PALETTE.wallTrim);
    const thick = 0.16;
    const inner = (side: Side, from: number, to: number) => {
      const grp = new THREE.Group();
      const len = to - from;
      const horizontal = side === 'back';
      const geo = new THREE.BoxGeometry(horizontal ? len : thick, WALL_H, horizontal ? thick : len).translate(0, WALL_H / 2, 0);
      const m = new THREE.Mesh(geo, wallMat);
      if (horizontal) m.position.set(from + len / 2, -0.02, z0 - thick / 2);
      else m.position.set(x1 + thick / 2, -0.02, from + len / 2);
      m.castShadow = true;
      m.receiveShadow = true;
      const top = new THREE.Mesh(new THREE.BoxGeometry(horizontal ? len + 0.02 : thick + 0.04, 0.1, horizontal ? thick + 0.04 : len + 0.02).translate(0, -0.05, 0), trimMat);
      top.position.copy(m.position);
      top.position.y += WALL_H;
      top.userData.keep = true;
      top.userData.capTrim = true;
      grp.add(m, top);
      g.add(grp);
      this.walls.push({ side, group: grp, level: side === 'back' ? 1 : CUT });
    };
    if (z0 > 0) inner('back', 0, x1 + thick);
    inner('right', z0, MAIN_D);
    // Storage floor (bare concrete) and crates, clearly "not yours yet".
    const concrete = mat(0x9a948a);
    // Back strip (full width) while it is storage; with the back room only the right strip stays.
    const floorBack = new THREE.Mesh(new THREE.PlaneGeometry(z0 > 0 ? MAIN_W : MAIN_W - x1, z0 > 0 ? z0 : MAIN_D).rotateX(-Math.PI / 2), concrete);
    floorBack.position.set(z0 > 0 ? MAIN_W / 2 : (MAIN_W + x1) / 2, 0.004, z0 > 0 ? z0 / 2 : MAIN_D / 2);
    const floorSide = new THREE.Mesh(new THREE.PlaneGeometry(MAIN_W - x1, Math.max(0.01, MAIN_D - z0)).rotateX(-Math.PI / 2), concrete);
    floorSide.position.set((MAIN_W + x1) / 2, 0.004, (MAIN_D + z0) / 2);
    floorBack.receiveShadow = floorSide.receiveShadow = true;
    g.add(floorBack);
    if (z0 > 0) g.add(floorSide);
    const crate = mat(0xa8784f);
    for (const [x, z, h] of [
      [2, 1.5, 0.6],
      [2.7, 1.6, 0.45],
      [6.5, 2.2, 0.8],
      [10.5, 1.5, 0.6],
      [10.4, 7, 0.7],
      [11, 11.5, 0.5],
      [10.2, 13.8, 0.6],
    ] as const) {
      if (x < x1 && z > z0) continue;
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.7, h, 0.7), crate);
      c.position.set(x, h / 2, z);
      c.rotation.y = x * 0.7;
      c.castShadow = true;
      g.add(c);
    }
    const sign = this.buildOnly(labelSprite(t('📦 Lager')));
    if (z0 > 0) sign.position.set(6, 1.4, z0 / 2);
    else sign.position.set((MAIN_W + x1) / 2, 1.4, 3);
    g.add(sign);
  }

  private buildStructure(sim: SimState): void {
    for (const b of LAYOUTS[sim.layout].blocks) {
      const ao = contactShadow(b.kind === 'pillar' ? 1.1 : b.w + 0.9, b.kind === 'pillar' ? 1.1 : b.d + 0.9, 0.6);
      ao.position.set(b.x + b.w / 2, 0.012, b.z + b.d / 2);
      this.group.add(ao);
      if (b.kind === 'pillar') {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 2.4, 16), mat(PALETTE.wall));
        p.position.set(b.x + 0.5, 1.2, b.z + 0.5);
        p.castShadow = true;
        p.receiveShadow = true;
        this.group.add(p);
        // Caps slightly larger and above the shaft ends to avoid z-fighting.
        for (const y of [0.06, 2.42]) {
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.54), mat(PALETTE.wallTrim));
          cap.position.set(b.x + 0.5, y, b.z + 0.5);
          this.group.add(cap);
        }
      } else if (b.kind === 'chimney') {
        const c = new THREE.Mesh(new THREE.BoxGeometry(b.w - 0.1, 1.5, b.d), mat(0xb36b4e));
        c.position.set(b.x + b.w / 2, 0.73, b.z + b.d / 2);
        c.castShadow = true;
        this.group.add(c);
        const fire = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.5, 0.42, 0.1), glowMat(0xff8a3a, 2.2));
        fire.position.set(b.x + b.w / 2, 0.35, b.z + b.d + 0.01);
        this.group.add(fire);
      } else {
        const h = b.x === 0 || b.z === 0 ? WALL_H : 1.05;
        const w = new THREE.Mesh(new THREE.BoxGeometry(b.w, h, b.d), mat(PALETTE.wall));
        w.position.set(b.x + b.w / 2, h / 2 - 0.02, b.z + b.d / 2);
        w.castShadow = true;
        w.receiveShadow = true;
        this.group.add(w);
        const top = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.02, 0.1, b.d + 0.02), mat(PALETTE.wallTrim));
        top.position.set(b.x + b.w / 2, h - 0.05, b.z + b.d / 2);
        this.group.add(top);
      }
    }
  }

  private buildOutdoor(_sim: SimState, gCols: number, tRows: number): void {
    const g = this.group;
    if (gCols > 0) {
      const to = MAIN_W + gCols;
      const wood = mat(0x8a6a4c);
      const fence = (x: number, z: number, w: number, d: number) => {
        const f = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, d), wood);
        f.position.set(x + w / 2, 0.27, z + d / 2);
        f.castShadow = true;
        g.add(f);
      };
      fence(MAIN_W, -0.12, gCols, 0.08);
      fence(to - 0.04, 0, 0.08, MAIN_D);
      fence(MAIN_W, MAIN_D - 0.04, gCols, 0.08);
      tree(g, to - 0.9, 0.9, 1.1);
      if (gCols > 4) tree(g, to - 0.9, MAIN_D - 1.2, 0.9);
      // Festoon lights across the garden.
      const bulbMat = glowMat(0xffd27a, 2.4);
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const x = MAIN_W + 0.3 + t * (gCols - 0.6);
        const sag = Math.sin(t * Math.PI) * 0.5;
        for (const z of [3.5, 9.5]) {
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), bulbMat);
          b.position.set(x, 2.3 - sag, z);
          g.add(b);
        }
      }
      for (const z of [3.5, 9.5]) {
        for (const x of [MAIN_W + 0.3, to - 0.3]) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.4, 6), wood);
          pole.position.set(x, 1.2, z);
          g.add(pole);
        }
      }
    }
    // Courtyard not (fully) rented yet: overgrown, a few crates – clearly "to let", but not empty.
    const freeFrom = MAIN_W + gCols;
    if (freeFrom < _sim.grid.width) {
      const w = _sim.grid.width - freeFrom;
      const spots: [number, number, number][] = [
        [0.7, 1.2, 0.5],
        [w - 0.8, 2.5, 0.65],
        [w * 0.5, 6.5, 0.45],
        [0.9, 10.5, 0.6],
        [w - 0.9, 13.8, 0.55],
        [w * 0.35, 14.6, 0.4],
      ];
      for (const [dx, z, r] of spots) {
        if (dx >= w) continue;
        const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat(0x7a9a5a));
        bush.scale.y = 0.7;
        bush.position.set(freeFrom + dx, r * 0.5, z);
        bush.castShadow = true;
        g.add(bush);
      }
      for (const [dx, z] of [
        [1.6, 4],
        [2.1, 4.3],
      ] as const) {
        if (dx >= w) continue;
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.55), mat(0xa8784f));
        crate.position.set(freeFrom + dx, 0.22, z);
        crate.rotation.y = dx;
        crate.castShadow = true;
        g.add(crate);
      }
    }
    // Flower beds just outside the garden fence.
    if (gCols > 0) {
      const to = MAIN_W + gCols;
      const flowers = [0xe5634f, 0xf6d186, 0xc6a8e0, 0xf2a7a0];
      for (let z = 0.6; z < MAIN_D - 0.4; z += 1.2) {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 1.0), mat(0x6e4a34));
        bed.position.set(to + 0.35, 0.1, z);
        g.add(bed);
        const bloom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), mat(flowers[Math.round(z) % 4] ?? 0xe5634f));
        bloom.scale.set(0.9, 0.6, 1.8);
        bloom.position.set(to + 0.35, 0.3, z);
        g.add(bloom);
      }
    }
    if (tRows > 0) {
      // Planters just outside the terrace (not on table cells) and a wooden
      // railing along the street side, open at the aisle to the door.
      const edge = MAIN_D + tRows;
      for (const x of [-0.3, MAIN_W + 0.3]) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.35, tRows + 0.1), mat(0x8a6a4c));
        box.position.set(x, 0.17, MAIN_D + tRows / 2);
        box.castShadow = true;
        g.add(box);
        const hedge = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, tRows), mat(0x6fa463));
        hedge.position.set(x, 0.47, MAIN_D + tRows / 2);
        g.add(hedge);
      }
      const wood = mat(0x8a6a4c);
      const rail = (from: number, to: number) => {
        const len = to - from;
        const top = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.08), wood);
        top.position.set(from + len / 2, 0.75, edge + 0.05);
        top.castShadow = true;
        g.add(top);
        const mid = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05), wood);
        mid.position.set(from + len / 2, 0.4, edge + 0.05);
        g.add(mid);
        for (let x = from; x <= to + 0.01; x += 1) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), wood);
          post.position.set(Math.min(x, to), 0.4, edge + 0.05);
          post.castShadow = true;
          g.add(post);
        }
      };
      rail(-0.1, DOOR_X - 0.05);
      rail(DOOR_X + 1.05, MAIN_W + 0.1);
      const stage = _sim.expansions.terrace.level;
      if (stage >= 3) {
        // Weatherproof: striped awning over the terrace and glass windbreaks on the rail.
        const cloth = mat(PALETTE.seat);
        for (const [from, to] of [
          [0, DOOR_X],
          [DOOR_X + 1, MAIN_W],
        ] as const) {
          const len = to - from;
          // A strip along the wall only, so guests and tables stay visible from above.
          const roof = new THREE.Mesh(new THREE.BoxGeometry(len - 0.1, 0.05, 1.1), cloth);
          roof.position.set(from + len / 2, 2.35, MAIN_D + 0.5);
          roof.rotation.x = 0.3;
          roof.castShadow = true;
          g.add(roof);
          const glass = new THREE.Mesh(new THREE.BoxGeometry(len - 0.1, 0.7, 0.03), glassMat());
          glass.position.set(from + len / 2, 1.1, edge + 0.05);
          g.add(glass);
        }
      }
      if (stage >= 4) {
        // Premium: string lights under the awning.
        const bulb = glowMat(0xffd27a, 2.4);
        for (let x = 0.3; x < MAIN_W; x += 0.55) {
          if (Math.abs(x - DOOR_X - 0.5) < 0.6) continue;
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), bulb);
          b.position.set(x, 1.75 + Math.sin(x * 2.2) * 0.08, edge - 0.15);
          g.add(b);
        }
      }
    }
    // Garden from "weatherproof": sail shades over the tables.
    if (gCols > 0 && _sim.expansions.garden.level >= 3) {
      // Small, see-through triangles: they cast shade but keep the tables in view.
      const sail = new THREE.MeshStandardMaterial({ color: 0xf3ead8, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
      const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 0.25, -0.6), new THREE.Vector3(-0.4, 0.1, 1)]);
      tri.computeVertexNormals();
      for (const z of [2.5, 7.5, 12.5]) {
        for (let c = 0; c < gCols; c += 4) {
          const shade = new THREE.Mesh(tri, sail);
          shade.position.set(MAIN_W + c + 2, 2.7, z);
          shade.castShadow = true;
          g.add(shade);
        }
      }
    }
  }

  private buildSurroundings(sim: SimState): void {
    const g = this.group;
    const { width, depth } = sim.grid;
    const streetZ = depth + 7.5;
    // Trees and lamps along the sidewalk (away from the queue at the door).
    for (const x of [-3, 1.5, 11, 16, 22]) tree(g, x, streetZ - 0.8, 1);
    const lampMat = glowMat(0xfff0c0, 2.6);
    for (const x of [-1, 9, 19, 28]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 8), mat(0x3d4452));
      pole.position.set(x, 1.5, streetZ - 0.4);
      pole.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), lampMat);
      head.position.set(x, 3.1, streetZ - 0.4);
      g.add(pole, head);
    }
    // Neighbouring houses behind and to the left, kept low and at a distance.
    const facade = [0xe8d6c0, 0xd9c2a8, 0xc9d3d8, 0xe6c9b4, 0xd2d8c4];
    const winMat = glowMat(0xffd89a, 1.3);
    const house = (x: number, z: number, w: number, d: number, h: number, i: number) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(facade[i % facade.length] ?? 0xe8d6c0));
      b.position.set(x + w / 2, h / 2 - 0.1, z + d / 2);
      b.castShadow = true;
      b.receiveShadow = true;
      g.add(b);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.25, d + 0.2), mat(0xa8634a));
      roof.position.set(x + w / 2, h - 0.05, z + d / 2);
      g.add(roof);
      for (let wy = 1.2; wy < h - 0.8; wy += 1.4) {
        for (let wx = x + 0.8; wx < x + w - 0.5; wx += 1.6) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.05), winMat);
          // Windows on the side facing the lot.
          if (z + d <= 0) win.position.set(wx, wy, z + d + 0.03);
          else win.position.set(wx, wy, z - 0.03);
          g.add(win);
        }
      }
    };
    let i = 0;
    // Back row: three detailed shop facades in the middle, plain houses at the sides.
    house(-14, -10, 5, 5, 3.2, i++);
    shopFacade(g, -8.5, -10, 6, 4.2, 0, winMat);
    shopFacade(g, -1.8, -10, 7, 3.6, 1, winMat);
    shopFacade(g, 5.9, -10, 6.5, 4.6, 2, winMat);
    house(13, -10, 5, 5, 3.4, i++);
    house(18.5, -10, 5, 5, 2.8, i++);
    // Sidewalk furniture between the lot and the street (kept clear of the queue at the door).
    const sideZ = depth + 2.4;
    for (const x of [-4, 0.5, 11.5, 15.5]) tree(g, x, sideZ, 0.85);
    for (const x of [-2, 2.5, 13.5]) bench(g, x, sideZ + 0.2);
    for (const x of [9.5, 17.5]) bikeRack(g, x, sideZ);
    // Hedges along the sidewalk in front of the garden and the far corner.
    for (let x = width + 1; x < width + 9; x += 1.1) hedge(g, x, depth + 4.2);
    for (let x = -6; x < -1; x += 1.1) hedge(g, x, depth + 4.2);
    // Houses on the left side, windows facing the lot.
    for (let z = -2; z < depth; z += 6) {
      const h = 2.6 + ((i * 5) % 3) * 0.5;
      const b = new THREE.Mesh(new THREE.BoxGeometry(5, h, 5.5), mat(facade[i++ % facade.length] ?? 0xe8d6c0));
      b.position.set(-9, h / 2 - 0.1, z + 2.75);
      b.castShadow = true;
      b.receiveShadow = true;
      g.add(b);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.25, 5.7), mat(0xa8634a));
      roof.position.set(-9, h - 0.05, z + 2.75);
      g.add(roof);
      for (let wz = z + 0.9; wz < z + 5.2; wz += 1.6) {
        for (let wy = 1.1; wy < h - 0.6; wy += 1.3) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.7, 0.6), winMat);
          win.position.set(-6.47, wy, wz);
          g.add(win);
        }
      }
    }
  }

  private addSign(sim: SimState, zone: 'terrace' | 'garden', gardenOwnedTo: number): void {
    const lvl = zone === 'terrace' ? sim.expansions.terrace.level : sim.expansions.garden.level;
    let text: string | null = null;
    if (lvl === 0) text = zone === 'terrace' ? t('🔒 Terrasse · 🏢 Ausbau') : t('🔒 Biergarten · 🏢 Ausbau');
    else if (!outdoorOpen(sim, zone)) text = zone === 'terrace' ? t('⛔ Terrasse geschlossen') : t('⛔ Biergarten zu');
    if (!text) return;
    const sprite = lvl === 0 ? this.buildOnly(labelSprite(text)) : labelSprite(text);
    if (zone === 'terrace') sprite.position.set(3, 1.1, MAIN_D + 1.2);
    else sprite.position.set(lvl === 0 ? MAIN_W + 4 : (MAIN_W + gardenOwnedTo) / 2, 1.3, 6);
    this.group.add(sprite);
  }
}

/** Shop front with display window, door, striped awning, upper windows and a chimney. */
function shopFacade(g: THREE.Group, x: number, z: number, w: number, h: number, variant: number, winMat: THREE.Material): void {
  const walls = [0xf1dcc2, 0xd7e2dc, 0xf0c9b6];
  const awnings = [0xd9534f, 0x4f86c6, 0x6fbf73];
  const d = 5;
  const front = z + d;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(walls[variant % 3] ?? 0xf1dcc2));
  body.position.set(x + w / 2, h / 2 - 0.1, z + d / 2);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  // Gable roof.
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, (w / 2) * 1.08, 1.1, 4, 1).rotateY(Math.PI / 4), mat(0xa8634a));
  roof.scale.set(1, 1, (d / w) * 1.02);
  roof.position.set(x + w / 2, h + 0.45, z + d / 2);
  roof.castShadow = true;
  g.add(roof);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.8, 0.35), mat(0x8a5a44));
  chimney.position.set(x + w * 0.75, h + 0.6, z + d * 0.4);
  g.add(chimney);
  // Ground floor: shop window and door.
  const shop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 1.1, 0.06), winMat);
  shop.position.set(x + w * 0.35, 0.75, front + 0.03);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.4, 0.06), mat(0x5b3d2e));
  door.position.set(x + w * 0.8, 0.6, front + 0.03);
  g.add(shop, door);
  // Striped awning.
  const stripes = 6;
  for (let k = 0; k < stripes; k++) {
    const s = new THREE.Mesh(
      new THREE.BoxGeometry((w * 0.6) / stripes, 0.05, 0.8),
      mat(k % 2 ? 0xfaf3e8 : (awnings[variant % 3] ?? 0xd9534f)),
    );
    s.position.set(x + w * 0.05 + ((k + 0.5) * w * 0.6) / stripes, 1.55, front + 0.4);
    s.rotation.x = 0.3;
    s.castShadow = true;
    g.add(s);
  }
  // Upper floors: windows with shutters, a small balcony.
  for (let wy = 2.3; wy < h - 0.5; wy += 1.2) {
    for (let wx = x + 0.8; wx < x + w - 0.6; wx += 1.5) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.05), winMat);
      win.position.set(wx, wy, front + 0.03);
      g.add(win);
      for (const sx of [-0.38, 0.38]) {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.06), mat(0x6a8a6a));
        sh.position.set(wx + sx, wy, front + 0.04);
        g.add(sh);
      }
    }
  }
  const balcony = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.5), mat(0xbfb6a8));
  balcony.position.set(x + w / 2, 2.0, front + 0.25);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.35, 0.04), mat(0x3d4452));
  rail.position.set(x + w / 2, 2.2, front + 0.48);
  g.add(balcony, rail);
}

function bench(g: THREE.Group, x: number, z: number): void {
  const wood = mat(0xa8784f);
  const metal = mat(0x3d4452);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.4), wood);
  seat.position.set(x, 0.42, z);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 0.05), wood);
  back.position.set(x, 0.65, z - 0.18);
  seat.castShadow = back.castShadow = true;
  g.add(seat, back);
  for (const dx of [-0.6, 0.6]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.38), metal);
    leg.position.set(x + dx, 0.2, z);
    g.add(leg);
  }
}

function bikeRack(g: THREE.Group, x: number, z: number): void {
  const metal = mat(0x8a929c);
  for (let k = 0; k < 3; k++) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 6, 12, Math.PI), metal);
    hoop.position.set(x + k * 0.45, 0.05, z);
    hoop.rotation.y = Math.PI / 2;
    g.add(hoop);
  }
  // One parked bike.
  const frame = mat(0x4f86c6);
  for (const dz of [-0.35, 0.35]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 6, 14), mat(0x1d1f24));
    wheel.position.set(x + 0.22, 0.24, z + dz);
    wheel.rotation.y = Math.PI / 2;
    g.add(wheel);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.7), frame);
  bar.position.set(x + 0.22, 0.42, z);
  g.add(bar);
}

function hedge(g: THREE.Group, x: number, z: number): void {
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.55, 0.6), mat(0x5c9a63));
  box.position.set(x, 0.17, z);
  box.castShadow = true;
  const top = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), mat(0x6fa463));
  top.scale.set(1.25, 0.6, 0.75);
  top.position.set(x, 0.5, z);
  g.add(box, top);
}

function tree(g: THREE.Group, x: number, z: number, s: number): void {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * s, 0.15 * s, 1.4 * s, 7), mat(0x8a6a4c));
  trunk.position.set(x, 0.6 * s, z);
  trunk.castShadow = true;
  g.add(trunk);
  for (const [dx, dy, r, c] of [
    [0, 1.7, 0.85, 0x6fa463],
    [0.35, 2.1, 0.55, 0x7fb77e],
    [-0.3, 2.2, 0.5, 0x5c9a63],
  ] as const) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(r * s, 1), mat(c));
    crown.position.set(x + dx * s, dy * s, z);
    crown.castShadow = true;
    g.add(crown);
  }
}

export function labelSprite(text: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(255,250,242,0.92)';
    ctx.beginPath();
    ctx.roundRect?.(4, 4, 504, 88, 40);
    ctx.fill();
    ctx.fillStyle = '#4a3a32';
    ctx.font = `bold 40px ${CANVAS_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 50);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  s.renderOrder = 12;
  s.scale.set(3.6, 0.68, 1);
  return s;
}
