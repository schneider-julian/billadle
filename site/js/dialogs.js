// Dialoge: Spielanleitung, Statistik, Archiv.
import { addDays, dayNumber, formatDateDE } from './day.js';
import { formatAmount, formatEuro } from './format.js';
import { CLASSIC_MAX_GUESSES, KASSA_ITEMS, KASSA_RANKS, kassaRankIndex } from './scoring.js';
import { classicStats, kassaStats } from './stats.js';
import { $, chip, fill, h, icon } from './ui.js';

export function setupDialogs() {
  for (const dlg of document.querySelectorAll('dialog.sheet')) {
    // Klick auf den abgedunkelten Hintergrund schließt
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  }
}

function sheet(dlg, title, ...body) {
  return h(
    'div',
    { class: 'sheet-inner' },
    h(
      'div',
      { class: 'sheet-head' },
      h('h2', { class: 'sheet-title', id: `${dlg.id}-title` }, title),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Schließen', onclick: () => dlg.close() }, icon('close', 22))
    ),
    ...body
  );
}

function show(dlg) {
  if (!dlg.open) dlg.showModal();
}

const euroShort = (cents) => `€${formatAmount(cents)}`;

// ---------- Spielanleitung ----------

export function openHelp() {
  const dlg = $('#dlg-help');
  const ranks = KASSA_RANKS.map((r, i) =>
    h(
      'li',
      null,
      h('span', null, `${r.emoji} ${r.title}`),
      h('span', null, r.max === Infinity ? `über ${formatEuro(KASSA_RANKS[i - 1].max)}` : `bis ${formatEuro(r.max)}`)
    )
  );
  dlg.replaceChildren(
    sheet(
      dlg,
      'So geht’s',
      h('p', null, 'Errate die Preise echter Produkte aus dem BILLA Online-Shop. Um Mitternacht gibt’s neue.'),
      h('h3', null, `Klassik · 1 Produkt, ${CLASSIC_MAX_GUESSES} Versuche`),
      h(
        'ul',
        { class: 'help-list' },
        h('li', null, chip('win'), h('span', null, 'höchstens 5 % daneben (mind. ±5 Cent) – gewonnen!')),
        h('li', null, chip('near'), h('span', null, 'höchstens 25 % daneben')),
        h('li', null, chip('far'), h('span', null, 'mehr als 25 % daneben')),
        h('li', null, h('span', { class: 'chip chip--plain' }, '⬆ ⬇'), h('span', null, 'zeigt, ob der echte Preis höher oder tiefer liegt'))
      ),
      h('h3', null, `Kassa · ${KASSA_ITEMS} Produkte, je 1 Versuch`),
      h('p', null, 'Jeder Tipp wird sofort gescannt. Am Ende zählt, wie viele Euro du insgesamt daneben lagst:'),
      h('ol', { class: 'rank-list' }, ...ranks),
      h('h3', null, 'Die Preise'),
      h(
        'p',
        { class: 'small' },
        'Normalpreise laut shop.billa.at zum angegebenen Stand – ohne Aktionen und ohne Pfand. Kilo-Ware wie lose Bananen kommt nicht vor. Alle Angaben ohne Gewähr; in der Filiale können Preise abweichen.'
      ),
      h('p', { class: 'small' }, 'Billadle ist ein inoffizielles Fanprojekt und steht in keiner Verbindung zur BILLA AG.'),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Los geht’s'))
    )
  );
  show(dlg);
}

// ---------- Statistik ----------

function statBox(value, label) {
  return h('div', null, h('div', { class: 'stat-num' }, value), h('div', { class: 'stat-label' }, label));
}

function distRows(labels, counts, todayIndex, wide = false) {
  const max = Math.max(1, ...counts);
  return h(
    'div',
    { class: `dist${wide ? ' dist--wide' : ''}` },
    ...labels.map((label, i) =>
      h(
        'div',
        { class: 'dist-row' },
        h('span', null, label),
        h(
          'span',
          {
            class: `dist-bar${i === todayIndex ? ' dist-bar--today' : ''}`,
            style: { '--w': Math.max(7, Math.round((counts[i] / max) * 100)) },
          },
          counts[i]
        )
      )
    )
  );
}

function classicView(store, today) {
  const s = classicStats(store, today);
  const t = store.classic[today];
  const todayIndex = t?.live && t.done ? (t.won ? t.g.length - 1 : CLASSIC_MAX_GUESSES) : -1;
  const labels = [...Array.from({ length: CLASSIC_MAX_GUESSES }, (_, i) => String(i + 1)), '✗'];
  return [
    h(
      'div',
      { class: 'stat-grid' },
      statBox(s.played, 'Gespielt'),
      statBox(`${s.winPct}%`, 'Gewonnen'),
      statBox(s.current, 'Serie'),
      statBox(s.best, 'Beste Serie')
    ),
    h('h3', null, 'Versuche bis zum Treffer'),
    distRows(labels, s.dist, todayIndex),
    s.played ? null : h('p', { class: 'empty-note' }, 'Noch keine Klassik-Runde gespielt – auf geht’s!'),
  ];
}

function kassaView(store, today) {
  const s = kassaStats(store, today);
  const t = store.kassa[today];
  const todayIndex = t?.live && t.done ? kassaRankIndex(t.total) : -1;
  return [
    h(
      'div',
      { class: 'stat-grid' },
      statBox(s.played, 'Gespielt'),
      statBox(s.avg == null ? '–' : euroShort(s.avg), 'Ø daneben'),
      statBox(s.bestTotal == null ? '–' : euroShort(s.bestTotal), 'Bestwert'),
      statBox(s.current, 'Serie')
    ),
    h('h3', null, 'Deine Ränge'),
    distRows(
      KASSA_RANKS.map((r) => `${r.emoji} ${r.title}`),
      s.dist,
      todayIndex,
      true
    ),
    s.played ? null : h('p', { class: 'empty-note' }, 'Noch keinen Kassabon gedruckt – auf geht’s!'),
  ];
}

export function openStats({ store, today, mode }) {
  const dlg = $('#dlg-stats');
  const modes = ['klassik', 'kassa'];
  let current = mode === 'kassa' ? 'kassa' : 'klassik';
  const body = h('div');
  const buttons = modes.map((m) =>
    h(
      'button',
      {
        type: 'button',
        'aria-pressed': String(m === current),
        onclick: () => {
          current = m;
          buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(modes[i] === m)));
          render();
        },
      },
      m === 'klassik' ? 'Klassik' : 'Kassa'
    )
  );
  const render = () => fill(body, ...(current === 'kassa' ? kassaView(store, today) : classicView(store, today)));
  dlg.replaceChildren(sheet(dlg, 'Statistik', h('div', { class: 'seg', role: 'group', 'aria-label': 'Modus' }, ...buttons), body));
  render();
  show(dlg);
}

// ---------- Archiv ----------

export function openArchive({ launch, last, today, store, onPick }) {
  const dlg = $('#dlg-archive');
  const end = last < today ? last : today;
  const rows = [];
  for (let d = end; d >= launch; d = addDays(d, -1)) {
    const c = store.classic[d];
    const k = store.kassa[d];
    const cLabel = c?.done
      ? c.won
        ? `✅ ${c.g.length}/${CLASSIC_MAX_GUESSES}`
        : `❌ X/${CLASSIC_MAX_GUESSES}`
      : c?.g?.length
        ? `▶ ${c.g.length}/${CLASSIC_MAX_GUESSES}`
        : 'Klassik';
    const kLabel = k?.done ? `🧾 ${euroShort(k.total)}` : k?.g?.length ? `▶ ${k.g.length}/${KASSA_ITEMS}` : 'Kassa';
    const pick = (mode) => () => {
      dlg.close();
      onPick(d, mode);
    };
    rows.push(
      h(
        'li',
        { class: 'arch-item' },
        h('div', { class: 'arch-date' }, h('strong', null, `#${dayNumber(launch, d)}${d === today ? ' · heute' : ''}`), formatDateDE(d)),
        h(
          'button',
          {
            class: `arch-btn${c?.done ? (c.won ? ' arch-btn--done' : ' arch-btn--lost') : ''}`,
            type: 'button',
            'aria-label': `Klassik vom ${formatDateDE(d)}: ${cLabel}`,
            onclick: pick('klassik'),
          },
          cLabel
        ),
        h(
          'button',
          {
            class: `arch-btn${k?.done ? ' arch-btn--done' : ''}`,
            type: 'button',
            'aria-label': `Kassa vom ${formatDateDE(d)}: ${kLabel}`,
            onclick: pick('kassa'),
          },
          kLabel
        )
      )
    );
  }
  dlg.replaceChildren(
    sheet(
      dlg,
      'Archiv',
      h('p', { class: 'small' }, 'Verpasste Tage nachspielen. Archiv-Runden zählen nicht zur Statistik.'),
      h('ul', { class: 'arch-list' }, ...rows)
    )
  );
  show(dlg);
}
