import { CONFIG, type StaffRole } from '../sim/config';
import type { SimState } from '../sim/state';
import { button, el } from './dom';
import { formatMoney } from './format';
import { mountSheet } from './sheet';

const ROLE: Record<StaffRole, { name: string; plural: string; icon: string; job: string }> = {
  waiter: { name: 'Kellner', plural: 'Kellner', icon: '🤵', job: 'Bestellungen, Servieren, Kassieren, Abräumen' },
  cook: { name: 'Koch', plural: 'Köche', icon: '👨‍🍳', job: 'Kocht am Herd' },
};

export function mountStaffPanel(
  root: HTMLElement,
  h: { onHire(role: StaffRole): void; onFire(id: number): void },
) {
  const sheet = mountSheet(root, '👥 Personal');
  let lastKey = '';
  const render = (sim: SimState) => {
    const key = sim.staff.map((s) => s.id).join(',');
    if (key === lastKey) return;
    lastKey = key;
    sheet.body.replaceChildren();
    for (const role of ['waiter', 'cook'] as const) {
      const r = ROLE[role];
      const members = sim.staff.filter((s) => s.role === role);
      const section = el('div', 'panel-section');
      const head = el('div', 'row');
      const title = el('div', 'row-main');
      title.append(
        el('div', 'row-title', `${r.icon} ${r.plural} (${members.length})`),
        el('div', 'row-sub', `${r.job} · ${formatMoney(CONFIG.wages[role])} pro Tag`),
      );
      const hire = button('btn good', '+ Einstellen', () => h.onHire(role));
      hire.disabled = members.length >= CONFIG.maxStaffPerRole;
      head.append(title, hire);
      section.append(head);
      members.forEach((m, i) => {
        const row = el('div', 'row sub-row');
        row.append(el('div', 'row-main', `${r.name} ${i + 1}`), button('btn small', 'Entlassen', () => h.onFire(m.id)));
        section.append(row);
      });
      sheet.body.append(section);
    }
    const total = sim.staff.reduce((s, m) => s + CONFIG.wages[m.role], 0);
    sheet.body.append(
      el('div', 'panel-foot', `Löhne gesamt: ${formatMoney(total)} pro Tag · Miete ${formatMoney(CONFIG.rentPerDay)}`),
    );
  };
  return {
    open(sim: SimState) {
      lastKey = '';
      render(sim);
      sheet.open();
    },
    refresh(sim: SimState) {
      if (sheet.isOpen) render(sim);
    },
    close: () => sheet.close(),
    get isOpen() {
      return sheet.isOpen;
    },
  };
}
