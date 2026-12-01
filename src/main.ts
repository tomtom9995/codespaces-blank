import './style.css';
import { parseParams } from './app/params';
import { bindTouchInput } from './input/touch';
import { createView } from './render/renderer';
import { advanceClock, createClock } from './sim/clock';
import { CATALOG } from './sim/catalog';
import { createDemoState } from './sim/scenarios';
import { stepSim } from './sim/sim';
import { createSimState, drainEvents } from './sim/state';
import { objectAt } from './sim/world';
import { mountBuildInfo } from './ui/buildInfo';
import { mountDebug } from './ui/debug';
import { mountHud } from './ui/hud';

const params = parseParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const uiRoot = document.querySelector<HTMLElement>('#ui');
if (!canvas || !uiRoot) throw new Error('Missing #scene or #ui');

const sim = params.scenario === 'demo' ? createDemoState(params.seed) : createSimState(params.seed);
const clock = createClock(1);
const view = createView(canvas, sim.grid.width, sim.grid.depth);

const hud = mountHud(uiRoot);
mountBuildInfo(uiRoot);
const debug = params.debug ? mountDebug(uiRoot) : null;

bindTouchInput(canvas, {
  onPan: (a, b) => view.rig.pan(a.x, a.y, b.x, b.y),
  onPinch: (c, f) => view.rig.zoomAt(c.x, c.y, f),
  onWheelZoom: (x, y, f) => view.rig.zoomAt(x, y, f),
  onTap: (p) => {
    const hit = view.rig.pickGround(p.x, p.y);
    const cx = hit ? Math.floor(hit.x) : -1;
    const cz = hit ? Math.floor(hit.z) : -1;
    const inside = cx >= 0 && cz >= 0 && cx < sim.grid.width && cz < sim.grid.depth;
    view.marker.visible = inside;
    if (inside) {
      view.marker.position.set(cx + 0.5, 0.01, cz + 0.5);
      const obj = objectAt(sim, cx, cz);
      hud.setCell(`Feld ${cx + 1} / ${cz + 1}${obj ? ` · ${CATALOG[obj.type].name}` : ''}`);
    } else {
      hud.setCell('Tippe auf eine Fliese');
    }
  },
});

new ResizeObserver(() => view.resize()).observe(canvas);

// Pause when the tab is hidden; resume without a giant delta.
let paused = document.hidden;
let last = performance.now();
document.addEventListener('visibilitychange', () => {
  paused = document.hidden;
  last = performance.now();
});

let fpsFrames = 0;
let fpsTime = 0;
let fps = 0;

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = (now - last) / 1000;
  last = now;
  if (paused) return;

  const ticks = advanceClock(clock, dt);
  for (let i = 0; i < ticks; i++) stepSim(sim);
  // Rendering/UI of sim events arrives in M2/M3; drop them for now.
  drainEvents(sim);
  hud.setCash(sim.cash);

  view.render();

  if (debug) {
    fpsFrames++;
    fpsTime += dt;
    if (fpsTime >= 0.5) {
      fps = fpsFrames / fpsTime;
      fpsFrames = 0;
      fpsTime = 0;
    }
    const info = view.renderer.info.render;
    debug.update({
      fps,
      tick: sim.tick,
      objects: sim.objects.length,
      guests: sim.guests.length,
      groups: sim.groups.length,
      served: sim.stats.guestsServed,
      lost: sim.stats.guestsLost,
      zoom: view.rig.zoom,
      drawCalls: info.calls,
      triangles: info.triangles,
      pixelRatio: view.renderer.getPixelRatio(),
    });
  }
}
requestAnimationFrame(frame);

// Expose a read-only handle for screenshots / debugging.
(window as unknown as { __game: unknown }).__game = { sim, params };
