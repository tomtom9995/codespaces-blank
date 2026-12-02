import type { PersonView } from './people';
import { PeopleLayer } from './people';
import { GUEST_COLORS } from './palette';

interface Walker {
  id: number;
  x: number;
  z: number;
  dir: 1 | -1;
  speed: number;
  shirt: number;
  /** Seconds before reappearing after "turning into" a guest. */
  hidden: number;
}

const MIN_X = -30;
const MAX_X = 44;

/**
 * Pedestrians strolling along the sidewalk (render only). When guests arrive,
 * the closest pedestrian "turns into" them and reappears later at the edge.
 */
export class Passersby {
  readonly layer = new PeopleLayer();
  private readonly walkers: Walker[] = [];
  private readonly views: PersonView[] = [];

  constructor(laneZ: number) {
    for (let i = 0; i < 9; i++) {
      this.walkers.push({
        id: -1000 - i,
        x: MIN_X + ((i * 29) % (MAX_X - MIN_X)),
        z: laneZ + (i % 2 ? 0.55 : 0),
        dir: i % 2 ? -1 : 1,
        speed: 0.9 + (i % 4) * 0.18,
        shirt: GUEST_COLORS[(i * 3) % GUEST_COLORS.length] ?? 0x8fb8de,
        hidden: 0,
      });
    }
  }

  get group() {
    return this.layer.group;
  }

  /** A group arrived at (x, z): the nearest visible pedestrian leaves the street. */
  turnIntoGuest(x: number): void {
    let best: Walker | null = null;
    for (const w of this.walkers) {
      if (w.hidden > 0) continue;
      if (!best || Math.abs(w.x - x) < Math.abs(best.x - x)) best = w;
    }
    if (best && Math.abs(best.x - x) < 12) {
      best.hidden = 6 + Math.abs(best.id % 5);
      best.x = best.dir > 0 ? MIN_X : MAX_X;
    }
  }

  update(dt: number, time: number): void {
    this.views.length = 0;
    for (const w of this.walkers) {
      if (w.hidden > 0) {
        w.hidden -= dt;
        continue;
      }
      w.x += w.dir * w.speed * dt;
      if (w.x > MAX_X) w.x = MIN_X;
      if (w.x < MIN_X) w.x = MAX_X;
      // px slightly behind x so the layer sees motion (walk cycle + heading).
      this.views.push({
        id: w.id,
        x: w.x - 0.5,
        z: w.z - 0.5,
        px: w.x - 0.5 - w.dir * 0.05,
        pz: w.z - 0.5,
        shirt: w.shirt,
        outfit: 'guest',
        sitting: false,
        faceRot: 0,
        icon: '',
        busy: false,
        urgency: 0,
      });
    }
    this.layer.update(this.views, 1, time);
  }
}
