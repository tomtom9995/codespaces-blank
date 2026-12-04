import { euro, t } from './i18n';
import './app/lang';
import './icons.css';
import '@fontsource-variable/nunito/wght.css';
import { loadIcons } from './app/icons';
import { applyTextSize } from './app/textSize';
import './style.css';
import { GameController } from './app/game';
import { parseParams } from './app/params';
import { toPersonViews } from './app/people';
import { clearSave, getPref, loadGame, saveGame, setPref } from './app/save';
import { decodeSave, encodeSave } from './app/saveCode';
import { ROLE_NAMES } from './sim/staff';
import { recipeOf } from './sim/menu';
import { AutoQuality, QUALITY_LABEL, autoStart, storedQuality, type QualityPref } from './app/quality';
import { updateGlow } from './render/meshes';
import { bindTouchInput } from './input/touch';
import { applyTheme, themeBackground } from './render/palette';
import { createView } from './render/renderer';
import { topNeed } from './sim/advisor';
import { advanceClock, clockAlpha, createClock, type Speed } from './sim/clock';
import { clockText } from './sim/economy';
import { cellOf } from './sim/grid';
import { doorsOpen, queuedGroups } from './sim/guests';
import { CONFIG } from './sim/config';
import { createDemoState, createNewGame } from './sim/scenarios';
import { LOAD_ICON, liveLoad, loadLevel } from './sim/load';
import { runTicks, stepSim } from './sim/sim';
import { drainEvents, type SimState } from './sim/state';
import { onDuty } from './sim/shifts';
import { Sound } from './ui/audio';
import { mountBuildBar } from './ui/buildBar';
import { mountBuildInfo } from './ui/buildInfo';
import { mountCheckPanel } from './ui/checkPanel';
import { mountDebug } from './ui/debug';
import { formatSigned } from './ui/format';
import { mountHud } from './ui/hud';
import { mountMarketingPanel } from './ui/marketingPanel';
import { mountMenuPanel } from './ui/menuPanel';
import { runOnboarding } from './ui/onboarding';
import { loadingScreen } from './ui/loading';
import { mountStaffCard } from './ui/staffCard';
import { mountFinancePanel } from './ui/financePanel';
import { mountCareerPanel } from './ui/careerPanel';
import { FEATURE_NAMES, levelInfo } from './sim/career';
import { systemOpen, unlockedToday } from './sim/intro';
import { blockedObjects, computeSeating } from './sim/world';
import { clubOpenTonight } from './sim/business';
import { Music } from './ui/music';
import { Voice } from './ui/voice';
import { button, el } from './ui/dom';
import { closeOpenSheet, mountModal } from './ui/sheet';
import { mountPauseMenu } from './ui/pauseMenu';
import { runStartMenu } from './ui/startMenu';
import { BenchRecorder, budgetLines, pageBytes } from './app/bench';
import { mountOperationsPanel } from './ui/operationsPanel';
import { mountOptionsPanel } from './ui/optionsPanel';
import { mountHelpPanel } from './ui/helpPanel';
import { SEASON_INFO, WEATHER_INFO, daysLeftInSeason, hourOfDay, season, weekdayName } from './sim/calendar';
import { mountReport } from './ui/report';
import { mountSelectionPanel } from './ui/selectionPanel';
import { mountStaffPanel } from './ui/staffPanel';
import { mountTips } from './ui/tips';
import { mountToast } from './ui/toast';
import { mountStoryModal } from './ui/storyModal';
import { bindKeyboard } from './input/keyboard';
import type { Panel } from './input/keys';

applyTextSize();
const params = parseParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const uiRoot = document.querySelector<HTMLElement>('#ui');
if (!canvas || !uiRoot) throw new Error('Missing #scene or #ui');
const isDemo = params.scenario === 'demo';
const loading = loadingScreen();

/** Loads a save code (start screen, options): returns an error text, or reloads with the loaded game. */
async function importSave(code: string, beforeSave?: () => void): Promise<string | null> {
  try {
    const loaded = await decodeSave(code);
    if (loaded.phase === 'gameOver') return t('Dieser Spielstand ist schon pleite.');
    beforeSave?.();
    if (!saveGame(loaded)) return t('Speichern nicht möglich (privater Modus?).');
    location.href = location.pathname + (params.debug ? '?debug=1' : '');
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

async function initialState(root: HTMLElement): Promise<SimState> {
  if (isDemo && !params.menu) return createDemoState(params.seed ?? 12345);
  let saved = isDemo ? null : loadGame();
  // A bankrupt restaurant is over: start fresh instead of showing it again.
  if (saved && saved.phase === 'gameOver') {
    clearSave();
    saved = null;
  }
  // The boot screen makes way for the start screen (P2f).
  loading.hide();
  const info = saved ? { name: saved.setup.name, day: saved.day, cash: saved.cash } : null;
  const choice = await runStartMenu(root, info, { onImport: (code) => importSave(code) });
  if (isDemo) return createDemoState(params.seed ?? 12345);
  if (choice === 'continue' && saved) return saved;
  clearSave();
  const setup = await runOnboarding(root);
  return createNewGame(params.seed ?? Math.floor(Math.random() * 1e9), setup);
}

async function startGame(sim: SimState, canvas: HTMLCanvasElement, uiRoot: HTMLElement): Promise<void> {
  applyTheme(sim.setup.theme);
  document.body.style.background = themeBackground(sim.setup.theme);
  document.title = t('{name} – Restaurant-Simulator', { name: sim.setup.name });

  /** Saving is disabled for the demo so it never overwrites a real game. */
  let leaving = false;
  const persist = () => {
    if (!isDemo && !leaving) saveGame(sim);
  };

  const clock = createClock(1);
  // ?quality=low|medium|high overrides the stored choice for this visit (screenshots, tests).
  const qParam = new URLSearchParams(location.search).get('quality');
  let qualityPref: QualityPref =
    qParam === 'low' || qParam === 'medium' || qParam === 'high' ? qParam : storedQuality();
  const quality = qualityPref === 'auto' ? autoStart() : qualityPref;
  // ?webgl=1 forces the WebGL2 backend (for comparisons / troubleshooting).
  // A device where WebGPU failed before keeps using WebGL2 (see the render loop).
  const forceWebGL = new URLSearchParams(location.search).get('webgl') === '1' || getPref('webglFallback') === '1';
  loading.show(t('{name} öffnet', { name: sim.setup.name }));
  loading.step(t('Grafik wird gestartet …'), 0.15);
  await loadIcons();
  const view = await createView(canvas, sim.grid.width, sim.grid.depth, cellOf(sim.grid, sim.entrance), quality, forceWebGL);
  loading.step(t('Restaurant wird eingerichtet …'), 0.35);
  view.objects.sync(sim.objects);
  view.lot.update(sim);
  await view.prepare(sim.phase === 'running' ? hourOfDay(sim) : 23.5, (label, p) => loading.step(label, p));

  const toast = mountToast(uiRoot);
  const sound = new Sound();
  // Audio may only start after a user gesture (iOS).
  const music = new Music();
  const voice = new Voice();
  document.addEventListener(
    'pointerdown',
    () => {
      sound.unlock();
      music.start();
    },
    { capture: true },
  );
  document.addEventListener(
    'click',
    (e) => {
      if ((e.target as HTMLElement | null)?.closest('button')) sound.play('click');
    },
    { capture: true },
  );
  let game: GameController;

  function setSpeed(s: Speed): void {
    clock.speed = s;
    hud.setSpeed(s);
  }

  function newGame(): void {
    // Leaving the page fires visibilitychange → persist(); it must not bring the old game back.
    leaving = true;
    clearSave();
    const q = params.debug ? '?debug=1' : '';
    location.href = location.pathname + q;
  }

  /** Runs a command, refreshes open panels. */
  const run = (cmd: Parameters<GameController['command']>[0], okText?: string) => {
    if (isDemo && cmd.type === 'switchBranch') {
      toast(t('Im Demo kann nicht gewechselt werden'));
      return { ok: false as const, error: 'invalid' as const };
    }
    const r = game.command(cmd);
    if (r.ok && cmd.type === 'switchBranch') {
      // Another restaurant: save and reload so the 3D scene is rebuilt for it.
      saveGame(sim);
      leaving = true;
      location.reload();
      return r;
    }
    if (r.ok && okText) toast(okText);
    if (!r.ok) {
      sound.play('error');
      sound.buzz(40);
    }
    view.lot.update(sim);
    staffPanel.refresh(sim);
    menuPanel.refresh(sim);
    checkPanel.refresh(sim);
    marketingPanel.refresh(sim);
    return r;
  };

  const hud = mountHud(uiRoot, {
    onBuild: () => game.setMode(game.mode === 'build' ? 'play' : 'build'),
    onStaff: () => staffPanel.open(sim),
    onMenu: () => menuPanel.open(sim),
    onCheck: () => checkPanel.open(sim),
    onOperations: () => operationsPanel.open(sim),
    onCash: () => financePanel.open(sim),
    onCareer: () => careerPanel.open(sim),
    onClock: () => {
      const se = SEASON_INFO[season(sim)];
      const w = WEATHER_INFO[sim.calendar.weather];
      toast(t('Tag {day} · {weekday} · {icon} {season} (noch {days} Tage) · {wIcon} {weather}, {temperature} °C', { day: sim.day, weekday: weekdayName(sim), icon: se.icon, season: se.name, days: daysLeftInSeason(sim), wIcon: w.icon, weather: w.name, temperature: sim.calendar.temperature }));
    },
    onMarketing: () => marketingPanel.open(sim),
    onQueue: () => {
      const door = cellOf(sim.grid, sim.entrance);
      view.rig.focus(door.x + 0.5, door.z + 2.5);
    },
    onOptions: () => pauseMenu.open(),
    onSpeed: setSpeed,
    onHeatmap: () => {
      view.heatmap.setVisible(!view.heatmap.visible, sim);
      return view.heatmap.visible;
    },
  });
  const buildBar = mountBuildBar(uiRoot, {
    onSelect: (item) => game.selectItem(item),
    onRotate: () => game.rotate(),
    onUndo: () => game.undo(),
    onFill: () => game.toggleFill(),
    onClose: () => game.setMode('play'),
  });
  const selection = mountSelectionPanel(uiRoot, {
    onSell: () => game.sellSelected(),
    onMove: () => game.moveSelected(),
    onRotate: () => game.rotateSelected(),
    onUpgrade: () => game.upgradeSelected(),
    onClose: () => game.deselect(),
  });
  // PL-1: turn knob right next to the selected piece of furniture.
  const knob = document.createElement('button');
  knob.className = 'rotate-knob';
  knob.type = 'button';
  knob.textContent = '↻';
  knob.setAttribute('aria-label', t('Möbel drehen'));
  knob.hidden = true;
  knob.addEventListener('click', (e) => {
    e.stopPropagation();
    game.rotateSelected();
  });
  for (const ev of ['pointerdown', 'touchstart'] as const) knob.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  uiRoot.append(knob);
  const placeKnob = () => {
    const p = game.knobPoint();
    if (!p) {
      knob.hidden = true;
      return;
    }
    const r = canvas.getBoundingClientRect();
    knob.hidden = false;
    knob.style.transform = `translate(${Math.round(r.left + p.x)}px, ${Math.round(r.top + p.y)}px)`;
  };
  const staffPanel = mountStaffPanel(uiRoot, {
    onHire: (id, withStove) => {
      const c = sim.candidates.find((x) => x.id === id);
      run({ type: 'hireCandidate', id, ...(withStove ? { withStove } : {}) }, c ? t('{name} ist jetzt im Team{n}', { name: c.name, n: withStove ? t(' – der neue Herd steht in der Küche 🔥') : '' }) : undefined);
    },
    onFire: (id) => run({ type: 'fire', id }),
    onRaise: (id) => run({ type: 'raise', id }, t('Gehalt erhöht – die Stimmung steigt')),
    onDetails: (id) => staffCard.open(sim, id),
    onPlanDay: (id, weekday, plan) => {
      run({ type: 'setPlanDay', id, weekday, plan });
      staffPanel.refresh(sim);
    },
    onSuggestPlan: () => {
      const r = run({ type: 'suggestPlan' });
      if (r.ok) {
        const left = (r.ids ?? []).map((id) => sim.staff.find((m) => m.id === id)?.name.split(' ')[0]).filter(Boolean);
        toast(left.length > 0 ? t('✨ Plan steht – für {n} reicht das Team nicht für einen freien Tag', { n: left.join(', ') }) : t('✨ Plan steht – jeder hat frei, die Stoßzeiten sind besetzt'));
      }
      staffPanel.refresh(sim);
    },
    onPlanReset: () => {
      for (const m of sim.staff) run({ type: 'setShift', id: m.id, shift: 'full' });
      toast(t('↺ Alle arbeiten wieder ganztags'));
      staffPanel.refresh(sim);
    },
  });
  const staffCard = mountStaffCard(uiRoot, {
    onRaise: (id) => {
      run({ type: 'raise', id }, t('Gehalt erhöht – die Stimmung steigt'));
      staffCard.refresh(sim);
    },
    onBreak: (id) => {
      run({ type: 'sendBreak', id }, t('☕ Ab in die Pause'));
      staffCard.refresh(sim);
    },
    onFire: (id) => run({ type: 'fire', id }),
    onTalk: (id, action) => {
      const name = sim.staff.find((m) => m.id === id)?.name ?? '';
      const r = run({ type: 'talkTo', id, action });
      if (r.ok) toast(r.id === 1 ? (action === 'dayOff' ? t('🌴 {name} freut sich auf den freien Tag', { name }) : t('💬 {name} fühlt sich ernst genommen 🙂', { name })) : t('💬 Das Gespräch mit {name} brachte nichts 😕', { name }));
      staffCard.refresh(sim);
    },
    onShift: (id, shift) => {
      run({ type: 'setShift', id, shift }, t('Schicht geändert'));
      staffCard.refresh(sim);
    },
    onCourse: (id, course) => {
      run({ type: 'bookCourse', staffId: id, course }, t('🎓 Kurs gebucht'));
      staffCard.refresh(sim);
    },
    onFollow: (id) => {
      view.rig.follow(() => view.people.positionOf(id));
      toast(t('🎥 Kamera folgt – zum Beenden wischen'));
    },
  });
  const helpPanel = mountHelpPanel(uiRoot);
  const careerPanel = mountCareerPanel(uiRoot, {
    onHelp: () => helpPanel.open(0),
    onMove: (id) => {
      run({ type: 'relocate', to: id }, id ? t('🚚 Umzug geplant – heute Nacht geht es los') : t('Umzug abgesagt'));
      careerPanel.refresh(sim);
    },
  });
  const financePanel = mountFinancePanel(uiRoot, {
    onTakeLoan: (product) => {
      run({ type: 'takeLoan', product }, t('🏦 Kredit ausgezahlt'));
      financePanel.refresh(sim);
      careerPanel.refresh(sim);
    },
    onRepayLoan: (id) => {
      run({ type: 'repayLoan', id }, t('Kredit abgelöst'));
      financePanel.refresh(sim);
    },
    onAcceptDeal: (id) => {
      run({ type: 'acceptDeal', id }, t('🤝 Deal steht'));
      financePanel.refresh(sim);
    },
    onCancelDeal: (id) => {
      run({ type: 'cancelDeal', id }, t('Vertrag beendet'));
      financePanel.refresh(sim);
    },
  });
  const menuPanel = mountMenuPanel(uiRoot, {
    onPrice: (dish, price) => run({ type: 'setPrice', dish, price }),
    onRemove: (id) => run({ type: 'removeFromMenu', id }),
    onAdd: (id) => run({ type: 'addToMenu', id }),
    onLearn: (id) => run({ type: 'learnRecipe', id }, t('Neues Rezept gelernt 📖')),
    onIngredients: (level) => run({ type: 'setIngredients', level }),
    onSupplier: (group, tier) => run({ type: 'setSupplier', group, tier }),
    onTableware: () => run({ type: 'upgradeTableware' }, t('🍽 Neues Geschirr ist da')),
    onSpecial: (id) => {
      run({ type: 'setSpecial', recipeId: id }, id ? t('⭐ Neues Tagesgericht') : t('Kein Tagesgericht mehr'));
      menuPanel.refresh(sim);
    },
  });
  const checkPanel = mountCheckPanel(uiRoot);
  const operationsPanel = mountOperationsPanel(uiRoot, (cmd, ok) => {
    run(cmd, ok);
    operationsPanel.refresh(sim);
  });
  const marketingPanel = mountMarketingPanel(uiRoot, {
    onCampaign: (id) => run({ type: 'toggleCampaign', id }),
    onPromotion: (id) => run({ type: 'togglePromotion', id }),
  });
  const tips = mountTips(uiRoot);
  const optionsPanel = mountOptionsPanel(uiRoot, {
    quality: () => qualityPref,
    onQuality: (q: QualityPref) => {
      qualityPref = q;
      setPref('quality', q);
      autoQuality.stop();
      view.setQuality(q === 'auto' ? autoStart() : q);
    },
    onNewGame: newGame,
    onToggleSound: () => sound.toggle(),
    onResetTips: () => tips.reset(),
    soundLabel: () => sound.label,
    onToggleMusic: () => music.toggle(),
    musicLabel: () => music.label,
    onToggleVoice: () => voice.toggle(),
    voiceLabel: () => voice.label,
    onHelp: () => helpPanel.open(0),
    onExport: () => encodeSave(sim),
    onImport: async (code) => {
      // Same as a new game: the old state must not be saved over the loaded one.
      const err = await importSave(code, () => (leaving = true));
      if (err) leaving = false;
      return err;
    },
  });
  // Pause menu (P2f): ⚙ or Esc; the clock stands still while it is open.
  let speedBeforePause: Speed = 1;
  const pauseMenu = mountPauseMenu(uiRoot, {
    onPause: () => {
      speedBeforePause = clock.speed;
      setSpeed(0);
    },
    onResume: () => setSpeed(speedBeforePause),
    onOptions: () => optionsPanel.open(),
    onHelp: () => helpPanel.open(0),
    onMainMenu: () => {
      persist();
      leaving = true;
      location.href = location.pathname + (params.debug ? '?debug=1' : '');
    },
  });
  const report = mountReport(uiRoot, {
    onNextDay: () => {
      game.command({ type: 'startDay' });
      persist();
      // A morning event may be waiting.
      if (sim.events.length > 0) handleEvents();
      story.sync(sim);
    },
    onNewGame: newGame,
  });

  const story = mountStoryModal(
    uiRoot,
    (option) => {
      const r = run({ type: 'decide', option });
      persist();
      return r.ok;
    },
    (text) => voice.say(text, 'narrator'),
  );

  game = new GameController(sim, view, {
    buildBar,
    selection,
    toast,
    setMode: (m) => hud.setMode(m),
    play: (s) => sound.play(s),
    personTapped: (id) => {
      // Staff → detail card; guests → the camera follows them.
      if (!sim.staff.some((m) => m.id === id)) return false;
      staffCard.open(sim, id);
      return true;
    },
  });
  // Touch: the piece floats above the finger while aiming (PL-1); mouse aims exactly.
  game.aimLift = matchMedia('(pointer: coarse)').matches ? 56 : 0;
  mountBuildInfo(uiRoot);
  const debug = params.debug ? mountDebug(uiRoot) : null;
  debug?.addToggles([
    { label: t('GTAO (Umgebungsverdeckung)'), get: () => view.postFlags.ao, set: (on) => view.setPost({ ao: on }) },
    { label: t('Bloom'), get: () => view.postFlags.bloom, set: (on) => view.setPost({ bloom: on }) },
    { label: t('Tilt-Shift'), get: () => view.postFlags.tiltShift, set: (on) => view.setPost({ tiltShift: on }) },
    { label: t('Farbkorrektur'), get: () => view.postFlags.grade, set: (on) => view.setPost({ grade: on }) },
    { label: t('Vignette'), get: () => view.postFlags.vignette, set: (on) => view.setPost({ vignette: on }) },
    { label: 'FXAA', get: () => view.postFlags.aa, set: (on) => view.setPost({ aa: on }) },
  ]);
  setSpeed(1);

  // A loaded save may be sitting on a finished day.
  if (sim.phase === 'report' && sim.reports.length > 0) report.showDay(sim.reports.at(-1)!, sim.reports, sim.calendar.startWeekday);
  if (sim.phase === 'gameOver') report.showGameOver(sim.reports.at(-1), sim.day, sim.gameOverReason);
  story.sync(sim);
  if (sim.day === 1 && sim.dayTick === 0 && !isDemo) toast(t('Willkommen im {name}! 🎉', { name: sim.setup.name }));

  bindTouchInput(canvas, {
    onDown: () => view.rig.stopGlide(),
    onUp: () => view.rig.release(),
    onPan: (a, b) => view.rig.pan(a.x, a.y, b.x, b.y),
    onPinch: (c, f) => view.rig.zoomAt(c.x, c.y, f),
    onWheelZoom: (x, y, f) => view.rig.zoomAt(x, y, f),
    onTap: (p) => game.tap(p.x, p.y),
    onHold: (p) => game.holdStart(p.x, p.y),
    onHoldMove: (p) => game.holdMove(p.x, p.y),
    onHoldEnd: (p) => game.holdEnd(p.x, p.y),
    onHoldCancel: () => game.holdCancel(),
    onRotate: (_c, a) => view.rig.rotate(a),
  });

  // Keyboard (P2e): shortcuts, held WASD/arrows move the view (see src/input/keys.ts).
  let resumeSpeed: Speed = 1;
  const openPanel = (p: Panel) => {
    if (p === 'build') game.setMode(game.mode === 'build' ? 'play' : 'build');
    else if (p === 'staff') staffPanel.open(sim);
    else if (p === 'menu') menuPanel.open(sim);
    else if (p === 'marketing') marketingPanel.open(sim);
    else if (p === 'operations') operationsPanel.open(sim);
    else if (p === 'check') checkPanel.open(sim);
    else if (p === 'finance') financePanel.open(sim);
    else if (p === 'help') helpPanel.open(0);
    else optionsPanel.open();
  };
  const keyboard = bindKeyboard(
    (a) => {
      const cx = canvas.clientWidth / 2;
      const cy = canvas.clientHeight / 2;
      if (a.type === 'pause') {
        if (clock.speed === 0) setSpeed(resumeSpeed);
        else {
          resumeSpeed = clock.speed;
          setSpeed(0);
        }
      } else if (a.type === 'speed') setSpeed(a.speed);
      else if (a.type === 'zoom') view.rig.zoomAt(cx, cy, a.dir > 0 ? 1.2 : 1 / 1.2);
      else if (a.type === 'rotate') view.rig.rotate((a.dir * Math.PI) / 12);
      else if (a.type === 'escape') {
        if (pauseMenu.isOpen) pauseMenu.close();
        else if (closeOpenSheet()) return;
        else if (game.mode === 'build') game.setMode('play');
        else if (game.selectedId) game.deselect();
        else pauseMenu.open();
      } else openPanel(a.panel);
    },
    (m) => helpPanel.setMode(m),
  );

  new ResizeObserver(() => view.resize()).observe(canvas);
  // Landscape (P2c): an open side panel covers the right – centre the restaurant in the free area.
  const syncInset = () => {
    const r = uiRoot.querySelector<HTMLElement>('.panel-sheet:not(.hidden)')?.getBoundingClientRect();
    // Width plus margin (the slide-in animation may still be moving the panel).
    view.rig.setRightInset(r && r.width < innerWidth * 0.6 ? r.width + 16 : 0);
  };
  new MutationObserver(syncInset).observe(uiRoot, { attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', syncInset);

  // Pause when the tab is hidden (and save); resume without a giant delta.
  let hidden = document.hidden;
  let last = performance.now();
  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden;
    last = performance.now();
    if (hidden) persist();
    music.pause(hidden);
  });

  function handleEvents(): void {
    const door = cellOf(sim.grid, sim.entrance);
    for (const e of drainEvents(sim)) {
      switch (e.type) {
        case 'deliveryOut': {
          // The rider picks the order up at the counter.
          const c = sim.objects.find((o) => o.type === 'counter') ?? sim.objects.find((o) => o.type === 'stove');
          if (c) {
            view.floating.spawn(`🛵 ${formatSigned(e.amount)}`, c.x, c.z, '#e9732e');
            view.coins.burst(c.x, c.z, e.amount);
          }
          sound.play('coin');
          break;
        }
        case 'payment':
          view.floating.spawn(formatSigned(e.amount), e.x, e.z);
          view.coins.burst(e.x, e.z, e.amount);
          sound.play('coin');
          break;
        case 'groupArrived':
          sound.play('door');
          view.passersby.turnIntoGuest(door.x + 3);
          break;
        case 'groupTurnedAway':
          view.floating.spawn(t('🚫 Voll'), door.x + 2, door.z + 3, '#c4473a');
          break;
        case 'groupLeft':
          if (e.angry) {
            sound.play('angry');
            view.floating.spawn('😠', door.x, door.z, '#c4473a');
          }
          break;
        case 'feedback':
          if (e.good) view.floating.spawn('😊', door.x, door.z - 1, '#2f8a4c');
          break;
        case 'staffQuit':
          toast(t('🚪 {name}{role} hat gekündigt{reason}', { name: e.name, role: e.role ? ` (${ROLE_NAMES[e.role]})` : '', reason: e.reason ? ` – ${e.reason}` : '' }));
          sound.play('angry');
          break;
        case 'skillUp':
          toast(t('{name} ist besser geworden: {stars}', { name: e.name, stars: '★'.repeat(e.skill) }));
          break;
        case 'signatureDish': {
          const r = recipeOf(sim, e.recipeId);
          toast(t('👨‍🍳 {name} hat ein Signature-Gericht: {icon} {dish}', { name: e.name, icon: r?.icon ?? '', dish: r?.name ?? '' }));
          sound.play('fanfare');
          break;
        }
        case 'dishStars': {
          const r = recipeOf(sim, e.recipeId);
          const dish = `${r?.icon ?? ''} ${r?.name ?? ''}`;
          if (e.stars === 5) toast(t('⭐ Die Gäste lieben {dish}: jetzt 5 Sterne!', { dish }));
          else if (e.stars <= 2) toast(t('⚠ {dish} fällt bei den Gästen durch: {stars}. Bessere Zutaten oder ein geübter Koch helfen.', { dish, stars: '★'.repeat(e.stars) + '☆'.repeat(5 - e.stars) }));
          else toast(t('{dish} hat keine 5 Sterne mehr.', { dish }));
          if (e.stars === 5) sound.play('reward');
          break;
        }
        case 'cookFamous':
          toast(e.fame >= 90 ? t('🌟 {name} ist jetzt ein Star-Koch!', { name: e.name }) : e.fame >= 60 ? t('📰 Die ganze Stadt spricht von {name}.', { name: e.name }) : t('🗣 {name} wird in der Nachbarschaft bekannt.', { name: e.name }));
          sound.play('fanfare');
          break;
        case 'regularWish':
          toast(t('💭 Stammgast {name}: {text}', { name: e.name, text: e.text }));
          voice.say(t('{wish}, bitte!', { wish: e.text.startsWith(t('Wünscht sich')) ? t('Ich wünsche mir') + e.text.slice(t('Wünscht sich').length) : e.text }), 'guest');
          break;
        case 'staffSick':
          toast(t('🤒 {name} hat sich heute krankgemeldet', { name: e.name }));
          break;
        case 'moved':
          // New building: rebuild the scene.
          view.lot.update(sim);
          view.objects.sync(sim.objects);
          applyTheme(sim.setup.theme);
          toast(t('🚚 Willkommen im neuen Lokal: {title}', { title: e.title }));
          sound.play('fanfare');
          break;
        case 'trainingDone':
          toast(`🎓 ${e.name} hat „${e.course}“ abgeschlossen`);
          sound.play('reward');
          break;
        case 'levelUp': {
          const l = levelInfo(sim);
          const perks = [Number.isFinite(l.maxTables) ? t('bis {maxTables} Tische', { maxTables: l.maxTables }) : t('unbegrenzt Tische'), ...l.unlocks.map((f) => FEATURE_NAMES[f])];
          toast(t('🎉 Neue Stufe: {icon} {name} – {n}', { icon: l.icon, name: l.name, n: perks.join(', ') }));
          music.stinger('up');
          voice.say(t('Neue Stufe: {name}.', { name: l.name }), 'narrator');
          sound.play('fanfare');
          break;
        }
        case 'goalReached':
          toast(t('🏅 Ziel erreicht: {goal}', { goal: e.goal }));
          sound.play('reward');
          break;
        case 'systemUnlocked':
          toast(t('🔓 Neu: {icon} {label} – {what}', { icon: e.icon, label: e.label, what: e.what }));
          sound.play('unlock');
          break;
        case 'dailyDone':
          toast(t('✅ Tagesaufgabe geschafft: {task} · +{n}', { task: e.title, n: euro(e.reward) }));
          hud.flashCash(e.reward);
          sound.play('reward');
          break;
        case 'dayEnded':
          music.stinger('day');
          sound.play('day');
          persist();
          if (sim.phase === 'report') report.showDay(sim.reports.at(-1)!, sim.reports, sim.calendar.startWeekday);
          break;
        case 'story':
          sound.play('day');
          story.sync(sim);
          break;
        case 'gameOver':
          persist();
          report.showGameOver(sim.reports.at(-1), sim.day, sim.gameOverReason);
          break;
        default:
          break;
      }
    }
  }

  // Auto quality: measure the first seconds and step down if the device struggles.
  const autoQuality = new AutoQuality(view.quality, (q) => {
    view.setQuality(q);
    toast(t('🎨 Grafik auf „{n}“ gestellt, damit es flüssig bleibt', { n: QUALITY_LABEL[q] }));
  });
  if (qualityPref !== 'auto' || params.bench) autoQuality.stop();

  // ?bench=1: 2 s warm-up, then 10 s of measured frames with a slowly turning camera.
  const bench = params.bench ? new BenchRecorder() : null;
  let benchWarm = 0;
  let benchDone = false;
  const benchFrame = (dt: number) => {
    if (!bench || benchDone || frameNo < 3) return;
    view.rig.rotate(dt * 0.25);
    if (benchWarm < 2) {
      benchWarm += dt;
      return;
    }
    const info = view.renderer.info.render;
    bench.frame(dt * 1000, info.drawCalls, info.triangles);
    if (bench.elapsed < 10) return;
    benchDone = true;
    const r = bench.summary({ backend: view.backend, quality: QUALITY_LABEL[view.quality], dpr: view.renderer.getPixelRatio(), bytes: pageBytes() });
    (window as unknown as { __bench: unknown }).__bench = r;
    const modal = mountModal(uiRoot);
    modal.card.replaceChildren(
      el('div', 'modal-title', t('⏱ Leistungstest')),
      el('div', 'report-sub', t('{backend} · {quality} · DPR {dpr} · {frames} Frames in {n} s', { backend: r.backend, quality: r.quality, dpr: r.dpr, frames: r.frames, n: r.seconds.toFixed(1) })),
      ...budgetLines(r).map((l) => el('div', `report-line ${l.ok ? 'good' : 'bad'}`, `${l.ok ? '✅' : '⚠'} ${l.text}`)),
      button('btn big good wide', t('Weiterspielen'), () => modal.close()),
    );
    modal.open();
  };

  let fpsFrames = 0;
  let fpsTime = 0;
  let fps = 0;
  let lastCash = -1;
  /** Cash after the last frame's ticks; the difference at the next frame start is the player's doing. */
  let cashSeen: number | null = null;
  let frameNo = 0;

  let renderFailed = false;
  let failStreak = 0;
  let okFrames = 0;
  /** Rendering keeps failing: retry once on WebGL2, otherwise show the error on screen. */
  const onRenderError = (err: unknown) => {
    if (!renderFailed) console.error('render failed:', err);
    renderFailed = true;
    failStreak++;
    if (failStreak !== 20) return;
    const text = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    if (view.backend === 'WebGPU' && getPref('webglFallback') !== '1') {
      setPref('webglFallback', '1');
      persist();
      loading.show(t('Grafik wird umgestellt'));
      loading.step(t('WebGPU klappt hier nicht – starte mit WebGL …'), 0.3);
      setTimeout(() => location.reload(), 600);
      return;
    }
    const box = el('div', 'render-error');
    box.append(
      el('div', 'row-title', t('⚠ Die 3D-Ansicht kann nicht gezeichnet werden')),
      el('div', 'row-sub', `${view.backend} · ${QUALITY_LABEL[view.quality]} · ${text}`),
      button('btn small', t('Grafik auf Niedrig & neu laden'), () => {
        setPref('quality', 'low');
        persist();
        location.reload();
      }),
    );
    uiRoot.append(box);
  };
  // WebGPU reports most GPU problems asynchronously instead of throwing:
  // validation errors and a lost device (e.g. out of memory on phones).
  const device = (view.renderer.backend as { device?: GPUDevice | null }).device;
  if (device) {
    device.addEventListener('uncapturederror', (e) => {
      const ev = e as GPUUncapturedErrorEvent;
      for (let i = 0; i < 20; i++) onRenderError(new Error(ev.error.message));
    });
  }
  view.renderer.onDeviceLost = (info: { message?: string; reason?: string | null }) => {
    for (let i = 0; i < 20; i++) onRenderError(new Error(`GPU verloren: ${info.reason ?? ''} ${info.message ?? ''}`));
  };
  function frame(now: number): void {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    if (hidden) return;
    frameNo++;
    autoQuality.tick(dt);

    const kp = keyboard.pan();
    if (kp.x || kp.y) {
      const cx = canvas.clientWidth / 2;
      const cy = canvas.clientHeight / 2;
      const d = Math.min(canvas.clientWidth, canvas.clientHeight) * 1.2 * dt;
      view.rig.pan(cx, cy, cx - kp.x * d, cy - kp.y * d);
    }

    // Money you moved yourself since the last frame (buying, selling, decisions) floats off the cash chip (P6d).
    if (cashSeen !== null && Math.abs(sim.cash - cashSeen) >= 1) {
      hud.flashCash(sim.cash - cashSeen);
      if (game.mode !== 'build') sound.play(sim.cash < cashSeen ? 'buy' : 'coin');
    }
    const ticks = sim.phase === 'running' ? advanceClock(clock, dt) : 0;
    for (let i = 0; i < ticks; i++) stepSim(sim);
    // Events can also come from skip() or commands, so check every frame.
    if (sim.events.length > 0) handleEvents();
    if (ticks > 0) view.objects.sync(sim.objects);
    if (frameNo % 30 === 0) view.lot.update(sim);
    if (frameNo % 15 === 0) view.signs.update(sim);
    if (sim.cash !== lastCash) {
      lastCash = sim.cash;
      hud.setCash(sim.cash);
      if (game.mode === 'build') buildBar.setAffordable(sim.cash);
    }
    cashSeen = sim.cash;
    placeKnob();
    hud.setClock(weekdayName(sim), clockText(sim), WEATHER_INFO[sim.calendar.weather].icon, sim.phase === 'running' && !doorsOpen(sim));
    hud.setRating(sim.rating, levelInfo(sim).icon);
    hud.setSystems(
      { marketing: systemOpen(sim, 'marketing'), operations: systemOpen(sim, 'operations') },
      unlockedToday(sim).map((u) => u.id),
    );
    if (frameNo % 10 === 0) {
      const q = queuedGroups(sim);
      const urgency = q.reduce((m, g) => Math.max(m, g.patienceMax > 0 ? 1 - g.patience / g.patienceMax : 0), 0);
      const guests = q.reduce((a, g) => a + g.size, 0);
      hud.setQueue(q.length, urgency);
      view.queue.update(q.length, guests, urgency, q.length >= CONFIG.maxWaitingGroups);
      hud.setLoad(loadView(sim));
    }
    if (frameNo % 30 === 0) view.heatmap.update(sim);
    if (frameNo % 20 === 0) {
      staffPanel.refresh(sim);
      checkPanel.refresh(sim);
      marketingPanel.refresh(sim);
      operationsPanel.refresh(sim);
      const need = sim.dayTick > 200 || sim.day > 1 ? topNeed(sim) : null;
      hud.setNeed(need ? `${need.icon} ${need.label}: ${need.value < 0.35 ? t('dringend') : t('ausbaufähig')}` : null, !!need && need.value < 0.35);
    }

    view.people.update(toPersonViews(sim), clockAlpha(clock), now / 1000);
    view.plates.update(sim);
    view.steam.update(sim, dt);
    if (frameNo % 15 === 0) tips.update(sim, game.mode === 'build' || sim.phase !== 'running');
    view.floating.update(dt);
    // Day/night: after closing (report, game over) it is night.
    view.daylight.setWeather(sim.calendar.weather);
    view.daylight.setHour(sim.phase === 'running' ? hourOfDay(sim) : 23.5);
    updateGlow(view.daylight.lamps);
    try {
      view.render(dt);
      if (++okFrames > 30) failStreak = 0;
    } catch (err) {
      // Never let one bad frame stop the loop.
      okFrames = 0;
      onRenderError(err);
    }
    // A few real frames on screen → the loading screen fades out.
    if (frameNo === 3) loading.hide();
    benchFrame(dt);
    // Live staff card (task and mood change while it is open).
    if (frameNo % 15 === 0) {
      // Music follows the time of day and how busy it is.
      const seats = computeSeating(sim).reduce((a, t) => a + Math.min(t.capacity, t.chairIds.length), 0) || 1;
      const seated = sim.guests.filter((g) => g.seatId).length;
      music.setMood({
        hour: sim.phase === 'running' ? hourOfDay(sim) : 23.5,
        busy: Math.min(1, seated / seats + sim.groups.filter((g) => g.phase === 'waiting').length * 0.08),
        closed: sim.phase !== 'running',
        club: clubOpenTonight(sim),
      });
      view.blocked.set(blockedObjects(sim));
      staffCard.refresh(sim);
      financePanel.refresh(sim);
    }

    if (debug) {
      fpsFrames++;
      fpsTime += dt;
      if (fpsTime >= 0.5) {
        fps = fpsFrames / fpsTime;
        fpsFrames = 0;
        fpsTime = 0;
      }
      const info = view.renderer.info.render;
      debug.update({
        fps,
        tick: sim.tick,
        objects: sim.objects.length,
        guests: sim.guests.length,
        groups: sim.groups.length,
        served: sim.stats.guestsServed,
        lost: sim.stats.guestsLost,
        zoom: view.rig.zoom,
      backend: `${view.backend} · ${QUALITY_LABEL[view.quality]}`,
        drawCalls: info.drawCalls,
        triangles: info.triangles,
        pixelRatio: view.renderer.getPixelRatio(),
      });
    }
  }
  requestAnimationFrame(frame);

  // Expose a handle for screenshots / debugging.
  (window as unknown as { __game: unknown }).__game = {
    sim,
    params,
    game,
    setSpeed,
    sound,
    music,
    /** Fast-forward n ticks (debugging / screenshots). */
    skip: (n: number) => runTicks(sim, n),
  };
}

void initialState(uiRoot).then((sim) => startGame(sim, canvas, uiRoot));

/** HUD view of the live load: chip text, colour and the details shown on tap. */
function loadView(sim: SimState): { text: string; level: 'ok' | 'warn' | 'bad'; title: string; lines: string[] } | null {
  if (sim.phase !== 'running' || (sim.groups.length === 0 && sim.orders.length === 0)) return null;
  const l = liveLoad(sim);
  const orders = l.ordersQueued + l.ordersCooking + l.ordersReady;
  const team = (['waiter', 'cook'] as const)
    .map((role) => {
      const on = sim.staff.filter((m) => m.role === role && onDuty(sim, m));
      if (on.length === 0) return t('{n}: niemand im Dienst', { n: role === 'waiter' ? t('Kellner') : t('Küche') });
      const avg = on.reduce((a, m) => a + (m.load ?? 0), 0) / on.length;
      return `${role === 'waiter' ? t('Kellner') : t('Küche')} ${Math.round(avg * 100)} % ${LOAD_ICON[loadLevel(avg)]}`;
    })
    .join(' · ');
  const lines = [
    t('🍽 Tische: {tablesUsed} von {tablesTotal} belegt', { tablesUsed: l.tablesUsed, tablesTotal: l.tablesTotal }),
    t('🚶 Am Eingang: {queue}', { queue: l.queueGroups > 0 ? t('{queueGroups} Gruppen ({queueGuests} Gäste)', { queueGroups: l.queueGroups, queueGuests: l.queueGuests }) : t('niemand') }),
    t('🧾 Bestellungen: {n}', { n: orders === 0 ? t('keine offen') : t('{ordersQueued} warten auf die Küche, {ordersCooking} am Herd, {ordersReady} fertig am Pass', { ordersQueued: l.ordersQueued, ordersCooking: l.ordersCooking, ordersReady: l.ordersReady }) }),
    t('🙋 Tische warten auf Kellner: {tablesCalling}', { tablesCalling: l.tablesCalling }),
    `👥 ${team}`,
  ];
  const b = l.bottleneck;
  return {
    text: `🍽 ${l.tablesUsed}/${l.tablesTotal} · 🧾 ${orders}${b ? ` · ${b.icon}` : ''}`,
    level: b ? (b.kind === 'seats' ? 'warn' : 'bad') : 'ok',
    title: b ? `${b.icon} ${b.text}` : t('✅ Läuft rund – kein Engpass.'),
    lines,
  };
}
