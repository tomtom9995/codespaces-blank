import { courseBlocked, coursesFor } from '../sim/training';
import { CONFIG } from '../sim/config';
import { moraleForecast } from '../sim/economy';
import { fairWage, ROLE_NAMES, taskText } from '../sim/staff';
import type { SimState, Staff } from '../sim/state';
import { button, el } from './dom';
import { formatMoney, formatSigned } from './format';
import { mountSheet } from './sheet';
import { meter, skillStars } from './tabs';

export interface StaffCardHandlers {
  onRaise(id: number): void;
  onBreak(id: number): void;
  onFire(id: number): void;
  onFollow(id: number): void;
  onCourse(id: number, course: string): void;
}

const ROLE_ICON = { waiter: '🤵', cook: '👨‍🍳', host: '💁', bartender: '🍸', delivery: '🛵' } as const;

function moodText(m: number): string {
  return m >= 0.75 ? '😄 Super' : m >= 0.5 ? '🙂 Gut' : m >= 0.3 ? '😐 Mäßig' : '😠 Kurz vor der Kündigung';
}

/** Detail card for one staff member: skill, mood with reasons, current task, actions. */
export function mountStaffCard(root: HTMLElement, h: StaffCardHandlers) {
  const sheet = mountSheet(root, '👤 Personal', () => (id = 0));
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
    const key = [m.trainings.join(), m.trainingDays, m.trainingPending, Math.round(s.cash / 100), m.skill, m.xp, m.wage, Math.round(m.morale * 50), m.doneToday, m.breakTicks > 0, m.breakUsed, taskText(s, m), fireArmed, reasons.map((r) => r.label).join()].join('|');
    if (key === lastKey) return;
    lastKey = key;
    sheet.setTitle(`${ROLE_ICON[m.role]} ${m.name}`);
    sheet.body.replaceChildren(...content(s, m, reasons));
  };

  const content = (s: SimState, m: Staff, reasons: ReturnType<typeof moraleForecast>): HTMLElement[] => {
    const fair = fairWage(m.role, m.skill);
    const out: HTMLElement[] = [];

    // Role, skill and experience.
    const need = 25 * m.skill;
    const skill = el('div', 'card-block');
    skill.append(el('div', 'row-title', `${ROLE_NAMES[m.role]} · ${skillStars(m.skill)}`));
    if (m.skill < 5) {
      const xp = el('div', 'mood-line');
      xp.append(el('span', 'mood-text', `Erfahrung ${m.xp}/${need}`), meter(m.xp / need));
      skill.append(xp, el('div', 'row-sub', `Noch ${need - m.xp} Handgriffe bis ${'★'.repeat(m.skill + 1)}`));
    } else skill.append(el('div', 'row-sub', 'Meisterklasse – höchstes Können'));
    out.push(skill);

    // What they do right now.
    const now = el('div', 'card-block');
    now.append(el('div', 'section-title', 'Gerade'), el('div', 'card-task', taskText(s, m)));
    now.append(el('div', 'row-sub', `Heute ${m.doneToday} Aufgaben erledigt`));
    out.push(now);

    // Mood and why.
    const mood = el('div', 'card-block');
    const line = el('div', 'mood-line');
    line.append(el('span', 'mood-text', moodText(m.morale)), meter(m.morale));
    mood.append(el('div', 'section-title', 'Stimmung'), line);
    const list = el('ul', 'reasons');
    for (const r of reasons) {
      const li = el('li', r.delta > 0.005 ? 'good' : r.delta < -0.005 ? 'bad' : '');
      li.append(el('span', '', r.label), el('span', 'reason-delta', r.delta > 0.005 ? '▲' : r.delta < -0.005 ? '▼' : '•'));
      list.append(li);
    }
    const total = reasons.reduce((a, r) => a + r.delta, 0);
    mood.append(list, el('div', 'row-sub', `Über Nacht: Stimmung ${total >= 0 ? 'steigt' : 'sinkt'}${m.morale + total < 0.08 ? ' – Kündigung droht!' : ''}`));
    out.push(mood);

    // Pay.
    out.push(
      el(
        'div',
        'report-line',
        `Lohn ${formatMoney(m.wage)}/Tag · fair ${formatMoney(fair)} (${formatSigned(m.wage - fair)})`,
      ),
    );

    // Training pyramid: top tier first, like a pyramid.
    const edu = el('div', 'card-block');
    edu.append(el('div', 'section-title', '🎓 Weiterbildung'));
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
        tier.append(el('span', 'tier-state', m.trainingPending ? 'ab morgen' : `noch ${m.trainingDays} T.`));
      } else if (!done) {
        const b = button('btn small', `${formatMoney(c.cost)}${c.days ? ` · ${c.days} T.` : ''}`, () => h.onCourse(m.id, c.id));
        b.disabled = why !== null;
        if (why) b.title = why;
        tier.append(b);
        if (why && why !== 'Abgeschlossen') tier.append(el('span', 'tier-why', why));
      }
      pyramid.append(tier);
    }
    edu.append(pyramid, el('div', 'row-sub', 'Mehrtägige Kurse beginnen am nächsten Morgen – so lange fehlt die Person im Lokal.'));
    out.push(edu);

    // Actions.
    const actions = el('div', 'card-actions');
    actions.append(
      button('btn good', `💶 +12 % Lohn (${formatMoney(Math.round(m.wage * 1.12))})`, () => h.onRaise(m.id)),
    );
    const pause = button(
      'btn',
      m.breakTicks > 0 ? '☕ Macht gerade Pause' : m.breakUsed ? '☕ Pause schon gemacht' : '☕ In die Pause schicken',
      () => h.onBreak(m.id),
    );
    pause.disabled = m.breakTicks > 0 || m.breakUsed;
    pause.title = `Eine Pause pro Tag, hebt die Stimmung (+${Math.round(CONFIG.breakMorale * 100)} %)`;
    actions.append(
      pause,
      button('btn', '🎥 Kamera folgt', () => {
        h.onFollow(m.id);
        sheet.close();
      }),
      button('btn bad', fireArmed ? 'Wirklich entlassen?' : 'Entlassen', () => {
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
