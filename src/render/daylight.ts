import * as THREE from 'three';

interface Key {
  h: number;
  sky: [number, number];
  sun: number;
  sunI: number;
  hemi: number;
  hemiI: number;
  elev: number;
  bloom: number;
  lamps: number;
}

/** Key frames over the day: dawn, noon, golden hour, dusk, night. */
// Warm sun, cool and weak fill light → clear contrast and readable shadows.
const KEYS: Key[] = [
  { h: 6, sky: [0x8fa7d8, 0xf4c7a8], sun: 0xffc08a, sunI: 1.3, hemi: 0xa9b8e0, hemiI: 0.45, elev: 0.3, bloom: 0.3, lamps: 0.6 },
  { h: 9, sky: [0xa9d2f2, 0xf5ead8], sun: 0xffe6c4, sunI: 2.8, hemi: 0xb8c8ea, hemiI: 0.55, elev: 0.8, bloom: 0.2, lamps: 0.1 },
  { h: 14, sky: [0x9ccdf2, 0xf6ecdc], sun: 0xfff0d8, sunI: 3.1, hemi: 0xbccbea, hemiI: 0.6, elev: 1.05, bloom: 0.15, lamps: 0 },
  { h: 18, sky: [0x9cb8e6, 0xf8d2a6], sun: 0xffbf78, sunI: 2.5, hemi: 0xb0b8e0, hemiI: 0.5, elev: 0.55, bloom: 0.3, lamps: 0.4 },
  { h: 20.5, sky: [0x3c3f78, 0xe39a7a], sun: 0xff9a60, sunI: 1.0, hemi: 0x8a8fc8, hemiI: 0.32, elev: 0.25, bloom: 0.55, lamps: 0.9 },
  { h: 22.5, sky: [0x151a38, 0x3b3466], sun: 0x8aa0ff, sunI: 0.35, hemi: 0x5a6aa8, hemiI: 0.3, elev: 0.4, bloom: 0.75, lamps: 1 },
  { h: 27, sky: [0x0f1330, 0x2a2850], sun: 0x8aa0ff, sunI: 0.3, hemi: 0x4a5a98, hemiI: 0.28, elev: 0.4, bloom: 0.75, lamps: 1 },
];

function lerpKey(h: number): Key {
  if (h <= KEYS[0]!.h) return { ...KEYS[0]!, sky: [...KEYS[0]!.sky] as [number, number] };
  for (let i = 0; i < KEYS.length - 1; i++) {
    const a = KEYS[i]!;
    const b = KEYS[i + 1]!;
    if (h <= b.h) {
      const t = (h - a.h) / (b.h - a.h);
      const ca = new THREE.Color();
      const mix = (x: number, y: number) => ca.set(x).lerp(new THREE.Color(y), t).getHex();
      const n = (x: number, y: number) => x + (y - x) * t;
      return {
        h,
        sky: [mix(a.sky[0], b.sky[0]), mix(a.sky[1], b.sky[1])],
        sun: mix(a.sun, b.sun),
        sunI: n(a.sunI, b.sunI),
        hemi: mix(a.hemi, b.hemi),
        hemiI: n(a.hemiI, b.hemiI),
        elev: n(a.elev, b.elev),
        bloom: n(a.bloom, b.bloom),
        lamps: n(a.lamps, b.lamps),
      };
    }
  }
  const last = KEYS[KEYS.length - 1]!;
  return { ...last, sky: [...last.sky] as [number, number] };
}

/** Sun, sky, ambient light and lamp glow following the in-game hour. */
export class DayLight {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  /** Built-in room lighting (ceiling lights), on in the evening. */
  readonly interior: THREE.PointLight[] = [];
  /** Current in-game hour as last set. */
  hour = 13;
  /** 0..1 – how strongly lamps and windows glow. */
  lamps = 0;
  bloom = 0.2;
  private lastHour = -1;
  private weather: 'sun' | 'clouds' | 'rain' | 'snow' = 'sun';
  private readonly skyCanvas = document.createElement('canvas');
  private readonly skyTex: THREE.CanvasTexture;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly center: THREE.Vector3,
    size: number,
  ) {
    // Cool sky fill, dark warm bounce from the floor.
    this.hemi = new THREE.HemisphereLight(0xbccbea, 0x6e5a4a, 0.6);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.025;
    // Tight frustum around the restaurant (room, terrace, garden) = crisp shadows.
    const r = Math.min(size * 0.6, 12);
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 70 });
    this.sun.target.position.copy(center);
    scene.add(this.hemi, this.sun, this.sun.target);
    // Warm ceiling lights over the main room (12×16): the restaurant is lit at night
    // even without floor lamps.
    for (const [x, z] of [
      [3.5, 4],
      [8.5, 4],
      [3.5, 11.5],
      [8.5, 11.5],
    ] as const) {
      const l = new THREE.PointLight(0xffd6a0, 0, 11, 1.2);
      l.position.set(x, 3.4, z);
      this.interior.push(l);
      scene.add(l);
    }
    this.skyCanvas.width = 4;
    this.skyCanvas.height = 128;
    this.skyTex = new THREE.CanvasTexture(this.skyCanvas);
    this.skyTex.colorSpace = THREE.SRGBColorSpace;
    scene.background = this.skyTex;
    // Fog fades the ground into the sky at the edges.
    scene.fog = new THREE.Fog(0xf6ecdc, 38, 92);
    this.setHour(13);
  }

  /** Overcast/rainy days: weaker sun, greyer sky. */
  setWeather(w: 'sun' | 'clouds' | 'rain' | 'snow'): void {
    if (w === this.weather) return;
    this.weather = w;
    this.lastHour = -1;
  }

  setHour(hour: number): void {
    if (Math.abs(hour - this.lastHour) < 0.1) return;
    this.lastHour = hour;
    this.hour = hour;
    const k = lerpKey(hour);
    const dim = { sun: 1, clouds: 0.62, rain: 0.32, snow: 0.45 }[this.weather];
    const grey = { sun: 0, clouds: 0.35, rain: 0.65, snow: 0.5 }[this.weather];
    const toGrey = (c: number, target: number) => new THREE.Color(c).lerp(new THREE.Color(target), grey).getHex();
    k.sky = [toGrey(k.sky[0], 0x8e98a4), toGrey(k.sky[1], this.weather === 'snow' ? 0xe8ecf0 : 0xb8bec6)];
    k.sunI *= dim;
    k.hemiI *= 1 + grey * 0.6;
    k.hemi = toGrey(k.hemi, 0xc8ccd4);
    // The sun travels from east to west over the day.
    const az = ((hour - 6) / 16) * Math.PI;
    const d = 26;
    this.sun.position.set(
      this.center.x + Math.cos(az) * d * Math.cos(k.elev),
      Math.sin(k.elev) * d + 4,
      this.center.z + Math.sin(az) * d * 0.6 + 6,
    );
    this.sun.color.set(k.sun);
    this.sun.intensity = k.sunI;
    this.hemi.color.set(k.hemi);
    this.hemi.intensity = k.hemiI;
    this.lamps = k.lamps;
    // Room lights: a little on grey days, fully on in the evening.
    const roomLight = Math.min(1, k.lamps + grey * 0.4);
    for (const l of this.interior) l.intensity = roomLight * 7;
    this.bloom = k.bloom;
    const c = this.skyCanvas.getContext('2d');
    if (c) {
      const g = c.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, `#${k.sky[0].toString(16).padStart(6, '0')}`);
      g.addColorStop(1, `#${k.sky[1].toString(16).padStart(6, '0')}`);
      c.fillStyle = g;
      c.fillRect(0, 0, 4, 128);
      this.skyTex.needsUpdate = true;
    }
    (this.scene.fog as THREE.Fog).color.set(k.sky[1]);
  }
}
