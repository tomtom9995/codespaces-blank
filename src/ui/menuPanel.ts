import { COURSES, COURSE_NAMES, INGREDIENTS, type Recipe } from '../sim/content';
import { MAX_MENU_ITEMS, portionCost, priceFactor, recipeOf } from '../sim/menu';
import type { SimState } from '../sim/state';
import { SEASON_INFO, season } from '../sim/calendar';
import { SPECIAL, activeSpecial, specialFreshness } from '../sim/special';
import { CUISINES } from '../sim/content';
import { button, el } from './dom';
import { formatMoney, formatMoneyExact } from './format';
import { mountSheet } from './sheet';
import { skillStars, tabs } from './tabs';

export interface MenuHandlers {
  onPrice(dish: string, price: number): void;
  onRemove(id: string): void;
  onAdd(id: string): void;
  onLearn(id: string): void;
  onIngredients(level: number): void;
  onSpecial(id: string | null): void;
}

type Tab = 'menu' | 'recipes' | 'ingredients';

/** Speisekarte: current menu with prices, recipe book, ingredient quality. */
/** Seasonal dishes: in season or when they come back. */
function seasonTag(s: SimState, r: Recipe): string {
  if (!r.season) return '';
  const info = SEASON_INFO[r.season];
  return r.season === season(s) ? ` · ${info.icon} Saison!` : ` · ⛔ nur im ${info.name}`;
}

export function mountMenuPanel(root: HTMLElement, h: MenuHandlers) {
  const sheet = mountSheet(root, '📋 Speisekarte');
  let tab: Tab = 'menu';
  let lastKey = '';
  let sim: SimState | null = null;
  const bar = tabs<Tab>(
    [
      ['menu', 'Karte'],
      ['recipes', 'Rezepte'],
      ['ingredients', 'Zutaten'],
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
        `${r.course === 'drink' ? 'Getränk' : `Schwierigkeit ${skillStars(r.difficulty)}`} · Einsatz ${formatMoneyExact(portionCost(s, r.id))}${seasonTag(s, r)}`,
      ),
    );
    row.append(main, ...right);
    return row;
  };

  const renderSpecial = (s: SimState) => {
    const current = activeSpecial(s);
    const fresh = specialFreshness(s);
    content.append(el('div', 'section-title', '⭐ Tagesgericht'));
    content.append(
      el(
        'div',
        'panel-foot',
        current
          ? `${recipeOf(s, current)?.name ?? ''}: ${Math.round((1 - SPECIAL.price) * 100)} % günstiger, wird viel öfter bestellt. ${fresh >= 1 ? '🆕 Neu – lockt zusätzliche Gäste.' : fresh > 0 ? '⏳ Der Reiz lässt nach – bald mal wechseln.' : '😴 Kennt jeder schon – wechsle es, dann kommen wieder mehr Gäste.'}`
          : `Ein Gericht ${Math.round((1 - SPECIAL.price) * 100)} % günstiger anbieten: wird viel öfter bestellt und lockt ein paar Tage lang zusätzliche Gäste.`,
      ),
    );
    for (const r of s.regulars) {
      if (r.wish?.kind !== 'special') continue;
      const d = recipeOf(s, r.wish.recipe);
      if (d) content.append(el('div', 'panel-foot', `${r.icon} ${r.name} hätte gern ${d.icon} ${d.name} als Tagesgericht`));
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
    content.append(chips);
  };

  const renderMenu = (s: SimState) => {
    content.append(el('div', 'panel-foot', `${s.menu.length} von ${MAX_MENU_ITEMS} Plätzen auf der Karte`));
    renderSpecial(s);
    for (const course of COURSES) {
      const items = s.menu.filter((m) => recipeOf(s, m.recipeId)?.course === course);
      content.append(el('div', 'section-title', COURSE_NAMES[course]));
      if (items.length === 0) {
        content.append(el('div', 'empty-hint', 'Nichts auf der Karte – Gäste vermissen das.'));
        continue;
      }
      for (const m of items) {
        const r = recipeOf(s, m.recipeId);
        if (!r) continue;
        const f = priceFactor(s, m);
        const row = el('div', 'row dish-row');
        const main = el('div', 'row-main');
        const mood = f > 1.3 ? 'Zu teuer' : f > 1.08 ? 'Etwas teuer' : f < 0.85 ? 'Sehr günstig' : 'Fair';
        const sub = el('div', 'row-sub', `Fair ${formatMoney(r.basePrice)} · ${mood}${seasonTag(s, r)}`);
        sub.dataset.mood = r.season && r.season !== season(s) ? 'warn' : f > 1.3 ? 'bad' : f > 1.08 ? 'warn' : 'ok';
        main.append(el('div', 'row-title', `${activeSpecial(s) === r.id ? '⭐ ' : ''}${r.icon} ${r.name}`), sub);
        const minus = button('btn round small-round', '−', () => h.onPrice(r.id, m.price - 0.5));
        const plus = button('btn round small-round', '+', () => h.onPrice(r.id, m.price + 0.5));
        minus.setAttribute('aria-label', `${r.name} billiger`);
        plus.setAttribute('aria-label', `${r.name} teurer`);
        const del = button('btn round small-round ghost', '🗑️', () => h.onRemove(r.id));
        del.setAttribute('aria-label', `${r.name} von der Karte nehmen`);
        const price = el('div', 'price', m.price.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: m.price % 1 ? 2 : 0 }));
        row.append(main, minus, price, plus, del);
        content.append(row);
      }
    }
  };

  const renderRecipes = (s: SimState) => {
    content.append(
      el('div', 'panel-foot', 'Schwierige Rezepte brauchen geübte Köche. Gelernte Rezepte kannst du jederzeit auf die Karte setzen.'),
    );
    for (const course of COURSES) {
      content.append(el('div', 'section-title', COURSE_NAMES[course]));
      for (const r of CUISINES[s.setup.cuisine].recipes.filter((x) => x.course === course)) {
        const onMenu = s.menu.some((m) => m.recipeId === r.id);
        const known = s.knownRecipes.includes(r.id);
        let action: HTMLElement;
        if (onMenu) action = el('div', 'badge ok', 'Auf der Karte');
        else if (known) action = button('btn small', '+ Karte', () => h.onAdd(r.id));
        else {
          const b = button('btn small good', `Lernen ${formatMoney(r.learnCost)}`, () => h.onLearn(r.id));
          b.disabled = s.cash < r.learnCost;
          action = b;
        }
        content.append(recipeRow(r, s, [action]));
      }
    }
  };

  const renderIngredients = (s: SimState) => {
    content.append(
      el('div', 'panel-foot', 'Bessere Zutaten heben die Qualität jedes Gerichts – und den Wareneinsatz.'),
    );
    INGREDIENTS.forEach((lvl, i) => {
      const b = button(`choice ${s.ingredientLevel === i ? 'selected' : ''}`, '', () => h.onIngredients(i));
      b.append(
        el('div', 'choice-title', `${['🥫', '🥕', '🌟'][i]} ${lvl.name}`),
        el('div', 'choice-sub', `Qualität ${Math.round(lvl.quality * 100)} % · Kosten ×${lvl.costFactor.toLocaleString('de-DE')}`),
      );
      content.append(b);
    });
  };

  const render = (s: SimState) => {
    sim = s;
    const key = `${tab}|${s.menu.map((m) => m.recipeId + m.price).join()}|${s.knownRecipes.length}|${s.ingredientLevel}|${Math.floor(s.cash / 50)}|${s.special?.recipeId ?? ''}|${specialFreshness(s)}|${s.regulars.map((r) => r.wish?.kind ?? '').join()}`;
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
