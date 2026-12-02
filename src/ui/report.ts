import { ROLE_NAMES } from '../sim/staff';
import { COMPLAINT_LABELS } from '../sim/feedback';
import type { DayReport } from '../sim/state';
import { button, el } from './dom';
import { formatMoney, formatSigned } from './format';
import { mountModal } from './sheet';
import { ratingText, stars } from './stars';
import { chart } from './charts';
import { curveHour } from '../sim/heat';
import { formatHour } from '../sim/calendar';
import { tabs } from './tabs';
import { average, compare, insights, value, weekdayOf, type Metric } from './trends';

const COLORS = { good: '#2f8a4c', bad: '#c4473a', blue: '#4a7fb5', coral: '#d0654f', gold: '#c99a2e' };
const compact = new Intl.NumberFormat('de-DE', { notation: 'compact', maximumFractionDigits: 1 });
const axisMoney = (v: number) => `${compact.format(Math.round(v))} €`;

/** "▲ 12 %" chip against the previous day; `lowerIsBetter` flips the colour (lost guests). */
function trendChip(history: readonly DayReport[], m: Metric, lowerIsBetter = false): HTMLElement | null {
  const n = history.length;
  if (n < 2) return null;
  const cur = value(history[n - 1]!, m);
  const prev = value(history[n - 2]!, m);
  const t = compare(cur, prev);
  const good = t.dir === 'flat' ? '' : (t.dir === 'up') !== lowerIsBetter ? 'good' : 'bad';
  const arrow = t.dir === 'up' ? '▲' : t.dir === 'down' ? '▼' : '▶';
  const amount = t.pct !== null && Math.abs(t.pct) < 10 ? `${Math.round(Math.abs(t.pct) * 100)} %` : String(Math.round(Math.abs(t.delta)));
  const chip = el('span', `trend ${good}`, t.dir === 'flat' ? '▶ gleich' : `${arrow} ${amount}`);
  chip.title = 'gegenüber gestern';
  return chip;
}

/** History tab: insights, charts, optional table. */
/** What campaigns and promotions brought (expected values, so "ca."). */
function marketingLines(r: DayReport): HTMLElement[] {
  const out: HTMLElement[] = [];
  const a = r.ads;
  // Margin after ingredients, from today's figures.
  const margin = r.revenue > 0 ? Math.max(0, 1 - r.foodCost / r.revenue) : 0.7;
  if (a && a.guests >= 0.5) {
    const net = a.revenue * margin - r.marketing;
    out.push(
      el(
        'div',
        `report-sub ${net >= 0 ? 'good' : 'bad'}`,
        `📣 Werbung brachte ca. ${Math.round(a.guests)} Gäste und ${formatMoney(a.revenue)} Umsatz${r.marketing > 0 ? ` – nach Wareneinsatz ${net >= 0 ? `${formatMoney(net)} mehr, als sie kostet` : `${formatMoney(-net)} weniger, als sie kostet`}` : ''}.`,
      ),
    );
    if (a.lost >= 1) out.push(el('div', 'report-sub bad', `  Davon gingen ca. ${Math.round(a.lost)} wieder – die Tische waren voll oder es dauerte zu lange. Mehr Werbung hilft dann nicht.`));
  }
  const p = r.promos;
  if (p && (p.guests >= 0.5 || p.discount > 0)) {
    out.push(
      el(
        'div',
        `report-sub ${p.revenue * margin - p.discount >= 0 ? 'good' : 'bad'}`,
        `🏷️ Aktionen: ca. ${Math.round(p.guests)} Gäste extra, ${formatMoney(p.revenue)} Umsatz, Rabatt ${formatMoney(p.discount)}.`,
      ),
    );
    if (p.lost >= 1) out.push(el('div', 'report-sub bad', `  Ca. ${Math.round(p.lost)} Aktionsgäste fanden keinen Platz – zur Stoßzeit verpufft der Rabatt.`));
  }
  return out;
}

/** How full tables and team were over the day (half-hour samples). */
function loadChart(r: DayReport): HTMLElement[] {
  const tables = r.loadCurve ?? [];
  if (tables.length < 3) return [];
  const staff = r.staffCurve ?? [];
  const start = r.curveStart ?? 0;
  const hours = tables.map((_, i) => curveHour(start, i));
  const pct = (v: number[]) => tables.map((_, i) => Math.round((v[i] ?? 0) * 100));
  return [
    chart({
      title: 'Auslastung im Tagesverlauf',
      days: hours.map((h) => Math.floor(h) % 24),
      weekdays: [],
      kind: 'line',
      series: [
        { name: 'Tische belegt', color: COLORS.blue, values: pct(tables) },
        { name: 'Personal ausgelastet', color: COLORS.good, values: pct(staff) },
      ],
      format: (v) => `${Math.round(v)} %`,
      tipLabel: (i) => `${formatHour(hours[i] ?? 0)} Uhr`,
      min: 0,
      max: 100,
    }),
  ];
}

export function historyView(all: readonly DayReport[], startWeekday: number, range: number, setRange: (n: number) => void): HTMLElement[] {
  const reports = all.slice(-range);
  if (all.length < 2) return [el('p', 'modal-text', 'Ab dem zweiten Tag siehst du hier Verläufe und Trends.')];
  const days = reports.map((r) => r.day);
  const weekdays = reports.map((r) => weekdayOf(startWeekday, r.day));
  const ranges = el('div', 'range-chips');
  for (const n of [7, 14, 30]) {
    if (n > 7 && all.length <= n / 2) continue;
    const b = button(`btn small${n === range ? ' active' : ''}`, `${n} Tage`, () => setRange(n));
    ranges.append(b);
  }
  const notes = el('ul', 'insights');
  for (const line of insights(all, startWeekday, formatSigned, formatMoney)) notes.append(el('li', '', line));
  const avg = average(reports, 'profit', 0, reports.length) ?? 0;
  const table = el('table', 'report-table');
  table.hidden = true;
  const headRow = el('tr');
  for (const h of ['Tag', 'Umsatz', 'Gewinn', 'Gäste', 'Verl.', '★']) headRow.append(el('th', '', h));
  table.append(headRow);
  for (const r of [...reports].reverse()) {
    const row = el('tr');
    row.append(
      el('td', '', `${r.day} ${weekdayOf(startWeekday, r.day)}`),
      el('td', '', formatMoney(r.revenue)),
      el('td', r.profit >= 0 ? 'good' : 'bad', formatSigned(r.profit)),
      el('td', '', String(r.served)),
      el('td', '', String(r.lost)),
      el('td', '', r.dayRating.toFixed(1)),
    );
    table.append(row);
  }
  const toggle = button('btn small', 'Als Tabelle', () => {
    table.hidden = !table.hidden;
    toggle.textContent = table.hidden ? 'Als Tabelle' : 'Tabelle ausblenden';
  });
  return [
    ranges,
    notes,
    chart({
      title: `Gewinn pro Tag · Ø ${formatSigned(avg)}`,
      days,
      weekdays,
      kind: 'bars',
      series: [{ name: 'Gewinn', color: COLORS.good, values: reports.map((r) => r.profit) }],
      polarity: { pos: COLORS.good, neg: COLORS.bad },
      format: (v) => (v === 0 ? '0' : axisMoney(v)),
    }),
    chart({
      title: 'Umsatz',
      days,
      weekdays,
      kind: 'line',
      series: [{ name: 'Umsatz', color: COLORS.blue, values: reports.map((r) => r.revenue) }],
      min: 0,
      format: axisMoney,
    }),
    chart({
      title: 'Gäste',
      days,
      weekdays,
      kind: 'stacked',
      series: [
        { name: 'Bedient', color: COLORS.blue, values: reports.map((r) => r.served) },
        { name: 'Verloren', color: COLORS.coral, values: reports.map((r) => r.lost) },
      ],
      format: (v) => String(Math.round(v)),
    }),
    chart({
      title: 'Bewertung des Tages',
      days,
      weekdays,
      kind: 'line',
      series: [{ name: 'Sterne', color: COLORS.gold, values: reports.map((r) => r.dayRating) }],
      min: 0,
      max: 5,
      format: (v) => `${v.toFixed(1)}★`,
    }),
    chart({
      title: 'Kasse',
      days,
      weekdays,
      kind: 'line',
      series: [{ name: 'Kasse', color: COLORS.blue, values: reports.map((r) => r.cash) }],
      format: axisMoney,
    }),
    toggle,
    table,
  ];
}

function complaintLines(r: DayReport): HTMLElement[] {
  const top = Object.entries(r.complaints)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const out: HTMLElement[] = [
    el('div', 'report-sub', `Gästestimmen: ${r.praise} × Lob · Trinkgeld gesamt ${formatMoney(r.tips)}`),
  ];
  if (top.length > 0) {
    out.push(
      el(
        'div',
        'report-sub bad',
        `Häufigste Beschwerden: ${top.map(([k, n]) => `${COMPLAINT_LABELS[k as keyof typeof COMPLAINT_LABELS] ?? k} (${n})`).join(', ')}`,
      ),
    );
  }
  return out;
}

/** Team news first: quits are the one thing that must never be missed. */
function teamLines(r: DayReport): HTMLElement[] {
  const t = r.team;
  if (!t) return [];
  const out: HTMLElement[] = [];
  for (const q of t.quit) {
    const b = el('div', 'report-alert');
    b.append(el('div', 'report-alert-title', `🚪 ${q.name} (${ROLE_NAMES[q.role]}) hat gekündigt`), el('div', '', `Grund: ${q.reason}`));
    out.push(b);
  }
  const news: string[] = [];
  if (t.warned.length) news.push(`⚠️ ${t.warned.join(', ')} ${t.warned.length === 1 ? 'denkt' : 'denken'} an Kündigung – unter 👥 Personal reden`);
  if (t.hired.length) news.push(`👋 Neu im Team: ${t.hired.join(', ')}`);
  const diff = Math.round((t.morale - t.moraleBefore) * 100);
  if (t.quit.length || news.length || Math.abs(diff) >= 3) {
    out.push(el('div', 'section-title', '👥 Personal'));
    for (const n of news) out.push(el('div', `report-sub${n.startsWith('⚠️') ? ' bad' : ''}`, n));
    out.push(line0('Stimmung im Team', `${Math.round(t.morale * 100)} % ${diff > 0 ? `▲ +${diff}` : diff < 0 ? `▼ ${diff}` : '•'}`, diff < -2 ? 'bad' : ''));
  }
  return out;
}

/** Branch results of the night and the company's total cash. */
function branchLines(r: DayReport): HTMLElement[] {
  const b = r.branches ?? [];
  if (b.length === 0) return [];
  const out: HTMLElement[] = [el('div', 'section-title', '🏬 Filialen')];
  for (const x of b) {
    out.push(el('div', `report-line ${x.profit >= 0 ? '' : 'bad'}`));
    const row = out.at(-1)!;
    row.append(el('span', '', `${x.name} (${x.served} Gäste)`), el('span', '', formatSigned(x.profit)));
    if (x.cash < 0) out.push(el('div', 'report-sub bad', `⚠️ ${x.name} ist im Minus – Geld überweisen, sonst droht die Schließung.`));
  }
  const total = r.cash + b.reduce((a, x) => a + x.cash, 0);
  out.push(line0('Firmenkasse gesamt', formatMoney(total), 'total'));
  return out;
}

function line0(label: string, value: string, cls = ''): HTMLElement {
  const r = el('div', `report-line ${cls}`);
  r.append(el('span', '', label), el('span', '', value));
  return r;
}

export function mountReport(root: HTMLElement, h: { onNextDay(): void; onNewGame(): void }) {
  const modal = mountModal(root);
  const line = (label: string, value: string, cls = '', chip: HTMLElement | null = null) => {
    const r = el('div', `report-line ${cls}`);
    const v = el('span', '', value);
    if (chip) v.prepend(chip);
    r.append(el('span', '', label), v);
    return r;
  };
  let tab: 'today' | 'history' = 'today';
  let range = 7;
  return {
    /** `history` = all stored reports (the last one is today's). */
    showDay(r: DayReport, history: readonly DayReport[] = [r], startWeekday = 0) {
      const t = tabs<'today' | 'history'>(
        [
          ['today', 'Heute'],
          ['history', 'Verlauf & Trends'],
        ],
        (id) => {
          tab = id;
          render();
        },
      );
      const next = button('btn big good wide', 'Nächster Tag ▶', () => {
        modal.close();
        h.onNextDay();
      });
      const render = () => {
        t.set(tab);
        const body =
          tab === 'today'
            ? today()
            : historyView(history, startWeekday, range, (n) => {
                range = n;
                render();
              });
        modal.card.replaceChildren(el('div', 'modal-title', `Tagesbericht – Tag ${r.day}`), t.el, ...body, next);
      };
      const today = (): HTMLElement[] => [
        ...teamLines(r),
        line('Umsatz', formatMoney(r.revenue), '', trendChip(history, 'revenue')),
        ...((r.barRevenue ?? 0) > 0 ? [line('  davon Bar 🍸', formatMoney(r.barRevenue), 'sub-line')] : []),
        ...((r.deliveryOrders ?? 0) > 0
          ? [line(`  davon Lieferdienst 🛵 (${r.deliveryOrders}×)`, formatMoney(r.deliveryRevenue), 'sub-line')]
          : []),
        ...(r.tipsHouse > 0 ? [line('Trinkgeld (Haus)', formatSigned(r.tipsHouse))] : []),
        ...(r.annex !== 0 ? [line('Ladenlokal nebenan', formatSigned(r.annex))] : []),
        ...(r.club !== 0 ? [line(`Keller-Club (${r.clubGuests} Gäste)`, formatSigned(r.club))] : []),
        line('Wareneinsatz', formatSigned(-r.foodCost)),
        line('Löhne', formatSigned(-r.wages)),
        line('Miete', formatSigned(-r.rent)),
        ...(r.marketing > 0 ? [line('Werbung', formatSigned(-r.marketing))] : []),
        ...marketingLines(r),
        ...(r.cardFees > 0 ? [line('Kartenzahlung', formatSigned(-r.cardFees))] : []),
        ...(r.story !== 0 ? [line('Sonstiges (Story, Aktionen)', formatSigned(r.story))] : []),
        ...((r.loanInterest ?? 0) > 0 ? [line('Zinsen (Kredit, Dispo)', formatSigned(-r.loanInterest))] : []),
        ...((r.contracts ?? 0) > 0 ? [line('Lieferverträge & Folgen', formatSigned(-r.contracts))] : []),
        ...((r.deliveryFees ?? 0) > 0 ? [line('Liefer-App (Provision, Verpackung)', formatSigned(-r.deliveryFees))] : []),
        ...((r.training ?? 0) > 0 ? [line('Weiterbildung 🎓', formatSigned(-r.training))] : []),
        ...((r.outdoor ?? 0) > 0 ? [line('Draußen (Gebühr, Heizung, Licht)', formatSigned(-(r.outdoor ?? 0)))] : []),
        line('Gewinn', formatSigned(r.profit), r.profit >= 0 ? 'good total' : 'bad total', trendChip(history, 'profit')),
        line('Gäste bedient', String(r.served), '', trendChip(history, 'served')),
        line('Gäste verloren', String(r.lost), r.lost > 0 ? 'bad' : '', trendChip(history, 'lost', true)),
        line('Heute', `${stars(r.dayRating)} ${ratingText(r.dayRating)}`, '', trendChip(history, 'dayRating')),
        line('Bewertung', `${stars(r.rating)} ${ratingText(r.rating)}`, 'total'),
        ...((r.loanIn ?? 0) > 0 ? [line('Geld aufgenommen', formatSigned(r.loanIn))] : []),
        ...((r.loanRepay ?? 0) > 0 ? [line('Tilgung', formatSigned(-r.loanRepay))] : []),
        line('Kasse', formatMoney(r.cash), r.cash < 0 ? 'bad' : ''),
        ...branchLines(r),
        ...(r.notes ?? []).map((n) => el('div', 'report-sub bad', n)),
        ...complaintLines(r),
        ...loadChart(r),
      ];
      tab = 'today';
      render();
      modal.open();
    },
    showGameOver(r: DayReport | undefined, days: number, reason: 'loss' | 'insolvency' | null = 'loss') {
      modal.card.replaceChildren(
        el('div', 'modal-title', 'Pleite! 😵'),
        el(
          'p',
          'modal-text',
          reason === 'insolvency'
            ? 'Das Konto lag zwei Nächte weit über dem Dispo-Limit – die Bank hat gekündigt. Insolvenz.'
            : 'Drei Tage in Folge mit Verlust – das Restaurant muss schließen.',
        ),
        line('Durchgehalten', `${days} Tage`),
        ...(r ? [line('Letzter Tag', formatSigned(r.profit), 'bad'), line('Kasse', formatMoney(r.cash))] : []),
        button('btn big good wide', 'Neues Spiel', () => {
          modal.close();
          h.onNewGame();
        }),
      );
      modal.open();
    },
    close: () => modal.close(),
  };
}
