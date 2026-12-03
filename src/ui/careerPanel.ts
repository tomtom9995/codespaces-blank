import { t } from '../i18n';
import { FEATURE_NAMES, LEVELS, breakEvenGuests, fixedCosts, goalProgress, levelInfo, pathToLevel, tableCount, unlockLevel } from '../sim/career';
import type { SimState } from '../sim/state';
import { CHAPTERS, campaignDone, chapter, personalGoal } from '../sim/campaign';
import { button, el } from './dom';
import { LOCATIONS } from '../sim/content';
import { MOVES, MOVE_LEVEL, moveBlocked, type MoveId } from '../sim/relocation';
import { formatMoney } from './format';
import { mountSheet } from './sheet';
import { meter } from './tabs';

/** Career: current level, goals for the next one, what unlocks, fixed costs and break-even. */
export function mountCareerPanel(root: HTMLElement, h: { onMove(id: MoveId | null): void; onHelp(): void }) {
  const sheet = mountSheet(root, t('🎯 Dein Weg'));
  let lastKey = '';

  const render = (s: SimState) => {
    const info = levelInfo(s);
    const progress = goalProgress(s);
    const key = `${chapter(s)}|${personalGoal(s).map((g) => +g.done).join('')}|${s.premises}|${s.plannedMove}|${s.career.level}|${progress.map((p) => Math.round(p.share * 100)).join()}|${tableCount(s)}|${Math.round(s.cash / 50)}|${s.reports.length}`;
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

    // Campaign (P4b): chapter and Erna's dream as the personal goal.
    const ch = CHAPTERS[chapter(s) - 1];
    if (ch) {
      const story = el('div', 'card-block');
      story.append(
        el('div', 'row-title', campaignDone(s) ? t('🌟 Ernas Traum ist wahr geworden') : t('📖 Kapitel {n}: {title}', { n: ch.n, title: ch.title })),
        el('div', 'row-sub', campaignDone(s) ? t('Dein Lokal ist die erste Adresse der Stadt.') : ch.aim),
        el('div', 'section-title', t('Dein Ziel: die erste Adresse der Stadt')),
      );
      for (const g of personalGoal(s)) story.append(el('div', 'row-sub', `${g.done ? '✅' : '⬜'} ${g.label}`));
      out.push(story);
    }

    const now = el('div', 'card-block');
    now.append(
      el('div', 'row-title', t('{icon} Stufe {level}: {name}', { icon: info.icon, level: info.level, name: info.name })),
      el('div', 'row-sub', info.blurb),
      el(
        'div',
        'row-sub',
        t('Tische: {v} von {maxTables}', { v: tableCount(s), maxTables: Number.isFinite(info.maxTables) ? info.maxTables : t('beliebig vielen') }),
      ),
    );
    out.push(now);

    // Goals for the next level.
    const next = LEVELS[info.level];
    if (next) {
      const goals = el('div', 'card-block');
      goals.append(el('div', 'section-title', t('Ziele für {icon} {name}', { icon: next.icon, name: next.name })));
      for (const p of progress) {
        const row = el('div', 'mood-line goal-line');
        row.append(
          el('span', 'mood-text', `${p.done ? '✅' : '⬜'} ${p.goal.label}`),
          meter(p.share, `${p.goal.format(p.value)} / ${p.goal.format(p.goal.target)}`),
        );
        goals.append(row, el('div', 'row-sub goal-now', t('Jetzt: {value}', { value: p.goal.format(p.value) })));
      }
      const perks = [
        Number.isFinite(next.maxTables) ? t('bis {maxTables} Tische', { maxTables: next.maxTables }) : t('unbegrenzt Tische'),
        ...next.unlocks.map((f) => FEATURE_NAMES[f]),
      ];
      goals.append(el('div', 'row-sub', t('Schaltet frei: {n}. Aufstieg am Ende eines Tages, wenn alle Ziele erfüllt sind.', { n: perks.join(', ') })));
      out.push(goals);
    } else {
      out.push(el('div', 'card-block', t('🏆 Höchste Stufe erreicht – jetzt bist du eine Institution.')));
    }

    // Moving out of the small starter shop.
    if (s.premises === 'small' && s.career.level < MOVE_LEVEL) {
      // Not reachable yet: one line with the way there, no offers to stare at.
      const mv = el('div', 'card-block');
      const back = s.career.level >= unlockLevel('annex') && s.expansions.annex.kind !== 'backroom' ? t(' Mehr Platz schon jetzt: 🏢 Ausbau → Ladenlokal nebenan → Hinterzimmer.') : '';
      mv.append(
        el('div', 'section-title', t('🚚 Umzug in ein größeres Lokal')),
        el('div', 'row-sub', t('Möglich ab {v}.{back}', { v: pathToLevel(s, MOVE_LEVEL), back })),
      );
      out.push(mv);
    } else if (s.premises === 'small') {
      const mv = el('div', 'card-block');
      mv.append(
        el('div', 'section-title', t('🚚 Umzug in ein größeres Lokal')),
        el('div', 'row-sub', t('Dein Ladenlokal ist klein (Biergarten und Keller gehen hier nicht). Umzug über Nacht – Personal, Karte und Tische kommen mit.')),
      );
      for (const id of Object.keys(MOVES) as MoveId[]) {
        const m = MOVES[id];
        const why = moveBlocked(s, id);
        const planned = s.plannedMove === id;
        const card = el('div', `offer-card${planned ? ' planned' : ''}`);
        card.append(
          el('div', 'row-title', `${m.icon} ${m.title}`),
          el('div', 'row-sub', m.text),
          el('div', 'offer-terms', t('Kaution, Ablöse & Umzug: {cost} · Miete dort {lOCATIONS} pro Tag', { cost: formatMoney(m.cost), lOCATIONS: formatMoney(LOCATIONS[m.location].rentPerDay) })),
        );
        if (planned) {
          card.append(
            el('div', 'row-sub', t('✅ Geplant für heute Nacht')),
            button('btn small', t('Umzug absagen'), () => h.onMove(null)),
          );
        } else {
          const b = button('btn small good', t('Umzug für heute Nacht planen'), () => h.onMove(id));
          b.disabled = why !== null;
          card.append(b);
          if (why) card.append(el('div', 'row-sub bad-text', why));
        }
        mv.append(card);
      }
      out.push(mv);
    }

    // Fixed costs and break-even: the "why am I losing money" answer.
    const costs = fixedCosts(s);
    const total = costs.reduce((a, c) => a + c.amount, 0);
    const fix = el('div', 'card-block');
    fix.append(el('div', 'section-title', t('Fixkosten pro Tag')));
    const list = el('ul', 'reasons');
    for (const c of costs) {
      const li = el('li', '');
      li.append(el('span', '', c.label), el('span', 'reason-delta', formatMoney(c.amount)));
      list.append(li);
    }
    const sum = el('li', 'total-line');
    sum.append(el('span', '', t('Summe')), el('span', 'reason-delta', formatMoney(total)));
    list.append(sum);
    fix.append(list);
    const be = breakEvenGuests(s);
    fix.append(
      el(
        'div',
        'row-sub',
        be === null
          ? t('Nach dem ersten Tag siehst du hier, wie viele Gäste du täglich brauchst, um die Fixkosten zu decken.')
          : t('Du brauchst etwa {be} Gäste pro Tag, um diese Kosten zu decken. Jeder neue Mitarbeiter, Kredit oder Ausbau erhöht die Zahl.', { be }),
      ),
    );
    out.push(fix);
    out.push(
      button('btn wide', t('❓ Wie funktioniert das Spiel?'), () => {
        sheet.close();
        h.onHelp();
      }),
    );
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
