import { computeNeeds } from '../sim/advisor';
import { LOCATIONS, SEGMENTS } from '../sim/content';
import { GOALS } from '../sim/goals';
import { formatHour } from '../sim/calendar';
import type { SimState } from '../sim/state';
import { el } from './dom';
import { mountSheet } from './sheet';
import { meter, tabs } from './tabs';

type Tab = 'check' | 'voices' | 'bookings' | 'goals';

/** 📊 Restaurant-Check: needs bars with advice, guest voices, marketing, goals. */
export function mountCheckPanel(root: HTMLElement) {
  const sheet = mountSheet(root, '📊 Restaurant-Check');
  let tab: Tab = 'check';
  let sim: SimState | null = null;
  let lastKey = '';
  const bar = tabs<Tab>(
    [
      ['check', 'Was fehlt?'],
      ['voices', 'Gäste'],
      ['bookings', 'Buch'],
      ['goals', 'Ziele'],
    ],
    (t) => {
      tab = t;
      lastKey = '';
      if (sim) render(sim);
    },
  );
  const content = el('div', 'tab-content');
  sheet.body.append(bar.el, content);

  const renderCheck = (s: SimState) => {
    const needs = computeNeeds(s).sort((a, b) => a.value - b.value);
    content.append(el('div', 'panel-foot', 'Wie bei einer Lebenssimulation: Je voller die Leiste, desto besser. Rote Leisten zuerst angehen.'));
    const queued = s.groups.filter((g) => g.phase === 'arriving' || g.phase === 'waiting');
    if (queued.length > 0) {
      const n = queued.reduce((a, g) => a + g.size, 0);
      content.append(el('div', 'need-advice warn', `🚶 Vor der Tür warten ${queued.length} ${queued.length === 1 ? 'Gruppe' : 'Gruppen'} (${n} Gäste).`));
    }
    for (const n of needs) {
      const row = el('div', 'need-row');
      const head = el('div', 'need-head');
      head.append(el('span', 'need-label', `${n.icon} ${n.label}`), meter(n.value));
      row.append(head);
      if (n.value < 0.7) row.append(el('div', `need-advice ${n.value < 0.4 ? 'bad' : 'warn'}`, n.advice));
      content.append(row);
    }
  };

  const renderVoices = (s: SimState) => {
    const loc = LOCATIONS[s.setup.location];
    const mix = el('div', 'panel-section');
    mix.append(el('div', 'row-title', `Publikum in ${loc.name}`));
    for (const [id, share] of Object.entries(loc.mix) as [keyof typeof SEGMENTS, number][]) {
      const seg = SEGMENTS[id];
      const line = el('div', 'mix-line');
      line.append(el('span', '', `${seg.icon} ${seg.name}`), el('span', 'mix-val', `${Math.round(share * 100)} %`));
      mix.append(line);
    }
    mix.append(
      el(
        'div',
        'row-sub',
        'Sparfüchse achten auf Preise, Feinschmecker auf Qualität und Ambiente.',
      ),
    );
    content.append(mix);
    content.append(el('div', 'section-title', 'Was Gäste sagen'));
    if (s.feedback.length === 0) content.append(el('div', 'empty-hint', 'Noch keine Stimmen – warte auf die ersten Gäste.'));
    for (const f of s.feedback) {
      const q = el('div', `voice ${f.good ? 'good' : 'bad'}`);
      q.append(el('span', 'voice-icon', SEGMENTS[f.segment].icon), el('span', '', `„${f.text}“`));
      content.append(q);
    }
  };

  const renderBookings = (s: SimState) => {
    content.append(
      el('div', 'panel-foot', 'Reservierungen kommen telefonisch – mehr bei guter Bewertung, am Wochenende und mit Gourmet-Werbung. Der Tisch wird 30 Minuten vorher freigehalten.'),
    );
    if (s.reservations.length === 0) content.append(el('div', 'empty-hint', 'Heute keine Reservierungen.'));
    const label: Record<string, string> = {
      booked: '📞 gebucht',
      held: '📅 Tisch freigehalten',
      arrived: '🚶 ist da',
      seated: '✅ sitzt',
      noShow: '❌ nicht erschienen',
    };
    for (const r of s.reservations) {
      const row = el('div', 'row dish-row');
      const main = el('div', 'row-main');
      main.append(el('div', 'row-title', `${formatHour(r.hour)} · ${r.name}`), el('div', 'row-sub', `${r.size} Personen · ${SEGMENTS[r.segment].icon} ${SEGMENTS[r.segment].name}`));
      row.append(main, el('div', 'badge ok', label[r.status] ?? r.status));
      content.append(row);
    }
  };

  const renderGoals = (s: SimState) => {
    content.append(el('div', 'panel-foot', `${s.goals.length} von ${GOALS.length} Zielen erreicht`));
    for (const g of GOALS) {
      const done = s.goals.includes(g.id);
      const row = el('div', `goal ${done ? 'done' : ''}`);
      row.append(el('span', 'goal-icon', done ? '✅' : g.icon), el('span', '', g.title));
      content.append(row);
    }
  };

  const render = (s: SimState) => {
    sim = s;
    const needs = tab === 'check' ? computeNeeds(s).map((n) => Math.round(n.value * 20)).join() : '';
    const key = `${tab}|${needs}|${s.feedback.length}:${s.feedback[0]?.text ?? ''}|${s.goals.length}|${s.reservations.map((r) => r.status).join()}`;
    if (key === lastKey) return;
    lastKey = key;
    bar.set(tab);
    content.replaceChildren();
    if (tab === 'check') renderCheck(s);
    else if (tab === 'voices') renderVoices(s);
    else if (tab === 'bookings') renderBookings(s);
    else renderGoals(s);
  };

  return {
    open(s: SimState, initial: Tab = 'check') {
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
