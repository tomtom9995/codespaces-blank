import { num, t } from '../i18n';
import { CLUB_CLOSED_COST, CLUB_CONCEPTS, CLUB_NIGHTS, clubNightCosts } from '../sim/business';
import type { ClubConcept, ClubNights } from '../sim/state';
import { DELIVERY, deliveryManager, deliveryRate, openDeliveries } from '../sim/delivery';
import { LEVELS, isUnlocked, pathToLevel, unlockLevel, type Feature } from '../sim/career';
import { ROLE_NAMES } from '../sim/staff';
import {
  ANNEXES,
  ANNEX_KINDS,
  CELLAR_DIG_COST,
  CLUB_BUILD_COST,
  MAX_ANNEX_LEVEL,
  MAX_CLUB_LEVEL,
  annexBlocked,
  annexUpgradeCost,
  cafeWorker,
  clubCapacity,
  clubPopularity,
  clubUpgradeCost,
} from '../sim/business';
import {
  SEASON_INFO,
  WEATHER_INFO,
  daysLeftInSeason,
  demandAt,
  formatHour,
  season,
  weekdayName,
} from '../sim/calendar';
import { dailyWages } from '../sim/economy';
import { PAYMENT } from '../sim/payment';
import { nextStageLevel, outdoorCost } from '../sim/expansion';
import { OUTDOOR_STAGES, outdoorDayCost, stageInfo, type OutdoorZone } from '../sim/outdoor';
import type { Command } from '../sim/commands';
import type { SimState, TipPolicy } from '../sim/state';
import { outdoorOpen } from '../sim/zones';
import { MOVE_LEVEL } from '../sim/relocation';
import { BRANCH, MANAGERS, companyCash, freeLocations, managerOf, type ManagerLevel } from '../sim/branches';
import { LOCATIONS } from '../sim/content';
import { button, el } from './dom';
import { formatMoney } from './format';
import { mountSheet } from './sheet';
import { tabs } from './tabs';

type Tab = 'hours' | 'cash' | 'expand' | 'branches';

const TIP_POLICIES: [TipPolicy, string, string][] = [
  ['staff', t('🤵 Kellner behalten ihr Trinkgeld'), t('Beste Stimmung bei den Kellnern.')],
  ['pool', t('🫙 Trinkgeld-Topf fürs ganze Team'), t('Alle freuen sich ein bisschen, auch Küche und Empfang.')],
  ['house', t('🏦 Das Haus behält das Trinkgeld'), t('Mehr Geld in der Kasse – die Kellner sind sauer.')],
];

/** 🏢 Betrieb: opening hours, cash desk (tips, card payment), expansion. */
export function mountOperationsPanel(root: HTMLElement, run: (cmd: Command, ok?: string) => void) {
  const sheet = mountSheet(root, t('🏢 Betrieb'));
  let tab: Tab = 'hours';
  let sim: SimState | null = null;
  let lastKey = '';
  const bar = tabs<Tab>(
    [
      ['hours', t('Zeiten')],
      ['cash', t('Kasse')],
      ['expand', t('Ausbau')],
      ['branches', t('Filialen')],
    ],
    (t) => {
      tab = t;
      lastKey = '';
      if (sim) render(sim);
    },
  );
  const content = el('div', 'tab-content');
  sheet.body.append(bar.el, content);

  const stepper = (label: string, value: string, minus: () => void, plus: () => void) => {
    const row = el('div', 'row dish-row');
    row.append(
      el('div', 'row-main row-title', label),
      button('btn round small-round', '−', minus),
      el('div', 'price', value),
      button('btn round small-round', '+', plus),
    );
    return row;
  };

  const card = (title: string, sub: string, ...rest: HTMLElement[]) => {
    const c = el('div', 'panel-section');
    c.append(el('div', 'row-title', title), el('div', 'row-sub', sub), ...rest);
    return c;
  };

  const renderHours = (s: SimState) => {
    const h = s.nextHours;
    const changed = h.open !== s.hours.open || h.close !== s.hours.close;
    content.append(
      el(
        'div',
        'panel-foot',
        t('Heute: {open}–{close} Uhr. Änderungen gelten ab morgen. Löhne richten sich nach der Länge des Tages.', { open: formatHour(s.hours.open), close: formatHour(s.hours.close) }),
      ),
      stepper(t('Öffnen'), `${formatHour(h.open)}`, () => run({ type: 'setHours', open: h.open - 1, close: h.close }), () =>
        run({ type: 'setHours', open: h.open + 1, close: h.close }),
      ),
      stepper(t('Schließen'), `${formatHour(h.close)}`, () => run({ type: 'setHours', open: h.open, close: h.close - 1 }), () =>
        run({ type: 'setHours', open: h.open, close: h.close + 1 }),
      ),
    );
    if (changed) content.append(el('div', 'need-advice warn', t('Ab morgen: {open}–{close} Uhr', { open: formatHour(h.open), close: formatHour(h.close) })));
    // Demand curve as a tiny bar chart.
    const chart = el('div', 'demand-chart');
    for (let hour = 7; hour < 26; hour++) {
      const col = el('div', 'demand-col');
      const fill = el('div', 'demand-fill');
      fill.style.height = `${Math.round((demandAt(hour) / 1.5) * 100)}%`;
      fill.classList.toggle('open', hour >= h.open && hour < h.close);
      col.append(fill, el('span', '', hour % 3 === 0 ? String(hour % 24) : ''));
      chart.append(col);
    }
    content.append(el('div', 'section-title', t('Gäste-Andrang über den Tag')), chart);
    content.append(el('div', 'panel-foot', t('Mittags und abends ist am meisten los. Frühstück und späte Stunden bringen wenig, kosten aber Lohn.')));
    // Cost and yield of one hour, so the edges can be judged.
    const hours = s.hours.close - s.hours.open;
    const wagePerHour = dailyWages(s) / Math.max(1, hours);
    const last = s.reports.at(-1);
    if (last && last.revenue > 0 && hours > 0) {
      let sum = 0;
      for (let hr = s.hours.open; hr < s.hours.close; hr++) sum += demandAt(hr);
      const perDemand = last.revenue / Math.max(0.1, sum);
      const first = demandAt(s.hours.open) * perDemand;
      const lastHour = demandAt(s.hours.close - 1) * perDemand;
      content.append(
        el(
          'div',
          'need-advice',
          t('💶 Eine Stunde kostet ca. {wagePerHour} Lohn. Gestern brachte die erste Stunde ({open}) etwa {first} Umsatz, die letzte ({close}) etwa {lastHour}.', { wagePerHour: formatMoney(wagePerHour), open: formatHour(s.hours.open), first: formatMoney(first), close: formatHour(s.hours.close - 1), lastHour: formatMoney(lastHour) }),
        ),
      );
    } else {
      content.append(el('div', 'need-advice', t('💶 Eine Stunde kostet ca. {wagePerHour} Lohn.', { wagePerHour: formatMoney(wagePerHour) })));
    }
  };

  const renderCash = (s: SimState) => {
    content.append(el('div', 'section-title', t('Trinkgeld')));
    for (const [policy, title, desc] of TIP_POLICIES) {
      const b = button(`choice ${s.tipPolicy === policy ? 'selected' : ''}`, '', () => run({ type: 'setTipPolicy', policy }));
      b.append(el('div', 'choice-title', title), el('div', 'choice-sub', desc));
      content.append(b);
    }
    content.append(el('div', 'panel-foot', t('Heute bisher {tips} Trinkgeld.', { tips: formatMoney(s.dayStats.tips) })));
    content.append(el('div', 'section-title', t('Bezahlen')));
    content.append(el('div', 'choice-desc', t('Viele Gäste – vor allem Feinschmecker – zahlen lieber mit Karte. Was passt zu deinem Lokal?')));
    for (const mode of ['cash', 'terminal', 'pos'] as const) {
      const p = PAYMENT[mode];
      const setupDue = mode === 'pos' && !s.story.flags.includes('posInstalled');
      const b = button(`choice ${s.payment === mode ? 'selected' : ''}`, '', () => run({ type: 'setPayment', mode }, `${p.icon} ${p.name}`));
      b.append(
        el('div', 'choice-title', `${p.icon} ${p.name}`),
        el('div', 'choice-sub', p.daily > 0 ? t('{daily}/Tag · {n} % Gebühr{setup}', { daily: formatMoney(p.daily), n: num(p.fee * 100), setup: setupDue ? t(' · einmalig {cost}', { cost: formatMoney(p.setup) }) : '' }) : t('keine Kosten')),
        el('div', 'choice-desc', p.text),
      );
      content.append(b);
    }
  };

  const renderExpand = (s: SimState) => {
    const se = season(s);
    content.append(
      el(
        'div',
        'panel-foot',
        t('{icon} {name}, noch {v} Tage · {v2} · {icon2} {temperature} °C', { icon: SEASON_INFO[se].icon, name: SEASON_INFO[se].name, v: daysLeftInSeason(s), v2: weekdayName(s), icon2: WEATHER_INFO[s.calendar.weather].icon, temperature: s.calendar.temperature }),
      ),
    );

    // Terrace and garden: four stages each, furnished automatically.
    for (const zone of ['terrace', 'garden'] as const) content.append(outdoorCard(s, zone, run));

    // The shop next door: back room, sublet or an own café.
    const a = s.expansions.annex;
    const aBox = el('div', 'tab-content');
    const last = s.reports.at(-1)?.annex;
    if (a.kind) {
      const d = ANNEXES[a.kind];
      const status =
        a.kind === 'backroom'
          ? t('Das Lager hinter der Küche ist jetzt dein Hinterzimmer – stell dort Tische auf.')
          : a.kind === 'sublet'
            ? t('Der Friseur zahlt {base} pro Tag.', { base: formatMoney(d.base) })
            : t('Stufe {level}/{mAX_ANNEX_LEVEL}{last}', { level: a.level, mAX_ANNEX_LEVEL: MAX_ANNEX_LEVEL, last: last !== undefined ? t(' · gestern {money}', { money: formatMoney(last) }) : '' });
      aBox.append(el('div', 'row-title', `${d.icon} ${d.name}`), el('div', 'choice-desc', status));
      if (a.kind === 'cafe') {
        const worker = cafeWorker(s);
        aBox.append(
          el(
            'div',
            worker ? 'choice-desc' : 'choice-desc bad-text',
            worker ? t('☕ {name} ({n}) arbeitet im Café – fehlt dafür im Restaurant.', { name: worker.name, n: ROLE_NAMES[worker.role] }) : t('⚠️ Niemand eingeteilt – das Café bleibt zu und kostet nur.'),
          ),
        );
        const chips = el('div', 'select-actions');
        for (const m of s.staff) {
          const on = a.staffId === m.id;
          chips.append(
            button(`btn small${on ? ' good' : ''}`, `${on ? '✓ ' : ''}${m.name.split(' ')[0]} · ${ROLE_NAMES[m.role]}`, () =>
              run({ type: 'cafeWorker', id: on ? null : m.id }, on ? t('{name} ist zurück im Restaurant', { name: m.name }) : t('{name} arbeitet jetzt im Café', { name: m.name })),
            ),
          );
        }
        aBox.append(chips);
        if (a.level < MAX_ANNEX_LEVEL) {
          const b = button('btn good', t('Café ausbauen {v}', { v: formatMoney(annexUpgradeCost(s)) }), () => run({ type: 'upgradeAnnex' }, t('Café ausgebaut')));
          b.disabled = s.cash < annexUpgradeCost(s);
          aBox.append(b);
        }
      }
      aBox.append(el('div', 'section-title', t('Umbauen')));
    }
    for (const kind of ANNEX_KINDS) {
      if (kind === a.kind) continue;
      const d = ANNEXES[kind];
      const blocked = annexBlocked(s, kind);
      const b = button('choice', '', () => run({ type: 'openAnnex', kind }, `${d.icon} ${d.name}`));
      b.disabled = s.cash < d.cost || !isUnlocked(s, 'annex') || blocked !== null;
      b.append(
        el('div', 'choice-title', `${d.icon} ${d.name} · ${formatMoney(d.cost)}`),
        el(
          'div',
          'choice-desc',
          !isUnlocked(s, 'annex') ? t('🔒 Ab {level}', { level: pathToLevel(s, unlockLevel('annex')) }) : (blocked ?? d.description),
        ),
      );
      aBox.append(b);
    }
    content.append(card(t('🏪 Ladenlokal nebenan'), t('Der Laden neben dir steht leer. Mehr Platz, sichere Miete oder ein zweites Geschäft – du entscheidest.'), aBox));

    // Delivery platform
    const dv = s.delivery;
    const dBox = el('div', 'tab-content');
    const yesterday = s.reports.at(-1);
    if (!dv.signed) {
      dBox.append(
        el(
          'div',
          'choice-desc',
          t('Online-Bestellungen über {platform}: {n} % Provision, {dailyFee} Grundgebühr pro Tag, Verpackung {packaging} je Gericht. Braucht einen Liefer-Manager – gekocht wird in deiner Küche.', { platform: DELIVERY.platform, n: Math.round(DELIVERY.commission * 100), dailyFee: formatMoney(DELIVERY.dailyFee), packaging: formatMoney(DELIVERY.packaging) }),
        ),
      );
      const b = button('btn good', t('Vertrag abschließen'), () => run({ type: 'signDelivery' }, t('🛵 {platform}-Vertrag steht – jetzt einen Liefer-Manager einstellen', { platform: DELIVERY.platform })));
      if (s.career.level < DELIVERY.level) {
        b.disabled = true;
        b.textContent = t('🔒 Ab Stufe {level} ({name})', { level: DELIVERY.level, name: LEVELS[DELIVERY.level - 1]!.name });
      }
      dBox.append(b);
    } else {
      const mgr = deliveryManager(s);
      const status = !mgr
        ? t('⚠️ Kein Liefer-Manager – unter 👥 Bewerber einstellen')
        : dv.paused
          ? t('⏸ Pausiert')
          : t('✅ Läuft · gerade {v} Bestellungen in der Küche · ca. {v2} pro Stunde', { v: openDeliveries(s), v2: num(deliveryRate(s), 1) });
      dBox.append(el('div', 'choice-desc', status));
      if (yesterday && (yesterday.deliveryOrders ?? 0) > 0) {
        dBox.append(
          el(
            'div',
            'choice-desc',
            t('Gestern: {deliveryOrders} Bestellungen, {deliveryRevenue} Umsatz, {deliveryFees} Gebühren{n}', { deliveryOrders: yesterday.deliveryOrders, deliveryRevenue: formatMoney(yesterday.deliveryRevenue), deliveryFees: formatMoney(yesterday.deliveryFees), n: yesterday.deliveryLate ? t(', {deliveryLate}× zu spät', { deliveryLate: yesterday.deliveryLate }) : '' }),
          ),
        );
      }
      const actions = el('div', 'select-actions');
      actions.append(
        button('btn small', dv.paused ? t('▶ Fortsetzen') : t('⏸ Pausieren'), () => run({ type: 'pauseDelivery', paused: !dv.paused }, dv.paused ? t('Lieferdienst läuft wieder') : t('Lieferdienst pausiert'))),
        button('btn small ghost', t('Vertrag kündigen'), () => run({ type: 'cancelDelivery' }, t('Vertrag gekündigt'))),
      );
      dBox.append(actions);
    }
    content.append(card(t('🛵 Lieferdienst'), t('Zusätzliches Geld über eine Liefer-App – aber deine Köche kochen dafür mit.'), dBox));

    // Cellar club
    const c = s.expansions.cellar;
    const cBox = el('div', 'tab-content');
    if (!c.dug) {
      const b = button('btn good', t('Keller ausbauen {cELLAR_DIG_COST}', { cELLAR_DIG_COST: formatMoney(CELLAR_DIG_COST) }), () => run({ type: 'digCellar' }, t('Keller ausgebaut')));
      b.disabled = s.cash < CELLAR_DIG_COST;
      gate(s, b, 'cellar');
      cBox.append(b);
    } else if (!c.club) {
      const b = button('btn good', t('Club einbauen {cLUB_BUILD_COST}', { cLUB_BUILD_COST: formatMoney(CLUB_BUILD_COST) }), () => run({ type: 'buildClub' }, t('Der Keller-Club ist eröffnet 🪩')));
      b.disabled = s.cash < CLUB_BUILD_COST;
      gate(s, b, 'club');
      cBox.append(b);
    } else {
      const last = s.reports.at(-1);
      cBox.append(
        el(
          'div',
          'choice-desc',
          t('Stufe {level}/{mAX_CLUB_LEVEL} · {level2} Plätze · Auslastung heute ca. {v} %{club}', { level: c.level, mAX_CLUB_LEVEL: MAX_CLUB_LEVEL, level2: clubCapacity(c.level), v: Math.round(clubPopularity(s) * 100), club: last ? t(' · letzte Nacht {clubGuests} Gäste, {club}', { clubGuests: last.clubGuests, club: formatMoney(last.club) }) : '' }),
        ),
      );
      // Concept and nights; entry, crew and DJ come with the concept.
      const set = (patch: { nights?: ClubNights; concept?: ClubConcept }) => run({ type: 'setClub', nights: c.nights, ...patch });
      cBox.append(el('div', 'section-title', t('Konzept')));
      for (const k of Object.keys(CLUB_CONCEPTS) as ClubConcept[]) {
        const info = CLUB_CONCEPTS[k];
        const b = button(`choice ${c.concept === k ? 'selected' : ''}`, '', () => set({ concept: k }));
        b.append(
          el('div', 'choice-title', `${info.icon} ${info.name}`),
          el('div', 'choice-sub', t('{entry} · {nightCost} pro Nacht', { entry: info.entry > 0 ? t('{entry} Eintritt', { entry: formatMoney(info.entry) }) : t('kein Eintritt'), nightCost: formatMoney(info.nightCost + info.levelCost * c.level) })),
          el('div', 'choice-desc', info.text),
        );
        cBox.append(b);
      }
      cBox.append(el('div', 'section-title', t('Club-Nächte')));
      const nights = el('div', 'select-actions');
      for (const n of Object.keys(CLUB_NIGHTS) as ClubNights[]) {
        nights.append(button(`btn small ${c.nights === n ? 'active' : ''}`, CLUB_NIGHTS[n].label, () => set({ nights: n })));
      }
      cBox.append(
        nights,
        el('div', 'choice-desc', t('Samstag ist die große Nacht. Jede offene Nacht kostet {v} plus Getränke-Einkauf, geschlossene {cLUB_CLOSED_COST}.', { v: formatMoney(clubNightCosts(s)), cLUB_CLOSED_COST: formatMoney(CLUB_CLOSED_COST) })),
      );
      if (c.level < MAX_CLUB_LEVEL) {
        const b = button('btn good', t('Club vergrößern {v}', { v: formatMoney(clubUpgradeCost(s)) }), () => run({ type: 'buildClub' }, t('Club vergrößert')));
        b.disabled = s.cash < clubUpgradeCost(s);
        cBox.append(b);
      }
    }
    content.append(
      card(
        t('🪩 Keller-Club'),
        t('Nach Feierabend wird unten gefeiert. Wähle ein Konzept – Social Media und Radio füllen den Club zusätzlich.'),
        cBox,
      ),
    );
  };

  let armedSwitch = 0;
  const renderBranches = (s: SimState) => {
    content.append(
      el('div', 'choice-desc', t('🏢 Firmenkasse gesamt: {v} · Du führst gerade {icon} {name}.', { v: formatMoney(companyCash(s)), icon: LOCATIONS[s.setup.location].icon, name: s.setup.name })),
    );
    if (s.career.level < BRANCH.minLevel) {
      content.append(
        card(
          t('🏬 Filialen'),
          t('🔒 Ab Stufe {minLevel} ({name})', { minLevel: BRANCH.minLevel, name: LEVELS[BRANCH.minLevel - 1]!.name }),
          el('div', 'choice-desc', t('Eröffne weitere Lokale in anderen Vierteln. Eine Filialleitung führt sie, während du woanders bist – du kannst jederzeit selbst übernehmen.')),
        ),
      );
      return;
    }
    for (const b of s.branches) {
      const st = b.state;
      const box = el('div', 'tab-content');
      box.append(
        el('div', 'choice-desc', t('Tag {day} · Kasse {cash} · {n} ★ · Stufe {level}', { day: st.day, cash: formatMoney(st.cash), n: num(st.rating, 1), level: st.career.level })),
        el('div', 'choice-desc', t('Letzter Tag: {lastServed} Gäste, {n} {lastProfit} (inkl. Filialleitung)', { lastServed: b.lastServed, n: b.lastProfit >= 0 ? t('Gewinn') : t('Verlust'), lastProfit: formatMoney(Math.abs(b.lastProfit)) })),
      );
      const mgr = el('div', 'select-actions');
      for (const level of ['basic', 'pro'] as ManagerLevel[]) {
        const m = MANAGERS[level];
        const on = managerOf(b) === level;
        const mb = button(`btn small ${on ? 'good' : ''}`, t('{icon} {name} · {wage}/Tag', { icon: m.icon, name: m.name, wage: formatMoney(m.wage) }), () =>
          run({ type: 'setManager', id: b.id, level }, t('{icon} {name} übernimmt {name2}', { icon: m.icon, name: m.name, name2: b.name })),
        );
        mb.setAttribute('aria-pressed', String(on));
        mgr.append(mb);
      }
      box.append(mgr, el('div', 'choice-desc', `${MANAGERS[managerOf(b)].icon} ${MANAGERS[managerOf(b)].desc}`));
      const money = el('div', 'select-actions');
      const give = button('btn small', t('➡️ 1.000 € hin'), () => run({ type: 'branchTransfer', id: b.id, amount: 1000 }, t('1.000 € an {name}', { name: b.name })));
      give.disabled = s.cash < 1000;
      const take = button('btn small', t('⬅️ 1.000 € zurück'), () => run({ type: 'branchTransfer', id: b.id, amount: -1000 }, t('1.000 € von {name}', { name: b.name })));
      take.disabled = st.cash < 1000;
      money.append(give, take);
      const sw = button('btn good wide', armedSwitch === b.id ? t('Wirklich wechseln? Hier übernimmt die Filialleitung') : t('👉 Selbst übernehmen'), () => {
        if (armedSwitch !== b.id) {
          armedSwitch = b.id;
          lastKey = '';
          render(s);
          return;
        }
        armedSwitch = 0;
        run({ type: 'switchBranch', id: b.id });
      });
      box.append(money, sw);
      content.append(card(`${LOCATIONS[b.location].icon} ${b.name}`, LOCATIONS[b.location].name, box));
    }
    if (s.branches.length >= BRANCH.max) return;
    const nBox = el('div', 'tab-content');
    nBox.append(
      el(
        'div',
        'choice-desc',
        t('Einmalig {cost} (davon {startCash} Startkasse der Filiale). Eine Filialleitung führt den Laden: solide für {wage} oder erfahren für {wage2} pro Tag – jederzeit wechselbar.', { cost: formatMoney(BRANCH.cost), startCash: formatMoney(BRANCH.startCash), wage: formatMoney(MANAGERS.basic.wage), wage2: formatMoney(MANAGERS.pro.wage) }),
      ),
    );
    for (const loc of freeLocations(s)) {
      const d = LOCATIONS[loc];
      const b = button('choice', '', () => run({ type: 'openBranch', location: loc }, t('🏬 Filiale {name} eröffnet', { name: d.name })));
      b.disabled = s.cash < BRANCH.cost;
      b.append(el('div', 'choice-title', `${d.icon} ${d.name}`), el('div', 'choice-desc', d.description));
      nBox.append(b);
    }
    content.append(card(t('🏬 Neue Filiale'), t('{branches} von {max} Filialen', { branches: s.branches.length, max: BRANCH.max }), nBox));
  };

  const render = (s: SimState) => {
    sim = s;
    // Branches are on hold until they mean more (design audit): only existing ones show.
    bar.show('branches', s.branches.length > 0);
    if (tab === 'branches' && s.branches.length === 0) tab = 'hours';
    const e = s.expansions;
    const key = `${tab}|${JSON.stringify(s.nextHours)}|${s.tipPolicy}|${s.payment}|${JSON.stringify(e)}|${s.day}|${Math.floor(s.cash / 100)}|${Math.floor(s.dayStats.tips)}|${s.career.level}|${s.setup.name}|${s.branches.map((b) => `${b.id}:${Math.floor(b.state.cash)}:${managerOf(b)}`).join()}`;
    if (key === lastKey) return;
    lastKey = key;
    bar.set(tab);
    content.replaceChildren();
    if (tab === 'hours') renderHours(s);
    else if (tab === 'cash') renderCash(s);
    else if (tab === 'branches') renderBranches(s);
    else renderExpand(s);
  };

  return {
    open(s: SimState, initial: Tab = 'hours') {
      tab = initial;
      armedSwitch = 0;
      lastKey = '';
      render(s);
      sheet.open();
    },
    refresh(s: SimState) {
      if (sheet.isOpen) render(s);
    },
  };
}

const OUTDOOR_TEXT: Record<OutdoorZone, { icon: string; name: string; intro: string }> = {
  terrace: { icon: '⛱️', name: t('Terrasse'), intro: t('Tische vor der Tür auf dem Gehweg. Die Stadtgebühr läuft an offenen Tagen automatisch mit.') },
  garden: { icon: '🍺', name: t('Biergarten'), intro: t('Der Hof rechts neben dem Lokal, Zugang durch die Seitentür. Viele Plätze, keine Gebühr.') },
};

/** One card per outdoor area: today's status, the stage ladder and the next step. */
function outdoorCard(s: SimState, zone: OutdoorZone, run: (cmd: Command, ok: string) => void): HTMLElement {
  const stage = s.expansions[zone].level;
  const info = stageInfo(stage);
  const txt = OUTDOOR_TEXT[zone];
  const seats = s.objects.filter((o) => o.type === 'chair' && o.auto && (zone === 'terrace' ? o.z >= 16 && o.x < 12 : o.x >= 12 && o.z < 16)).length;
  const open = outdoorOpen(s, zone);
  const status = !info
    ? txt.intro
    : t('{wetter} · {seats} Plätze{zone}', { wetter: open ? t('✅ Heute offen') : t('⛔ Heute zu (Wetter)'), seats, zone: outdoorDayCost(s, zone) > 0 ? t(' · {zone} pro offenem Tag', { zone: formatMoney(outdoorDayCost(s, zone)) }) : '' });
  const box = el('div', 'tab-content');
  const ladder = el('div', 'stage-ladder');
  for (const st of OUTDOOR_STAGES) {
    const state = st.stage <= stage ? 'done' : st.stage === stage + 1 ? 'next' : 'later';
    const row = el('div', `stage-row ${state}`);
    row.append(
      el('div', 'row-title', `${st.stage <= stage ? '✅' : st.icon} ${st.stage}. ${st.name}`),
      el('div', 'row-sub', st.text),
    );
    ladder.append(row);
  }
  box.append(ladder);
  const cost = outdoorCost(s, zone);
  const need = nextStageLevel(s, zone);
  if (cost !== null && need !== null) {
    const next = OUTDOOR_STAGES[stage]!;
    const b = button('btn good', `${stage === 0 ? `${txt.name} einrichten` : t('Ausbauen: {name}', { name: next.name })} ${formatMoney(cost)}`, () =>
      run({ type: zone === 'terrace' ? 'buildTerrace' : 'buildGarden' }, `${txt.icon} ${txt.name}: ${next.name}`),
    );
    b.disabled = s.cash < cost;
    if (zone === 'garden' && s.premises === 'small') {
      b.disabled = true;
      b.textContent = s.career.level >= MOVE_LEVEL ? t('🚚 Erst umziehen (★ → Umzug)') : t('🚚 Nach dem Umzug (ab Stufe {mOVE_LEVEL})', { mOVE_LEVEL: MOVE_LEVEL });
    } else if (s.career.level < need) {
      b.disabled = true;
      b.textContent = t('🔒 {name} ab Stufe {need} ({name2})', { name: next.name, need, name2: LEVELS[need - 1]!.name });
    }
    box.append(b);
  }
  const c = el('div', 'panel-section');
  c.append(el('div', 'row-title', `${txt.icon} ${txt.name}${info ? ` · ${info.name} (${stage}/${OUTDOOR_STAGES.length})` : ''}`), el('div', 'row-sub', status), box);
  return c;
}

/** Locked by career level (or by the small shop): disable and say how to get there. */
function gate(s: SimState, b: HTMLButtonElement, feature: Feature): void {
  if (s.premises === 'small' && (feature === 'garden' || feature === 'cellar')) {
    b.disabled = true;
    b.textContent = s.career.level >= MOVE_LEVEL ? t('🚚 Erst umziehen (★ → Umzug)') : t('🚚 Nach dem Umzug (ab Stufe {mOVE_LEVEL})', { mOVE_LEVEL: MOVE_LEVEL });
    return;
  }
  if (isUnlocked(s, feature)) return;
  const lvl = unlockLevel(feature);
  b.disabled = true;
  b.textContent = t('🔒 Ab Stufe {lvl} ({name})', { lvl, name: LEVELS[lvl - 1]!.name });
}
