import { num, t } from '../i18n';
import { CAMPAIGNS, LOCATIONS, PROMOTIONS, SEGMENTS, SEGMENT_IDS, type CampaignId, type PromotionId } from '../sim/content';
import { campaignTraffic, dailyMarketingCost, guestMix, marketingTraffic, promotionRunning } from '../sim/marketing';
import type { SimState } from '../sim/state';
import { button, el } from './dom';
import { formatMoney } from './format';
import { mountSheet } from './sheet';
import { tabs } from './tabs';

type Tab = 'ads' | 'offers' | 'effect';

export interface MarketingHandlers {
  onCampaign(id: CampaignId): void;
  onPromotion(id: PromotionId): void;
}

const pct = (v: number) => `${Math.round(v * 100)} %`;

/** 📣 Marketing: advertising channels, special offers and their combined effect. */
export function mountMarketingPanel(root: HTMLElement, h: MarketingHandlers) {
  const sheet = mountSheet(root, t('📣 Marketing'));
  let tab: Tab = 'ads';
  let sim: SimState | null = null;
  let lastKey = '';
  const bar = tabs<Tab>(
    [
      ['ads', t('Werbung')],
      ['offers', t('Aktionen')],
      ['effect', t('Wirkung')],
    ],
    (t) => {
      tab = t;
      lastKey = '';
      if (sim) render(sim);
    },
  );
  const summary = el('div', 'mk-summary');
  const content = el('div', 'tab-content');
  sheet.body.append(bar.el, summary, content);

  const toggle = (on: boolean, title: string, sub: string, desc: string, onClick: () => void, live = false) => {
    const b = button(`choice toggle ${on ? 'selected' : ''}`, '', onClick);
    const head = el('div', 'toggle-head');
    head.append(el('div', 'choice-title', title), el('span', `switch ${on ? 'on' : ''}`));
    b.append(head, el('div', 'choice-sub', sub), el('div', 'choice-desc', desc));
    if (live) b.append(el('div', 'live', t('● läuft gerade')));
    return b;
  };

  const renderAds = (s: SimState) => {
    content.append(el('div', 'panel-foot', t('Kanäle lassen sich kombinieren. Jeder weitere bringt etwas weniger dazu. Kosten fallen jeden Abend an.')));
    const y = s.reports.at(-1);
    if (y?.ads && y.ads.guests >= 0.5) {
      const net = y.ads.revenue - y.marketing;
      content.append(
        el(
          'div',
          `need-advice ${net >= 0 ? '' : 'warn'}`,
          t('📊 Gestern: ca. {guests} Gäste und {revenue} Umsatz durch Werbung, Kosten {marketing}.{lost}', { guests: Math.round(y.ads.guests), revenue: formatMoney(y.ads.revenue), marketing: formatMoney(y.marketing), lost: y.ads.lost >= 1 ? t(' {lost} davon fanden keinen Platz.', { lost: Math.round(y.ads.lost) }) : '' }),
        ),
      );
    }
    for (const c of CAMPAIGNS) {
      const on = s.campaigns.includes(c.id);
      const target = Object.keys(c.mixShift)
        .map((k) => SEGMENTS[k as keyof typeof SEGMENTS].icon)
        .join(' ');
      content.append(
        toggle(
          on,
          `${c.icon} ${c.name}`,
          t('+{n} % Andrang · {costPerDay}/Tag{n2}', { n: Math.round(c.traffic * 100), costPerDay: formatMoney(c.costPerDay), n2: target ? ` · zieht ${target}` : '' }),
          c.description,
          () => h.onCampaign(c.id),
        ),
      );
    }
  };

  const renderOffers = (s: SimState) => {
    content.append(el('div', 'panel-foot', t('Aktionen senken Preise zu bestimmten Zeiten und locken dafür mehr Gäste an.')));
    for (const p of PROMOTIONS) {
      const on = s.promotions.includes(p.id);
      const when = p.hours ? t('{n}–{n2} Uhr', { n: p.hours[0], n2: p.hours[1] }) : t('ganztägig');
      content.append(
        toggle(
          on,
          `${p.icon} ${p.name}`,
          t('{when} · −{discount} % · Andrang ×{n}', { when, discount: Math.round((1 - p.discount) * 100), n: num(p.traffic) }),
          p.description,
          () => h.onPromotion(p.id),
          on && promotionRunning(s, p),
        ),
      );
    }
  };

  const renderEffect = (s: SimState) => {
    const mix = guestMix(s);
    const base = LOCATIONS[s.setup.location].mix;
    const box = el('div', 'panel-section');
    box.append(el('div', 'row-title', t('Gästemix jetzt')), el('div', 'row-sub', t('Ohne Marketing in {name} in Klammern', { name: LOCATIONS[s.setup.location].name })));
    for (const id of SEGMENT_IDS) {
      const line = el('div', 'mix-line');
      line.append(el('span', '', `${SEGMENTS[id].icon} ${SEGMENTS[id].name}`), el('span', 'mix-val', `${pct(mix[id])} (${pct(base[id])})`));
      box.append(line);
    }
    content.append(box);
    const eff = el('div', 'panel-section');
    eff.append(
      el('div', 'row-title', t('Andrang')),
      el('div', 'mix-line', ''),
    );
    const l1 = el('div', 'mix-line');
    l1.append(el('span', '', t('durch Werbung')), el('span', 'mix-val', `×${num(campaignTraffic(s), 2)}`));
    const l2 = el('div', 'mix-line');
    l2.append(el('span', '', t('gerade insgesamt (inkl. Aktionen)')), el('span', 'mix-val', `×${num(marketingTraffic(s), 2)}`));
    const l3 = el('div', 'mix-line');
    l3.append(el('span', '', t('Werbekosten pro Tag')), el('span', 'mix-val', formatMoney(dailyMarketingCost(s))));
    eff.append(l1, l2, l3);
    content.append(eff);
    content.append(el('div', 'panel-foot', t('Achtung: Mehr Gäste brauchen mehr Plätze und Personal – sonst wird die Schlange vor der Tür lang.')));
  };

  const render = (s: SimState) => {
    sim = s;
    const running = PROMOTIONS.filter((p) => promotionRunning(s, p)).map((p) => p.id).join();
    const key = `${tab}|${s.campaigns.join()}|${s.promotions.join()}|${running}`;
    if (key === lastKey) return;
    lastKey = key;
    bar.set(tab);
    summary.textContent = t('Andrang ×{v} · Werbung {v2}/Tag', { v: num(marketingTraffic(s), 2), v2: formatMoney(dailyMarketingCost(s)) });
    content.replaceChildren();
    if (tab === 'ads') renderAds(s);
    else if (tab === 'offers') renderOffers(s);
    else renderEffect(s);
  };

  return {
    open(s: SimState, initial: Tab = 'ads') {
      tab = initial;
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
