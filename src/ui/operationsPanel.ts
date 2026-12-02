import { CLUB_CREW, CLUB_NIGHTS, DJ_INFO, clubNightCosts } from '../sim/business';
import type { ClubDj, ClubNights } from '../sim/state';
import { DELIVERY, deliveryManager, deliveryRate, openDeliveries } from '../sim/delivery';
import { LEVELS, isUnlocked, pathToLevel, unlockLevel, type Feature } from '../sim/career';
import { ROLE_NAMES } from '../sim/staff';
import {
  ANNEXES,
  ANNEX_KINDS,
  CELLAR_DIG_COST,
  CLUB_BUILD_COST,
  CLUB_FAIR_ENTRY,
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
  outdoorWeather,
  season,
  weekdayName,
} from '../sim/calendar';
import { CARD_TERMINAL_PER_DAY } from '../sim/economy';
import { gardenCost, permitCost, terraceCost } from '../sim/expansion';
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
  ['staff', '🤵 Kellner behalten ihr Trinkgeld', 'Beste Stimmung bei den Kellnern.'],
  ['pool', '🫙 Trinkgeld-Topf fürs ganze Team', 'Alle freuen sich ein bisschen, auch Küche und Empfang.'],
  ['house', '🏦 Das Haus behält das Trinkgeld', 'Mehr Geld in der Kasse – die Kellner sind sauer.'],
];

/** 🏢 Betrieb: opening hours, cash desk (tips, card payment), expansion. */
export function mountOperationsPanel(root: HTMLElement, run: (cmd: Command, ok?: string) => void) {
  const sheet = mountSheet(root, '🏢 Betrieb');
  let tab: Tab = 'hours';
  let sim: SimState | null = null;
  let lastKey = '';
  const bar = tabs<Tab>(
    [
      ['hours', 'Zeiten'],
      ['cash', 'Kasse'],
      ['expand', 'Ausbau'],
      ['branches', 'Filialen'],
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
        `Heute: ${formatHour(s.hours.open)}–${formatHour(s.hours.close)} Uhr. Änderungen gelten ab morgen. Löhne richten sich nach der Länge des Tages.`,
      ),
      stepper('Öffnen', `${formatHour(h.open)}`, () => run({ type: 'setHours', open: h.open - 1, close: h.close }), () =>
        run({ type: 'setHours', open: h.open + 1, close: h.close }),
      ),
      stepper('Schließen', `${formatHour(h.close)}`, () => run({ type: 'setHours', open: h.open, close: h.close - 1 }), () =>
        run({ type: 'setHours', open: h.open, close: h.close + 1 }),
      ),
    );
    if (changed) content.append(el('div', 'need-advice warn', `Ab morgen: ${formatHour(h.open)}–${formatHour(h.close)} Uhr`));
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
    content.append(el('div', 'section-title', 'Gäste-Andrang über den Tag'), chart);
    content.append(el('div', 'panel-foot', 'Mittags und abends ist am meisten los. Frühstück und späte Stunden bringen wenig, kosten aber Lohn.'));
  };

  const renderCash = (s: SimState) => {
    content.append(el('div', 'section-title', 'Trinkgeld'));
    for (const [policy, title, desc] of TIP_POLICIES) {
      const b = button(`choice ${s.tipPolicy === policy ? 'selected' : ''}`, '', () => run({ type: 'setTipPolicy', policy }));
      b.append(el('div', 'choice-title', title), el('div', 'choice-sub', desc));
      content.append(b);
    }
    content.append(el('div', 'panel-foot', `Heute bisher ${formatMoney(s.dayStats.tips)} Trinkgeld.`));
    content.append(el('div', 'section-title', 'Bezahlen'));
    const on = s.cardPayment;
    const b = button(`choice toggle ${on ? 'selected' : ''}`, '', () => run({ type: 'setCardPayment', on: !on }));
    const head = el('div', 'toggle-head');
    head.append(el('div', 'choice-title', '💳 Kartenzahlung annehmen'), el('span', `switch ${on ? 'on' : ''}`));
    b.append(
      head,
      el('div', 'choice-sub', `${formatMoney(CARD_TERMINAL_PER_DAY)}/Tag Terminal + 1,5 % Gebühr`),
      el('div', 'choice-desc', 'Viele Gäste – vor allem Feinschmecker – zahlen lieber mit Karte. Nur Bargeld nervt sie.'),
    );
    content.append(b);
  };

  const renderExpand = (s: SimState) => {
    const se = season(s);
    const weatherOk = outdoorWeather(s);
    content.append(
      el(
        'div',
        'panel-foot',
        `${SEASON_INFO[se].icon} ${SEASON_INFO[se].name}, noch ${daysLeftInSeason(s)} Tage · ${weekdayName(s)} · ${WEATHER_INFO[s.calendar.weather].icon} ${s.calendar.temperature} °C`,
      ),
    );

    // Terrace
    const t = s.expansions.terrace;
    const tCost = terraceCost(s);
    const permitDays = Math.max(0, t.permitUntil - s.day + 1);
    const tStatus =
      t.level === 0
        ? 'Tische vor der Tür auf dem Gehweg.'
        : outdoorOpen(s, 'terrace')
          ? '✅ Heute geöffnet'
          : se === 'winter'
            ? '❄️ Winterpause'
            : permitDays === 0
              ? '📄 Keine Genehmigung'
              : weatherOk
                ? 'Geschlossen'
                : '🌧️ Heute zu kalt / nass (Heizpilz hilft)';
    const tBtns = el('div', 'select-actions');
    if (tCost !== null) {
      const b = button('btn good', `${t.level === 0 ? 'Einrichten' : 'Vergrößern'} ${formatMoney(tCost)}`, () =>
        run({ type: 'buildTerrace' }, t.level === 0 ? 'Terrasse eingerichtet – jetzt Genehmigung buchen' : 'Terrasse vergrößert'),
      );
      b.disabled = s.cash < tCost;
      gate(s, b, 'terrace');
      tBtns.append(b);
    }
    if (t.level > 0) {
      for (const weeks of [1, 2, 4]) {
        const b = button('btn small', `${weeks} Wo. ${formatMoney(permitCost(s, weeks))}`, () =>
          run({ type: 'bookPermit', weeks }, `Genehmigung für ${weeks} ${weeks === 1 ? 'Woche' : 'Wochen'} gebucht`),
        );
        b.disabled = se === 'winter' || s.cash < permitCost(s, weeks);
        tBtns.append(b);
      }
    }
    content.append(
      card(
        `⛱️ Terrasse ${t.level > 0 ? `(Stufe ${t.level}/2)` : ''}`,
        `${tStatus}${t.level > 0 ? ` · Genehmigung: ${permitDays > 0 ? `noch ${permitDays} Tage` : 'keine'}` : ''}`,
        el('div', 'choice-desc', 'Draußen sitzen bei schönem Wetter (Frühling bis Herbst). Die Stadt verlangt eine Genehmigung pro Woche.'),
        tBtns,
      ),
    );

    // Garden
    const g = s.expansions.garden;
    const gCost = gardenCost(s);
    const gBtns = el('div', 'select-actions');
    if (gCost !== null) {
      const b = button('btn good', `${g.level === 0 ? 'Biergarten eröffnen' : 'Erweitern'} ${formatMoney(gCost)}`, () =>
        run({ type: 'buildGarden' }, g.level === 0 ? 'Biergarten eröffnet 🍺' : 'Biergarten erweitert'),
      );
      b.disabled = s.cash < gCost;
      gate(s, b, 'garden');
      gBtns.append(b);
    }
    content.append(
      card(
        `🍺 Biergarten ${g.level > 0 ? `(Stufe ${g.level}/2)` : ''}`,
        g.level === 0 ? 'Der Hof rechts neben dem Lokal.' : outdoorOpen(s, 'garden') ? '✅ Heute geöffnet' : '⛔ Heute geschlossen (Wetter/Saison)',
        el('div', 'choice-desc', 'Viele Plätze im Freien, ohne Genehmigung. Zugang durch die Seitentür. Nur bei gutem Wetter.'),
        gBtns,
      ),
    );

    // The shop next door: back room, sublet or an own café.
    const a = s.expansions.annex;
    const aBox = el('div', 'tab-content');
    const last = s.reports.at(-1)?.annex;
    if (a.kind) {
      const d = ANNEXES[a.kind];
      const status =
        a.kind === 'backroom'
          ? 'Das Lager hinter der Küche ist jetzt dein Hinterzimmer – stell dort Tische auf.'
          : a.kind === 'sublet'
            ? `Der Friseur zahlt ${formatMoney(d.base)} pro Tag.`
            : `Stufe ${a.level}/${MAX_ANNEX_LEVEL}${last !== undefined ? ` · gestern ${formatMoney(last)}` : ''}`;
      aBox.append(el('div', 'row-title', `${d.icon} ${d.name}`), el('div', 'choice-desc', status));
      if (a.kind === 'cafe') {
        const worker = cafeWorker(s);
        aBox.append(
          el(
            'div',
            worker ? 'choice-desc' : 'choice-desc bad-text',
            worker ? `☕ ${worker.name} (${ROLE_NAMES[worker.role]}) arbeitet im Café – fehlt dafür im Restaurant.` : '⚠️ Niemand eingeteilt – das Café bleibt zu und kostet nur.',
          ),
        );
        const chips = el('div', 'select-actions');
        for (const m of s.staff) {
          const on = a.staffId === m.id;
          chips.append(
            button(`btn small${on ? ' good' : ''}`, `${on ? '✓ ' : ''}${m.name.split(' ')[0]} · ${ROLE_NAMES[m.role]}`, () =>
              run({ type: 'cafeWorker', id: on ? null : m.id }, on ? `${m.name} ist zurück im Restaurant` : `${m.name} arbeitet jetzt im Café`),
            ),
          );
        }
        aBox.append(chips);
        if (a.level < MAX_ANNEX_LEVEL) {
          const b = button('btn good', `Café ausbauen ${formatMoney(annexUpgradeCost(s))}`, () => run({ type: 'upgradeAnnex' }, 'Café ausgebaut'));
          b.disabled = s.cash < annexUpgradeCost(s);
          aBox.append(b);
        }
      }
      aBox.append(el('div', 'section-title', 'Umbauen'));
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
          !isUnlocked(s, 'annex') ? `🔒 Ab ${pathToLevel(s, unlockLevel('annex'))}` : (blocked ?? d.description),
        ),
      );
      aBox.append(b);
    }
    content.append(card('🏪 Ladenlokal nebenan', 'Der Laden neben dir steht leer. Mehr Platz, sichere Miete oder ein zweites Geschäft – du entscheidest.', aBox));

    // Delivery platform
    const dv = s.delivery;
    const dBox = el('div', 'tab-content');
    const yesterday = s.reports.at(-1);
    if (!dv.signed) {
      dBox.append(
        el(
          'div',
          'choice-desc',
          `Online-Bestellungen über ${DELIVERY.platform}: ${Math.round(DELIVERY.commission * 100)} % Provision, ${formatMoney(DELIVERY.dailyFee)} Grundgebühr pro Tag, Verpackung ${formatMoney(DELIVERY.packaging)} je Gericht. Braucht einen Liefer-Manager – gekocht wird in deiner Küche.`,
        ),
      );
      const b = button('btn good', 'Vertrag abschließen', () => run({ type: 'signDelivery' }, `🛵 ${DELIVERY.platform}-Vertrag steht – jetzt einen Liefer-Manager einstellen`));
      if (s.career.level < DELIVERY.level) {
        b.disabled = true;
        b.textContent = `🔒 Ab Stufe ${DELIVERY.level} (${LEVELS[DELIVERY.level - 1]!.name})`;
      }
      dBox.append(b);
    } else {
      const mgr = deliveryManager(s);
      const status = !mgr
        ? '⚠️ Kein Liefer-Manager – unter 👥 Bewerber einstellen'
        : dv.paused
          ? '⏸ Pausiert'
          : `✅ Läuft · gerade ${openDeliveries(s)} Bestellungen in der Küche · ca. ${deliveryRate(s).toFixed(1).replace('.', ',')} pro Stunde`;
      dBox.append(el('div', 'choice-desc', status));
      if (yesterday && (yesterday.deliveryOrders ?? 0) > 0) {
        dBox.append(
          el(
            'div',
            'choice-desc',
            `Gestern: ${yesterday.deliveryOrders} Bestellungen, ${formatMoney(yesterday.deliveryRevenue)} Umsatz, ${formatMoney(yesterday.deliveryFees)} Gebühren${yesterday.deliveryLate ? `, ${yesterday.deliveryLate}× zu spät` : ''}`,
          ),
        );
      }
      const actions = el('div', 'select-actions');
      actions.append(
        button('btn small', dv.paused ? '▶ Fortsetzen' : '⏸ Pausieren', () => run({ type: 'pauseDelivery', paused: !dv.paused }, dv.paused ? 'Lieferdienst läuft wieder' : 'Lieferdienst pausiert')),
        button('btn small ghost', 'Vertrag kündigen', () => run({ type: 'cancelDelivery' }, 'Vertrag gekündigt')),
      );
      dBox.append(actions);
    }
    content.append(card('🛵 Lieferdienst', 'Zusätzliches Geld über eine Liefer-App – aber deine Köche kochen dafür mit.', dBox));

    // Cellar club
    const c = s.expansions.cellar;
    const cBox = el('div', 'tab-content');
    if (!c.dug) {
      const b = button('btn good', `Keller ausbauen ${formatMoney(CELLAR_DIG_COST)}`, () => run({ type: 'digCellar' }, 'Keller ausgebaut'));
      b.disabled = s.cash < CELLAR_DIG_COST;
      gate(s, b, 'cellar');
      cBox.append(b);
    } else if (!c.club) {
      const b = button('btn good', `Club einbauen ${formatMoney(CLUB_BUILD_COST)}`, () => run({ type: 'buildClub' }, 'Der Keller-Club ist eröffnet 🪩'));
      b.disabled = s.cash < CLUB_BUILD_COST;
      gate(s, b, 'club');
      cBox.append(b);
    } else {
      const last = s.reports.at(-1);
      cBox.append(
        el(
          'div',
          'choice-desc',
          `Stufe ${c.level}/${MAX_CLUB_LEVEL} · ${clubCapacity(c.level)} Plätze · Auslastung heute ca. ${Math.round(clubPopularity(s) * 100)} %${last ? ` · letzte Nacht ${last.clubGuests} Gäste, ${formatMoney(last.club)}` : ''}`,
        ),
      );
      // Club nights, crew and DJ.
      const set = (patch: { nights?: ClubNights; entry?: number; barStaff?: number; security?: number; dj?: ClubDj }) =>
        run({ type: 'setClub', nights: c.nights, entry: c.entry, barStaff: c.barStaff, security: c.security, dj: c.dj, ...patch });
      cBox.append(el('div', 'section-title', 'Club-Nächte'));
      const nights = el('div', 'select-actions');
      for (const n of Object.keys(CLUB_NIGHTS) as ClubNights[]) {
        nights.append(button(`btn small ${c.nights === n ? 'active' : ''}`, CLUB_NIGHTS[n].label, () => set({ nights: n })));
      }
      cBox.append(nights, el('div', 'choice-desc', 'Samstag ist die große Nacht, unter der Woche kommen deutlich weniger.'));
      cBox.append(el('div', 'section-title', 'Crew pro Club-Nacht'));
      cBox.append(
        stepper(
          `🍸 Barpersonal (je ${formatMoney(CLUB_CREW.barPerNight)}, ~${CLUB_CREW.guestsPerBar} Gäste)`,
          String(c.barStaff),
          () => set({ barStaff: c.barStaff - 1 }),
          () => set({ barStaff: c.barStaff + 1 }),
        ),
        stepper(
          `🛡️ Security (je ${formatMoney(CLUB_CREW.securityPerNight)}, ~1 pro ${CLUB_CREW.guestsPerSecurity} Gäste)`,
          String(c.security),
          () => set({ security: c.security - 1 }),
          () => set({ security: c.security + 1 }),
        ),
      );
      cBox.append(el('div', 'section-title', 'DJ'));
      for (const d of Object.keys(DJ_INFO) as ClubDj[]) {
        const b = button(`choice ${c.dj === d ? 'active' : ''}`, '', () => set({ dj: d }));
        b.append(el('div', 'choice-title', `${c.dj === d ? '✅ ' : ''}🎧 ${DJ_INFO[d].label}`), el('div', 'choice-desc', DJ_INFO[d].hint));
        cBox.append(b);
      }
      cBox.append(el('div', 'choice-desc', `Kosten pro Club-Nacht: ${formatMoney(clubNightCosts(s))}${c.dj === 'resident' ? ` + Resident-DJ ${formatMoney(CLUB_CREW.djResidentPerDay)} pro Tag` : ''}`));
      cBox.append(
        stepper(
          `Eintritt (fair ${formatMoney(CLUB_FAIR_ENTRY)})`,
          formatMoney(c.entry),
          () => set({ entry: c.entry - 1 }),
          () => set({ entry: c.entry + 1 }),
        ),
      );
      if (c.level < MAX_CLUB_LEVEL) {
        const b = button('btn good', `Club vergrößern ${formatMoney(clubUpgradeCost(s))}`, () => run({ type: 'buildClub' }, 'Club vergrößert'));
        b.disabled = s.cash < clubUpgradeCost(s);
        cBox.append(b);
      }
    }
    content.append(
      card(
        '🪩 Keller-Club',
        'Nach Feierabend wird unten gefeiert: Eintritt und Getränke. Am Wochenende brummt es, Social Media und Radio helfen.',
        cBox,
      ),
    );
  };

  let armedSwitch = 0;
  const renderBranches = (s: SimState) => {
    content.append(
      el('div', 'choice-desc', `🏢 Firmenkasse gesamt: ${formatMoney(companyCash(s))} · Du führst gerade ${LOCATIONS[s.setup.location].icon} ${s.setup.name}.`),
    );
    if (s.career.level < BRANCH.minLevel) {
      content.append(
        card(
          '🏬 Filialen',
          `🔒 Ab Stufe ${BRANCH.minLevel} (${LEVELS[BRANCH.minLevel - 1]!.name})`,
          el('div', 'choice-desc', 'Eröffne weitere Lokale in anderen Vierteln. Eine Filialleitung führt sie, während du woanders bist – du kannst jederzeit selbst übernehmen.'),
        ),
      );
      return;
    }
    for (const b of s.branches) {
      const st = b.state;
      const box = el('div', 'tab-content');
      box.append(
        el('div', 'choice-desc', `Tag ${st.day} · Kasse ${formatMoney(st.cash)} · ${st.rating.toFixed(1).replace('.', ',')} ★ · Stufe ${st.career.level}`),
        el('div', 'choice-desc', `Letzter Tag: ${b.lastServed} Gäste, ${b.lastProfit >= 0 ? 'Gewinn' : 'Verlust'} ${formatMoney(Math.abs(b.lastProfit))} (inkl. Filialleitung)`),
      );
      const mgr = el('div', 'select-actions');
      for (const level of ['basic', 'pro'] as ManagerLevel[]) {
        const m = MANAGERS[level];
        const on = managerOf(b) === level;
        const mb = button(`btn small ${on ? 'good' : ''}`, `${m.icon} ${m.name} · ${formatMoney(m.wage)}/Tag`, () =>
          run({ type: 'setManager', id: b.id, level }, `${m.icon} ${m.name} übernimmt ${b.name}`),
        );
        mb.setAttribute('aria-pressed', String(on));
        mgr.append(mb);
      }
      box.append(mgr, el('div', 'choice-desc', `${MANAGERS[managerOf(b)].icon} ${MANAGERS[managerOf(b)].desc}`));
      const money = el('div', 'select-actions');
      const give = button('btn small', '➡️ 1.000 € hin', () => run({ type: 'branchTransfer', id: b.id, amount: 1000 }, `1.000 € an ${b.name}`));
      give.disabled = s.cash < 1000;
      const take = button('btn small', '⬅️ 1.000 € zurück', () => run({ type: 'branchTransfer', id: b.id, amount: -1000 }, `1.000 € von ${b.name}`));
      take.disabled = st.cash < 1000;
      money.append(give, take);
      const sw = button('btn good wide', armedSwitch === b.id ? 'Wirklich wechseln? Hier übernimmt die Filialleitung' : '👉 Selbst übernehmen', () => {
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
        `Einmalig ${formatMoney(BRANCH.cost)} (davon ${formatMoney(BRANCH.startCash)} Startkasse der Filiale). Eine Filialleitung führt den Laden: solide für ${formatMoney(MANAGERS.basic.wage)} oder erfahren für ${formatMoney(MANAGERS.pro.wage)} pro Tag – jederzeit wechselbar.`,
      ),
    );
    for (const loc of freeLocations(s)) {
      const d = LOCATIONS[loc];
      const b = button('choice', '', () => run({ type: 'openBranch', location: loc }, `🏬 Filiale ${d.name} eröffnet`));
      b.disabled = s.cash < BRANCH.cost;
      b.append(el('div', 'choice-title', `${d.icon} ${d.name}`), el('div', 'choice-desc', d.description));
      nBox.append(b);
    }
    content.append(card('🏬 Neue Filiale', `${s.branches.length} von ${BRANCH.max} Filialen`, nBox));
  };

  const render = (s: SimState) => {
    sim = s;
    const e = s.expansions;
    const key = `${tab}|${JSON.stringify(s.nextHours)}|${s.tipPolicy}|${s.cardPayment}|${JSON.stringify(e)}|${s.day}|${Math.floor(s.cash / 100)}|${Math.floor(s.dayStats.tips)}|${s.career.level}|${s.setup.name}|${s.branches.map((b) => `${b.id}:${Math.floor(b.state.cash)}:${managerOf(b)}`).join()}`;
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

/** Locked by career level (or by the small shop): disable and say how to get there. */
function gate(s: SimState, b: HTMLButtonElement, feature: Feature): void {
  if (s.premises === 'small' && (feature === 'garden' || feature === 'cellar')) {
    b.disabled = true;
    b.textContent = s.career.level >= MOVE_LEVEL ? '🚚 Erst umziehen (★ → Umzug)' : `🚚 Nach dem Umzug (ab Stufe ${MOVE_LEVEL})`;
    return;
  }
  if (isUnlocked(s, feature)) return;
  const lvl = unlockLevel(feature);
  b.disabled = true;
  b.textContent = `🔒 Ab Stufe ${lvl} (${LEVELS[lvl - 1]!.name})`;
}
