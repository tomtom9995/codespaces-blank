import { loc, t } from '../i18n';
import { LOAD_ICON, LOAD_TEXT, loadLevel } from '../sim/load';
import {
  HALF_TEXT,
  MAX_STREAK,
  onDuty,
  PLAN_CYCLE,
  PLAN_ROLES,
  planCoverage,
  planFor,
  planGaps,
  planInfo,
  planTables,
  staffNeed,
  workDays,
  type DayPlan,
} from '../sim/shifts';
import { hoursFactor, WEEKDAYS, weekdayIndex } from '../sim/calendar';
import { CONFIG, type StaffRole } from '../sim/config';
import { CATALOG } from '../sim/catalog';
import { fairWage, nightsLeft, ROLE_NAMES, wantsToQuit } from '../sim/staff';
import type { SimState, Staff } from '../sim/state';
import { button, el } from './dom';
import { formatMoney } from './format';
import { mountSheet } from './sheet';
import { meter, skillStars, tabs } from './tabs';
import { cookLine, signatureLine } from './cookInfo';
import { bioOf } from '../sim/cooks';

const ROLE: Record<StaffRole, { plural: string; icon: string; job: string }> = {
  waiter: { plural: t('Kellner'), icon: '🤵', job: t('Bestellen, Servieren, Kassieren, Abräumen') },
  cook: { plural: t('Köche'), icon: '👨‍🍳', job: t('Kocht am Herd – Können = Qualität & Tempo') },
  host: { plural: t('Empfang'), icon: '💁', job: t('Begrüßt Gäste – sie warten geduldiger') },
  bartender: { plural: t('Bar'), icon: '🍸', job: t('Steht an der Bar – Wartende trinken etwas und bleiben länger') },
  delivery: { plural: t('Lieferdienst'), icon: '🛵', job: t('Nimmt Online-Bestellungen an und packt sie – Können = mehr Bestellungen') },
};

export interface StaffHandlers {
  onHire(candidateId: number, withStove?: boolean): void;
  onFire(id: number): void;
  onRaise(id: number): void;
  /** Opens the staff detail card. */
  onDetails(id: number): void;
  onPlanDay(id: number, weekday: number, plan: DayPlan): void;
  onSuggestPlan(): void;
  onPlanReset(): void;
}

type Tab = 'team' | 'plan' | 'applicants';

function moodText(m: number): string {
  return m >= 0.75 ? t('😄 Super') : m >= 0.5 ? t('🙂 Gut') : m >= 0.3 ? t('😐 Mäßig') : t('😠 Kurz vor der Kündigung');
}

export function mountStaffPanel(root: HTMLElement, h: StaffHandlers) {
  const sheet = mountSheet(root, t('👥 Personal'));
  let tab: Tab = 'team';
  let lastKey = '';
  let sim: SimState | null = null;
  const bar = tabs<Tab>(
    [
      ['team', t('Team')],
      ['plan', t('Wochenplan')],
      ['applicants', t('Bewerber')],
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
      el('div', 'row-title', `${warn ? '⚠ ' : ''}${m.name} ›`),
      el('div', 'row-sub', t('{skill} · {wage}/Tag{fair}', { skill: skillStars(m.skill), wage: formatMoney(m.wage), fair: m.wage < fair ? t(' (unter fair)') : '' })),
    );
    if (m.cook) main.append(el('div', 'row-sub', (sim && (signatureLine(sim, m.cook) ?? cookLine(sim, m.cook))) ?? ''));
    // Firing (with severance) and talks live in the detail card.
    head.append(main, warn ? button('btn small bad', t('💬 Reden'), () => h.onDetails(m.id)) : button('btn small', t('+12 % Lohn'), () => h.onRaise(m.id)));
    const mood = el('div', 'mood-line');
    const left = nightsLeft(m);
    mood.append(
      el('span', 'mood-text', warn ? (left !== null ? t('Will kündigen – noch {left} {n}', { left, n: left === 1 ? t('Nacht') : t('Nächte') }) : t('Denkt an Kündigung')) : moodText(m.morale)),
      meter(m.morale),
    );
    const load = m.load ?? 0;
    const lvl = loadLevel(load);
    const loadLine = el('div', `load-line load-${lvl}`, onDuty(sim!, m) ? t('{n} Auslastung {n2} % – {n3}', { n: LOAD_ICON[lvl], n2: Math.round(load * 100), n3: LOAD_TEXT[lvl] }) : t('⚪ Gerade nicht im Dienst'));
    row.append(head, mood, loadLine);
    return row;
  };

  const renderTeam = (s: SimState) => {
    for (const role of ['waiter', 'cook', 'host', 'bartender', 'delivery'] as const) {
      const r = ROLE[role];
      const members = s.staff.filter((m) => m.role === role);
      const section = el('div', 'panel-section');
      section.append(el('div', 'row-title', `${r.icon} ${r.plural} (${members.length})`), el('div', 'row-sub', r.job));
      if (members.length === 0) section.append(el('div', 'empty-hint', t('Niemand – unter „Bewerber“ einstellen.')));
      for (const m of members) section.append(staffRow(m));
      content.append(section);
    }
    const total = s.staff.reduce((a, m) => a + m.wage, 0);
    content.append(el('div', 'panel-foot', t('Löhne gesamt {total} pro Tag. Faire Löhne und nicht zu viel Arbeit halten die Stimmung hoch.', { total: formatMoney(total) })));
  };

  const renderPlan = (s: SimState) => {
    const today = weekdayIndex(s);
    const tables = planTables(s);
    const grid = el('div', 'plan-grid');
    grid.append(el('div', 'plan-head'));
    WEEKDAYS.forEach((d, wd) => grid.append(el('div', `plan-head${wd === today ? ' today' : ''}`, d)));
    const cafe = s.expansions.annex.kind === 'cafe' ? s.expansions.annex.staffId : undefined;
    for (const role of ['waiter', 'cook', 'host', 'bartender', 'delivery'] as const) {
      for (const m of s.staff.filter((x) => x.role === role && x.id !== cafe)) {
        const name = el('div', 'plan-name', `${ROLE[role].icon}\n${m.name.split(' ')[0]}`);
        name.addEventListener('click', () => h.onDetails(m.id));
        grid.append(name);
        WEEKDAYS.forEach((d, wd) => {
          const p = planFor(m, wd);
          const next = PLAN_CYCLE[(PLAN_CYCLE.indexOf(p) + 1) % PLAN_CYCLE.length]!;
          const b = button(`plan-cell plan-${p}${wd === today ? ' today' : ''}`, planInfo(p).icon, () => h.onPlanDay(m.id, wd, next));
          b.setAttribute('aria-label', `${m.name} ${d}: ${planInfo(p).label}`);
          grid.append(b);
        });
      }
    }
    // Coverage of the busier half against the expected rush.
    for (const role of PLAN_ROLES) {
      grid.append(el('div', 'plan-name plan-need', t('{icon}\nBedarf', { icon: ROLE[role].icon })));
      WEEKDAYS.forEach((_, wd) => {
        const halves = (['early', 'late'] as const).map((half) => ({ have: planCoverage(s, role, wd, half), need: staffNeed(s, role, wd, half, tables) }));
        const worst = halves.reduce((a, b) => (b.have - b.need < a.have - a.need ? b : a));
        grid.append(el('div', `plan-cov ${worst.have < worst.need ? 'bad' : 'ok'}${wd === today ? ' today' : ''}`, `${worst.have}/${worst.need}`));
      });
    }
    content.append(
      el('div', 'panel-foot', t('Tippe ein Feld: 🕘 ganztags → 🌅 früh → 🌙 spät → 🏠 frei. Der Plan gilt jede Woche, bis du ihn änderst. Freie Tage kosten keinen Lohn.')),
      grid,
    );
    const gaps = planGaps(s, tables);
    const notes = el('div', 'plan-notes');
    // One line per role: which days (and halves) are short.
    for (const role of PLAN_ROLES) {
      const mine = gaps.filter((g) => g.role === role);
      if (mine.length === 0) continue;
      const days = WEEKDAYS.map((d, wd) => {
        const g = mine.filter((x) => x.weekday === wd);
        if (g.length === 0) return '';
        return g.length === 2 ? d : `${d} ${HALF_TEXT[g[0]!.half]}`;
      }).filter(Boolean);
      const missing = Math.max(...mine.map((g) => g.need - g.have));
      const none = mine.some((g) => g.have === 0);
      notes.append(
        el(
          'div',
          'report-sub bad',
          t('⚠ {n} {plural}: {n2}{fehlen} – Gäste warten länger. Mehr Leute einplanen oder einstellen.', { n: none ? t('Keine') : t('Zu wenig'), plural: ROLE[role].plural, n2: days.join(', '), fehlen: none ? '' : t(' (bis zu {missing} fehlen)', { missing }) }),
        ),
      );
    }
    const tired = s.staff.filter((m) => m.id !== cafe && workDays(m) === 7).map((m) => m.name.split(' ')[0]);
    if (tired.length > 0) {
      notes.append(el('div', 'report-sub', t('😓 Ohne freien Tag: {n}. Nach {mAX_STREAK} Tagen am Stück sinkt die Stimmung, ein freier Tag hebt sie.', { n: tired.join(', '), mAX_STREAK: MAX_STREAK })));
    }
    if (gaps.length === 0 && tired.length === 0) notes.append(el('div', 'report-sub good', t('✅ Alle Schichten besetzt, jeder hat frei.')));
    const weekly = s.staff.reduce((a, m) => a + WEEKDAYS.reduce((b, _, wd) => b + m.wage * planInfo(planFor(m, wd)).wage, 0), 0) * hoursFactor(s);
    notes.append(el('div', 'row-sub', t('Löhne laut Plan: {weekly} pro Woche.', { weekly: formatMoney(weekly) })));
    const actions = el('div', 'select-actions');
    actions.append(button('btn good', t('✨ Plan vorschlagen'), () => h.onSuggestPlan()), button('btn', t('↺ Alle ganztags'), () => h.onPlanReset()));
    content.append(notes, actions);
  };

  const renderApplicants = (s: SimState) => {
    content.append(el('div', 'panel-foot', t('Jeden Morgen kommen neue Bewerbungen. Mehr Können = schneller und bessere Qualität.')));
    for (const role of ['waiter', 'cook', 'host', 'bartender', 'delivery'] as const) {
      const r = ROLE[role];
      content.append(el('div', 'section-title', `${r.icon} ${ROLE_NAMES[role]}`));
      const list = s.candidates.filter((c) => c.role === role);
      if (list.length === 0) content.append(el('div', 'empty-hint', t('Heute keine Bewerbungen mehr.')));
      const full = s.staff.filter((m) => m.role === role).length >= CONFIG.maxStaffPerRole;
      // A new cook needs a stove of their own: offer it right here.
      const needsStove = role === 'cook' && s.objects.filter((o) => o.type === 'stove').length <= s.staff.filter((m) => m.role === 'cook').length;
      if (needsStove && list.length > 0) {
        content.append(el('div', 'row-sub', t('🔥 Alle Herde sind belegt – ein neuer Koch braucht einen eigenen Herd ({cost}).', { cost: formatMoney(CATALOG.stove.cost) })));
      }
      for (const c of list) {
        const row = el('div', 'row dish-row');
        const main = el('div', 'row-main');
        main.append(el('div', 'row-title', c.name), el('div', 'row-sub', t('{skill} · möchte {wage}/Tag', { skill: skillStars(c.skill), wage: formatMoney(c.wage) })));
        if (c.cook) main.append(el('div', 'row-sub', cookLine(s, c.cook)));
        // A cook from the pool brings a story (P5b): where from and one quirk.
        const bio = bioOf(c.cook);
        if (bio) main.append(el('div', 'row-sub bio-line', `${loc(bio.origin)} · ${loc(bio.quirk)}`));
        const hire = button(`btn small ${needsStove ? '' : 'good'}`, needsStove ? t('Nur einstellen') : t('Einstellen'), () => h.onHire(c.id));
        hire.disabled = full;
        row.append(main, hire);
        content.append(row);
        if (needsStove) {
          const both = button('btn small good wide', t('Einstellen + Herd ({cost})', { cost: formatMoney(CATALOG.stove.cost) }), () => h.onHire(c.id, true));
          both.disabled = full || s.cash < CATALOG.stove.cost + c.wage;
          content.append(both);
        }
      }
    }
  };

  const render = (s: SimState) => {
    sim = s;
    const key = `${tab}|${weekdayIndex(s)}|${planTables(s)}|${s.staff.map((m) => `${m.id}:${m.skill}:${m.wage}:${Math.round(m.morale * 20)}:${Math.round((m.load ?? 0) * 20)}:${onDuty(s, m)}:${m.shift}:${m.week?.join('')}:${m.cook?.signature ?? ''}`).join()}|${s.candidates.map((c) => c.id).join()}`;
    if (key === lastKey) return;
    lastKey = key;
    bar.set(tab);
    content.replaceChildren();
    if (tab === 'team') renderTeam(s);
    else if (tab === 'plan') renderPlan(s);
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
