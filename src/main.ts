import './style.css';
import { GameController } from './app/game';
import { parseParams } from './app/params';
import { toPersonViews } from './app/people';
import { bindTouchInput } from './input/touch';
import { createView } from './render/renderer';
import { advanceClock, clockAlpha, createClock } from './sim/clock';
import { cellOf } from './sim/grid';
import { createDemoState } from './sim/scenarios';
import { stepSim } from './sim/sim';
import { createSimState, drainEvents } from './sim/state';
import { mountBuildBar } from './ui/buildBar';
import { mountBuildInfo } from './ui/buildInfo';
import { mountDebug } from './ui/debug';
import { mountHud } from './ui/hud';
import { mountSelectionPanel } from './ui/selectionPanel';
import { mountToast } from './ui/toast';

const params = parseParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const uiRoot = document.querySelector<HTMLElement>('#ui');
if (!canvas || !uiRoot) throw new Error('Missing #scene or #ui');

const sim = params.scenario === 'demo' ? createDemoState(params.seed) : createSimState(params.seed);
const clock = createClock(1);
const view = createView(canvas, sim.grid.width, sim.grid.depth, cellOf(sim.grid, sim.entrance));
view.objects.sync(sim.objects);

const toast = mountToast(uiRoot);
let game: GameController;
const hud = mountHud(uiRoot, { onBuild: () => game.setMode(game.mode === 'build' ? 'play' : 'build') });
const buildBar = mountBuildBar(uiRoot, {
  onSelect: (t) => game.selectBuildType(t),
  onRotate: () => game.rotate(),
  onConfirm: () => game.confirmPlace(),
  onCancel: () => game.cancelPreview(),
  onClose: () => game.setMode('play'),
});
const selection = mountSelectionPanel(
  uiRoot,
  () => game.sellSelected(),
  () => game.deselect(),
);
game = new GameController(sim, view, { buildBar, selection, toast, setMode: (m) => hud.setMode(m) });
mountBuildInfo(uiRoot);
const debug = params.debug ? mountDebug(uiRoot) : null;

bindTouchInput(canvas, {
  onPan: (a, b) => view.rig.pan(a.x, a.y, b.x, b.y),
  onPinch: (c, f) => view.rig.zoomAt(c.x, c.y, f),
  onWheelZoom: (x, y, f) => view.rig.zoomAt(x, y, f),
  onTap: (p) => game.tap(p.x, p.y),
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
let lastCash = -1;

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.25);
  last = now;
  if (paused) return;

  const ticks = advanceClock(clock, dt);
  for (let i = 0; i < ticks; i++) stepSim(sim);
  if (ticks > 0) {
    drainEvents(sim);
    view.objects.sync(sim.objects);
  }
  if (sim.cash !== lastCash) {
    lastCash = sim.cash;
    hud.setCash(sim.cash);
    if (game.mode === 'build') buildBar.setAffordable(sim.cash);
  }

  view.people.update(toPersonViews(sim), clockAlpha(clock), now / 1000);
  view.floating.update(dt);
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
(window as unknown as { __game: unknown }).__game = { sim, params, game };
