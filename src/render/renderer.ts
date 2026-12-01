import * as THREE from 'three';
import { CameraRig } from './cameraRig';
import { createCellMarker, createFloor } from './floor';
import { PALETTE } from './palette';

export const MAX_PIXEL_RATIO = 2;

export interface View {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  rig: CameraRig;
  marker: THREE.Mesh;
  resize(): void;
  render(): void;
}

export function createView(canvas: HTMLCanvasElement, gridWidth: number, gridDepth: number): View {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(PALETTE.background, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.background);

  const hemi = new THREE.HemisphereLight(PALETTE.sky, PALETTE.groundLight, 2.0);
  scene.add(hemi);

  const center = new THREE.Vector3(gridWidth / 2, 0, gridDepth / 2);
  const sun = new THREE.DirectionalLight(PALETTE.sun, 1.8);
  sun.position.set(center.x + 7, 20, center.z + 11);
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  const r = Math.max(gridWidth, gridDepth) * 0.75;
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 60 });
  scene.add(sun, sun.target);

  scene.add(createFloor(gridWidth, gridDepth));
  const marker = createCellMarker();
  scene.add(marker);

  // Screen width of the iso diamond ≈ (w + d)/√2; add margin.
  const baseWidth = ((gridWidth + gridDepth) / Math.SQRT2) * 1.08;
  const bounds = new THREE.Box2(new THREE.Vector2(0, 0), new THREE.Vector2(gridWidth, gridDepth));
  const rig = new CameraRig(center, baseWidth, bounds);

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
    renderer.setSize(w, h, false);
    rig.resize(w, h);
  };
  resize();

  return {
    renderer,
    scene,
    rig,
    marker,
    resize,
    render: () => renderer.render(scene, rig.camera),
  };
}
