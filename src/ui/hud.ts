import { t } from '../i18n';
import { panelKey, type Panel } from '../input/keys';
import type { Mode } from '../app/game';
import type { Speed } from '../sim/clock';
import { button, el } from './dom';
import { formatMoney, formatSigned } from './format';
import { ratingText } from './stars';

export interface HudHandlers {
  onBuild(): void;
  onStaff(): void;
  onMenu(): void;
  onOptions(): void;
  onOperations(): void;
  onClock(): void;
  /** Tap on the cash chip: finances, bank and statistics. */
  onCash(): void;
  /** Tap on the rating chip: career level and goals. */
  onCareer(): void;
  onCheck(): void;
  onMarketing(): void;
  onQueue(): void;
  onSpeed(speed: Speed): void;
  /** Heatmap overlay on/off; returns whether it is on now. */
  onHeatmap(): boolean;
}

/** Top bar (cash, day/clock, rating, speed) and bottom action bar. */
export function mountHud(root: HTMLElement, h: HudHandlers) {
  const top = el('div', 'top-bar');
  const cash = button('chip cash', '', h.onCash);
  cash.setAttribute('aria-label', t('Finanzen und Statistik'));
  const clock = button('chip clock', '', h.onClock);
  const rating = button('chip rating', '', h.onCareer);
  rating.setAttribute('aria-label', t('Stufe und Ziele'));
  const queue = button('chip queue hidden', '', h.onQueue);
  queue.setAttribute('aria-label', t('Warteschlange anzeigen'));
  top.append(cash, clock, rating, queue);
  root.appendChild(top);

  const speedBar = el('div', 'speed-bar');
  const speeds: [Speed, string, string][] = [
    [0, '❚❚', t('Pause')],
    [1, '1×', t('Normal')],
    [2, '2×', t('Schnell')],
    [4, '4×', t('Sehr schnell')],
  ];
  const speedButtons = new Map<Speed, HTMLButtonElement>();
  for (const [s, label, aria] of speeds) {
    const b = button('seg', label, () => h.onSpeed(s));
    b.setAttribute('aria-label', aria);
    speedButtons.set(s, b);
    speedBar.append(b);
  }
  const gear = button('seg', '⚙︎', h.onOptions);
  gear.setAttribute('aria-label', t('Menü'));
  speedBar.append(gear);
  root.appendChild(speedBar);

  // "What's missing?" hint, like a need alert in a life sim.
  const need = button('need-chip hidden', '', h.onCheck);
  root.appendChild(need);

  // Live load: tables in use and open orders; tap for details and the bottleneck.
  const load = button('load-chip hidden', '', () => pop.classList.toggle('hidden'));
  load.setAttribute('aria-label', t('Auslastung'));
  const pop = el('div', 'load-pop hidden');
  pop.addEventListener('click', () => pop.classList.add('hidden'));
  const popBody = el('div', '');
  const heatBtn = button('btn small heat-btn', t('🗺 Heatmap zeigen'), () => setHeat(h.onHeatmap()));
  pop.append(popBody, heatBtn);
  // Legend while the heatmap is shown (tap to hide it).
  const legend = button('heat-legend hidden', t('🟥 Wege 🟩 beliebt 🟦 leer ✕'), () => setHeat(h.onHeatmap()));
  legend.setAttribute('aria-label', t('Heatmap ausblenden'));
  const setHeat = (on: boolean) => {
    legend.classList.toggle('hidden', !on);
    heatBtn.textContent = on ? t('🗺 Heatmap ausblenden') : t('🗺 Heatmap zeigen');
  };
  root.append(load, pop, legend);

  const bottom = el('div', 'bottom-bar');
  bottom.append(
    button('btn big', '🔨', h.onBuild),
    button('btn big', '👥', h.onStaff),
    button('btn big', '📋', h.onMenu),
    button('btn big', '📣', h.onMarketing),
    button('btn big', '🏢', h.onOperations),
    button('btn big', '📊', h.onCheck),
  );
  const [buildBtn, staffBtn, menuBtn, mkBtn, opBtn, checkBtn] = [...bottom.children] as HTMLButtonElement[];
  opBtn?.setAttribute('aria-label', t('Betrieb'));
  mkBtn?.setAttribute('aria-label', t('Marketing'));
  buildBtn?.setAttribute('aria-label', t('Bauen'));
  staffBtn?.setAttribute('aria-label', t('Personal'));
  menuBtn?.setAttribute('aria-label', t('Speisekarte'));
  checkBtn?.setAttribute('aria-label', t('Restaurant-Check'));
  // Mouse users see the keyboard shortcut when hovering (P2e).
  const hints: [HTMLButtonElement | undefined, Panel][] = [
    [buildBtn, 'build'],
    [staffBtn, 'staff'],
    [menuBtn, 'menu'],
    [mkBtn, 'marketing'],
    [opBtn, 'operations'],
    [checkBtn, 'check'],
  ];
  for (const [b, panel] of hints) b?.setAttribute('title', t('{label} (Taste {key})', { label: b.getAttribute('aria-label') ?? '', key: panelKey(panel) ?? '' }));
  root.appendChild(bottom);
  // Guided start (P6c): systems appear one by one; a new one pulses until it is opened.
  const seen = new Set<string>();
  const gated: [string, HTMLButtonElement | undefined][] = [
    ['marketing', mkBtn],
    ['operations', opBtn],
  ];
  for (const [id, b] of gated) b?.addEventListener('click', () => seen.add(id));

  return {
    /** A money change you caused (purchase, sale, reward) floats off the cash chip (P6d). */
    flashCash(delta: number) {
      if (Math.abs(delta) < 1) return;
      const r = cash.getBoundingClientRect();
      if (r.width === 0) return;
      const f = el('div', `cash-float ${delta < 0 ? 'minus' : 'plus'}`, formatSigned(delta));
      f.style.left = `${Math.round(r.left + r.width / 2)}px`;
      f.style.top = `${Math.round(r.bottom + 4)}px`;
      f.addEventListener('animationend', () => f.remove());
      root.appendChild(f);
      cash.classList.remove('bump');
      void cash.offsetWidth; // restart the animation
      cash.classList.add('bump');
    },
    setSystems(open: Record<string, boolean>, fresh: readonly string[]) {
      for (const [id, b] of gated) {
        if (!b) continue;
        b.classList.toggle('hidden', !open[id]);
        b.classList.toggle('fresh', fresh.includes(id) && !seen.has(id));
      }
    },
    setCash(value: number) {
      const text = `💰 ${formatMoney(value)}`;
      if (cash.textContent !== text) cash.textContent = text;
      cash.classList.toggle('negative', value < 0);
    },
    setClock(weekday: string, time: string, weather: string, closing: boolean) {
      const text = `${weather} ${weekday} ${time}${closing ? ' 🔒' : ''}`;
      if (clock.textContent !== text) clock.textContent = text;
    },
    setRating(value: number, levelIcon = '') {
      const text = (levelIcon ? levelIcon + ' ' : '') + `★ ${ratingText(value)}`;
      if (rating.textContent !== text) rating.textContent = text;
    },
    setSpeed(speed: Speed) {
      for (const [s, b] of speedButtons) b.classList.toggle('active', s === speed);
    },
    /** Waiting line in front of the door; `urgency` 0..1 colours the chip. */
    setQueue(groups: number, urgency: number) {
      queue.classList.toggle('hidden', groups === 0);
      queue.dataset.level = urgency > 0.7 ? 'bad' : urgency > 0.4 ? 'warn' : 'ok';
      const text = `🚶 ${groups}`;
      if (queue.textContent !== text) queue.textContent = text;
    },
    /** Shows the most urgent need (or hides the chip). */
    setNeed(text: string | null, severe: boolean) {
      need.classList.toggle('hidden', !text);
      need.classList.toggle('severe', severe);
      if (text && need.textContent !== text) need.textContent = text;
    },
    /** Live load chip; `lines` fill the details shown on tap. */
    setLoad(view: { text: string; level: 'ok' | 'warn' | 'bad'; title: string; lines: string[] } | null) {
      load.classList.toggle('hidden', !view);
      if (!view) {
        pop.classList.add('hidden');
        return;
      }
      load.dataset.level = view.level;
      if (load.textContent !== view.text) load.textContent = view.text;
      const key = [view.title, ...view.lines].join('|');
      if (pop.dataset.key !== key) {
        pop.dataset.key = key;
        popBody.replaceChildren(el('div', 'load-pop-title', view.title), ...view.lines.map((l) => el('div', 'load-pop-line', l)));
      }
    },
    setMode(mode: Mode) {
      bottom.classList.toggle('hidden', mode === 'build');
      load.classList.toggle('in-build', mode === 'build');
    },
  };
}
