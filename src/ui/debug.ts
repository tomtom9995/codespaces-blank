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
export interface DebugToggle {
  label: string;
  get(): boolean;
  set(on: boolean): void;
}

export function mountDebug(root: HTMLElement): {
  update(info: DebugInfo): void;
  /** Checkboxes for render effects (post-processing etc.). */
  addToggles(items: DebugToggle[]): void;
} {
  const el = document.createElement('div');
  el.className = 'debug-panel';
  root.appendChild(el);
  const toggles = document.createElement('div');
  toggles.className = 'debug-toggles';
  root.appendChild(toggles);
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
    addToggles(items) {
      for (const t of items) {
        const label = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = t.get();
        box.addEventListener('change', () => t.set(box.checked));
        label.append(box, ` ${t.label}`);
        toggles.append(label);
      }
    },
  };
}
