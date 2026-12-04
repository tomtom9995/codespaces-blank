import { euro, num, t } from '../i18n';
import { COURSES, COURSE_NAMES, type Recipe } from '../sim/content';
import { GROUP_INFO, groupUse, SUPPLY_GROUPS, supplierOf, supplierOpen, suppliers, type SupplyGroup } from '../sim/supply';
import { MAX_MENU_ITEMS, portionCost, priceFactor, recipeOf } from '../sim/menu';
import type { MenuItem, SimState } from '../sim/state';
import { SEASON_INFO, season } from '../sim/calendar';
import { SPECIAL, activeSpecial, specialFreshness } from '../sim/special';
import { CUISINES } from '../sim/content';
import { button, el } from './dom';
import { formatMoney, formatMoneyExact } from './format';
import { mountSheet } from './sheet';
import { skillStars, tabs } from './tabs';
import { signatureCook } from './cookInfo';
import { RATE_MIN_SERVED, dishRating, qualityParts, stars } from '../sim/dishes';
import { menuSales, salesExtremes, SALES_MIN_DAYS, type DishSales, type SalesVerdict } from '../sim/sales';
import { TABLEWARE_COST, TIER_MARK, TIER_NAMES, tablewareEffect, tierUnlocked, unlockHint, type Tier } from '../sim/furnish';

export interface MenuHandlers {
  onPrice(dish: string, price: number): void;
  onRemove(id: string): void;
  onAdd(id: string): void;
  onLearn(id: string): void;
  onIngredients(level: number): void;
  onSupplier(group: SupplyGroup, tier: number): void;
  onTableware(): void;
  onSpecial(id: string | null): void;
}

type Tab = 'menu' | 'recipes' | 'ingredients';

const VERDICT: Record<SalesVerdict, { label: string; tip: string; mood: string }> = {
  star: { label: t('🏆 Renner'), tip: t('Läuft gut und verdient gut. So lassen.'), mood: 'ok' },
  workhorse: { label: t('🐴 Arbeitspferd'), tip: t('Beliebt, aber wenig Marge. Preis etwas anheben.'), mood: 'warn' },
  puzzle: { label: t('💎 Geheimtipp'), tip: t('Gute Marge, selten bestellt. Als Tagesgericht anbieten.'), mood: 'warn' },
  dog: { label: t('🐌 Ladenhüter'), tip: t('Selten bestellt, wenig Marge. Von der Karte nehmen.'), mood: 'bad' },
  new: { label: t('🆕 Neu'), tip: t('Wertung ab {n} vollen Tagen auf der Karte.', { n: SALES_MIN_DAYS }), mood: '' },
};

/** Speisekarte: current menu with prices, recipe book, ingredient quality. */
/** Seasonal dishes: in season or when they come back. */
function seasonTag(s: SimState, r: Recipe): string {
  if (!r.season) return '';
  const info = SEASON_INFO[r.season];
  return r.season === season(s) ? t(' · {icon} Saison!', { icon: info.icon }) : t(' · ⛔ nur im {season}', { season: info.name });
}

export function mountMenuPanel(root: HTMLElement, h: MenuHandlers) {
  const sheet = mountSheet(root, t('📋 Speisekarte'));
  let tab: Tab = 'menu';
  let lastKey = '';
  let sim: SimState | null = null;
  const bar = tabs<Tab>(
    [
      ['menu', t('Karte')],
      ['recipes', t('Rezepte')],
      ['ingredients', t('Zutaten')],
    ],
    (t) => {
      tab = t;
      lastKey = '';
      if (sim) render(sim);
    },
  );
  const content = el('div', 'tab-content');
  sheet.body.append(bar.el, content);

  const recipeRow = (r: Recipe, s: SimState, right: HTMLElement[]) => {
    const row = el('div', 'row dish-row');
    const main = el('div', 'row-main');
    main.append(
      el('div', 'row-title', `${r.icon} ${r.name}`),
      el(
        'div',
        'row-sub',
        t('{difficulty} · Einsatz {id}{v}', { difficulty: r.course === 'drink' ? t('Getränk') : t('Schwierigkeit {difficulty}', { difficulty: skillStars(r.difficulty) }), id: formatMoneyExact(portionCost(s, r.id)), v: seasonTag(s, r) }),
      ),
    );
    row.append(main, ...right);
    return row;
  };

  const renderSpecial = (s: SimState) => {
    const current = activeSpecial(s);
    const fresh = specialFreshness(s);
    // The daily special is written on a chalkboard, like outside a real restaurant.
    const board = el('div', 'chalkboard');
    board.append(el('div', 'section-title', t('⭐ Tagesgericht')));
    board.append(
      el(
        'div',
        'panel-foot',
        current
          ? t('{current}: {price} % günstiger, wird viel öfter bestellt. {n}', { current: recipeOf(s, current)?.name ?? '', price: Math.round((1 - SPECIAL.price) * 100), n: fresh >= 1 ? t('🆕 Neu – lockt zusätzliche Gäste.') : fresh > 0 ? t('⏳ Der Reiz lässt nach – bald mal wechseln.') : t('😴 Kennt jeder schon – wechsle es, dann kommen wieder mehr Gäste.') })
          : t('Ein Gericht {price} % günstiger anbieten: wird viel öfter bestellt und lockt ein paar Tage lang zusätzliche Gäste.', { price: Math.round((1 - SPECIAL.price) * 100) }),
      ),
    );
    for (const r of s.regulars) {
      if (r.wish?.kind !== 'special') continue;
      const d = recipeOf(s, r.wish.recipe);
      if (d) board.append(el('div', 'panel-foot', t('{icon} {name} hätte gern {icon2} {name2} als Tagesgericht', { icon: r.icon, name: r.name, icon2: d.icon, name2: d.name })));
    }
    const chips = el('div', 'special-chips');
    for (const m of s.menu) {
      const r = recipeOf(s, m.recipeId);
      if (!r || r.course === 'drink') continue;
      const on = current === r.id;
      const b = button(`btn small ${on ? 'good' : ''}`, `${on ? '⭐ ' : ''}${r.icon} ${r.name}`, () => h.onSpecial(on ? null : r.id));
      b.setAttribute('aria-pressed', String(on));
      chips.append(b);
    }
    board.append(chips);
    content.append(board);
  };

  /** Stars from served plates (or expected), plus where the quality comes from. */
  const ratingLine = (s: SimState, m: MenuItem) => {
    const q = dishRating(s, m.recipeId);
    const n = stars(q);
    const { ingredients, kitchen } = qualityParts(s, m.recipeId);
    const known = (m.served ?? 0) >= RATE_MIN_SERVED;
    const parts = { stars: '★'.repeat(n) + '☆'.repeat(5 - n), ing: Math.round(ingredients * 100), kitchen: `${kitchen >= 0 ? '+' : '−'}${Math.round(Math.abs(kitchen) * 100)}` };
    const line = el('div', 'row-sub dish-rating', known ? t('{stars} · Zutaten {ing} % · Küche {kitchen} %', parts) : t('{stars} erwartet · Zutaten {ing} % · Küche {kitchen} %', parts));
    line.dataset.mood = n >= 4 ? 'ok' : n <= 2 ? 'bad' : '';
    return line;
  };

  /** Sales of the last days and the verdict with a tip (B17). */
  const salesLine = (x: DishSales) => {
    const v = VERDICT[x.verdict];
    const wrap = el('div', 'dish-sales');
    wrap.append(
      el('div', 'row-sub', t('📈 {n} verkauft in {days} Tagen · Marge {margin} je Teller', { n: x.sold, days: x.days, margin: formatMoneyExact(x.margin) })),
    );
    const verdict = el('div', 'row-sub', t('{label}: {tip}', { label: v.label, tip: v.tip }));
    verdict.dataset.mood = v.mood;
    wrap.append(verdict);
    return wrap;
  };

  let sales: DishSales[] = [];
  const renderMenu = (s: SimState) => {
    sales = menuSales(s);
    content.append(el('div', 'panel-foot', t('{menu} von {mAX_MENU_ITEMS} Plätzen auf der Karte', { menu: s.menu.length, mAX_MENU_ITEMS: MAX_MENU_ITEMS })));
    const { best, worst } = salesExtremes(s);
    if (best) {
      const name = (id: string) => `${recipeOf(s, id)?.icon ?? ''} ${recipeOf(s, id)?.name ?? ''}`;
      const box = el('div', 'panel-section sales-summary');
      box.append(el('div', 'section-title', t('📈 Verkauf der letzten 7 Tage')));
      box.append(el('div', 'row-sub', t('🏆 Bestseller: {name}', { name: name(best.recipeId) })));
      if (worst) {
        const line = el('div', 'row-sub', t('🐌 Ladenhüter: {name}', { name: name(worst.recipeId) }));
        line.dataset.mood = 'bad';
        box.append(line);
      }
      content.append(box);
    }
    renderSpecial(s);
    for (const course of COURSES) {
      const items = s.menu.filter((m) => recipeOf(s, m.recipeId)?.course === course);
      content.append(el('div', 'section-title', COURSE_NAMES[course]));
      if (items.length === 0) {
        content.append(el('div', 'empty-hint', t('Nichts auf der Karte – Gäste vermissen das.')));
        continue;
      }
      for (const m of items) {
        const r = recipeOf(s, m.recipeId);
        if (!r) continue;
        const f = priceFactor(s, m);
        const row = el('div', 'row dish-row');
        const main = el('div', 'row-main');
        const mood = f > 1.3 ? t('Zu teuer') : f > 1.08 ? t('Etwas teuer') : f < 0.85 ? t('Sehr günstig') : t('Fair');
        const sub = el('div', 'row-sub', t('Fair {basePrice} · {mood}{v}', { basePrice: formatMoney(r.basePrice), mood, v: seasonTag(s, r) }));
        sub.dataset.mood = r.season && r.season !== season(s) ? 'warn' : f > 1.3 ? 'bad' : f > 1.08 ? 'warn' : 'ok';
        const chef = signatureCook(s, r.id);
        main.append(el('div', 'row-title', `${activeSpecial(s) === r.id ? '⭐ ' : ''}${r.icon} ${r.name}${chef ? ' 👨‍🍳' : ''}`), sub);
        if (chef) main.append(el('div', 'row-sub', t('Signature-Gericht von {name}', { name: chef })));

        const minus = button('btn round small-round', '−', () => h.onPrice(r.id, m.price - 0.5));
        const plus = button('btn round small-round', '+', () => h.onPrice(r.id, m.price + 0.5));
        minus.setAttribute('aria-label', t('{name} billiger', { name: r.name }));
        plus.setAttribute('aria-label', t('{name} teurer', { name: r.name }));
        const del = button('btn round small-round ghost', '🗑', () => h.onRemove(r.id));
        del.setAttribute('aria-label', t('{name} von der Karte nehmen', { name: r.name }));
        const price = el('div', 'price', euro(m.price, m.price % 1 ? 2 : 0));
        row.append(main, minus, price, plus, del);
        if (r.course !== 'drink') row.append(ratingLine(s, m));
        const sale = sales.find((x) => x.recipeId === r.id);
        if (sale) row.append(salesLine(sale));
        content.append(row);
      }
    }
  };

  const renderRecipes = (s: SimState) => {
    content.append(
      el('div', 'panel-foot', t('Schwierige Rezepte brauchen geübte Köche. Gelernte Rezepte kannst du jederzeit auf die Karte setzen.')),
    );
    for (const course of COURSES) {
      content.append(el('div', 'section-title', COURSE_NAMES[course]));
      for (const r of CUISINES[s.setup.cuisine].recipes.filter((x) => x.course === course)) {
        const onMenu = s.menu.some((m) => m.recipeId === r.id);
        const known = s.knownRecipes.includes(r.id);
        let action: HTMLElement;
        if (onMenu) action = el('div', 'badge ok', t('Auf der Karte'));
        else if (known) action = button('btn small', t('+ Karte'), () => h.onAdd(r.id));
        else {
          const b = button('btn small good', t('Lernen {learnCost}', { learnCost: formatMoney(r.learnCost) }), () => h.onLearn(r.id));
          b.disabled = s.cash < r.learnCost;
          action = b;
        }
        content.append(recipeRow(r, s, [action]));
      }
    }
  };

  const renderIngredients = (s: SimState) => {
    content.append(
      el('div', 'panel-foot', t('Jede Zutatengruppe hat ihren Lieferanten. Bessere Ware hebt die Qualität der Gerichte, die sie nutzen – und den Wareneinsatz.')),
    );
    // Quick choice for all groups at once.
    const quick = el('div', 'supply-quick');
    quick.append(
      el('span', 'supply-quick-label', t('Alle:')),
      button('btn small', t('🥫 Billig'), () => h.onIngredients(0)),
      button('btn small', t('📦 Standard'), () => h.onIngredients(1)),
      button('btn small', t('🌿 Regional'), () => h.onIngredients(2)),
    );
    content.append(quick);
    for (const g of SUPPLY_GROUPS) {
      const info = GROUP_INFO[g];
      const used = groupUse(s, g);
      const sec = el('div', 'panel-section supply-group');
      sec.append(
        el('div', 'row-title', `${info.icon} ${info.name}`),
        el('div', 'row-sub', used ? t('In {n} Gerichten auf der Karte · jetzt: {name}', { n: used, name: supplierOf(s, g).name }) : t('Kein Gericht auf der Karte braucht das gerade')),
      );
      for (const sup of suppliers(g)) {
        const locked = !supplierOpen(s, sup);
        const on = supplierOf(s, g).tier === sup.tier;
        const b = button(`choice ${on ? 'selected' : ''}`, '', () => h.onSupplier(g, sup.tier));
        b.disabled = locked;
        b.setAttribute('aria-pressed', String(on));
        b.append(
          el('div', 'choice-title', `${'★'.repeat(sup.tier + 1)}${'☆'.repeat(3 - sup.tier)} ${sup.name}`),
          el('div', 'choice-sub', t('{note} · Qualität {q} % · Kosten ×{f}', { note: sup.note, q: Math.round(sup.quality * 100), f: num(sup.costFactor) })),
        );
        sec.append(b);
      }
      content.append(sec);
    }
    // Tableware for the whole restaurant (AS-1).
    const ware = el('div', 'panel-section supply-group');
    const cur = (s.tableware ?? 0) as Tier;
    ware.append(el('div', 'row-title', t('🍽 Geschirr')), el('div', 'row-sub', t('Gilt für das ganze Restaurant · jetzt: {name}', { name: TIER_NAMES[cur] ?? '' })));
    for (const tier of [1, 2] as Tier[]) {
      const owned = cur >= tier;
      const open = tierUnlocked(s, tier);
      const b = button(`choice ${owned ? 'selected' : ''}`, '', () => h.onTableware());
      b.disabled = owned || !open || tier !== cur + 1;
      b.append(
        el('div', 'choice-title', `${TIER_MARK[tier]} ${TIER_NAMES[tier]}${owned ? '' : ` · ${formatMoney(TABLEWARE_COST[tier])}`}`),
        el('div', 'choice-sub', open ? tablewareEffect(tier) : unlockHint(tier)),
      );
      ware.append(b);
    }
    content.append(ware);
  };

  const render = (s: SimState) => {
    sim = s;
    const key = `${tab}|${s.menu.map((m) => m.recipeId + m.price + (m.stars ?? '') + ((m.served ?? 0) >= RATE_MIN_SERVED ? 'k' : '')).join()}|${s.staff.length}|${s.knownRecipes.length}|${SUPPLY_GROUPS.map((g) => s.supply[g]).join('')}${s.career.level}|${Math.floor(s.cash / 50)}|${s.special?.recipeId ?? ''}|${specialFreshness(s)}|${s.regulars.map((r) => r.wish?.kind ?? '').join()}|${s.tableware}|${s.rating}|${s.day}`;
    if (key === lastKey) return;
    lastKey = key;
    bar.set(tab);
    content.replaceChildren();
    if (tab === 'menu') renderMenu(s);
    else if (tab === 'recipes') renderRecipes(s);
    else renderIngredients(s);
  };

  return {
    open(s: SimState, initial: Tab = 'menu') {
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
