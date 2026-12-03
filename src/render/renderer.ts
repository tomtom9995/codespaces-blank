import { HeatmapLayer } from './heatmap';
import * as THREE from 'three';
import { PMREMGenerator, WebGPURenderer } from 'three/webgpu';
import { POST_ALL, PostPipeline, type PostFlags } from './post';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EnvironmentLight } from './environment';
import { CameraRig } from './cameraRig';
import { DayLight } from './daylight';
import { createCellMarker } from './floor';
import { FloatingTexts } from './floating';
import { LotLayer } from './lot';
import { Ghost, ObjectLayer, PICK_LAYER, SelectionOutline } from './objects';
import { PeopleLayer } from './people';
import { PlatesLayer } from './plates';
import { QueueLayer } from './queue';
import { ReservationSigns } from './signs';

export const MAX_PIXEL_RATIO = 2;
import { Traffic } from './traffic';
import { Passersby } from './passersby';
import { SteamLayer } from './steam';
import { CoinBursts } from './coins';
import { BlockedMarkers } from './blocked';
import { t } from '../i18n';

export type Quality = 'low' | 'medium' | 'high';

/** What each quality level turns on. */
export const QUALITY_SETTINGS: Record<
  Quality,
  {
    dpr: number;
    shadows: boolean;
    shadowSize: number;
    softShadows: boolean;
    /** Post effects; null = render directly (no post pass at all). */
    post: PostFlags | null;
    lampLights: boolean;
  }
> = {
  low: { dpr: 1, shadows: false, shadowSize: 512, softShadows: false, post: null, lampLights: false },
  medium: {
    dpr: 1.5,
    shadows: true,
    shadowSize: 1024,
    softShadows: false,
    post: { ao: false, bloom: false, tiltShift: false, grade: true, vignette: true, aa: true },
    lampLights: false,
  },
  high: { dpr: MAX_PIXEL_RATIO, shadows: true, shadowSize: 2048, softShadows: true, post: { ...POST_ALL }, lampLights: true },
};

export interface View {
  renderer: WebGPURenderer;
  /** 'WebGPU' or 'WebGL2' (fallback when the browser has no WebGPU). */
  backend: 'WebGPU' | 'WebGL2';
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
  coins: CoinBursts;
  blocked: BlockedMarkers;
  heatmap: HeatmapLayer;
  /** Id of the object under a screen point (raycast on meshes), or 0. */
  pickObject(x: number, y: number): number;
  /** Id of the person (guest/staff) under a screen point, or 0. */
  pickPerson(x: number, y: number): number;
  setQuality(q: Quality): void;
  /** Debug: switch single post effects on/off. */
  setPost(flags: Partial<PostFlags>): void;
  readonly postFlags: PostFlags;
  readonly quality: Quality;
  resize(): void;
  render(dt: number): void;
  /**
   * Loads lighting and characters and compiles the shaders before the first
   * frame (loading screen). `onStep` reports progress 0..1. Never rejects.
   */
  prepare(hour: number, onStep: (label: string, progress: number) => void): Promise<void>;
}

/** Resolves after `ms` at the latest, whatever `p` does. */
function capped(p: Promise<unknown>, ms: number): Promise<void> {
  return Promise.race([p.then(() => undefined, () => undefined), new Promise<void>((r) => setTimeout(r, ms))]);
}

export async function createView(
  canvas: HTMLCanvasElement,
  gridWidth: number,
  gridDepth: number,
  entrance: { x: number; z: number },
  quality: Quality = 'high',
  forceWebGL = false,
): Promise<View> {
  // WebGPU where available, otherwise the renderer falls back to WebGL2 by itself.
  const renderer = new WebGPURenderer({ canvas, antialias: true, powerPreference: 'high-performance', forceWebGL });
  await renderer.init();
  const backend: View['backend'] = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2';
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Neutral tone mapping keeps the pastel colours (ACES washes them out).
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  // Count draw calls over the whole frame (shadow + post passes), reset in render().
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  // Soft image-based lighting for nicer shading of every material.
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  // Little ambient IBL: shading comes mostly from the sun → more contrast.
  scene.environmentIntensity = 0.12;

  // Frame the main room (12×16); the lot around it is reachable by panning.
  const center = new THREE.Vector3(6, 0, 9);
  // HDRI image-based light (day/sunset); the room environment above is the fallback.
  const envLight = new EnvironmentLight(scene);
  // Shadows centre on the room plus terrace/garden.
  const daylight = new DayLight(scene, new THREE.Vector3(9, 0, 9.5), Math.max(gridWidth, gridDepth));

  const lot = new LotLayer();
  const signs = new ReservationSigns();
  const marker = createCellMarker();
  const objects = new ObjectLayer();
  objects.models.enableKtx2(renderer);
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
  const coins = new CoinBursts();
  const blocked = new BlockedMarkers();
  const heatmap = new HeatmapLayer(gridWidth, gridDepth);
  scene.add(traffic.group, passersby.group, steam.group, coins.group, blocked.group, heatmap.group);
  const raycaster = new THREE.Raycaster();
  raycaster.layers.enable(PICK_LAYER);
  const ndc = new THREE.Vector2();

  // Animated GLB characters (if available); procedural people until then.
  const characterReady = objects.models.getCharacter().then((c) => {
    if (!c) return;
    people.setCharacter(c);
    passersby.layer.setCharacter(c);
  });

  // Allow panning a bit past the front edge to see the queue on the sidewalk.
  const bounds = new THREE.Box2(new THREE.Vector2(-2, -2), new THREE.Vector2(gridWidth + 1, gridDepth + 4));
  const rig = new CameraRig(center, bounds);
  people.setCamera(rig.camera);
  passersby.layer.setCamera(rig.camera);
  // Passers-by step around guests waiting on the sidewalk.
  passersby.layer.setObstacles(() => people.positions());

  // Post-processing (TSL, WebGPU and WebGL2): GTAO, bloom, FXAA – switchable in ?debug=1.
  const post = new PostPipeline(renderer, scene, rig.camera);
  let q: Quality = quality;

  const setQuality = (next: Quality) => {
    q = next;
    const cfg = QUALITY_SETTINGS[q];
    objects.setLampLights(cfg.lampLights);
    renderer.shadowMap.enabled = cfg.shadows;
    // High: variance shadow maps with a wide blur = soft, miniature-like shadows.
    renderer.shadowMap.type = cfg.softShadows ? THREE.VSMShadowMap : THREE.PCFSoftShadowMap;
    daylight.sun.shadow.radius = cfg.softShadows ? 10 : 1;
    daylight.sun.shadow.blurSamples = cfg.softShadows ? 16 : 8;
    daylight.sun.castShadow = cfg.shadows;
    daylight.sun.shadow.mapSize.set(cfg.shadowSize, cfg.shadowSize);
    daylight.sun.shadow.map?.dispose();
    daylight.sun.shadow.map = null;
    envLight.setEnabled(q !== 'low');
    if (cfg.post) post.set(cfg.post);
    resize();
  };

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, QUALITY_SETTINGS[q].dpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    rig.resize(w, h);
  };
  setQuality(quality);

  return {
    renderer,
    backend,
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
    coins,
    blocked,
    heatmap,
    pickObject: (x, y) => {
      ndc.set((x / canvas.clientWidth) * 2 - 1, -(y / canvas.clientHeight) * 2 + 1);
      raycaster.setFromCamera(ndc, rig.camera);
      const hit = raycaster.intersectObject(objects.pickRoot, true)[0];
      let o: THREE.Object3D | null = hit?.object ?? null;
      while (o && o.userData.objectId === undefined) o = o.parent;
      return (o?.userData.objectId as number | undefined) ?? 0;
    },
    pickPerson: (x, y) => {
      ndc.set((x / canvas.clientWidth) * 2 - 1, -(y / canvas.clientHeight) * 2 + 1);
      raycaster.setFromCamera(ndc, rig.camera);
      return people.pick(raycaster);
    },
    setQuality,
    setPost: (f) => post.set(f),
    get postFlags() {
      return post.flags;
    },
    get quality() {
      return q;
    },
    resize,
    prepare: async (hour, onStep) => {
      onStep(t('Licht und Figuren werden geladen …'), 0.55);
      await capped(Promise.all([envLight.preload(hour), characterReady]), 8000);
      onStep(t('Shader werden vorbereitet …'), 0.8);
      envLight.update(hour, daylight.sun.intensity);
      await capped(renderer.compileAsync(scene, rig.camera), 8000);
      onStep(t('Gleich geht’s los …'), 0.95);
    },
    render: (dt: number) => {
      renderer.info.reset();
      rig.tick(dt);
      lot.updateWalls(rig, dt);
      traffic.update(dt);
      passersby.update(dt, performance.now() / 1000);
      coins.update(dt);
      blocked.update(performance.now() / 1000);
      // Fog starts behind the restaurant, whatever the zoom: only the far edges fade.
      const fog = scene.fog as THREE.Fog | null;
      if (fog) {
        fog.near = rig.distance + 10;
        fog.far = rig.distance + 55;
      }
      // TSL bloom is a bit softer than the old UnrealBloomPass: scale up to match.
      post.setBloomStrength(daylight.bloom * 1.5);
      objects.flush();
      objects.updateLamps(daylight.lamps);
      envLight.update(daylight.hour, daylight.sun.intensity);
      lot.setDaylight(daylight.lamps, daylight.sun.intensity);
      // Tilt-shift: strong in the overview, fading out when zooming in.
      post.setTiltShift(Math.min(0.55, (rig.distance - 18) / 30));
      if (QUALITY_SETTINGS[q].post) post.render();
      else renderer.render(scene, rig.camera);
    },
  };
}
