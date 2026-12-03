import { CHAIN_NAME } from '../sim/chain';
import { euro, t } from '../i18n';
import { imageTarget, regularStory, wishText } from '../sim/regulars';
import { todaysGossip } from '../sim/gossip';
import { computeNeeds } from '../sim/advisor';
import { LOCATIONS, SEGMENTS } from '../sim/content';
import { GOALS } from '../sim/goals';
import { dailyProgress, dailyTitle } from '../sim/dailies';
import { formatHour } from '../sim/calendar';
import { activeModifiers } from '../sim/story';
import type { SimState } from '../sim/state';
import { el } from './dom';
import { mountSheet } from './sheet';
import { meter, tabs } from './tabs';

type Tab = 'check' | 'city' | 'voices' | 'regulars' | 'bookings' | 'goals';

/** 📊 Restaurant-Check: needs bars with advice, guest voices, marketing, goals. */
export function mountCheckPanel(root: HTMLElement) {
  const sheet = mountSheet(root, t('📊 Restaurant-Check'));
  let tab: Tab = 'check';
  let sim: SimState | null = null;
  let lastKey = '';
  const bar = tabs<Tab>(
    [
      ['check', t('Was fehlt?')],
      ['city', t('Stadt')],
      ['voices', t('Gäste')],
      ['regulars', t('Stamm')],
      ['bookings', t('Buch')],
      ['goals', t('Ziele')],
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
    content.append(el('div', 'panel-foot', t('Wie bei einer Lebenssimulation: Je voller die Leiste, desto besser. Rote Leisten zuerst angehen.')));
    const queued = s.groups.filter((g) => g.phase === 'arriving' || g.phase === 'waiting');
    if (queued.length > 0) {
      const n = queued.reduce((a, g) => a + g.size, 0);
      content.append(el('div', 'need-advice warn', t('🚶 Vor der Tür warten {queued} {queued2} ({n} Gäste).', { queued: queued.length, queued2: queued.length === 1 ? t('Gruppe') : t('Gruppen'), n })));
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
    mix.append(el('div', 'row-title', t('Publikum in {name}', { name: loc.name })));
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
        t('Sparfüchse achten auf Preise, Feinschmecker auf Qualität und Ambiente.'),
      ),
    );
    content.append(mix);
    content.append(el('div', 'section-title', t('Was Gäste sagen')));
    if (s.feedback.length === 0) content.append(el('div', 'empty-hint', t('Noch keine Stimmen – warte auf die ersten Gäste.')));
    for (const f of s.feedback) {
      const q = el('div', `voice ${f.good ? 'good' : 'bad'}`);
      q.append(el('span', 'voice-icon', SEGMENTS[f.segment].icon), el('span', '', `„${f.text}“`));
      content.append(q);
    }
  };

  const renderCity = (s: SimState) => {
    const st = s.story;
    const box = el('div', 'panel-section');
    const repLine = el('div', 'need-head');
    repLine.append(el('span', 'need-label', t('🏙 Ruf {reputation}', { reputation: Math.round(st.reputation) })), meter(st.reputation / 100));
    box.append(repLine, el('div', 'row-sub', t('Der Ruf in der Stadt bestimmt, wie viele Leute überhaupt von dir hören. Er folgt langsam deiner Bewertung – und deinen Entscheidungen.')));
    const img = el('div', 'image-scale');
    const knob = el('span', 'image-knob');
    knob.style.left = `${Math.round(((st.image + 1) / 2) * 100)}%`;
    img.append(el('span', '', t('🍟 Imbiss')), el('span', '', t('🍷 Feinschmecker')), knob);
    box.append(el('div', 'row-title', t('Image')), img, el('div', 'row-sub', t('Imbiss-Image zieht Sparfüchse, Feinschmecker-Image zieht Genießer an.')));
    content.append(box);
    // The rival chain (P4a): how strong it is and what it costs you.
    if (s.chain.stage === 1) {
      const rival = el('div', 'panel-section');
      const head = el('div', 'need-head');
      head.append(el('span', 'need-label', t('🏭 {chain}: Stärke {n}', { chain: CHAIN_NAME, n: Math.round(s.chain.strength) })), meter(s.chain.strength / 100));
      rival.append(
        head,
        el('div', 'row-sub', s.chain.outlets > 0 ? t('{n} Filialen in deinem Viertel kosten dich {p} % der Gäste.', { n: s.chain.outlets, p: s.chain.outlets * 3 }) : t('Noch keine Filiale in deinem Viertel.')),
        el('div', 'row-sub', t('Wehrst du dich, wird die Kette schwächer. Bei 0 zieht sie ab. Je erfolgreicher du bist, desto öfter greift sie an.')),
      );
      content.append(rival);
    }
    // Town gossip of the day (P5c).
    content.append(el('div', 'section-title', t('Stadtgerede')));
    for (const g of todaysGossip(s)) {
      const q = el('div', 'voice');
      q.append(el('span', 'voice-icon', '🗣'), el('span', '', g));
      content.append(q);
    }
    const mods = activeModifiers(s);
    content.append(el('div', 'section-title', t('Laufende Effekte')));
    if (mods.length === 0) content.append(el('div', 'empty-hint', t('Keine.')));
    for (const m of mods) {
      const parts: string[] = [];
      if (m.traffic) parts.push(t('Andrang {n}{n2} %', { n: m.traffic > 1 ? '+' : '−', n2: Math.round(Math.abs(m.traffic - 1) * 100) }));
      if (m.foodCost) parts.push(t('Einsatz {n}{n2} %', { n: m.foodCost > 1 ? '+' : '−', n2: Math.round(Math.abs(m.foodCost - 1) * 100) }));
      if (m.quality) parts.push(t('Qualität {n}', { n: m.quality > 0 ? '+' : '−' }));
      if (m.rent) parts.push(t('Miete +{n} %', { n: Math.round((m.rent - 1) * 100) }));
      if (m.dailyCost) parts.push(m.dailyCost > 0 ? t('{dailyCost} €/Tag', { dailyCost: m.dailyCost }) : t('+{dailyCost} €/Tag', { dailyCost: -m.dailyCost }));
      if (m.satisfaction) parts.push(t('Zufriedenheit {n}', { n: m.satisfaction > 0 ? '+' : '−' }));
      const left = m.until > 9000 ? 'dauerhaft' : t('noch {n} Tage', { n: m.until - s.day + 1 });
      const row = el('div', 'row dish-row');
      const main = el('div', 'row-main');
      main.append(el('div', 'row-title', `${m.icon} ${m.label}`), el('div', 'row-sub', `${parts.join(' · ')} · ${left}`));
      row.append(main);
      content.append(row);
    }
    content.append(el('div', 'section-title', t('Chronik')));
    if (st.log.length === 0) content.append(el('div', 'empty-hint', t('Noch ist nichts passiert.')));
    for (const n of st.log) {
      const q = el('div', 'voice');
      q.append(el('span', 'voice-icon', n.icon), el('span', '', t('Tag {day}: {text}', { day: n.day, text: n.text })));
      content.append(q);
    }
  };

  const renderBookings = (s: SimState) => {
    content.append(
      el('div', 'panel-foot', t('Reservierungen kommen telefonisch – mehr bei guter Bewertung, am Wochenende und mit Gourmet-Werbung. Der Tisch wird 30 Minuten vorher freigehalten.')),
    );
    if (s.reservations.length === 0) content.append(el('div', 'empty-hint', t('Heute keine Reservierungen.')));
    const label: Record<string, string> = {
      booked: '📞 gebucht',
      held: t('📅 Tisch freigehalten'),
      arrived: t('🚶 ist da'),
      seated: '✅ sitzt',
      noShow: t('❌ nicht erschienen'),
      left: '😤 wieder gegangen',
    };
    for (const r of s.reservations) {
      const row = el('div', 'row dish-row');
      const main = el('div', 'row-main');
      main.append(el('div', 'row-title', `${formatHour(r.hour)} · ${r.name}`), el('div', 'row-sub', t('{size} Personen · {icon} {name}', { size: r.size, icon: SEGMENTS[r.segment].icon, name: SEGMENTS[r.segment].name })));
      row.append(main, el('div', `badge ${r.status === 'noShow' || r.status === 'left' ? 'bad' : 'ok'}`, label[r.status] ?? r.status));
      content.append(row);
    }
  };

  const renderRegulars = (s: SimState) => {
    content.append(el('div', 'panel-foot', t('Stammgäste kommen immer wieder. Erfüllst du ihre Wünsche, werden sie treuer – und bringen Freunde mit.')));
    for (const r of s.regulars) {
      const row = el('div', 'loan-row');
      const daysLeft = r.wish ? Math.max(0, 7 - (s.day - r.wish.since)) : 0;
      row.append(
        el('div', 'row-title', `${r.icon} ${r.name}`),
        ...(regularStory(r) ? [el('div', 'row-sub', regularStory(r))] : []),
        el('div', 'row-sub', t('Treue {loyalty}{loyalty2}', { loyalty: '❤'.repeat(r.loyalty), loyalty2: '🤍'.repeat(5 - r.loyalty) })),
        el('div', `row-sub${r.wish ? ' wish' : ''}`, `${r.wish ? '💭 ' : '😊 '}${wishText(s, r)}${r.wish ? t(' · noch {daysLeft} Tage', { daysLeft }) : ''}`),
      );
      content.append(row);
    }
    // Image: where the restaurant stands and where it is heading.
    const img = s.story.image;
    const target = imageTarget(s);
    const label = (v: number) => (v < -0.35 ? t('Imbiss') : v < -0.1 ? t('günstig') : v <= 0.1 ? t('bürgerlich') : v <= 0.35 ? 'gehoben' : t('Feinschmecker'));
    const box = el('div', 'card-block');
    const scale = el('div', 'image-scale');
    const dot = el('i', 'image-dot');
    dot.style.left = `${((img + 1) / 2) * 100}%`;
    const aim = el('i', 'image-aim');
    aim.style.left = `${((target + 1) / 2) * 100}%`;
    scale.append(aim, dot);
    box.append(
      el('div', 'section-title', t('Image')),
      el('div', 'image-ends', ''),
      scale,
      el('div', 'row-sub', t('🍟 Imbiss ←→ Feinschmecker 🎩 · jetzt: {img}, Richtung: {target}', { img: label(img), target: label(target) })),
      el('div', 'row-sub', t('Zutaten und Preise ziehen dein Image langsam mit: Premium und höhere Preise → gehobener, Billigware und Kampfpreise → Imbiss.')),
    );
    content.append(box);
  };

  const renderGoals = (s: SimState) => {
    if (s.dailies.length > 0) {
      content.append(el('div', 'section-title', t('Heute')));
      for (const d of s.dailies) {
        const now = Math.min(dailyProgress(s, d), d.target);
        const row = el('div', `need-row daily ${d.done ? 'done' : ''}`);
        const head = el('div', 'need-head');
        head.append(el('span', 'need-label', `${d.done ? '✅' : '🎯'} ${dailyTitle(s, d)}`), meter(d.done ? 1 : now / d.target));
        row.append(head);
        const sub = d.done
          ? t('Geschafft: +{n}', { n: euro(d.reward) })
          : d.kind === 'happy'
            ? t('Zählt bei Feierabend · Belohnung {n}', { n: euro(d.reward) })
            : t('{now} von {target} · Belohnung {n}', { now, target: d.target, n: euro(d.reward) });
        row.append(el('div', 'row-sub', sub));
        content.append(row);
      }
      content.append(el('div', 'section-title', t('Meilensteine')));
    }
    content.append(el('div', 'panel-foot', t('{g} von {gOALS} Zielen erreicht', { g: GOALS.filter((g) => s.goals.includes(g.id)).length, gOALS: GOALS.length })));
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
    const key = `${tab}|${s.day}|${needs}|${s.feedback.length}:${s.feedback[0]?.text ?? ''}|${s.goals.length}|${s.reservations.map((r) => r.status).join()}|${Math.round(s.story.reputation)}|${s.story.log.length}|${s.story.modifiers.length}|${s.regulars.map((r) => `${r.loyalty}${r.wish?.since ?? ''}`).join()}|${Math.round(s.story.image * 50)}|${s.chain.stage}${Math.round(s.chain.strength)}${s.chain.outlets}|${tab === 'goals' ? s.dailies.map((d) => `${d.done ? 1 : 0}${dailyProgress(s, d)}`).join() : ''}`;
    if (key === lastKey) return;
    lastKey = key;
    bar.set(tab);
    content.replaceChildren();
    if (tab === 'check') renderCheck(s);
    else if (tab === 'city') renderCity(s);
    else if (tab === 'voices') renderVoices(s);
    else if (tab === 'regulars') renderRegulars(s);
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
