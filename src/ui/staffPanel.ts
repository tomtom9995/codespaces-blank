import { LOAD_ICON, LOAD_TEXT, loadLevel } from '../sim/load';
import { onDuty } from '../sim/shifts';
import { CONFIG, type StaffRole } from '../sim/config';
import { fairWage, nightsLeft, ROLE_NAMES, wantsToQuit } from '../sim/staff';
import type { SimState, Staff } from '../sim/state';
import { button, el } from './dom';
import { formatMoney } from './format';
import { mountSheet } from './sheet';
import { meter, skillStars, tabs } from './tabs';

const ROLE: Record<StaffRole, { plural: string; icon: string; job: string }> = {
  waiter: { plural: 'Kellner', icon: '🤵', job: 'Bestellen, Servieren, Kassieren, Abräumen' },
  cook: { plural: 'Köche', icon: '👨‍🍳', job: 'Kocht am Herd – Können = Qualität & Tempo' },
  host: { plural: 'Empfang', icon: '💁', job: 'Begrüßt Gäste – sie warten geduldiger' },
  bartender: { plural: 'Bar', icon: '🍸', job: 'Steht an der Bar – Wartende trinken etwas und bleiben länger' },
  delivery: { plural: 'Lieferdienst', icon: '🛵', job: 'Nimmt Online-Bestellungen an und packt sie – Können = mehr Bestellungen' },
};

export interface StaffHandlers {
  onHire(candidateId: number): void;
  onFire(id: number): void;
  onRaise(id: number): void;
  /** Opens the staff detail card. */
  onDetails(id: number): void;
}

type Tab = 'team' | 'applicants';

function moodText(m: number): string {
  return m >= 0.75 ? '😄 Super' : m >= 0.5 ? '🙂 Gut' : m >= 0.3 ? '😐 Mäßig' : '😠 Kurz vor der Kündigung';
}

export function mountStaffPanel(root: HTMLElement, h: StaffHandlers) {
  const sheet = mountSheet(root, '👥 Personal');
  let tab: Tab = 'team';
  let lastKey = '';
  let sim: SimState | null = null;
  const bar = tabs<Tab>(
    [
      ['team', 'Team'],
      ['applicants', 'Bewerber'],
    ],
    (t) => {
      tab = t;
      lastKey = '';
      if (sim) render(sim);
    },
  );
  const content = el('div', 'tab-content');
  sheet.body.append(bar.el, content);

  const staffRow = (m: Staff) => {
    const row = el('div', 'staff-row');
    const head = el('div', 'row');
    const main = el('div', 'row-main');
    const fair = fairWage(m.role, m.skill);
    // Tapping the name opens the detail card.
    main.classList.add('tappable');
    main.addEventListener('click', () => h.onDetails(m.id));
    const warn = wantsToQuit(m);
    if (warn) row.classList.add('quit-warn');
    main.append(
      el('div', 'row-title', `${warn ? '⚠️ ' : ''}${m.name} ›`),
      el('div', 'row-sub', `${skillStars(m.skill)} · ${formatMoney(m.wage)}/Tag${m.wage < fair ? ' (unter fair)' : ''}`),
    );
    // Firing (with severance) and talks live in the detail card.
    head.append(main, warn ? button('btn small bad', '💬 Reden', () => h.onDetails(m.id)) : button('btn small', '+12 % Lohn', () => h.onRaise(m.id)));
    const mood = el('div', 'mood-line');
    const left = nightsLeft(m);
    mood.append(
      el('span', 'mood-text', warn ? (left !== null ? `Will kündigen – noch ${left} ${left === 1 ? 'Nacht' : 'Nächte'}` : 'Denkt an Kündigung') : moodText(m.morale)),
      meter(m.morale),
    );
    const load = m.load ?? 0;
    const lvl = loadLevel(load);
    const loadLine = el('div', `load-line load-${lvl}`, onDuty(sim!, m) ? `${LOAD_ICON[lvl]} Auslastung ${Math.round(load * 100)} % – ${LOAD_TEXT[lvl]}` : '⚪ Gerade nicht im Dienst');
    row.append(head, mood, loadLine);
    return row;
  };

  const renderTeam = (s: SimState) => {
    for (const role of ['waiter', 'cook', 'host', 'bartender', 'delivery'] as const) {
      const r = ROLE[role];
      const members = s.staff.filter((m) => m.role === role);
      const section = el('div', 'panel-section');
      section.append(el('div', 'row-title', `${r.icon} ${r.plural} (${members.length})`), el('div', 'row-sub', r.job));
      if (members.length === 0) section.append(el('div', 'empty-hint', 'Niemand – unter „Bewerber“ einstellen.'));
      for (const m of members) section.append(staffRow(m));
      content.append(section);
    }
    const total = s.staff.reduce((a, m) => a + m.wage, 0);
    content.append(el('div', 'panel-foot', `Löhne gesamt ${formatMoney(total)} pro Tag. Faire Löhne und nicht zu viel Arbeit halten die Stimmung hoch.`));
  };

  const renderApplicants = (s: SimState) => {
    content.append(el('div', 'panel-foot', 'Jeden Morgen kommen neue Bewerbungen. Mehr Können = schneller und bessere Qualität.'));
    for (const role of ['waiter', 'cook', 'host', 'bartender', 'delivery'] as const) {
      const r = ROLE[role];
      content.append(el('div', 'section-title', `${r.icon} ${ROLE_NAMES[role]}`));
      const list = s.candidates.filter((c) => c.role === role);
      if (list.length === 0) content.append(el('div', 'empty-hint', 'Heute keine Bewerbungen mehr.'));
      const full = s.staff.filter((m) => m.role === role).length >= CONFIG.maxStaffPerRole;
      for (const c of list) {
        const row = el('div', 'row dish-row');
        const main = el('div', 'row-main');
        main.append(el('div', 'row-title', c.name), el('div', 'row-sub', `${skillStars(c.skill)} · möchte ${formatMoney(c.wage)}/Tag`));
        const hire = button('btn small good', 'Einstellen', () => h.onHire(c.id));
        hire.disabled = full;
        row.append(main, hire);
        content.append(row);
      }
    }
  };

  const render = (s: SimState) => {
    sim = s;
    const key = `${tab}|${s.staff.map((m) => `${m.id}:${m.skill}:${m.wage}:${Math.round(m.morale * 20)}:${Math.round((m.load ?? 0) * 20)}:${onDuty(s, m)}`).join()}|${s.candidates.map((c) => c.id).join()}`;
    if (key === lastKey) return;
    lastKey = key;
    bar.set(tab);
    content.replaceChildren();
    if (tab === 'team') renderTeam(s);
    else renderApplicants(s);
  };

  return {
    open(s: SimState, initial: Tab = 'team') {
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
