import { t } from '../i18n';
import {
  CUISINES,
  CUISINE_IDS,
  LOCATIONS,
  LOCATION_IDS,
  NAME_SUGGESTIONS,
  SEGMENTS,
  THEMES,
  THEME_IDS,
  type CuisineId,
  type LocationId,
  type ThemeId,
} from '../sim/content';
import type { RestaurantSetup } from '../sim/state';
import { themeSwatches } from '../render/palette';
import { button, el } from './dom';
import { formatMoney } from './format';

type Step = 'location' | 'cuisine' | 'look' | 'name';
const STEPS: Step[] = ['location', 'cuisine', 'look', 'name'];

/**
 * Full-screen setup wizard for a new restaurant: location → cuisine → look → name.
 * Resolves with the chosen setup.
 */
export function runOnboarding(root: HTMLElement): Promise<RestaurantSetup> {
  return new Promise((resolve) => {
    const setup: RestaurantSetup = { name: '', location: 'hafen', cuisine: 'italian', theme: 'landhaus' };
  let nameOffset = 0;
  let step: Step = 'location';
    const screen = el('div', 'onboarding');
    root.appendChild(screen);

    const card = (selected: boolean, onPick: () => void, ...children: HTMLElement[]) => {
      const b = button(`ob-card ${selected ? 'selected' : ''}`, '', onPick);
      b.append(...children);
      return b;
    };

    const render = () => {
      screen.replaceChildren();
      const idx = STEPS.indexOf(step);
      const head = el('div', 'ob-head');
      const dots = el('div', 'ob-dots');
      STEPS.forEach((_, i) => dots.append(el('span', i <= idx ? 'on' : '')));
      head.append(dots);
      const body = el('div', 'ob-body');
      const foot = el('div', 'ob-foot');

      if (step === 'location') {
        head.append(el('h1', '', t('Wo eröffnest du?')), el('p', '', t('Der Standort bestimmt Miete, Andrang und welche Gäste kommen.')));
        for (const id of LOCATION_IDS) {
          const l = LOCATIONS[id];
          const mix = el('div', 'ob-mix');
          for (const [seg, share] of Object.entries(l.mix) as [keyof typeof SEGMENTS, number][]) {
            const bar = el('span', `ob-mix-${seg}`);
            bar.style.flex = String(share);
            bar.textContent = share >= 0.15 ? SEGMENTS[seg].icon : '';
            mix.append(bar);
          }
          body.append(
            card(
              setup.location === id,
              () => {
                setup.location = id as LocationId;
                render();
              },
              el('div', 'ob-card-title', `${l.icon} ${l.name}`),
              el('div', 'ob-card-text', l.description),
              el('div', 'ob-card-meta', t('Miete {rentPerDay}/Tag · Start {startCash} · Andrang {n} %', { rentPerDay: formatMoney(l.rentPerDay), startCash: formatMoney(l.startCash), n: Math.round(l.traffic * 100) })),
              mix,
            ),
          );
        }
        body.append(el('div', 'ob-legend', t('🪙 Sparfuchs · 🙂 Stammgast · 🎩 Feinschmecker')));
      } else if (step === 'cuisine') {
        head.append(el('h1', '', t('Was kommt auf den Tisch?')), el('p', '', t('Die Küche bestimmt deine Rezepte. Weitere lernst du im Spiel dazu.')));
        for (const id of CUISINE_IDS) {
          const c = CUISINES[id];
          const sample = c.recipes.filter((r) => r.course === 'main').slice(0, 4);
          body.append(
            card(
              setup.cuisine === id,
              () => {
                setup.cuisine = id as CuisineId;
                render();
              },
              el('div', 'ob-card-title', `${c.icon} ${c.name}`),
              el('div', 'ob-card-text', c.description),
              el('div', 'ob-card-meta', sample.map((r) => `${r.icon} ${r.name}`).join(' · ')),
            ),
          );
        }
      } else if (step === 'look') {
        head.append(el('h1', '', t('Welcher Look?')), el('p', '', t('Farben für Boden, Wände und Möbel. Rein optisch.')));
        for (const id of THEME_IDS) {
          const t = THEMES[id];
          const sw = el('div', 'ob-swatches');
          for (const c of themeSwatches(id)) {
            const s = el('span');
            s.style.background = c;
            sw.append(s);
          }
          body.append(
            card(
              setup.theme === id,
              () => {
                setup.theme = id as ThemeId;
                render();
              },
              el('div', 'ob-card-title', `${t.icon} ${t.name}`),
              el('div', 'ob-card-text', t.description),
              sw,
            ),
          );
        }
      } else {
        head.append(el('h1', '', t('Wie heißt dein Restaurant?')));
        const input = el('input', 'ob-input');
        input.type = 'text';
        input.maxLength = 28;
        input.placeholder = t('Name eingeben');
        input.value = setup.name;
        input.addEventListener('input', () => {
          setup.name = input.value;
          go.disabled = setup.name.trim().length === 0;
        });
        // Three of 30 suggestions per cuisine; the dice shows three others (P5c).
        const chips = el('div', 'ob-chips');
        const fill = () => {
          const all = NAME_SUGGESTIONS[setup.cuisine];
          chips.replaceChildren();
          for (let k = 0; k < 3; k++) {
            const n = all[(nameOffset + k) % all.length] ?? '';
            chips.append(
              button('ob-chip', n, () => {
                setup.name = n;
                input.value = n;
                go.disabled = false;
              }),
            );
          }
          const dice = button('ob-chip', t('🎲 Andere Namen'), () => {
            nameOffset = (nameOffset + 3) % all.length;
            fill();
          });
          chips.append(dice);
        };
        fill();
        const l = LOCATIONS[setup.location];
        const summary = el('div', 'ob-summary');
        summary.append(
          el('div', '', `${l.icon} ${l.name}`),
          el('div', '', `${CUISINES[setup.cuisine].icon} ${CUISINES[setup.cuisine].name}`),
          el('div', '', `${THEMES[setup.theme].icon} ${THEMES[setup.theme].name}`),
          el('div', '', t('💰 Startkapital {startCash}', { startCash: formatMoney(l.startCash) })),
        );
        body.append(input, chips, summary);
      }

      const back = button('btn', t('Zurück'), () => {
        step = STEPS[Math.max(0, idx - 1)] ?? 'location';
        render();
      });
      back.style.visibility = idx === 0 ? 'hidden' : 'visible';
      const last = step === 'name';
      const go = button('btn big good', last ? t('Restaurant eröffnen 🎉') : t('Weiter'), () => {
        if (!last) {
          step = STEPS[idx + 1] ?? 'name';
          if (step === 'name' && !setup.name) setup.name = NAME_SUGGESTIONS[setup.cuisine][0] ?? '';
          render();
          return;
        }
        if (!setup.name.trim()) return;
        setup.name = setup.name.trim();
        screen.remove();
        resolve(setup);
      });
      if (last) go.disabled = !setup.name.trim();
      foot.append(back, go);
      screen.append(head, body, foot);
    };
    render();
  });
}
