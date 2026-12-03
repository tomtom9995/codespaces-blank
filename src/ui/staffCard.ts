import { t } from '../i18n';
import { planFor, planInfo, SHIFT_INFO, shiftHours, todayPlan, type Shift } from '../sim/shifts';
import { WEEKDAYS } from '../sim/calendar';
import { formatHour } from '../sim/calendar';
import { courseBlocked, coursesFor } from '../sim/training';
import { CONFIG } from '../sim/config';
import { moraleForecast } from '../sim/economy';
import { QUIT, fairWage, nightsLeft, ROLE_NAMES, severance, talkChance, taskText, wantsToQuit, type TalkAction } from '../sim/staff';
import type { SimState, Staff } from '../sim/state';
import { button, el } from './dom';
import { formatMoney, formatSigned } from './format';
import { mountSheet } from './sheet';
import { meter, skillStars } from './tabs';
import { cookBlock } from './cookInfo';

export interface StaffCardHandlers {
  onRaise(id: number): void;
  onBreak(id: number): void;
  onFire(id: number): void;
  onTalk(id: number, action: TalkAction): void;
  onFollow(id: number): void;
  onCourse(id: number, course: string): void;
  onShift(id: number, shift: Shift): void;
}

const ROLE_ICON = { waiter: '🤵', cook: '👨‍🍳', host: '💁', bartender: '🍸', delivery: '🛵' } as const;

function moodText(m: number): string {
  return m >= 0.75 ? t('😄 Super') : m >= 0.5 ? t('🙂 Gut') : m >= 0.3 ? t('😐 Mäßig') : t('😠 Kurz vor der Kündigung');
}

/** Detail card for one staff member: skill, mood with reasons, current task, actions. */
export function mountStaffCard(root: HTMLElement, h: StaffCardHandlers) {
  const sheet = mountSheet(root, t('👤 Personal'), () => (id = 0));
  let id = 0;
  let lastKey = '';
  let fireArmed = false;

  const render = (s: SimState) => {
    const m = s.staff.find((x) => x.id === id);
    if (!m) {
      sheet.close();
      return;
    }
    const reasons = moraleForecast(s, m);
    const key = [m.shift, m.week?.join(), m.sick, m.trainings.join(), m.trainingDays, m.trainingPending, Math.round(s.cash / 100), m.skill, m.xp, m.wage, Math.round(m.morale * 50), m.doneToday, m.breakTicks > 0, m.breakUsed, taskText(s, m), fireArmed, m.talkedDay, m.offDay, m.unhappyNights, s.expansions.annex.staffId, reasons.map((r) => r.label).join()].join('|');
    if (key === lastKey) return;
    lastKey = key;
    sheet.setTitle(`${ROLE_ICON[m.role]} ${m.name}`);
    sheet.body.replaceChildren(...content(s, m, reasons));
  };

  const content = (s: SimState, m: Staff, reasons: ReturnType<typeof moraleForecast>): HTMLElement[] => {
    const fair = fairWage(m.role, m.skill);
    const out: HTMLElement[] = [];

    // Portrait, role, skill and experience.
    const need = 25 * m.skill;
    const skill = el('div', 'card-block');
    const head = el('div', 'staff-head');
    const info = el('div', 'staff-head-info');
    info.append(el('div', 'row-title', `${ROLE_NAMES[m.role]} · ${skillStars(m.skill)}`));
    if (m.sick) info.append(el('div', 'row-sub bad-text', t('🤒 Heute krankgemeldet (Lohn läuft weiter)')));
    if (s.expansions.annex.kind === 'cafe' && s.expansions.annex.staffId === m.id) info.append(el('div', 'row-sub', t('☕ Arbeitet im Café nebenan (🏢 Ausbau)')));
    head.append(portrait(m), info);
    skill.append(head);
    if (m.skill < 5) {
      const xp = el('div', 'mood-line');
      xp.append(el('span', 'mood-text', t('Erfahrung {xp}/{need}', { xp: m.xp, need })), meter(m.xp / need));
      skill.append(xp, el('div', 'row-sub', t('Noch {xp} Handgriffe bis {n}', { xp: need - m.xp, n: '★'.repeat(m.skill + 1) })));
    } else skill.append(el('div', 'row-sub', t('Meisterklasse – höchstes Können')));
    out.push(skill);
    if (m.cook) out.push(cookBlock(s, m.cook));

    // What they do right now.
    const now = el('div', 'card-block');
    now.append(el('div', 'section-title', t('Gerade')), el('div', 'card-task', taskText(s, m)));
    now.append(el('div', 'row-sub', t('Heute {doneToday} Aufgaben erledigt', { doneToday: m.doneToday })));
    out.push(now);

    // Mood and why.
    const mood = el('div', 'card-block');
    const line = el('div', 'mood-line');
    line.append(el('span', 'mood-text', moodText(m.morale)), meter(m.morale));
    mood.append(el('div', 'section-title', t('Stimmung')), line);
    const list = el('ul', 'reasons');
    for (const r of reasons) {
      const li = el('li', r.delta > 0.005 ? 'good' : r.delta < -0.005 ? 'bad' : '');
      li.append(el('span', '', r.label), el('span', 'reason-delta', r.delta > 0.005 ? '▲' : r.delta < -0.005 ? '▼' : '•'));
      list.append(li);
    }
    const total = reasons.reduce((a, r) => a + r.delta, 0);
    const left = nightsLeft(m);
    mood.append(
      list,
      el('div', 'row-sub', (total >= 0 ? t('Über Nacht: Stimmung steigt') : t('Über Nacht: Stimmung sinkt')) + (m.morale + total < QUIT.critical ? ((left ?? QUIT.nights) === 1 ? t(' – kündigt nach 1 schlechten Nacht!') : t(' – kündigt nach {n} schlechten Nächten!', { n: left ?? QUIT.nights })) : '')),
    );
    // Talk: the reaction before someone hands in their notice.
    const talk = el('div', `talk-box${wantsToQuit(m) ? ' warn' : ''}`);
    if (wantsToQuit(m)) talk.append(el('div', 'row-title', t('⚠ {name} denkt an Kündigung', { name: m.name })));
    const talkBtn = button('btn', t('💬 Gespräch (Chance {m} %)', { m: Math.round(talkChance(m) * 100) }), () => h.onTalk(m.id, 'talk'));
    talkBtn.disabled = m.talkedDay === s.day;
    if (talkBtn.disabled) talkBtn.textContent = t('💬 Heute schon gesprochen');
    const offBtn = button('btn', t('🌴 Morgen frei geben'), () => h.onTalk(m.id, 'dayOff'));
    offBtn.disabled = (m.offDay ?? -1) >= s.day;
    if (offBtn.disabled) offBtn.textContent = t('🌴 Freier Tag ist vergeben');
    talk.append(talkBtn, offBtn);
    mood.append(talk, el('div', 'row-sub', t('Ein freier Tag hilft sicher – die Person fehlt dann aber einen Tag.')));
    out.push(mood);

    // Pay.
    out.push(
      el(
        'div',
        'report-line',
        t('Lohn {wage}/Tag · fair {fair} ({wage2})', { wage: formatMoney(m.wage), fair: formatMoney(fair), wage2: formatSigned(m.wage - fair) }),
      ),
    );

    // Shift plan.
    const shiftBlock = el('div', 'card-block');
    shiftBlock.append(el('div', 'section-title', t('🗓 Schicht')));
    const week = WEEKDAYS.map((_, wd) => planFor(m, wd));
    const uniform = week.every((p) => p === week[0]) ? week[0] : null;
    if (!uniform) {
      shiftBlock.append(el('div', 'week-strip', WEEKDAYS.map((d, wd) => `${d} ${planInfo(week[wd]!).icon}`).join('  ')));
    }
    const shifts = el('div', 'select-actions');
    for (const sh of ['full', 'early', 'late'] as const) {
      const [from, to] = shiftHours(s, sh);
      const b = button(`btn small ${uniform === sh ? 'active' : ''}`, `${SHIFT_INFO[sh].icon} ${SHIFT_INFO[sh].label}`, () => h.onShift(m.id, sh));
      b.title = `${formatHour(from)}–${formatHour(Math.min(to, s.hours.close))}`;
      shifts.append(b);
    }
    const today = todayPlan(s, m);
    const hours = today === 'off' ? t('Heute frei') : (([a, b]) => t('Heute {a}–{close} Uhr', { a: formatHour(a), close: formatHour(Math.min(b, s.hours.close)) }))(shiftHours(s, today));
    shiftBlock.append(
      shifts,
      el(
        'div',
        'row-sub',
        t('{hours} · Antippen setzt die Schicht für alle Tage. Einzelne Tage und freie Tage: Personal › Wochenplan. Halbe Schichten kosten 60 % Lohn.', { hours }),
      ),
    );
    out.push(shiftBlock);

    // Training pyramid: top tier first, like a pyramid.
    const edu = el('div', 'card-block');
    edu.append(el('div', 'section-title', t('🎓 Weiterbildung')));
    const pyramid = el('div', 'pyramid');
    for (const c of [...coursesFor(m.role)].reverse()) {
      const done = m.trainings.includes(c.id);
      const running = m.trainingCourse === c.id;
      const why = courseBlocked(s, m, c);
      const tier = el('div', `pyramid-tier tier${c.tier}${done ? ' done' : running ? ' running' : why ? ' locked' : ' open'}`);
      const label = el('div', 'tier-label');
      label.append(
        el('span', 'tier-name', `${done ? '✅' : c.icon} ${c.name}`),
        el('span', 'tier-effect', c.effect),
      );
      tier.append(label);
      if (running) {
        tier.append(el('span', 'tier-state', m.trainingPending ? t('ab morgen') : t('noch {n} T.', { n: m.trainingDays })));
      } else if (!done) {
        const b = button('btn small', `${formatMoney(c.cost)}${c.days ? ` · ${c.days} T.` : ''}`, () => h.onCourse(m.id, c.id));
        b.disabled = why !== null;
        if (why) b.title = why;
        tier.append(b);
        if (why && why !== t('Abgeschlossen')) tier.append(el('span', 'tier-why', why));
      }
      pyramid.append(tier);
    }
    edu.append(pyramid, el('div', 'row-sub', t('Mehrtägige Kurse beginnen am nächsten Morgen – so lange fehlt die Person im Lokal.')));
    out.push(edu);

    // Actions.
    const actions = el('div', 'card-actions');
    actions.append(
      button('btn good', t('💶 +12 % Lohn ({n})', { n: formatMoney(Math.round(m.wage * 1.12)) }), () => h.onRaise(m.id)),
    );
    const pause = button(
      'btn',
      m.breakTicks > 0 ? t('☕ Macht gerade Pause') : m.breakUsed ? t('☕ Pause schon gemacht') : t('☕ In die Pause schicken'),
      () => h.onBreak(m.id),
    );
    pause.disabled = m.breakTicks > 0 || m.breakUsed;
    pause.title = t('Eine Pause pro Tag, hebt die Stimmung (+{n} %)', { n: Math.round(CONFIG.breakMorale * 100) });
    actions.append(
      pause,
      button('btn', t('🎥 Kamera folgt'), () => {
        h.onFollow(m.id);
        sheet.close();
      }),
      button('btn bad', fireArmed ? t('Wirklich? Abfindung {m}', { m: formatMoney(severance(m)) }) : t('Entlassen'), () => {
        if (!fireArmed) {
          fireArmed = true;
          lastKey = '';
          render(s);
          return;
        }
        h.onFire(m.id);
        sheet.close();
      }),
    );
    out.push(actions);
    return out;
  };

  return {
    open(s: SimState, staffId: number) {
      id = staffId;
      fireArmed = false;
      lastKey = '';
      render(s);
      sheet.open();
    },
    /** Call regularly (task and mood change live). */
    refresh(s: SimState) {
      if (sheet.isOpen && id) render(s);
    },
    get openId() {
      return sheet.isOpen ? id : 0;
    },
    close: () => sheet.close(),
  };
}

const ROLE_COLOR: Record<Staff['role'], string> = {
  waiter: '#3d4452',
  cook: '#e8e2d8',
  host: '#8e3b46',
  bartender: '#1f2a24',
  delivery: '#e9732e',
};

/** Small round portrait: outfit colour, role icon and initials (cached per person). */
function portrait(m: Staff): HTMLElement {
  const box = el('div', 'portrait');
  box.style.background = ROLE_COLOR[m.role];
  box.style.color = m.role === 'cook' ? '#4a3a32' : '#fffaf2';
  const initials = m.name
    .split(' ')
    .map((p) => p[0] ?? '')
    .join('')
    .slice(0, 2);
  box.append(el('span', 'portrait-icon', ROLE_ICON[m.role]), el('span', 'portrait-initials', initials));
  return box;
}
