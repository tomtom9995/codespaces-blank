/**
 * English texts. Key = the German text in the code (gettext style), so the
 * code stays readable and a missing entry falls back to German.
 * tests/i18n.test.ts checks that every t('…') has an entry here.
 */
export const EN: Readonly<Record<string, string>> = {
  // HUD
  'Finanzen und Statistik': 'Finances and statistics',
  'Stufe und Ziele': 'Level and goals',
  'Warteschlange anzeigen': 'Show queue',
  Pause: 'Pause',
  Normal: 'Normal',
  Schnell: 'Fast',
  'Sehr schnell': 'Very fast',
  Optionen: 'Options',
  Auslastung: 'Workload',
  '🗺 Heatmap zeigen': '🗺 Show heat map',
  '🗺 Heatmap ausblenden': '🗺 Hide heat map',
  'Heatmap ausblenden': 'Hide heat map',
  '🟥 Wege 🟩 beliebt 🟦 leer ✕': '🟥 Paths 🟩 popular 🟦 empty ✕',
  Betrieb: 'Operations',
  Marketing: 'Marketing',
  Bauen: 'Build',
  Personal: 'Staff',
  Speisekarte: 'Menu',
  'Restaurant-Check': 'Restaurant check',

  // Options
  '☰ Optionen': '☰ Options',
  '🗑️ Neues Spiel': '🗑️ New game',
  'Wirklich? Fortschritt geht verloren': 'Sure? Your progress is lost',
  'passt sich laufend an': 'adjusts as you play',
  'Glow, feine Schatten, Lampenlicht': 'Glow, fine shadows, lamp light',
  'Schatten, kein Glow': 'Shadows, no glow',
  'Akku sparen': 'Saves battery',
  '🎨 Grafik: {level} ({hint})': '🎨 Graphics: {level} ({hint})',
  Automatisch: 'Automatic',
  Niedrig: 'Low',
  Mittel: 'Medium',
  Hoch: 'High',
  '💡 Tipps wieder anzeigen': '💡 Show tips again',
  '📤 Spielstand-Code kopieren': '📤 Copy save code',
  '✅ Kopiert ({kb} KB). Speichere den Code z. B. in Notizen – auf einem anderen Gerät unter „Spielstand-Code laden“ einfügen.':
    '✅ Copied ({kb} KB). Keep the code somewhere safe, e.g. in your notes – paste it on another device under “Load save code”.',
  'Code markieren und kopieren, dann sicher aufbewahren.': 'Select and copy the code, then keep it somewhere safe.',
  '📥 Spielstand-Code laden': '📥 Load save code',
  'Code hier einfügen (beginnt mit RSIM…)': 'Paste the code here (starts with RSIM…)',
  'Achtung: Das aktuelle Spiel wird durch den geladenen Stand ersetzt.': 'Careful: the loaded save replaces your current game.',
  '📥 Diesen Spielstand laden': '📥 Load this save',
  Sprache: 'Language',
  '❓ Wie funktioniert …?': '❓ How does … work?',
  'Der Spielstand wird nach jedem Tag und beim Verlassen automatisch gespeichert.': 'Your game is saved automatically after each day and when you leave.',

  // Loading screen
  'Tischdecken werden gebügelt …': 'Ironing the tablecloths …',
  'Der Koch schärft die Messer …': 'The chef is sharpening the knives …',
  'Servietten werden gefaltet …': 'Folding the napkins …',
  'Kerzen werden angezündet …': 'Lighting the candles …',
  'Die Kaffeemaschine heizt auf …': 'The coffee machine is heating up …',
  'Gläser werden poliert …': 'Polishing the glasses …',

  // Build bar and selection
  '↶ Zurück': '↶ Undo',
  Rückgängig: 'Undo',
  Drehen: 'Rotate',
  Fertig: 'Done',
  '🧹 Aufräumen': '🧹 Tidy up',
  'Tische platzsparend in Reihen stellen, Deko an die Wände': 'Put tables in tidy rows, decor against the walls',
  Schließen: 'Close',
  '↻ Drehen': '↻ Rotate',
  '✥ Verschieben': '✥ Move',
  Verkaufen: 'Sell',
  'Tipp: Möbel gedrückt halten und ziehen, um sie zu verschieben.': 'Tip: press and hold furniture, then drag to move it.',
  'Tippe auf den neuen Platz (oder halten & ziehen).': 'Tap the new spot (or press and drag).',
};
