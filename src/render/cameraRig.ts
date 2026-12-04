import * as THREE from 'three';

/**
 * Perspective camera orbiting a target on the ground (y = 0).
 * - pan: the ground point under the finger stays under the finger
 * - zoom: changes the distance, anchored at the pinch centre
 * - rotate: two-finger twist turns the view around the target (yaw)
 */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  readonly target = new THREE.Vector3();
  yaw = Math.PI / 4;
  pitch = THREE.MathUtils.degToRad(52);
  distance = 34;
  minDistance = 8;
  maxDistance = 60;
  private fitted = false;
  private readonly bounds: THREE.Box2;
  private width = 1;
  private height = 1;
  /** Screen pixels on the right covered by a side panel (landscape); eases towards insetGoal. */
  private inset = 0;
  private insetGoal = 0;

  private readonly ray = new THREE.Raycaster();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly ndc = new THREE.Vector2();

  constructor(center: THREE.Vector3, bounds: THREE.Box2) {
    this.bounds = bounds;
    // Tight near/far range = more depth precision (less z-fighting on phones).
    this.camera = new THREE.PerspectiveCamera(38, 1, 1.5, 180);
    this.target.copy(center);
    this.update();
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.camera.fov = this.width / this.height < 0.8 ? 46 : 36;
    this.applyInset();
    if (!this.fitted) {
      this.fitRoom(0.8);
      this.fitted = true;
    }
  }

  /**
   * A side panel covers `px` on the right: the picture moves left so the view
   * centres in the free area (same scale, nothing is cut off on the left).
   */
  setRightInset(px: number): void {
    this.insetGoal = Math.max(0, Math.min(px, this.width * 0.6));
  }

  private applyInset(): void {
    const cam = this.camera;
    // A wider virtual picture; showing its right part puts its centre left of the screen centre.
    cam.aspect = (this.width + this.inset) / this.height;
    if (this.inset < 0.5) cam.clearViewOffset();
    else cam.setViewOffset(this.width + this.inset, this.height, this.inset, 0, this.width, this.height);
    cam.updateProjectionMatrix();
  }

  /** Distance at which the room fills the requested share of the screen width. */
  private overviewDistance = 34;

  /**
   * Picks the distance so the main room (12 × 16) spans `share` of the screen
   * width, by projecting its corners (binary search).
   */
  fitRoom(share: number): void {
    const corners = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(12, 0, 0),
      new THREE.Vector3(0, 0, 16),
      new THREE.Vector3(12, 0, 16),
      new THREE.Vector3(0, 1.9, 0),
    ];
    let lo = this.minDistance;
    let hi = this.maxDistance;
    for (let i = 0; i < 24; i++) {
      this.distance = (lo + hi) / 2;
      this.overviewDistance = this.distance;
      this.update();
      let minX = Infinity;
      let maxX = -Infinity;
      for (const c of corners) {
        const p = c.clone().project(this.camera);
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
      }
      if ((maxX - minX) / 2 > share) lo = this.distance;
      else hi = this.distance;
    }
    this.overviewDistance = this.distance;
    this.update();
  }

  /** Close-ups look flatter (36°), the overview steeper (56°). */
  private pitchFor(distance: number): number {
    const t = THREE.MathUtils.clamp((distance - this.minDistance) / (this.overviewDistance - this.minDistance), 0, 1);
    return THREE.MathUtils.degToRad(36 + 20 * t);
  }

  update(): void {
    this.target.x = THREE.MathUtils.clamp(this.target.x, this.bounds.min.x, this.bounds.max.x);
    this.target.z = THREE.MathUtils.clamp(this.target.z, this.bounds.min.y, this.bounds.max.y);
    this.distance = THREE.MathUtils.clamp(this.distance, this.minDistance, this.maxDistance);
    this.pitch = this.pitchFor(this.distance);
    const h = Math.cos(this.pitch) * this.distance;
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * h,
      Math.sin(this.pitch) * this.distance,
      this.target.z + Math.cos(this.yaw) * h,
    );
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }

  /** Ground point (y = 0) under a screen position, or null. */
  pickGround(x: number, y: number, out = new THREE.Vector3()): THREE.Vector3 | null {
    this.ndc.set((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    return this.ray.ray.intersectPlane(this.plane, out);
  }

  /** Screen point (canvas pixels) of a world point, or null when it is behind the camera or off screen. */
  toScreen(x: number, y: number, z: number): { x: number; y: number } | null {
    const p = new THREE.Vector3(x, y, z).project(this.camera);
    if (p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05) return null;
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height };
  }

  /** Glide velocity (world units per second) after the finger lifts. */
  private readonly panVel = new THREE.Vector3();
  private lastPan = 0;
  /** While set, the camera follows this moving point (e.g. a guest). */
  private followFn: (() => THREE.Vector3 | null) | null = null;

  pan(fromX: number, fromY: number, toX: number, toY: number): void {
    const a = this.pickGround(fromX, fromY);
    const b = this.pickGround(toX, toY);
    if (!a || !b) return;
    const delta = a.sub(b);
    this.target.add(delta);
    // Smoothed velocity for the glide after release.
    const now = performance.now();
    const dt = Math.max(0.008, (now - this.lastPan) / 1000);
    if (dt < 0.1) this.panVel.lerp(delta.clone().divideScalar(dt), 0.5);
    else this.panVel.set(0, 0, 0);
    this.lastPan = now;
    this.followFn = null;
    this.update();
  }

  /** A finger is on the screen: no gliding until it lifts. */
  private touching = false;

  /** A finger touches down: stop gliding. True if the camera was visibly moving (that press then selects nothing). */
  stopGlide(): boolean {
    const moving = !this.touching && this.panVel.lengthSq() > 1;
    this.panVel.set(0, 0, 0);
    this.touching = true;
    return moving;
  }

  /** All fingers lifted: glide on only if the finger was still moving when it let go. */
  release(): void {
    this.touching = false;
    if (performance.now() - this.lastPan > 80) this.panVel.set(0, 0, 0);
  }

  /** Follow a moving point until the player pans again. */
  follow(fn: (() => THREE.Vector3 | null) | null): void {
    this.followFn = fn;
    this.panVel.set(0, 0, 0);
  }

  get following(): boolean {
    return this.followFn !== null;
  }

  /** Per-frame: glide after a pan, or track the followed point smoothly. */
  tick(dt: number): void {
    if (this.inset !== this.insetGoal) {
      const d = this.insetGoal - this.inset;
      this.inset = Math.abs(d) < 1 ? this.insetGoal : this.inset + d * (1 - Math.exp(-dt * 10));
      this.applyInset();
    }
    if (this.followFn) {
      const p = this.followFn();
      if (!p) {
        this.followFn = null;
        return;
      }
      const k = 1 - Math.exp(-dt * 4);
      this.target.x += (p.x - this.target.x) * k;
      this.target.z += (p.z - this.target.z) * k;
      this.update();
      return;
    }
    if (this.touching) return; // finger still down
    if (this.panVel.lengthSq() < 0.01) return;
    this.target.addScaledVector(this.panVel, dt);
    this.panVel.multiplyScalar(Math.exp(-dt * 5));
    this.update();
  }

  zoomAt(x: number, y: number, factor: number): void {
    const before = this.pickGround(x, y);
    this.distance /= factor;
    this.update();
    const after = this.pickGround(x, y);
    if (before && after) {
      this.target.add(before.sub(after));
      this.update();
    }
  }

  rotate(delta: number): void {
    this.yaw -= delta;
    this.update();
  }

  /** Centres the view on a ground point. */
  focus(x: number, z: number): void {
    this.target.set(x, 0, z);
    this.update();
  }

  /** Kept for the debug overlay: 1 = default distance. */
  get zoom(): number {
    return 34 / this.distance;
  }

  /** Unit vector from the target toward the camera on the ground plane. */
  viewDir(out = new THREE.Vector2()): THREE.Vector2 {
    return out.set(Math.sin(this.yaw), Math.cos(this.yaw));
  }
}
