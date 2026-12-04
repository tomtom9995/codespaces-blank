import { euro, num, t } from '../i18n';
import { LOAN_PRODUCTS, creditLimit, loanOffers, outstanding, payoffAmount } from '../sim/bank';
import { DEALS, OVERDRAFT_RATE, drinksToday, exitCost, overdraftLimit } from '../sim/deals';
import { COMPLAINT_LABELS } from '../sim/feedback';
import { recipeOf } from '../sim/menu';
import type { DayReport, LoanProductId, SimState } from '../sim/state';
import { chart } from './charts';
import { button, el } from './dom';
import { formatMoney, formatSigned } from './format';
import { historyView } from './report';
import { mountSheet } from './sheet';
import { meter, tabs } from './tabs';
import { average, compare, weekdayOf } from './trends';

type Tab = 'overview' | 'history' | 'bank' | 'deals';

export interface FinanceHandlers {
  onTakeLoan(product: LoanProductId): void;
  onRepayLoan(id: number): void;
  onAcceptDeal(id: number): void;
  onCancelDeal(id: number): void;
}

/** Cost structure colours (validated order: profit, food, wages, rent, marketing, interest). */
const SPLIT = [
  { key: 'profit', label: t('Gewinn'), color: '#2f8a4c' },
  { key: 'food', label: t('Wareneinsatz'), color: '#8a6bb8' },
  { key: 'wages', label: t('Löhne'), color: '#d0654f' },
  { key: 'rent', label: t('Miete'), color: '#4a7fb5' },
  { key: 'marketing', label: t('Werbung'), color: '#b8861f' },
  { key: 'other', label: t('Zinsen, Verträge, Gebühren'), color: '#109c9e' },
] as const;

const pct = (v: number) => `${Math.round(v * 100)} %`;

/** Small stat tile with an optional trend against the week before. */
function tile(label: string, value: string, trend: { now: number; before: number | null; lowerIsBetter?: boolean } | null = null): HTMLElement {
  const tv = el('div', 'stat-tile');
  tv.append(el('div', 'stat-label', label), el('div', 'stat-value', value));
  if (trend && trend.before !== null) {
    const c = compare(trend.now, trend.before);
    const good = c.dir === 'flat' ? '' : (c.dir === 'up') !== !!trend.lowerIsBetter ? 'good' : 'bad';
    const arrow = c.dir === 'up' ? '▲' : c.dir === 'down' ? '▼' : '▶';
    const amount = c.pct !== null && Math.abs(c.pct) < 10 ? pct(Math.abs(c.pct)) : '';
    tv.append(el('span', `trend ${good}`, c.dir === 'flat' ? t('▶ gleich') : t('{arrow} {amount} zur Vorwoche', { arrow, amount })));
  }
  return tv;
}

function section(title: string, ...children: HTMLElement[]): HTMLElement {
  const s = el('div', 'panel-section');
  s.append(el('div', 'section-title', title), ...children);
  return s;
}

function sumOf(rs: readonly DayReport[], f: (r: DayReport) => number): number {
  return rs.reduce((a, r) => a + f(r), 0);
}

function overview(s: SimState): HTMLElement[] {
  const all = s.reports;
  const n = all.length;
  const week = all.slice(-7);
  const prev = n >= 8 ? all.slice(-14, -7) : [];
  const avgPrev = (f: (r: DayReport) => number) => (prev.length ? sumOf(prev, f) / prev.length : null);
  const perGuest = (rs: readonly DayReport[]) => {
    const g = sumOf(rs, (r) => r.served);
    return g ? sumOf(rs, (r) => r.revenue) / g : 0;
  };
  const served = (rs: readonly DayReport[]) => {
    const tv = sumOf(rs, (r) => r.served + r.lost);
    return tv ? sumOf(rs, (r) => r.served) / tv : 0;
  };
  const debt = outstanding(s) + s.finance.contracts.reduce((a, c) => a + c.owed, 0);
  const out: HTMLElement[] = [];

  const tiles = el('div', 'stat-grid');
  tiles.append(
    tile(t('Kasse'), formatMoney(s.cash)),
    tile(t('Schulden'), formatMoney(debt)),
    tile(t('Ø Gewinn / Tag'), n ? formatSigned(average(all, 'profit', n - 7, n) ?? 0) : '–', {
      now: average(all, 'profit', n - 7, n) ?? 0,
      before: avgPrev((r) => r.profit),
    }),
    tile(t('Ø Umsatz pro Gast'), n ? formatMoney(perGuest(week)) : '–', { now: perGuest(week), before: prev.length ? perGuest(prev) : null }),
    tile(t('Bedienquote'), n ? pct(served(week)) : '–', { now: served(week), before: prev.length ? served(prev) : null }),
    tile(t('Ø Tagesbewertung'), n ? `${(average(all, 'dayRating', n - 7, n) ?? 0).toFixed(1)} ★` : '–', {
      now: average(all, 'dayRating', n - 7, n) ?? 0,
      before: avgPrev((r) => r.dayRating),
    }),
  );
  out.push(tiles);
  if (n === 0) {
    out.push(el('p', 'modal-text', t('Nach dem ersten Tag erscheinen hier Kennzahlen, Bestseller und Kosten.')));
    return out;
  }

  // Where the money goes (last 7 days), as a 100 % bar plus a legend with amounts.
  const rev = sumOf(week, (r) => r.revenue + r.tipsHouse + r.annex + r.club) || 1;
  const parts: Record<(typeof SPLIT)[number]['key'], number> = {
    profit: Math.max(0, sumOf(week, (r) => r.profit)),
    food: sumOf(week, (r) => r.foodCost),
    wages: sumOf(week, (r) => r.wages),
    rent: sumOf(week, (r) => r.rent),
    marketing: sumOf(week, (r) => r.marketing),
    other: sumOf(week, (r) => r.loanInterest + r.contracts + r.cardFees - Math.min(0, r.story)),
  };
  const total = Object.values(parts).reduce((a, b) => a + b, 0) || 1;
  const bar = el('div', 'split-bar');
  const legend = el('div', 'split-legend');
  for (const p of SPLIT) {
    const v = parts[p.key];
    if (v <= 0) continue;
    const seg = el('i');
    seg.style.flexGrow = String(v);
    seg.style.background = p.color;
    seg.title = `${p.label}: ${formatMoney(v)}`;
    bar.append(seg);
    const row = el('div', 'split-row');
    const sw = el('i', 'chart-swatch');
    sw.style.background = p.color;
    row.append(sw, el('span', '', p.label), el('span', 'split-val', `${formatMoney(v)} · ${pct(v / total)}`));
    legend.append(row);
  }
  out.push(
    section(
      t('Wohin der Umsatz geht ({week} Tage, {rev})', { week: week.length, rev: formatMoney(rev) }),
      bar,
      legend,
      el('div', 'row-sub', t('Von 100 € Umsatz bleiben {rev} € als Gewinn.', { rev: Math.max(0, Math.round((parts.profit / rev) * 100)) })),
    ),
  );

  // Bestsellers (last 7 days).
  const count = new Map<string, { n: number; rev: number }>();
  for (const r of week)
    for (const [id, k] of Object.entries(r.dishes ?? {})) {
      const e = count.get(id) ?? { n: 0, rev: 0 };
      e.n += k;
      e.rev += r.dishRevenue?.[id] ?? 0;
      count.set(id, e);
    }
  const top = [...count].sort((a, b) => b[1].rev - a[1].rev).slice(0, 6);
  if (top.length) {
    const max = top[0]![1].rev || 1;
    const list = el('div', 'best-list');
    top.forEach(([id, e], i) => {
      const r = recipeOf(s, id);
      const row = el('div', 'best-row');
      const fill = el('i', 'best-fill');
      fill.style.transform = `scaleX(${e.rev / max})`;
      row.append(
        el('span', 'best-rank', `${i + 1}.`),
        el('span', 'best-name', `${r?.icon ?? '🍽'} ${r?.name ?? id}`),
        el('span', 'best-val', `${e.n}× · ${formatMoney(e.rev)}`),
        fill,
      );
      list.append(row);
    });
    const flop = [...count].sort((a, b) => a[1].n - b[1].n)[0];
    const menuIds = s.menu.map((m) => m.recipeId);
    const neverSold = menuIds.filter((id) => !count.has(id)).map((id) => recipeOf(s, id)?.name ?? id);
    out.push(
      section(
        t('Bestseller (nach Umsatz)'),
        list,
        el(
          'div',
          'row-sub',
          neverSold.length
            ? t('Gar nicht bestellt: {n} – von der Karte nehmen?', { n: neverSold.join(', ') })
            : flop
              ? t('Ladenhüter: {n} ({n2}×)', { n: recipeOf(s, flop[0])?.name ?? flop[0], n2: flop[1].n })
              : '',
        ),
      ),
    );
  }

  // Weekday profile (average revenue).
  const byDay = new Map<string, { s: number; c: number }>();
  for (const r of all) {
    const w = weekdayOf(s.calendar.startWeekday, r.day);
    const e = byDay.get(w) ?? { s: 0, c: 0 };
    e.s += r.revenue;
    e.c++;
    byDay.set(w, e);
  }
  const order = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].filter((w) => byDay.has(w));
  if (order.length >= 3) {
    out.push(
      chart({
        title: t('Ø Umsatz nach Wochentag'),
        days: order.map((_, i) => i + 1),
        weekdays: order,
        kind: 'bars',
        series: [{ name: t('Umsatz'), color: '#4a7fb5', values: order.map((w) => byDay.get(w)!.s / byDay.get(w)!.c) }],
        format: (v) => euro(v),
        tipLabel: (i) => t('{n} ({c} Tage)', { n: order[i], c: byDay.get(order[i]!)!.c }),
      }),
    );
  }

  // Complaints this week.
  const comp = new Map<string, number>();
  for (const r of week) for (const [k, v] of Object.entries(r.complaints)) comp.set(k, (comp.get(k) ?? 0) + v);
  const topComp = [...comp].sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (topComp.length) {
    const list = el('ul', 'reasons');
    for (const [k, v] of topComp) {
      const li = el('li', 'bad');
      li.append(el('span', '', COMPLAINT_LABELS[k as keyof typeof COMPLAINT_LABELS] ?? k), el('span', 'reason-delta', `${v}×`));
      list.append(li);
    }
    out.push(section(t('Häufigste Beschwerden (7 Tage)'), list));
  }

  // Since opening.
  const tv = s.totals;
  const since = el('div', 'stat-grid');
  since.append(
    tile(t('Geöffnet'), t('{days} Tage', { days: tv.days })),
    tile(t('Umsatz gesamt'), formatMoney(tv.revenue)),
    tile(t('Gewinn gesamt'), formatSigned(tv.profit)),
    tile(t('Gäste bedient'), `${tv.served}`),
    tile(t('Gäste verloren'), `${tv.lost} (${tv.served + tv.lost ? pct(tv.lost / (tv.served + tv.lost)) : '0 %'})`),
    tile(t('Trinkgeld gesamt'), formatMoney(tv.tips)),
    tile(t('Zinsen bezahlt'), formatMoney(tv.interest)),
    tile(t('Bester Tag'), (() => {
      const b = all.reduce<DayReport | null>((a, r) => (!a || r.profit > a.profit ? r : a), null);
      return b ? t('Tag {day}: {profit}', { day: b.day, profit: formatSigned(b.profit) }) : '–';
    })()),
  );
  out.push(section(t('Seit Eröffnung'), since));
  return out;
}

function bank(s: SimState, h: FinanceHandlers, armed: Set<string>, rerender: () => void): HTMLElement[] {
  const out: HTMLElement[] = [];
  const limit = creditLimit(s);
  const used = outstanding(s);
  const od = overdraftLimit(s);
  const frame = el('div', 'card-block');
  const line = el('div', 'mood-line');
  line.append(el('span', 'mood-text', t('{used} von {limit}', { used: formatMoney(used), limit: formatMoney(limit) })), meter(1 - used / Math.max(1, limit)));
  frame.append(
    el('div', 'row-title', t('🏦 Hausbank – Kreditrahmen')),
    line,
    el('div', 'row-sub', t('Der Rahmen wächst mit deiner Bewertung und deinen Gewinnen.')),
    el(
      'div',
      `row-sub${s.cash < 0 ? ' bad-text' : ''}`,
      t('Dispo bis −{od} · {n} % Zinsen pro Tag im Minus.', { od: formatMoney(od), n: num(OVERDRAFT_RATE * 100, 1) }) +
        (s.cash < -od ? t(' ⚠ Über dem Limit – noch eine Nacht, dann kündigt die Bank!') : ''),
    ),
  );
  out.push(frame);

  if (s.loans.length) {
    const list: HTMLElement[] = [];
    for (const l of s.loans) {
      const p = LOAN_PRODUCTS[l.product];
      const row = el('div', 'loan-row');
      const bar = el('div', 'mood-line');
      bar.append(el('span', 'mood-text', t('Rest {balance}', { balance: formatMoney(l.balance) })), meter(1 - l.balance / l.principal));
      const key = `repay${l.id}`;
      const cost = payoffAmount(l);
      row.append(
        el('div', 'row-title', `${p.icon} ${p.name} · ${formatMoney(l.principal)}`),
        bar,
        el('div', 'row-sub', t('Rate {payment}/Tag · noch {daysLeft} Tage · {n} % Zinsen/Tag', { payment: formatMoney(l.payment), daysLeft: l.daysLeft, n: num(l.rate * 100, 2) })),
        button(`btn small${armed.has(key) ? ' bad' : ''}`, armed.has(key) ? t('Sicher? {cost} zahlen', { cost: formatMoney(cost) }) : t('Vorzeitig ablösen ({cost})', { cost: formatMoney(cost) }), () => {
          if (!armed.has(key)) {
            armed.add(key);
            rerender();
            return;
          }
          armed.delete(key);
          h.onRepayLoan(l.id);
        }),
      );
      list.push(row);
    }
    out.push(section(t('Laufende Kredite'), ...list));
  }

  const offers = loanOffers(s).map((o) => {
    const p = LOAN_PRODUCTS[o.product];
    const card = el('div', 'offer-card');
    const key = `loan${o.product}`;
    const take = button(`btn small ${armed.has(key) ? 'good' : ''}`, armed.has(key) ? t('Unterschreiben ✍') : t('Kredit aufnehmen'), () => {
      if (!armed.has(key)) {
        armed.add(key);
        rerender();
        return;
      }
      armed.delete(key);
      h.onTakeLoan(o.product);
    });
    take.disabled = o.blocked !== null;
    card.append(
      el('div', 'row-title', `${p.icon} ${p.name}: ${formatMoney(o.amount)}`),
      el('div', 'row-sub', p.hint),
      el('div', 'offer-terms', t('{days} Tage · Rate {payment}/Tag · Zinsen gesamt {totalInterest} ({totalInterest2})', { days: o.days, payment: formatMoney(o.payment), totalInterest: formatMoney(o.totalInterest), totalInterest2: pct(o.totalInterest / o.amount) })),
      ...(o.blocked ? [el('div', 'row-sub bad-text', o.blocked)] : []),
      take,
    );
    return card;
  });
  out.push(section(t('Angebote der Bank'), ...offers));
  out.push(el('div', 'panel-foot', t('Zinsen zählen als Kosten, die Tilgung nicht. Pleite: drei Verlusttage in Folge oder zwei Nächte über dem Dispo-Limit.')));
  return out;
}

function deals(s: SimState, h: FinanceHandlers, armed: Set<string>, rerender: () => void): HTMLElement[] {
  const out: HTMLElement[] = [];
  const f = s.finance;
  if (f.contracts.length) {
    const rows = f.contracts.map((c) => {
      const tv = DEALS[c.deal];
      const row = el('div', `loan-row${tv.shady ? ' shady' : ''}`);
      const parts: string[] = [];
      if (tv.repay > 0) parts.push(t('noch {owed} offen · Rate {repay}/Tag', { owed: formatMoney(c.owed), repay: formatMoney(tv.repay / tv.days) }));
      else parts.push(t('noch {daysLeft} Tage gebunden', { daysLeft: c.daysLeft }));
      if (c.missed) parts.push(t('⚠ {missed}× Rate verpasst', { missed: c.missed }));
      row.append(el('div', 'row-title', `${tv.icon} ${tv.partner} – ${tv.title}`), el('div', 'row-sub', parts.join(' · ')));
      if (tv.minDrinks > 0) {
        const today = drinksToday(s);
        const line = el('div', 'mood-line');
        line.append(el('span', 'mood-text', t('Getränke heute {today}/{minDrinks}', { today, minDrinks: tv.minDrinks })), meter(today / tv.minDrinks));
        row.append(line);
      }
      const key = `exit${c.id}`;
      const cost = exitCost(c);
      row.append(
        button(`btn small${armed.has(key) ? ' bad' : ''}`, armed.has(key) ? t('Sicher? {cost} zahlen', { cost: formatMoney(cost) }) : tv.repay > 0 ? t('Komplett zurückzahlen ({cost})', { cost: formatMoney(cost) }) : t('Aussteigen ({cost})', { cost: formatMoney(cost) }), () => {
          if (!armed.has(key)) {
            armed.add(key);
            rerender();
            return;
          }
          armed.delete(key);
          h.onCancelDeal(c.id);
        }),
      );
      return row;
    });
    out.push(section(t('Laufende Verträge'), ...rows));
  }

  if (!f.offers.length) {
    out.push(el('div', 'empty-hint', t('Gerade liegt kein Angebot auf dem Tisch. Vertreter kommen alle paar Tage vorbei.')));
  }
  for (const o of f.offers) {
    const tv = DEALS[o.deal];
    const card = el('div', `offer-card${tv.shady ? ' shady' : ''}`);
    const terms = el('ul', 'small-print');
    for (const line of tv.terms) terms.append(el('li', '', line));
    const key = `deal${o.id}`;
    const yes = button(`btn small ${armed.has(key) ? 'good' : ''}`, armed.has(key) ? (tv.shady ? t('Handschlag 🤝') : t('Unterschreiben ✍')) : t('Annehmen'), () => {
      if (!armed.has(key)) {
        armed.add(key);
        rerender();
        return;
      }
      armed.delete(key);
      h.onAcceptDeal(o.id);
    });
    const gets = [tv.cash ? `${formatMoney(tv.cash)} sofort` : '', tv.gear ?? ''].filter(Boolean).join(' + ');
    card.append(
      el('div', 'row-title', `${tv.icon} ${tv.partner}`),
      el('div', 'offer-kicker', `${tv.title}${gets ? ` – ${gets}` : ''}`),
      el('div', 'offer-pitch', tv.pitch),
      el('div', 'section-title', t('Das Kleingedruckte')),
      terms,
      el('div', 'row-sub', t('Angebot gilt bis Tag {until}', { until: o.until })),
      yes,
    );
    out.push(card);
  }
  out.push(el('div', 'panel-foot', t('So läuft es auch in echt: Getränkelieferanten finanzieren Lokale und Ausstattung gegen einen Exklusivvertrag. Lies das Kleingedruckte – Mindestabnahme und Vertragsstrafen können teuer werden.')));
  return out;
}

/** Finances & statistics: key figures, history, bank, supplier deals. */
export function mountFinancePanel(root: HTMLElement, h: FinanceHandlers) {
  const sheet = mountSheet(root, t('💰 Finanzen & Statistik'));
  let tab: Tab = 'overview';
  let range = 7;
  let sim: SimState | null = null;
  let lastKey = '';
  const armed = new Set<string>();
  const bar = tabs<Tab>(
    [
      ['overview', t('Zahlen')],
      ['history', t('Verlauf')],
      ['bank', t('Bank')],
      ['deals', t('Deals')],
    ],
    (tv) => {
      tab = tv;
      armed.clear();
      force();
    },
  );
  const content = el('div', 'tab-content');
  sheet.body.append(bar.el, content);

  const force = () => {
    lastKey = '';
    if (sim) render(sim);
  };
  const render = (s: SimState) => {
    sim = s;
    const key = [
      tab,
      range,
      s.day,
      s.reports.length,
      Math.round(s.cash),
      s.loans.map((l) => `${l.id}:${l.balance}`).join(),
      s.finance.offers.map((o) => o.id).join(),
      s.finance.contracts.map((c) => `${c.id}:${c.owed}:${c.daysLeft}`).join(),
      [...armed].join(),
      tab === 'deals' ? drinksToday(s) : 0,
    ].join('|');
    if (key === lastKey) return;
    lastKey = key;
    bar.set(tab);
    const body =
      tab === 'overview'
        ? overview(s)
        : tab === 'history'
          ? historyView(s.reports, s.calendar.startWeekday, range, (n) => {
              range = n;
              force();
            })
          : tab === 'bank'
            ? bank(s, h, armed, force)
            : deals(s, h, armed, force);
    content.replaceChildren(...body);
  };

  return {
    open(s: SimState, initial: Tab = 'overview') {
      tab = initial;
      armed.clear();
      lastKey = '';
      render(s);
      sheet.open();
    },
    refresh(s: SimState) {
      if (sheet.isOpen) render(s);
    },
    close: () => sheet.close(),
  };
}
