import { FEATURE_NAMES, LEVELS, breakEvenGuests, fixedCosts, goalProgress, levelInfo, tableCount } from '../sim/career';
import type { SimState } from '../sim/state';
import { el } from './dom';
import { formatMoney } from './format';
import { mountSheet } from './sheet';
import { meter } from './tabs';

/** Career: current level, goals for the next one, what unlocks, fixed costs and break-even. */
export function mountCareerPanel(root: HTMLElement) {
  const sheet = mountSheet(root, '🎯 Dein Weg');
  let lastKey = '';

  const render = (s: SimState) => {
    const info = levelInfo(s);
    const progress = goalProgress(s);
    const key = `${s.career.level}|${progress.map((p) => Math.round(p.share * 100)).join()}|${tableCount(s)}|${Math.round(s.cash / 50)}|${s.reports.length}`;
    if (key === lastKey) return;
    lastKey = key;
    const out: HTMLElement[] = [];

    // Level ladder.
    const ladder = el('div', 'career-ladder');
    for (const l of LEVELS) {
      const step = el('div', `career-step${l.level === info.level ? ' current' : l.level < info.level ? ' done' : ''}`);
      step.append(el('span', 'career-icon', l.icon), el('span', 'career-name', l.name));
      ladder.append(step);
    }
    out.push(ladder);

    const now = el('div', 'card-block');
    now.append(
      el('div', 'row-title', `${info.icon} Stufe ${info.level}: ${info.name}`),
      el('div', 'row-sub', info.blurb),
      el(
        'div',
        'row-sub',
        `Tische: ${tableCount(s)} von ${Number.isFinite(info.maxTables) ? info.maxTables : 'beliebig vielen'}`,
      ),
    );
    out.push(now);

    // Goals for the next level.
    const next = LEVELS[info.level];
    if (next) {
      const goals = el('div', 'card-block');
      goals.append(el('div', 'section-title', `Ziele für ${next.icon} ${next.name}`));
      for (const p of progress) {
        const row = el('div', 'mood-line goal-line');
        row.append(
          el('span', 'mood-text', `${p.done ? '✅' : '⬜'} ${p.goal.label}`),
          meter(p.share, `${p.goal.format(p.value)} / ${p.goal.format(p.goal.target)}`),
        );
        goals.append(row, el('div', 'row-sub goal-now', `Jetzt: ${p.goal.format(p.value)}`));
      }
      const perks = [
        Number.isFinite(next.maxTables) ? `bis ${next.maxTables} Tische` : 'unbegrenzt Tische',
        ...next.unlocks.map((f) => FEATURE_NAMES[f]),
      ];
      goals.append(el('div', 'row-sub', `Schaltet frei: ${perks.join(', ')}. Aufstieg am Ende eines Tages, wenn alle Ziele erfüllt sind.`));
      out.push(goals);
    } else {
      out.push(el('div', 'card-block', '🏆 Höchste Stufe erreicht – jetzt bist du eine Institution.'));
    }

    // Fixed costs and break-even: the "why am I losing money" answer.
    const costs = fixedCosts(s);
    const total = costs.reduce((a, c) => a + c.amount, 0);
    const fix = el('div', 'card-block');
    fix.append(el('div', 'section-title', 'Fixkosten pro Tag'));
    const list = el('ul', 'reasons');
    for (const c of costs) {
      const li = el('li', '');
      li.append(el('span', '', c.label), el('span', 'reason-delta', formatMoney(c.amount)));
      list.append(li);
    }
    const sum = el('li', 'total-line');
    sum.append(el('span', '', 'Summe'), el('span', 'reason-delta', formatMoney(total)));
    list.append(sum);
    fix.append(list);
    const be = breakEvenGuests(s);
    fix.append(
      el(
        'div',
        'row-sub',
        be === null
          ? 'Nach dem ersten Tag siehst du hier, wie viele Gäste du täglich brauchst, um die Fixkosten zu decken.'
          : `Du brauchst etwa ${be} Gäste pro Tag, um diese Kosten zu decken. Jeder neue Mitarbeiter, Kredit oder Ausbau erhöht die Zahl.`,
      ),
    );
    out.push(fix);
    sheet.body.replaceChildren(...out);
  };

  return {
    open(s: SimState) {
      lastKey = '';
      render(s);
      sheet.open();
    },
    refresh(s: SimState) {
      if (sheet.isOpen) render(s);
    },
  };
}
