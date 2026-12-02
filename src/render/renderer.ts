import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CameraRig } from './cameraRig';
import { DayLight } from './daylight';
import { createCellMarker } from './floor';
import { FloatingTexts } from './floating';
import { LotLayer } from './lot';
import { Ghost, ObjectLayer, SelectionOutline } from './objects';
import { PeopleLayer } from './people';
import { PlatesLayer } from './plates';
import { QueueLayer } from './queue';
import { ReservationSigns } from './signs';
import { Traffic } from './traffic';
import { Passersby } from './passersby';
import { SteamLayer } from './steam';

export const MAX_PIXEL_RATIO = 2;
export type Quality = 'high' | 'fast';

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
  daylight: DayLight;
  traffic: Traffic;
  passersby: Passersby;
  steam: SteamLayer;
  /** Id of the object under a screen point (raycast on meshes), or 0. */
  pickObject(x: number, y: number): number;
  setQuality(q: Quality): void;
  resize(): void;
  render(dt: number): void;
}

export function createView(
  canvas: HTMLCanvasElement,
  gridWidth: number,
  gridDepth: number,
  entrance: { x: number; z: number },
  quality: Quality = 'high',
): View {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Neutral tone mapping keeps the pastel colours (ACES washes them out).
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  // Soft image-based lighting for nicer shading of every material.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  // Little ambient IBL: shading comes mostly from the sun → more contrast.
  scene.environmentIntensity = 0.12;

  // Frame the main room (12×16); the lot around it is reachable by panning.
  const center = new THREE.Vector3(6, 0, 9);
  // Shadows centre on the room plus terrace/garden.
  const daylight = new DayLight(scene, new THREE.Vector3(9, 0, 9.5), Math.max(gridWidth, gridDepth));

  const lot = new LotLayer();
  const signs = new ReservationSigns();
  const marker = createCellMarker();
  const objects = new ObjectLayer();
  const people = new PeopleLayer();
  const ghost = new Ghost();
  const outline = new SelectionOutline();
  const floating = new FloatingTexts();
  const plates = new PlatesLayer();
  const queue = new QueueLayer(entrance.x, entrance.z, 8);
  scene.add(lot.group, signs.group, marker, objects.group, people.group, ghost.group, outline.group, floating.group, plates.group, queue.group);
  const traffic = new Traffic(gridDepth + 7.5);
  // Pedestrians walk beyond the end of the waiting line, near the curb.
  const passersby = new Passersby(gridDepth + 6.6);
  const steam = new SteamLayer();
  scene.add(traffic.group, passersby.group, steam.group);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  // Allow panning a bit past the front edge to see the queue on the sidewalk.
  const bounds = new THREE.Box2(new THREE.Vector2(-2, -2), new THREE.Vector2(gridWidth + 1, gridDepth + 4));
  const rig = new CameraRig(center, bounds);

  // Post-processing: bloom makes lamps, windows and neon glow at night.
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, rig.camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.5, 0.93);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  let q: Quality = quality;

  const setQuality = (next: Quality) => {
    q = next;
    objects.setLampLights(q === 'high');
    daylight.sun.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024);
    daylight.sun.shadow.map?.dispose();
    daylight.sun.shadow.map = null;
    resize();
  };

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, q === 'high' ? MAX_PIXEL_RATIO : 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    // Bloom at reduced resolution keeps phones fast.
    bloom.resolution.set(w / 2, h / 2);
    rig.resize(w, h);
  };
  setQuality(quality);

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
    daylight,
    traffic,
    passersby,
    steam,
    pickObject: (x, y) => {
      ndc.set((x / canvas.clientWidth) * 2 - 1, -(y / canvas.clientHeight) * 2 + 1);
      raycaster.setFromCamera(ndc, rig.camera);
      const hit = raycaster.intersectObject(objects.group, true)[0];
      let o: THREE.Object3D | null = hit?.object ?? null;
      while (o && o.userData.objectId === undefined) o = o.parent;
      return (o?.userData.objectId as number | undefined) ?? 0;
    },
    setQuality,
    resize,
    render: (dt: number) => {
      lot.updateWalls(rig, dt);
      traffic.update(dt);
      passersby.update(dt, performance.now() / 1000);
      // Fog starts behind the restaurant, whatever the zoom: only the far edges fade.
      const fog = scene.fog as THREE.Fog | null;
      if (fog) {
        fog.near = rig.distance + 10;
        fog.far = rig.distance + 55;
      }
      bloom.strength = daylight.bloom;
      objects.updateLamps(daylight.lamps);
      lot.setDaylight(daylight.lamps, daylight.sun.intensity);
      if (q === 'high') composer.render(dt);
      else renderer.render(scene, rig.camera);
    },
  };
}
