import { t } from '../i18n';
import { FIXTURE_TYPES } from '../sim/catalog';
import { CATALOG, CATEGORY_NAMES, OBJECT_TYPES, type Category, type ObjectType } from '../sim/catalog';
import { SETS, setCost, type SetId } from '../sim/world';
import { button, el } from './dom';
import { formatMoney } from './format';

export type BuildItem = { kind: 'set'; id: SetId } | { kind: 'object'; type: ObjectType };

export function itemKey(item: BuildItem): string {
  return item.kind === 'set' ? `set:${item.id}` : item.type;
}

export function itemCost(item: BuildItem): number {
  return item.kind === 'set' ? setCost(item.id) : CATALOG[item.type].cost;
}

export function itemName(item: BuildItem): string {
  return item.kind === 'set' ? SETS[item.id].name : CATALOG[item.type].name;
}

export interface BuildBarHandlers {
  onSelect(item: BuildItem): void;
  onRotate(): void;
  onUndo(): void;
  /** Tidy up: tables in rows, decor along the walls. */
  onTidy(): void;
  onClose(): void;
}

const CATEGORIES: Category[] = ['seating', 'kitchen', 'decor'];

/** Bottom sheet for build mode: category tabs, item strip, undo / rotate / done. */
export function mountBuildBar(root: HTMLElement, h: BuildBarHandlers) {
  const sheet = el('div', 'sheet build-sheet hidden');
  const cats = el('div', 'tabs build-cats');
  const strip = el('div', 'catalog');
  const items = new Map<string, { btn: HTMLButtonElement; item: BuildItem }>();
  let category: Category = 'seating';

  const catButtons = new Map<Category, HTMLButtonElement>();
  for (const c of CATEGORIES) {
    const b = button('tab', CATEGORY_NAMES[c], () => {
      category = c;
      renderStrip();
    });
    catButtons.set(c, b);
    cats.append(b);
  }

  const makeItem = (item: BuildItem): HTMLButtonElement => {
    const icon = item.kind === 'set' ? SETS[item.id].icon : CATALOG[item.type].icon;
    const hint = item.kind === 'set' ? SETS[item.id].hint : (CATALOG[item.type].hint ?? '');
    const b = button('catalog-item', '', () => h.onSelect(item));
    if (item.kind === 'set') b.classList.add('is-set');
    b.append(
      el('span', 'ci-icon', item.kind === 'set' ? `${icon}🪑` : icon),
      el('span', 'ci-name', itemName(item)),
      el('span', 'ci-price', formatMoney(itemCost(item))),
      el('span', 'ci-hint', hint),
    );
    return b;
  };

  const renderStrip = () => {
    for (const [c, b] of catButtons) b.classList.toggle('active', c === category);
    strip.replaceChildren();
    items.clear();
    const list: BuildItem[] = [];
    if (category === 'seating') list.push({ kind: 'set', id: 'set4' }, { kind: 'set', id: 'set2' });
    // Tables and chairs only come as sets (table with matching chairs).
    const setOnly = new Set<string>(['table2', 'table4', 'chair', ...FIXTURE_TYPES]);
    for (const t of OBJECT_TYPES) if (CATALOG[t].category === category && !setOnly.has(t) && !CATALOG[t].retired) list.push({ kind: 'object', type: t });
    for (const it of list) {
      const btn = makeItem(it);
      items.set(itemKey(it), { btn, item: it });
      strip.append(btn);
    }
    api.setSelected(selected);
    api.setAffordable(cash);
  };

  const hint = el('div', 'build-hint', '');
  const actions = el('div', 'build-actions');
  const undo = button('btn', t('↶ Zurück'), h.onUndo);
  undo.setAttribute('aria-label', t('Rückgängig'));
  const rotate = button('btn round', '↻', h.onRotate);
  rotate.setAttribute('aria-label', t('Drehen'));
  const close = button('btn good', t('Fertig'), h.onClose);
  const tidy = button('btn', t('🧹 Aufräumen'), h.onTidy);
  tidy.title = t('Tische platzsparend in Reihen stellen, Deko an die Wände');
  actions.append(undo, tidy, el('div', 'spacer'), rotate, close);
  sheet.append(cats, strip, hint, actions);
  root.appendChild(sheet);

  let selected: BuildItem | null = null;
  let cash = 0;
  const api = {
    show(visible: boolean) {
      sheet.classList.toggle('hidden', !visible);
      if (visible) renderStrip();
    },
    setSelected(item: BuildItem | null) {
      selected = item;
      const key = item ? itemKey(item) : '';
      for (const [k, v] of items) v.btn.classList.toggle('selected', k === key);
    },
    setHint(text: string, state: 'none' | 'ok' | 'bad' = 'none') {
      hint.textContent = text;
      hint.dataset.state = state;
    },
    setUndo(enabled: boolean) {
      undo.disabled = !enabled;
    },
    setAffordable(value: number) {
      cash = value;
      for (const v of items.values()) v.btn.classList.toggle('poor', itemCost(v.item) > value);
    },
  };
  return api;
}
export type BuildBar = ReturnType<typeof mountBuildBar>;
