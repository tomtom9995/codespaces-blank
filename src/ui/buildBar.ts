import { CATALOG, OBJECT_TYPES, type ObjectType } from '../sim/catalog';
import { button, el } from './dom';
import { formatMoney } from './format';

export interface BuildBarHandlers {
  onSelect(type: ObjectType): void;
  onRotate(): void;
  onConfirm(): void;
  onCancel(): void;
  onClose(): void;
}

/** Bottom sheet for build mode: catalog strip + rotate / ✕ / ✓ / Fertig. */
export function mountBuildBar(root: HTMLElement, h: BuildBarHandlers) {
  const sheet = el('div', 'sheet build-sheet hidden');
  const strip = el('div', 'catalog');
  const items = new Map<ObjectType, HTMLButtonElement>();
  for (const type of OBJECT_TYPES) {
    const def = CATALOG[type];
    const b = button('catalog-item', '', () => h.onSelect(type));
    b.append(el('span', 'ci-icon', def.icon), el('span', 'ci-name', def.name), el('span', 'ci-price', formatMoney(def.cost)));
    if (def.ambience) b.append(el('span', 'ci-hint', `✨ +${def.ambience}`));
    items.set(type, b);
    strip.appendChild(b);
  }
  const hint = el('div', 'build-hint', 'Wähle ein Objekt und tippe auf den Boden');
  const actions = el('div', 'build-actions');
  const rotate = button('btn round', '↻', h.onRotate);
  rotate.setAttribute('aria-label', 'Drehen');
  const cancel = button('btn round bad', '✕', h.onCancel);
  cancel.setAttribute('aria-label', 'Abbrechen');
  const confirm = button('btn round good', '✓', h.onConfirm);
  confirm.setAttribute('aria-label', 'Platzieren');
  const close = button('btn', 'Fertig', h.onClose);
  actions.append(close, el('div', 'spacer'), rotate, cancel, confirm);
  sheet.append(strip, hint, actions);
  root.appendChild(sheet);

  return {
    show(visible: boolean) {
      sheet.classList.toggle('hidden', !visible);
    },
    setSelected(type: ObjectType | null) {
      for (const [t, b] of items) b.classList.toggle('selected', t === type);
    },
    setPreview(state: 'none' | 'ok' | 'bad', text: string) {
      hint.textContent = text;
      hint.dataset.state = state;
      confirm.disabled = state !== 'ok';
      cancel.disabled = state === 'none';
      rotate.disabled = state === 'none';
    },
    setAffordable(cash: number) {
      for (const [t, b] of items) b.classList.toggle('poor', CATALOG[t].cost > cash);
    },
  };
}
export type BuildBar = ReturnType<typeof mountBuildBar>;
