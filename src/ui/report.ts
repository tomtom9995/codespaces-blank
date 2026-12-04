import { locale, t } from '../i18n';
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
const axisMoney = (v: number) => new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', notation: 'compact', maximumFractionDigits: 1 }).format(Math.round(v));

/** "▲ 12 %" chip against the previous day; `lowerIsBetter` flips the colour (lost guests). */
function trendChip(history: readonly DayReport[], m: Metric, lowerIsBetter = false): HTMLElement | null {
  const n = history.length;
  if (n < 2) return null;
  const cur = value(history[n - 1]!, m);
  const prev = value(history[n - 2]!, m);
  const tv = compare(cur, prev);
  const good = tv.dir === 'flat' ? '' : (tv.dir === 'up') !== lowerIsBetter ? 'good' : 'bad';
  const arrow = tv.dir === 'up' ? '▲' : tv.dir === 'down' ? '▼' : '▶';
  const amount = tv.pct !== null && Math.abs(tv.pct) < 10 ? `${Math.round(Math.abs(tv.pct) * 100)} %` : String(Math.round(Math.abs(tv.delta)));
  const chip = el('span', `trend ${good}`, tv.dir === 'flat' ? t('▶ gleich') : `${arrow} ${amount}`);
  chip.title = t('gegenüber gestern');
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
        t('📣 Werbung brachte ca. {guests} Gäste und {revenue} Umsatz{net}.', { guests: Math.round(a.guests), revenue: formatMoney(a.revenue), net: r.marketing > 0 ? t(' – nach Wareneinsatz {net}', { net: net >= 0 ? t('{money} mehr, als sie kostet', { money: formatMoney(net) }) : t('{money} weniger, als sie kostet', { money: formatMoney(-net) }) }) : '' }),
      ),
    );
    if (a.lost >= 1) out.push(el('div', 'report-sub bad', t('  Davon gingen ca. {lost} wieder – die Tische waren voll oder es dauerte zu lange. Mehr Werbung hilft dann nicht.', { lost: Math.round(a.lost) })));
  }
  const p = r.promos;
  if (p && (p.guests >= 0.5 || p.discount > 0)) {
    out.push(
      el(
        'div',
        `report-sub ${p.revenue * margin - p.discount >= 0 ? 'good' : 'bad'}`,
        t('🏷 Aktionen: ca. {guests} Gäste extra, {revenue} Umsatz, Rabatt {discount}.', { guests: Math.round(p.guests), revenue: formatMoney(p.revenue), discount: formatMoney(p.discount) }),
      ),
    );
    if (p.lost >= 1) out.push(el('div', 'report-sub bad', t('  Ca. {lost} Aktionsgäste fanden keinen Platz – zur Stoßzeit verpufft der Rabatt.', { lost: Math.round(p.lost) })));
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
      title: t('Auslastung im Tagesverlauf'),
      days: hours.map((h) => Math.floor(h) % 24),
      weekdays: [],
      kind: 'line',
      series: [
        { name: t('Tische belegt'), color: COLORS.blue, values: pct(tables) },
        { name: t('Personal ausgelastet'), color: COLORS.good, values: pct(staff) },
      ],
      format: (v) => `${Math.round(v)} %`,
      tipLabel: (i) => t('{hours} Uhr', { hours: formatHour(hours[i] ?? 0) }),
      min: 0,
      max: 100,
    }),
  ];
}

export function historyView(all: readonly DayReport[], startWeekday: number, range: number, setRange: (n: number) => void): HTMLElement[] {
  const reports = all.slice(-range);
  if (all.length < 2) return [el('p', 'modal-text', t('Ab dem zweiten Tag siehst du hier Verläufe und Trends.'))];
  const days = reports.map((r) => r.day);
  const weekdays = reports.map((r) => weekdayOf(startWeekday, r.day));
  const ranges = el('div', 'range-chips');
  for (const n of [7, 14, 30]) {
    if (n > 7 && all.length <= n / 2) continue;
    const b = button(`btn small${n === range ? ' active' : ''}`, t('{n} Tage', { n }), () => setRange(n));
    ranges.append(b);
  }
  const notes = el('ul', 'insights');
  for (const line of insights(all, startWeekday, formatSigned, formatMoney)) notes.append(el('li', '', line));
  const avg = average(reports, 'profit', 0, reports.length) ?? 0;
  const table = el('table', 'report-table');
  table.hidden = true;
  const headRow = el('tr');
  for (const h of [t('Tag'), t('Umsatz'), t('Gewinn'), t('Gäste'), t('Verl.'), '★']) headRow.append(el('th', '', h));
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
  const toggle = button('btn small', t('Als Tabelle'), () => {
    table.hidden = !table.hidden;
    toggle.textContent = table.hidden ? t('Als Tabelle') : t('Tabelle ausblenden');
  });
  return [
    ranges,
    notes,
    chart({
      title: t('Gewinn pro Tag · Ø {avg}', { avg: formatSigned(avg) }),
      days,
      weekdays,
      kind: 'bars',
      series: [{ name: t('Gewinn'), color: COLORS.good, values: reports.map((r) => r.profit) }],
      polarity: { pos: COLORS.good, neg: COLORS.bad },
      format: (v) => (v === 0 ? '0' : axisMoney(v)),
    }),
    chart({
      title: t('Umsatz'),
      days,
      weekdays,
      kind: 'line',
      series: [{ name: t('Umsatz'), color: COLORS.blue, values: reports.map((r) => r.revenue) }],
      min: 0,
      format: axisMoney,
    }),
    chart({
      title: t('Gäste'),
      days,
      weekdays,
      kind: 'stacked',
      series: [
        { name: t('Bedient'), color: COLORS.blue, values: reports.map((r) => r.served) },
        { name: t('Verloren'), color: COLORS.coral, values: reports.map((r) => r.lost) },
      ],
      format: (v) => String(Math.round(v)),
    }),
    chart({
      title: t('Bewertung des Tages'),
      days,
      weekdays,
      kind: 'line',
      series: [{ name: t('Sterne'), color: COLORS.gold, values: reports.map((r) => r.dayRating) }],
      min: 0,
      max: 5,
      format: (v) => `${v.toFixed(1)}★`,
    }),
    chart({
      title: t('Kasse'),
      days,
      weekdays,
      kind: 'line',
      series: [{ name: t('Kasse'), color: COLORS.blue, values: reports.map((r) => r.cash) }],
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
    el('div', 'report-sub', t('Gästestimmen: {praise} × Lob · Trinkgeld gesamt {tips}', { praise: r.praise, tips: formatMoney(r.tips) })),
  ];
  if (top.length > 0) {
    out.push(
      el(
        'div',
        'report-sub bad',
        t('Häufigste Beschwerden: {n}', { n: top.map(([k, n]) => `${COMPLAINT_LABELS[k as keyof typeof COMPLAINT_LABELS] ?? k} (${n})`).join(', ') }),
      ),
    );
  }
  return out;
}

/** Team news first: quits are the one thing that must never be missed. */
function teamLines(r: DayReport): HTMLElement[] {
  const tv = r.team;
  if (!tv) return [];
  const out: HTMLElement[] = [];
  for (const q of tv.quit) {
    const b = el('div', 'report-alert');
    b.append(el('div', 'report-alert-title', t('🚪 {name} ({n}) hat gekündigt', { name: q.name, n: ROLE_NAMES[q.role] })), el('div', '', t('Grund: {reason}', { reason: q.reason })));
    out.push(b);
  }
  const news: string[] = [];
  if (tv.warned.length) news.push(tv.warned.length === 1 ? t('⚠ {names} denkt an Kündigung – unter 👥 Personal reden', { names: tv.warned.join(', ') }) : t('⚠ {names} denken an Kündigung – unter 👥 Personal reden', { names: tv.warned.join(', ') }));
  if (tv.hired.length) news.push(t('👋 Neu im Team: {n}', { n: tv.hired.join(', ') }));
  const diff = Math.round((tv.morale - tv.moraleBefore) * 100);
  if (tv.quit.length || news.length || Math.abs(diff) >= 3) {
    out.push(el('div', 'section-title', t('👥 Personal')));
    for (const n of news) out.push(el('div', `report-sub${n.startsWith('⚠') ? ' bad' : ''}`, n));
    out.push(line0(t('Stimmung im Team'), `${Math.round(tv.morale * 100)} % ${diff > 0 ? `▲ +${diff}` : diff < 0 ? `▼ ${diff}` : '•'}`, diff < -2 ? 'bad' : ''));
  }
  return out;
}

/** Branch results of the night and the company's total cash. */
function branchLines(r: DayReport): HTMLElement[] {
  const b = r.branches ?? [];
  if (b.length === 0) return [];
  const out: HTMLElement[] = [el('div', 'section-title', t('🏬 Filialen'))];
  for (const x of b) {
    out.push(el('div', `report-line ${x.profit >= 0 ? '' : 'bad'}`));
    const row = out.at(-1)!;
    row.append(el('span', '', t('{name} ({served} Gäste)', { name: x.name, served: x.served })), el('span', '', formatSigned(x.profit)));
    if (x.cash < 0) out.push(el('div', 'report-sub bad', t('⚠ {name} ist im Minus – Geld überweisen, sonst droht die Schließung.', { name: x.name })));
  }
  const total = r.cash + b.reduce((a, x) => a + x.cash, 0);
  out.push(line0(t('Firmenkasse gesamt'), formatMoney(total), 'total'));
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
      const tv = tabs<'today' | 'history'>(
        [
          ['today', t('Heute')],
          ['history', t('Verlauf & Trends')],
        ],
        (id) => {
          tab = id;
          render();
        },
      );
      const next = button('btn big good wide', t('Nächster Tag ▶'), () => {
        modal.close();
        h.onNextDay();
      });
      const render = () => {
        tv.set(tab);
        const body =
          tab === 'today'
            ? today()
            : historyView(history, startWeekday, range, (n) => {
                range = n;
                render();
              });
        modal.card.replaceChildren(el('div', 'modal-title', t('Tagesbericht – Tag {day}', { day: r.day })), tv.el, ...body, next);
      };
      const today = (): HTMLElement[] => [
        ...teamLines(r),
        line(t('Umsatz'), formatMoney(r.revenue), '', trendChip(history, 'revenue')),
        ...((r.barRevenue ?? 0) > 0 ? [line(t('  davon Bar 🍸'), formatMoney(r.barRevenue), 'sub-line')] : []),
        ...((r.deliveryOrders ?? 0) > 0
          ? [line(t('  davon Lieferdienst 🛵 ({deliveryOrders}×)', { deliveryOrders: r.deliveryOrders }), formatMoney(r.deliveryRevenue), 'sub-line')]
          : []),
        ...(r.tipsHouse > 0 ? [line(t('Trinkgeld (Haus)'), formatSigned(r.tipsHouse))] : []),
        ...(r.annex !== 0 ? [line(t('Ladenlokal nebenan'), formatSigned(r.annex))] : []),
        ...(r.club !== 0 ? [line(t('Keller-Club ({clubGuests} Gäste)', { clubGuests: r.clubGuests }), formatSigned(r.club))] : []),
        line(t('Wareneinsatz'), formatSigned(-r.foodCost)),
        line(t('Löhne'), formatSigned(-r.wages)),
        line(t('Miete'), formatSigned(-r.rent)),
        ...(r.marketing > 0 ? [line(t('Werbung'), formatSigned(-r.marketing))] : []),
        ...marketingLines(r),
        ...(r.cardFees > 0 ? [line(t('Kartenzahlung'), formatSigned(-r.cardFees))] : []),
        ...(r.story !== 0 ? [line(t('Sonstiges (Story, Aktionen)'), formatSigned(r.story))] : []),
        ...((r.dailyBonus ?? 0) > 0 ? [line(t('  davon Tagesaufgaben ✅ ({n}×)', { n: r.dailyDone ?? 0 }), formatSigned(r.dailyBonus ?? 0), 'sub-line good')] : []),
        ...((r.tipJar ?? 0) > 0 ? [line(t('  davon Trinkgeldglas 🫙'), formatSigned(r.tipJar ?? 0), 'sub-line good')] : []),
        ...((r.loanInterest ?? 0) > 0 ? [line(t('Zinsen (Kredit, Dispo)'), formatSigned(-r.loanInterest))] : []),
        ...((r.contracts ?? 0) > 0 ? [line(t('Lieferverträge & Folgen'), formatSigned(-r.contracts))] : []),
        ...((r.deliveryFees ?? 0) > 0 ? [line(t('Liefer-App (Provision, Verpackung)'), formatSigned(-r.deliveryFees))] : []),
        ...((r.training ?? 0) > 0 ? [line(t('Weiterbildung 🎓'), formatSigned(-r.training))] : []),
        ...((r.outdoor ?? 0) > 0 ? [line(t('Draußen (Gebühr, Heizung, Licht)'), formatSigned(-(r.outdoor ?? 0)))] : []),
        line(t('Gewinn'), formatSigned(r.profit), r.profit >= 0 ? 'good total' : 'bad total', trendChip(history, 'profit')),
        line(t('Gäste bedient'), String(r.served), '', trendChip(history, 'served')),
        line(t('Gäste verloren'), String(r.lost), r.lost > 0 ? 'bad' : '', trendChip(history, 'lost', true)),
        line(t('Heute'), `${stars(r.dayRating)} ${ratingText(r.dayRating)}`, '', trendChip(history, 'dayRating')),
        line(t('Bewertung'), `${stars(r.rating)} ${ratingText(r.rating)}`, 'total'),
        ...((r.loanIn ?? 0) > 0 ? [line(t('Geld aufgenommen'), formatSigned(r.loanIn))] : []),
        ...((r.loanRepay ?? 0) > 0 ? [line(t('Tilgung'), formatSigned(-r.loanRepay))] : []),
        line(t('Kasse'), formatMoney(r.cash), r.cash < 0 ? 'bad' : ''),
        ...branchLines(r),
        ...(r.notes ?? []).map((n) => el('div', 'report-sub bad', n)),
        ...complaintLines(r),
        ...loadChart(r),
        ...(r.outlook && r.outlook.length > 0 ? [el('div', 'section-title', t('🔭 Morgen')), ...r.outlook.map((o) => el('div', 'report-sub outlook', o))] : []),
      ];
      tab = 'today';
      render();
      modal.open();
    },
    showGameOver(r: DayReport | undefined, days: number, reason: 'loss' | 'insolvency' | null = 'loss') {
      modal.card.replaceChildren(
        el('div', 'modal-title', t('Pleite! 😵')),
        el(
          'p',
          'modal-text',
          reason === 'insolvency'
            ? t('Das Konto lag zwei Nächte weit über dem Dispo-Limit – die Bank hat gekündigt. Insolvenz.')
            : t('Drei Tage in Folge mit Verlust – das Restaurant muss schließen.'),
        ),
        line(t('Durchgehalten'), t('{days} Tage', { days })),
        ...(r ? [line(t('Letzter Tag'), formatSigned(r.profit), 'bad'), line(t('Kasse'), formatMoney(r.cash))] : []),
        button('btn big good wide', t('Neues Spiel'), () => {
          modal.close();
          h.onNewGame();
        }),
      );
      modal.open();
    },
    close: () => modal.close(),
  };
}
