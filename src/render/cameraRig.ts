import * as THREE from 'three';

/**
 * Isometric orthographic camera that orbits a target on the ground plane (y = 0).
 * Pan and zoom are expressed in screen pixels and are anchored to the ground
 * point under the finger, so the world sticks to the finger.
 */
export class CameraRig {
  readonly camera: THREE.OrthographicCamera;
  readonly target = new THREE.Vector3();
  /** World units visible across the screen width at zoom 1. */
  private readonly baseWidth: number;
  private readonly offset: THREE.Vector3;
  private readonly bounds: THREE.Box2;
  private width = 1;
  private height = 1;
  minZoom = 0.6;
  maxZoom = 3.5;

  private readonly ray = new THREE.Raycaster();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly ndc = new THREE.Vector2();

  constructor(center: THREE.Vector3, baseWidth: number, bounds: THREE.Box2) {
    this.baseWidth = baseWidth;
    this.bounds = bounds;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 500);
    // Classic isometric: 45° yaw, ~35.26° pitch.
    const dist = 60;
    const pitch = Math.atan(1 / Math.SQRT2);
    this.offset = new THREE.Vector3(
      dist * Math.cos(pitch) * Math.sin(Math.PI / 4),
      dist * Math.sin(pitch),
      dist * Math.cos(pitch) * Math.cos(Math.PI / 4),
    );
    this.target.copy(center);
    this.update();
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const halfW = this.baseWidth / 2;
    const halfH = halfW * (this.height / this.width);
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  update(): void {
    this.target.x = THREE.MathUtils.clamp(this.target.x, this.bounds.min.x, this.bounds.max.x);
    this.target.z = THREE.MathUtils.clamp(this.target.z, this.bounds.min.y, this.bounds.max.y);
    this.camera.position.copy(this.target).add(this.offset);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }

  /** Ground point (y = 0) under a screen position, or null. */
  pickGround(x: number, y: number, out = new THREE.Vector3()): THREE.Vector3 | null {
    this.ndc.set((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    return this.ray.ray.intersectPlane(this.plane, out);
  }

  pan(fromX: number, fromY: number, toX: number, toY: number): void {
    const a = this.pickGround(fromX, fromY);
    const b = this.pickGround(toX, toY);
    if (!a || !b) return;
    this.target.add(a.sub(b));
    this.update();
  }

  zoomAt(x: number, y: number, factor: number): void {
    const before = this.pickGround(x, y);
    const z = THREE.MathUtils.clamp(this.camera.zoom * factor, this.minZoom, this.maxZoom);
    if (z === this.camera.zoom) return;
    this.camera.zoom = z;
    this.camera.updateProjectionMatrix();
    this.update();
    const after = this.pickGround(x, y);
    if (before && after) {
      this.target.add(before.sub(after));
      this.update();
    }
  }

  /** Centres the view on a ground point. */
  focus(x: number, z: number): void {
    this.target.set(x, 0, z);
    this.update();
  }

  get zoom(): number {
    return this.camera.zoom;
  }
}
