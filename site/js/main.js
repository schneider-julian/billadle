// Billadle – Einstieg. Lädt den Tagesplan und schaltet zwischen den Modi.
import { decodePrice, priceSalt } from './codec.js';
import { dayNumber, formatDateDE, isValidISODate, localISODate } from './day.js';
import { renderClassic } from './classic.js';
import { openArchive, openHelp, openStats, setupDialogs } from './dialogs.js';
import { renderKassa } from './kassa.js';
import { setSoundEnabled } from './sound.js';
import { loadStore, saveStore } from './storage.js';
import { $, h, markNewDay, messageBlock, prefersFinePointer, tickCountdowns, toast } from './ui.js';

const store = loadStore();
const app = {
  index: null, // { launch, last }
  today: null,
  date: null,
  mode: 'klassik',
  days: new Map(),
  debug: null,
  seq: 0,
  newDayNotified: false,
};

/** ?datum=JJJJ-MM-TT – nur lokal, zum Testen. */
function debugDate() {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return null;
  const d = new URLSearchParams(location.search).get('datum');
  return d && isValidISODate(d) ? d : null;
}

async function fetchJSON(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

function decodeProduct(p, date) {
  return { ...p, price: decodePrice(p.p, priceSalt(date, p.sku)) };
}

async function loadDay(date) {
  if (!app.days.has(date)) {
    const json = await fetchJSON(`data/days/${date}.json`);
    app.days.set(date, {
      date: json.date,
      checked: json.checked,
      classic: decodeProduct(json.classic, json.date),
      kassa: json.kassa.map((p) => decodeProduct(p, json.date)),
    });
  }
  return app.days.get(date);
}

function setTabs(mode) {
  $('.modes').dataset.mode = mode;
  for (const tab of document.querySelectorAll('.mode')) {
    tab.setAttribute('aria-selected', String(tab.dataset.mode === mode));
  }
}

function updateBadges() {
  const done = { klassik: store.classic[app.date]?.done, kassa: store.kassa[app.date]?.done };
  for (const mode of ['klassik', 'kassa']) {
    $(`#tab-${mode} .mode-badge`).textContent = done[mode] ? '✓' : '';
  }
}

function renderMessage(title, text, ...extra) {
  $('#view').replaceChildren(messageBlock(title, text, ...extra));
}

async function show(date, mode) {
  const seq = ++app.seq;
  app.date = date;
  app.mode = mode;
  setTabs(mode);
  history.replaceState(null, '', location.pathname + location.search + (mode === 'kassa' ? '#kassa' : ''));

  const isToday = date === app.today;
  $('#archive-banner').hidden = isToday;
  if (!isToday) {
    $('#archive-banner-text').textContent = `Archiv · #${dayNumber(app.index.launch, date)} vom ${formatDateDE(date)} – zählt nicht zur Statistik`;
  }
  updateBadges();

  if (date < app.index.launch) {
    renderMessage('Noch etwas Geduld!', `Billadle startet am ${formatDateDE(app.index.launch)}.`);
    return;
  }
  if (date > app.index.last) {
    renderMessage(
      'Heute noch kein Bon',
      'Die Produkte für heute sind noch nicht da. Schau bald wieder vorbei – oder spiel inzwischen im Archiv.',
      h('div', { class: 'btn-row' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: openArchiveDialog }, 'Zum Archiv'))
    );
    return;
  }

  let day;
  try {
    day = await loadDay(date);
  } catch {
    if (seq === app.seq) renderMessage('Bon nicht lesbar', 'Die Spieldaten konnten nicht geladen werden. Bitte später nochmal probieren.');
    return;
  }
  if (seq !== app.seq) return; // inzwischen wurde etwas anderes gewählt

  const ctx = {
    day,
    date,
    number: dayNumber(app.index.launch, date),
    isToday,
    store,
    save: () => saveStore(store),
    switchMode: (m) => show(date, m),
    onFinish: updateBadges,
    // Am Computer gleich ins Feld tippen können; am Handy nicht ungefragt die Tastatur öffnen.
    autofocus: prefersFinePointer(),
  };
  (mode === 'kassa' ? renderKassa : renderClassic)($('#view'), ctx);
}

function openArchiveDialog() {
  if (!app.index) return;
  openArchive({ launch: app.index.launch, last: app.index.last, today: app.today, store, onPick: (d, m) => show(d, m) });
}

function tick() {
  tickCountdowns();
  if (!app.debug && !app.newDayNotified && localISODate() !== app.today) {
    app.newDayNotified = true;
    markNewDay();
    toast('Neue Produkte sind da – Seite neu laden!', 6000);
  }
}

async function boot() {
  setupDialogs();

  const soundBtn = $('#btn-sound');
  const paintSound = () => {
    soundBtn.setAttribute('aria-pressed', String(store.prefs.sound));
    soundBtn.setAttribute('aria-label', store.prefs.sound ? 'Ton ausschalten' : 'Ton einschalten');
  };
  setSoundEnabled(store.prefs.sound);
  paintSound();
  soundBtn.addEventListener('click', () => {
    store.prefs.sound = !store.prefs.sound;
    setSoundEnabled(store.prefs.sound);
    saveStore(store);
    paintSound();
  });

  $('#btn-help').addEventListener('click', openHelp);
  $('#btn-stats').addEventListener('click', () => openStats({ store, today: app.today, mode: app.mode }));
  $('#btn-archive').addEventListener('click', openArchiveDialog);
  $('#btn-back-today').addEventListener('click', () => show(app.today, app.mode));
  for (const tab of document.querySelectorAll('.mode')) {
    tab.addEventListener('click', () => {
      if (app.index && tab.dataset.mode !== app.mode) show(app.date, tab.dataset.mode);
    });
  }

  app.debug = debugDate();
  app.today = app.debug ?? localISODate();
  app.date = app.today;
  if (app.debug) document.body.append(h('div', { class: 'debug-badge' }, `DEBUG ${app.debug}`));

  try {
    app.index = await fetchJSON('data/index.json');
  } catch {
    renderMessage('Bon nicht lesbar', 'Die Spieldaten konnten nicht geladen werden. Bitte später nochmal probieren.');
    return;
  }

  await show(app.today, location.hash === '#kassa' ? 'kassa' : 'klassik');

  if (!store.prefs.helpSeen) {
    store.prefs.helpSeen = true;
    saveStore(store);
    openHelp();
  }

  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tick();
  });
}

boot();
