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
  { key: 'profit', label: 'Gewinn', color: '#2f8a4c' },
  { key: 'food', label: 'Wareneinsatz', color: '#8a6bb8' },
  { key: 'wages', label: 'Löhne', color: '#d0654f' },
  { key: 'rent', label: 'Miete', color: '#4a7fb5' },
  { key: 'marketing', label: 'Werbung', color: '#b8861f' },
  { key: 'other', label: 'Zinsen, Verträge, Gebühren', color: '#109c9e' },
] as const;

const pct = (v: number) => `${Math.round(v * 100)} %`;

/** Small stat tile with an optional trend against the week before. */
function tile(label: string, value: string, trend: { now: number; before: number | null; lowerIsBetter?: boolean } | null = null): HTMLElement {
  const t = el('div', 'stat-tile');
  t.append(el('div', 'stat-label', label), el('div', 'stat-value', value));
  if (trend && trend.before !== null) {
    const c = compare(trend.now, trend.before);
    const good = c.dir === 'flat' ? '' : (c.dir === 'up') !== !!trend.lowerIsBetter ? 'good' : 'bad';
    const arrow = c.dir === 'up' ? '▲' : c.dir === 'down' ? '▼' : '▶';
    const amount = c.pct !== null && Math.abs(c.pct) < 10 ? pct(Math.abs(c.pct)) : '';
    t.append(el('span', `trend ${good}`, c.dir === 'flat' ? '▶ gleich' : `${arrow} ${amount} zur Vorwoche`));
  }
  return t;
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
    const t = sumOf(rs, (r) => r.served + r.lost);
    return t ? sumOf(rs, (r) => r.served) / t : 0;
  };
  const debt = outstanding(s) + s.finance.contracts.reduce((a, c) => a + c.owed, 0);
  const out: HTMLElement[] = [];

  const tiles = el('div', 'stat-grid');
  tiles.append(
    tile('Kasse', formatMoney(s.cash)),
    tile('Schulden', formatMoney(debt)),
    tile('Ø Gewinn / Tag', n ? formatSigned(average(all, 'profit', n - 7, n) ?? 0) : '–', {
      now: average(all, 'profit', n - 7, n) ?? 0,
      before: avgPrev((r) => r.profit),
    }),
    tile('Ø Umsatz pro Gast', n ? formatMoney(perGuest(week)) : '–', { now: perGuest(week), before: prev.length ? perGuest(prev) : null }),
    tile('Bedienquote', n ? pct(served(week)) : '–', { now: served(week), before: prev.length ? served(prev) : null }),
    tile('Ø Tagesbewertung', n ? `${(average(all, 'dayRating', n - 7, n) ?? 0).toFixed(1)} ★` : '–', {
      now: average(all, 'dayRating', n - 7, n) ?? 0,
      before: avgPrev((r) => r.dayRating),
    }),
  );
  out.push(tiles);
  if (n === 0) {
    out.push(el('p', 'modal-text', 'Nach dem ersten Tag erscheinen hier Kennzahlen, Bestseller und Kosten.'));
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
      `Wohin der Umsatz geht (${week.length} Tage, ${formatMoney(rev)})`,
      bar,
      legend,
      el('div', 'row-sub', `Von 100 € Umsatz bleiben ${Math.max(0, Math.round((parts.profit / rev) * 100))} € als Gewinn.`),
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
        el('span', 'best-name', `${r?.icon ?? '🍽️'} ${r?.name ?? id}`),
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
        'Bestseller (nach Umsatz)',
        list,
        el(
          'div',
          'row-sub',
          neverSold.length
            ? `Gar nicht bestellt: ${neverSold.join(', ')} – von der Karte nehmen?`
            : flop
              ? `Ladenhüter: ${recipeOf(s, flop[0])?.name ?? flop[0]} (${flop[1].n}×)`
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
        title: 'Ø Umsatz nach Wochentag',
        days: order.map((_, i) => i + 1),
        weekdays: order,
        kind: 'bars',
        series: [{ name: 'Umsatz', color: '#4a7fb5', values: order.map((w) => byDay.get(w)!.s / byDay.get(w)!.c) }],
        format: (v) => `${Math.round(v)} €`,
        tipLabel: (i) => `${order[i]} (${byDay.get(order[i]!)!.c} Tage)`,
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
    out.push(section('Häufigste Beschwerden (7 Tage)', list));
  }

  // Since opening.
  const t = s.totals;
  const since = el('div', 'stat-grid');
  since.append(
    tile('Geöffnet', `${t.days} Tage`),
    tile('Umsatz gesamt', formatMoney(t.revenue)),
    tile('Gewinn gesamt', formatSigned(t.profit)),
    tile('Gäste bedient', `${t.served}`),
    tile('Gäste verloren', `${t.lost} (${t.served + t.lost ? pct(t.lost / (t.served + t.lost)) : '0 %'})`),
    tile('Trinkgeld gesamt', formatMoney(t.tips)),
    tile('Zinsen bezahlt', formatMoney(t.interest)),
    tile('Bester Tag', (() => {
      const b = all.reduce<DayReport | null>((a, r) => (!a || r.profit > a.profit ? r : a), null);
      return b ? `Tag ${b.day}: ${formatSigned(b.profit)}` : '–';
    })()),
  );
  out.push(section('Seit Eröffnung', since));
  return out;
}

function bank(s: SimState, h: FinanceHandlers, armed: Set<string>, rerender: () => void): HTMLElement[] {
  const out: HTMLElement[] = [];
  const limit = creditLimit(s);
  const used = outstanding(s);
  const od = overdraftLimit(s);
  const frame = el('div', 'card-block');
  const line = el('div', 'mood-line');
  line.append(el('span', 'mood-text', `${formatMoney(used)} von ${formatMoney(limit)}`), meter(1 - used / Math.max(1, limit)));
  frame.append(
    el('div', 'row-title', '🏦 Hausbank – Kreditrahmen'),
    line,
    el('div', 'row-sub', 'Der Rahmen wächst mit deiner Bewertung und deinen Gewinnen.'),
    el(
      'div',
      `row-sub${s.cash < 0 ? ' bad-text' : ''}`,
      `Dispo bis −${formatMoney(od)} · ${(OVERDRAFT_RATE * 100).toFixed(1).replace('.', ',')} % Zinsen pro Tag im Minus.` +
        (s.cash < -od ? ' ⚠️ Über dem Limit – noch eine Nacht, dann kündigt die Bank!' : ''),
    ),
  );
  out.push(frame);

  if (s.loans.length) {
    const list: HTMLElement[] = [];
    for (const l of s.loans) {
      const p = LOAN_PRODUCTS[l.product];
      const row = el('div', 'loan-row');
      const bar = el('div', 'mood-line');
      bar.append(el('span', 'mood-text', `Rest ${formatMoney(l.balance)}`), meter(1 - l.balance / l.principal));
      const key = `repay${l.id}`;
      const cost = payoffAmount(l);
      row.append(
        el('div', 'row-title', `${p.icon} ${p.name} · ${formatMoney(l.principal)}`),
        bar,
        el('div', 'row-sub', `Rate ${formatMoney(l.payment)}/Tag · noch ${l.daysLeft} Tage · ${(l.rate * 100).toFixed(2).replace('.', ',')} % Zinsen/Tag`),
        button(`btn small${armed.has(key) ? ' bad' : ''}`, armed.has(key) ? `Sicher? ${formatMoney(cost)} zahlen` : `Vorzeitig ablösen (${formatMoney(cost)})`, () => {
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
    out.push(section('Laufende Kredite', ...list));
  }

  const offers = loanOffers(s).map((o) => {
    const p = LOAN_PRODUCTS[o.product];
    const card = el('div', 'offer-card');
    const key = `loan${o.product}`;
    const take = button(`btn small ${armed.has(key) ? 'good' : ''}`, armed.has(key) ? 'Unterschreiben ✍️' : 'Kredit aufnehmen', () => {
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
      el('div', 'offer-terms', `${o.days} Tage · Rate ${formatMoney(o.payment)}/Tag · Zinsen gesamt ${formatMoney(o.totalInterest)} (${pct(o.totalInterest / o.amount)})`),
      ...(o.blocked ? [el('div', 'row-sub bad-text', o.blocked)] : []),
      take,
    );
    return card;
  });
  out.push(section('Angebote der Bank', ...offers));
  out.push(el('div', 'panel-foot', 'Zinsen zählen als Kosten, die Tilgung nicht. Pleite: drei Verlusttage in Folge oder zwei Nächte über dem Dispo-Limit.'));
  return out;
}

function deals(s: SimState, h: FinanceHandlers, armed: Set<string>, rerender: () => void): HTMLElement[] {
  const out: HTMLElement[] = [];
  const f = s.finance;
  if (f.contracts.length) {
    const rows = f.contracts.map((c) => {
      const t = DEALS[c.deal];
      const row = el('div', `loan-row${t.shady ? ' shady' : ''}`);
      const parts: string[] = [];
      if (t.repay > 0) parts.push(`noch ${formatMoney(c.owed)} offen · Rate ${formatMoney(t.repay / t.days)}/Tag`);
      else parts.push(`noch ${c.daysLeft} Tage gebunden`);
      if (c.missed) parts.push(`⚠️ ${c.missed}× Rate verpasst`);
      row.append(el('div', 'row-title', `${t.icon} ${t.partner} – ${t.title}`), el('div', 'row-sub', parts.join(' · ')));
      if (t.minDrinks > 0) {
        const today = drinksToday(s);
        const line = el('div', 'mood-line');
        line.append(el('span', 'mood-text', `Getränke heute ${today}/${t.minDrinks}`), meter(today / t.minDrinks));
        row.append(line);
      }
      const key = `exit${c.id}`;
      const cost = exitCost(c);
      row.append(
        button(`btn small${armed.has(key) ? ' bad' : ''}`, armed.has(key) ? `Sicher? ${formatMoney(cost)} zahlen` : t.repay > 0 ? `Komplett zurückzahlen (${formatMoney(cost)})` : `Aussteigen (${formatMoney(cost)})`, () => {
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
    out.push(section('Laufende Verträge', ...rows));
  }

  if (!f.offers.length) {
    out.push(el('div', 'empty-hint', 'Gerade liegt kein Angebot auf dem Tisch. Vertreter kommen alle paar Tage vorbei.'));
  }
  for (const o of f.offers) {
    const t = DEALS[o.deal];
    const card = el('div', `offer-card${t.shady ? ' shady' : ''}`);
    const terms = el('ul', 'small-print');
    for (const line of t.terms) terms.append(el('li', '', line));
    const key = `deal${o.id}`;
    const yes = button(`btn small ${armed.has(key) ? 'good' : ''}`, armed.has(key) ? (t.shady ? 'Handschlag 🤝' : 'Unterschreiben ✍️') : 'Annehmen', () => {
      if (!armed.has(key)) {
        armed.add(key);
        rerender();
        return;
      }
      armed.delete(key);
      h.onAcceptDeal(o.id);
    });
    const gets = [t.cash ? `${formatMoney(t.cash)} sofort` : '', t.gear ?? ''].filter(Boolean).join(' + ');
    card.append(
      el('div', 'row-title', `${t.icon} ${t.partner}`),
      el('div', 'offer-kicker', `${t.title}${gets ? ` – ${gets}` : ''}`),
      el('div', 'offer-pitch', t.pitch),
      el('div', 'section-title', 'Das Kleingedruckte'),
      terms,
      el('div', 'row-sub', `Angebot gilt bis Tag ${o.until}`),
      yes,
    );
    out.push(card);
  }
  out.push(el('div', 'panel-foot', 'So läuft es auch in echt: Brauereien und Getränkehändler finanzieren Lokale gegen Bezugsbindung. Lies das Kleingedruckte – Mindestabnahme und Vertragsstrafen können teuer werden.'));
  return out;
}

/** Finances & statistics: key figures, history, bank, supplier deals. */
export function mountFinancePanel(root: HTMLElement, h: FinanceHandlers) {
  const sheet = mountSheet(root, '💰 Finanzen & Statistik');
  let tab: Tab = 'overview';
  let range = 7;
  let sim: SimState | null = null;
  let lastKey = '';
  const armed = new Set<string>();
  const bar = tabs<Tab>(
    [
      ['overview', 'Zahlen'],
      ['history', 'Verlauf'],
      ['bank', 'Bank'],
      ['deals', 'Deals'],
    ],
    (t) => {
      tab = t;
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
