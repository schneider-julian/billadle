// Spielstände und Einstellungen im localStorage – mit Fallback im Speicher,
// falls localStorage gesperrt ist (privater Modus, Datenschutz-Einstellungen).
//
// Aufbau:
// { v: 1,
//   classic: { 'JJJJ-MM-TT': { g: [Cent…], live, done, won } },
//   kassa:   { 'JJJJ-MM-TT': { g: [Cent…], live, done, total } },
//   prefs:   { sound, helpSeen } }
// live = am eigentlichen Spieltag begonnen (nur solche Spiele zählen zur Statistik).

const KEY = 'billadle:v1';
let memoryCopy = null;

function isObject(x) {
  return Boolean(x) && typeof x === 'object' && !Array.isArray(x);
}

export function normalizeStore(raw) {
  const src = isObject(raw) ? raw : {};
  return {
    v: 1,
    classic: isObject(src.classic) ? src.classic : {},
    kassa: isObject(src.kassa) ? src.kassa : {},
    prefs: {
      sound: src.prefs?.sound !== false,
      helpSeen: Boolean(src.prefs?.helpSeen),
    },
  };
}

export function loadStore() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalizeStore(JSON.parse(raw));
  } catch {
    /* gesperrt oder kaputt → frisch anfangen */
  }
  return normalizeStore(memoryCopy);
}

export function saveStore(store) {
  memoryCopy = store;
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* Spiel läuft trotzdem weiter, nur ohne Speichern */
  }
}
