import { t } from '../i18n';
import { el } from './dom';

const NS = 'http://www.w3.org/2000/svg';
const W = 320;
const H = 110;
const PAD_L = 38;
const PAD_R = 6;
const PAD_T = 8;
const PAD_B = 18;

export interface Series {
  name: string;
  color: string;
  values: number[];
}

export interface ChartSpec {
  title: string;
  /** One label per column, e.g. "5" (day number). */
  days: number[];
  /** Weekday per column ("Mo" …), shown under short ranges and in the tooltip. */
  weekdays: string[];
  kind: 'bars' | 'stacked' | 'line';
  series: Series[];
  format(v: number): string;
  /** Bars coloured by sign (positive / negative colour), e.g. profit. */
  polarity?: { pos: string; neg: string };
  /** Tooltip label per column (default "Tag 5 · Mo"). */
  tipLabel?: (i: number) => string;
  min?: number;
  max?: number;
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

/** Bar with a rounded end away from the baseline (r = corner radius). */
function barPath(x: number, w: number, base: number, end: number, r: number): string {
  const up = end < base;
  const h = Math.abs(end - base);
  const rr = Math.min(r, w / 2, h);
  if (h < 0.5) return '';
  if (up)
    return `M${x},${base}V${end + rr}Q${x},${end} ${x + rr},${end}H${x + w - rr}Q${x + w},${end} ${x + w},${end + rr}V${base}Z`;
  return `M${x},${base}V${end - rr}Q${x},${end} ${x + rr},${end}H${x + w - rr}Q${x + w},${end} ${x + w},${end - rr}V${base}Z`;
}

/** Small SVG chart over days with tap/hover tooltip. */
export function chart(spec: ChartSpec): HTMLElement {
  const wrap = el('div', 'chart');
  const head = el('div', 'chart-head');
  head.append(el('div', 'chart-title', spec.title));
  if (spec.series.length > 1) {
    const legend = el('div', 'chart-legend');
    for (const s of spec.series) {
      const item = el('span', 'chart-key');
      const sw = el('i', 'chart-swatch');
      sw.style.background = s.color;
      item.append(sw, s.name);
      legend.append(item);
    }
    head.append(legend);
  }
  wrap.append(head);

  const n = spec.days.length;
  const totals = spec.days.map((_, i) =>
    spec.kind === 'stacked' ? spec.series.reduce((s, se) => s + (se.values[i] ?? 0), 0) : 0,
  );
  const all = spec.kind === 'stacked' ? totals : spec.series.flatMap((s) => s.values);
  let lo = Math.min(spec.min ?? Infinity, ...all, spec.kind === 'line' ? Infinity : 0);
  let hi = Math.max(spec.max ?? -Infinity, ...all, spec.kind === 'line' ? -Infinity : 0);
  if (!Number.isFinite(lo)) lo = 0;
  if (!Number.isFinite(hi) || hi === lo) hi = lo + 1;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const y = (v: number) => PAD_T + (1 - (v - lo) / (hi - lo)) * plotH;
  const step = plotW / Math.max(1, n);
  const cx = (i: number) => PAD_L + step * (i + 0.5);

  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', role: 'img', 'aria-label': spec.title });
  // Recessive grid: min, max and zero.
  const ticks = [...new Set([lo, hi, lo < 0 && hi > 0 ? 0 : lo])];
  for (const t of ticks) {
    root.append(svg('line', { x1: PAD_L, x2: W - PAD_R, y1: y(t), y2: y(t), class: t === 0 ? 'chart-zero' : 'chart-grid' }));
    const label = svg('text', { x: PAD_L - 4, y: y(t) + 3, class: 'chart-axis', 'text-anchor': 'end' });
    label.textContent = spec.format(t);
    root.append(label);
  }
  // X labels: every day for short ranges, otherwise every few days.
  const every = n <= 10 ? 1 : n <= 20 ? 3 : 5;
  spec.days.forEach((d, i) => {
    if (i % every !== 0 && i !== n - 1) return;
    const t = svg('text', { x: cx(i), y: H - 5, class: 'chart-axis', 'text-anchor': 'middle' });
    t.textContent = n <= 10 ? (spec.weekdays[i] ?? String(d)) : String(d);
    root.append(t);
  });

  const barW = Math.max(3, Math.min(22, step - 2));
  const base = y(Math.max(lo, Math.min(0, hi)));
  if (spec.kind === 'bars') {
    const s = spec.series[0]!;
    s.values.forEach((v, i) => {
      const color = spec.polarity ? (v >= 0 ? spec.polarity.pos : spec.polarity.neg) : s.color;
      const d = barPath(cx(i) - barW / 2, barW, base, y(v), 4);
      if (d) root.append(svg('path', { d, fill: color }));
    });
  } else if (spec.kind === 'stacked') {
    spec.days.forEach((_, i) => {
      let acc = 0;
      spec.series.forEach((s, k) => {
        const v = s.values[i] ?? 0;
        if (v <= 0) return;
        const top = k === spec.series.length - 1 || spec.series.slice(k + 1).every((o) => (o.values[i] ?? 0) <= 0);
        // 2px surface gap between stacked segments.
        const y0 = y(acc) - (acc > 0 ? 2 : 0);
        const y1 = y(acc + v);
        const d = top
          ? barPath(cx(i) - barW / 2, barW, y0, y1, 4)
          : `M${cx(i) - barW / 2},${y0}V${y1}H${cx(i) + barW / 2}V${y0}Z`;
        if (d && y0 - y1 > 0.5) root.append(svg('path', { d, fill: s.color }));
        acc += v;
      });
    });
  } else {
    for (const s of spec.series) {
      const pts = s.values.map((v, i) => `${cx(i).toFixed(1)},${y(v).toFixed(1)}`);
      root.append(svg('polyline', { points: pts.join(' '), fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      // Marker on the last value only (selective).
      const last = s.values.length - 1;
      if (last >= 0) root.append(svg('circle', { cx: cx(last), cy: y(s.values[last]!), r: 4, fill: s.color, stroke: '#fffaf2', 'stroke-width': 2 }));
    }
  }

  // Hover / tap layer: one column per day, bigger than the mark.
  const cursor = svg('line', { x1: 0, x2: 0, y1: PAD_T, y2: H - PAD_B, class: 'chart-cursor', visibility: 'hidden' });
  root.append(cursor);
  const tip = el('div', 'chart-tip');
  tip.hidden = true;
  const show = (i: number) => {
    cursor.setAttribute('x1', String(cx(i)));
    cursor.setAttribute('x2', String(cx(i)));
    cursor.setAttribute('visibility', 'visible');
    const lines = spec.series.map((s) => `${spec.series.length > 1 ? `${s.name}: ` : ''}${spec.format(s.values[i] ?? 0)}`);
    tip.textContent = `${spec.tipLabel ? spec.tipLabel(i) : t('Tag {n} · {n2}', { n: spec.days[i] ?? '', n2: spec.weekdays[i] ?? '' })}: ${lines.join(' · ')}`;
    tip.hidden = false;
    const f = cx(i) / W;
    tip.style.left = `${f * 100}%`;
    // Keep the bubble inside the card near the edges.
    tip.style.transform = `translate(${f < 0.3 ? -15 : f > 0.7 ? -85 : -50}%, -100%)`;
  };
  const hide = () => {
    cursor.setAttribute('visibility', 'hidden');
    tip.hidden = true;
  };
  spec.days.forEach((_, i) => {
    const hit = svg('rect', { x: PAD_L + step * i, y: 0, width: step, height: H, fill: 'transparent' });
    hit.addEventListener('pointerenter', () => show(i));
    hit.addEventListener('pointerdown', () => show(i));
    root.append(hit);
  });
  root.addEventListener('pointerleave', (e) => {
    if ((e as PointerEvent).pointerType === 'mouse') hide();
  });
  const plot = el('div', 'chart-plot');
  plot.append(root, tip);
  wrap.append(plot);
  return wrap;
}
