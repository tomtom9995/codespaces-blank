import { t } from '../i18n';
/**
 * Loading screen. The markup is in index.html (#boot) so it shows before any
 * script has loaded; animations are CSS transforms only, so they keep running
 * on the compositor while the main thread compiles shaders.
 */
const QUIPS = [
  t('Tischdecken werden gebügelt …'),
  t('Der Koch schärft die Messer …'),
  t('Servietten werden gefaltet …'),
  t('Kerzen werden angezündet …'),
  t('Die Kaffeemaschine heizt auf …'),
  t('Gläser werden poliert …'),
];

export interface Loading {
  /** Shows the screen (again) with a title. */
  show(title: string): void;
  /** Progress 0..1 and a step text. */
  step(label: string, progress: number): void;
  /** Fades out. */
  hide(): void;
}

export function loadingScreen(): Loading {
  let root = document.getElementById('boot');
  if (!root) {
    root = document.createElement('div');
    root.id = 'boot';
    root.innerHTML = '<div class="boot-pan"><span>🍳</span></div><div class="boot-title"></div><div class="boot-bar"><i></i></div><div class="boot-step"></div>';
    document.body.append(root);
  }
  const el = root;
  const title = el.querySelector<HTMLElement>('.boot-title');
  const bar = el.querySelector<HTMLElement>('.boot-bar i');
  const stepEl = el.querySelector<HTMLElement>('.boot-step');
  let quip = 0;
  let timer = 0;
  const rotate = () => {
    if (stepEl && el.dataset.quips === '1') stepEl.textContent = QUIPS[quip++ % QUIPS.length] ?? '';
  };
  return {
    show(t) {
      if (title) title.textContent = t;
      if (bar) bar.style.transform = 'scaleX(0.05)';
      el.classList.remove('gone', 'fade');
      el.dataset.quips = '1';
      rotate();
      window.clearInterval(timer);
      timer = window.setInterval(rotate, 1800);
    },
    step(label, progress) {
      if (bar) bar.style.transform = `scaleX(${Math.max(0.05, Math.min(1, progress))})`;
      if (stepEl) stepEl.textContent = label;
      // A real step text stays a moment, then the quips continue.
      el.dataset.quips = '0';
      window.setTimeout(() => (el.dataset.quips = '1'), 2500);
    },
    hide() {
      window.clearInterval(timer);
      if (bar) bar.style.transform = 'scaleX(1)';
      el.classList.add('fade');
      window.setTimeout(() => el.classList.add('gone'), 450);
    },
  };
}
