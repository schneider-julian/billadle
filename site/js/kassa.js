// Kassa: 5 Produkte, je 1 Versuch. Gewertet wird die Summe der Abweichungen.
import { formatAmount, formatEuro, parsePriceInput } from './format.js';
import {
  KASSA_ITEMS,
  evaluateGuess,
  kassaRank,
  kassaRankIndex,
  kassaTotal,
  leberkaesText,
} from './scoring.js';
import { buildKassaShare, pageUrl, shareText } from './share.js';
import { sfx } from './sound.js';
import {
  RESULT_SPOKEN,
  announce,
  bonHead,
  chip,
  countUp,
  countdownEl,
  fill,
  depositNote,
  h,
  icon,
  priceForm,
  productCard,
  shake,
  standLine,
  toast,
} from './ui.js';

// Farbe des Stempels je Rang: Legende/Preisfuchs grün … Kühlregal/Bankomatkarte rot
const RANK_TONE = ['good', 'good', 'mid', 'mid', 'bad', 'bad'];
const LINE_STAGGER_MS = 55;

export function renderKassa(root, ctx) {
  const { day, date } = ctx;
  const items = day.kassa;
  const prices = items.map((p) => p.price);
  const entry = () => ctx.store.kassa[date];
  const guesses = () => entry()?.g ?? [];

  const stage = h('div', { class: 'kassa-stage' });
  root.replaceChildren(bonHead(ctx, 'Kassa'), h('hr', { class: 'rule' }), stage);

  if (guesses().length >= KASSA_ITEMS) renderFinal(false);
  else renderGuess();

  function top(currentIndex) {
    const g = guesses();
    const label =
      currentIndex >= 0 ? `Artikel ${currentIndex + 1} / ${KASSA_ITEMS}` : `${g.length} / ${KASSA_ITEMS} gescannt`;
    return h(
      'div',
      { class: 'kassa-top' },
      h('span', null, label),
      h(
        'span',
        { class: 'pips', 'aria-hidden': 'true' },
        ...items.map((_, k) => {
          let cls = 'pip';
          if (k < g.length) cls += ` pip--${evaluateGuess(g[k], prices[k]).result}`;
          else if (k === currentIndex) cls += ' pip--current';
          return h('span', { class: cls });
        })
      )
    );
  }

  function line(i, g) {
    const p = items[i];
    const ev = evaluateGuess(g, p.price);
    return h(
      'li',
      { class: 'line' },
      h('a', { class: 'line-name', href: p.url, target: '_blank', rel: 'noopener noreferrer' }, p.name),
      h('span', { class: 'line-price' }, formatAmount(p.price)),
      h('span', { class: 'line-sub' }, `Tipp ${formatAmount(g)} · ${formatAmount(ev.abs)} daneben`, chip(ev.result, true))
    );
  }

  function scannedList(count) {
    if (!count) return null;
    return h(
      'div',
      null,
      h('hr', { class: 'rule' }),
      h('p', { class: 'scanned-title' }, 'BISHER GESCANNT'),
      h('ol', { class: 'lines' }, ...guesses().slice(0, count).map((g, i) => line(i, g)))
    );
  }

  function renderGuess({ fromNext = false } = {}) {
    const i = guesses().length;
    const f = priceForm({ label: `ARTIKEL ${i + 1} · DEIN TIPP`, onSubmit: () => submit(f) });
    fill(stage, top(i), productCard(items[i]), h('hr', { class: 'rule' }), f.form, scannedList(i));
    // Neues Produkt: Bon-Anfang sichtbar machen, falls weggescrollt
    if (fromNext && root.getBoundingClientRect().top < 0) root.scrollIntoView({ block: 'start' });
    // Am Computer direkt weitertippen; am Handy öffnet erst ein Tipp aufs Display die Tastatur
    if (ctx.autofocus) f.input.focus({ preventScroll: true });
  }

  function submit(f) {
    const cents = parsePriceInput(f.input.value);
    if (cents == null) {
      shake(f.display);
      sfx.error();
      toast('Bitte einen Preis eingeben, z. B. 2,49');
      return;
    }
    let e = entry();
    if (!e) e = ctx.store.kassa[date] = { g: [], live: ctx.isToday };
    if (e.done) return;
    e.g.push(cents);
    if (e.g.length >= KASSA_ITEMS) {
      e.done = true;
      e.total = kassaTotal(e.g, prices);
    }
    ctx.save();
    sfx.beep();
    renderReveal(e.g.length - 1);
    if (e.done) ctx.onFinish();
  }

  function renderReveal(i) {
    const p = items[i];
    const g = guesses()[i];
    const ev = evaluateGuess(g, p.price);
    const last = i === KASSA_ITEMS - 1;
    const priceEl = h('div', { class: 'reveal-price' }, formatEuro(g));
    const next = h(
      'button',
      { class: 'btn', type: 'button', onclick: () => (last ? renderFinal(true) : renderGuess({ fromNext: true })) },
      last ? 'Zum Kassabon' : 'Nächster Artikel',
      icon('arrow')
    );
    fill(
      stage,
      top(-1),
      productCard(p),
      h('hr', { class: 'rule' }),
      h(
        'div',
        { class: 'reveal' },
        h('div', { class: 'result-label' }, 'Preis'),
        priceEl,
        h(
          'div',
          { class: 'reveal-detail' },
          h('span', null, `Dein Tipp ${formatEuro(g)} · ${formatEuro(ev.abs)} daneben`),
          chip(ev.result)
        ),
        depositNote(p),
        h('div', { class: 'btn-row' }, next)
      ),
      scannedList(i)
    );
    countUp(priceEl, g, p.price);
    announce(`Preis ${formatEuro(p.price)}. Du lagst ${formatEuro(ev.abs)} daneben, ${RESULT_SPOKEN[ev.result]}.`);
    next.focus({ preventScroll: true });
  }

  function renderFinal(animate) {
    const g = guesses();
    const total = kassaTotal(g, prices);
    const rankIndex = kassaRankIndex(total);
    const rank = kassaRank(total);
    const sumPrices = prices.reduce((a, b) => a + b, 0);
    const sumGuesses = g.reduce((a, b) => a + b, 0);
    const otherDone = Boolean(ctx.store.classic[date]?.done);

    let n = 0;
    const printed = (el) => {
      if (animate) {
        el.classList.add('print-line');
        el.style.setProperty('--i', n++);
      }
      return el;
    };

    const header = [
      printed(h('div', { class: 'bon-shop' }, 'BILLADLE · KASSA 1')),
      printed(h('div', { class: 'bon-cols' }, h('span', null, 'ARTIKEL'), h('span', null, 'EUR'))),
    ];
    const lines = h('ol', { class: 'lines' }, ...g.map((x, i) => printed(line(i, x))));
    const totals = h(
      'div',
      { class: 'bon-totals' },
      printed(h('div', { class: 'bon-total' }, h('span', null, 'SUMME'), h('span', null, formatAmount(sumPrices)))),
      printed(
        h('div', { class: 'bon-total' }, h('span', null, 'DEINE SCHÄTZUNG'), h('span', null, formatAmount(sumGuesses)))
      ),
      printed(h('div', { class: 'bon-total bon-total--big' }, h('span', null, 'DANEBEN'), h('span', null, formatEuro(total))))
    );
    const stamp = h(
      'span',
      { class: `stamp stamp--${RANK_TONE[rankIndex]}${animate ? ' stamp--in' : ''}` },
      `${rank.emoji} ${rank.title}`
    );
    const stampLine = printed(h('div', { class: 'stamp-wrap' }, stamp));
    if (animate) stamp.style.animationDelay = `${n * LINE_STAGGER_MS + 160}ms`;
    const footer = [
      printed(h('p', { class: 'result-note', style: { 'text-align': 'center' } }, leberkaesText(total))),
      printed(h('div', { class: 'barcode', 'aria-hidden': 'true' })),
      printed(
        h('div', { class: 'barcode-num', 'aria-hidden': 'true' }, `91 ${String(ctx.number).padStart(5, '0')} ${date.slice(2).replaceAll('-', '')}`)
      ),
      printed(h('p', { class: 'bon-thanks' }, 'Danke für Ihren Einkauf!')),
    ];

    fill(
      stage,
      top(-1),
      ...header,
      lines,
      totals,
      stampLine,
      ...footer,
      h(
        'div',
        { class: 'btn-row' },
        h('button', { class: 'btn', type: 'button', onclick: share }, icon('share'), 'Ergebnis teilen'),
        !otherDone &&
          h(
            'button',
            { class: 'btn btn-ghost', type: 'button', onclick: () => ctx.switchMode('klassik') },
            'Weiter zu Klassik',
            icon('arrow')
          )
      ),
      ctx.isToday ? countdownEl() : null,
      standLine(day)
    );

    if (animate) {
      if (root.getBoundingClientRect().top < 0) root.scrollIntoView({ block: 'start' });
      sfx.print();
      if (RANK_TONE[rankIndex] === 'good') setTimeout(() => sfx.win(), 950);
      announce(`Kassabon: insgesamt ${formatEuro(total)} daneben. Rang: ${rank.title}.`);
    }
  }

  async function share() {
    const text = buildKassaShare({ number: ctx.number, guesses: guesses(), prices, url: pageUrl() });
    const result = await shareText(text);
    if (result === 'copied') toast('Ergebnis kopiert – jetzt einfügen & angeben!');
    else if (result === 'failed') toast('Kopieren hat leider nicht geklappt.');
  }
}
