import * as THREE from 'three';
import { CameraRig } from './cameraRig';
import { createCellMarker } from './floor';
import { LotLayer } from './lot';
import { ReservationSigns } from './signs';
import { Ghost, ObjectLayer, SelectionOutline } from './objects';
import { PeopleLayer } from './people';
import { FloatingTexts } from './floating';
import { PlatesLayer } from './plates';
import { QueueLayer } from './queue';
import { PALETTE } from './palette';

export const MAX_PIXEL_RATIO = 2;

export interface View {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  rig: CameraRig;
  marker: THREE.Mesh;
  objects: ObjectLayer;
  people: PeopleLayer;
  ghost: Ghost;
  outline: SelectionOutline;
  floating: FloatingTexts;
  plates: PlatesLayer;
  queue: QueueLayer;
  lot: LotLayer;
  signs: ReservationSigns;
  /** Id of the object under a screen point (raycast on meshes), or 0. */
  pickObject(x: number, y: number): number;
  resize(): void;
  render(): void;
}

export function createView(
  canvas: HTMLCanvasElement,
  gridWidth: number,
  gridDepth: number,
  entrance: { x: number; z: number },
): View {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(PALETTE.background, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.background);

  const hemi = new THREE.HemisphereLight(PALETTE.sky, PALETTE.groundLight, 1.7);
  scene.add(hemi);

  // Frame the main room (12×16); the lot around it is reachable by panning.
  const center = new THREE.Vector3(6, 0, 9);
  const sun = new THREE.DirectionalLight(PALETTE.sun, 2.2);
  sun.position.set(center.x + 9, 18, center.z + 6);
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  const r = Math.max(gridWidth, gridDepth) * 0.95;
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 60 });
  scene.add(sun, sun.target);

  const lot = new LotLayer();
  const signs = new ReservationSigns();
  scene.add(lot.group, signs.group);
  const marker = createCellMarker();
  scene.add(marker);
  const objects = new ObjectLayer();
  const people = new PeopleLayer();
  const ghost = new Ghost();
  const outline = new SelectionOutline();
  const floating = new FloatingTexts();
  const plates = new PlatesLayer();
  const queue = new QueueLayer(entrance.x, entrance.z, 8);
  scene.add(objects.group, people.group, ghost.group, outline.group, floating.group, plates.group, queue.group);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  // Screen width of the iso diamond ≈ (w + d)/√2; add margin.
  const baseWidth = ((12 + 16) / Math.SQRT2) * 1.08;
  // Allow panning a bit past the front edge to see the queue on the sidewalk.
  const bounds = new THREE.Box2(new THREE.Vector2(0, 0), new THREE.Vector2(gridWidth, gridDepth + 4));
  const rig = new CameraRig(center, baseWidth, bounds);
  // Start a bit closer than "whole room": furniture and people read better on phones.
  rig.camera.zoom = 1.3;
  rig.camera.updateProjectionMatrix();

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
    objects,
    people,
    ghost,
    outline,
    floating,
    plates,
    queue,
    lot,
    signs,
    pickObject: (x, y) => {
      ndc.set((x / canvas.clientWidth) * 2 - 1, -(y / canvas.clientHeight) * 2 + 1);
      raycaster.setFromCamera(ndc, rig.camera);
      const hit = raycaster.intersectObject(objects.group, true)[0];
      let o: THREE.Object3D | null = hit?.object ?? null;
      while (o && o.userData.objectId === undefined) o = o.parent;
      return (o?.userData.objectId as number | undefined) ?? 0;
    },
    resize,
    render: () => renderer.render(scene, rig.camera),
  };
}
