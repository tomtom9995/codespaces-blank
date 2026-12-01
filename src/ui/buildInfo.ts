import { formatBuildTime } from './format';

export function mountBuildInfo(root: HTMLElement): void {
  const el = document.createElement('div');
  el.className = 'build-info';
  el.textContent = `${__BUILD_SHA__} · ${formatBuildTime(__BUILD_TIME__)}`;
  root.appendChild(el);
}
