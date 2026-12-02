export interface DebugInfo {
  fps: number;
  tick: number;
  objects: number;
  guests: number;
  groups: number;
  served: number;
  lost: number;
  zoom: number;
  drawCalls: number;
  triangles: number;
  pixelRatio: number;
  backend: string;
}

/** FPS + sim info overlay, and the eruda console (loaded lazily, debug only). */
export function mountDebug(root: HTMLElement): { update(info: DebugInfo): void } {
  const el = document.createElement('div');
  el.className = 'debug-panel';
  root.appendChild(el);
  void import('eruda').then(({ default: eruda }) => eruda.init());
  return {
    update: (i) => {
      el.textContent =
        `${i.backend}  FPS ${i.fps.toFixed(0)}\n` +
        `Tick ${i.tick}  Obj ${i.objects}\n` +
        `Gäste ${i.guests} (${i.groups} Gr.)\n` +
        `Bedient ${i.served}  Verloren ${i.lost}\n` +
        `Zoom ${i.zoom.toFixed(2)}  DPR ${i.pixelRatio}\n` +
        `Draw ${i.drawCalls}  Tris ${i.triangles}`;
    },
  };
}
