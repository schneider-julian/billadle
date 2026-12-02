// Klassik: 1 Produkt, 6 Versuche.
import { formatEuro, parsePriceInput } from './format.js';
import { CLASSIC_MAX_GUESSES, classicStatus, evaluateGuess } from './scoring.js';
import { buildClassicShare, pageUrl, shareText } from './share.js';
import { sfx } from './sound.js';
import {
  RESULT_SPOKEN,
  announce,
  bonHead,
  chip,
  countdownEl,
  depositNote,
  h,
  icon,
  priceForm,
  productCard,
  shake,
  shopLink,
  standLine,
  toast,
} from './ui.js';

const DIR_TEXT = { up: '⬆ höher', down: '⬇ tiefer', ok: '' };
const DIR_SPOKEN = { up: 'Der Preis ist höher.', down: 'Der Preis ist niedriger.', ok: '' };

const labelFor = (n) => `TIPP ${n} VON ${CLASSIC_MAX_GUESSES}`;

export function renderClassic(root, ctx) {
  const { day, date } = ctx;
  const product = day.classic;
  const price = product.price;
  const entry = () => ctx.store.classic[date];

  const list = h('ol', { class: 'guesses', 'aria-label': 'Deine Tipps' });
  const bottom = h('div');
  root.replaceChildren(
    bonHead(ctx, 'Klassik'),
    h('hr', { class: 'rule' }),
    productCard(product),
    h('hr', { class: 'rule' }),
    list,
    h('hr', { class: 'rule' }),
    bottom
  );

  renderList();
  if (entry()?.done) renderResult(false);
  else renderForm();

  function renderList(newIndex = -1) {
    const guesses = entry()?.g ?? [];
    const rows = [];
    for (let i = 0; i < CLASSIC_MAX_GUESSES; i++) {
      if (i >= guesses.length) {
        rows.push(h('li', { class: 'guess guess--empty' }, h('span', { class: 'guess-n' }, i + 1), h('span')));
        continue;
      }
      const ev = evaluateGuess(guesses[i], price);
      rows.push(
        h(
          'li',
          { class: `guess${i === newIndex ? ' guess--new' : ''}` },
          h('span', { class: 'guess-n' }, i + 1),
          h('span', { class: 'guess-val' }, formatEuro(ev.guess)),
          h('span', { class: 'guess-dir' }, DIR_TEXT[ev.dir]),
          chip(ev.result)
        )
      );
    }
    list.replaceChildren(...rows);
  }

  function renderForm() {
    const tries = entry()?.g.length ?? 0;
    const f = priceForm({ label: labelFor(tries + 1), onSubmit: () => submit(f) });
    bottom.replaceChildren(f.form);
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
    if (!e) e = ctx.store.classic[date] = { g: [], live: ctx.isToday };
    if (e.done) return;
    e.g.push(cents);
    const status = classicStatus(e.g, price);
    if (status.done) {
      e.done = true;
      e.won = status.won;
    }
    ctx.save();

    const ev = status.evals.at(-1);
    renderList(e.g.length - 1);
    announce(`Tipp ${e.g.length}: ${formatEuro(cents)}, ${RESULT_SPOKEN[ev.result]}. ${DIR_SPOKEN[ev.dir]}`);

    if (status.done) {
      if (status.won) sfx.win();
      else sfx.lose();
      renderResult(true);
      ctx.onFinish();
    } else {
      sfx.beep();
      // Feld bleibt bestehen → die Handy-Tastatur bleibt offen
      f.input.value = '';
      f.labelEl.textContent = labelFor(e.g.length + 1);
    }
  }

  function renderResult(animate) {
    const e = entry();
    const won = Boolean(e.won);
    const otherDone = Boolean(ctx.store.kassa[date]?.done);
    const note = won
      ? e.g.length === 1
        ? 'Beim ersten Versuch – Respekt!'
        : `Geschafft mit ${e.g.length} von ${CLASSIC_MAX_GUESSES} Versuchen.`
      : 'Morgen klappt’s bestimmt!';

    bottom.replaceChildren(
      h(
        'div',
        { class: 'result' },
        h(
          'div',
          { class: 'stamp-wrap' },
          h('span', { class: `stamp ${won ? 'stamp--good' : 'stamp--bad'}${animate ? ' stamp--in' : ''}` }, won ? 'TREFFER!' : 'DANEBEN')
        ),
        h('div', { class: 'result-label' }, 'Der Preis'),
        h('div', { class: 'result-price' }, formatEuro(price)),
        depositNote(product),
        h('p', { class: 'result-note' }, note),
        shopLink(product),
        h(
          'div',
          { class: 'btn-row' },
          h('button', { class: 'btn', type: 'button', onclick: share }, icon('share'), 'Ergebnis teilen'),
          !otherDone &&
            h(
              'button',
              { class: 'btn btn-ghost', type: 'button', onclick: () => ctx.switchMode('kassa') },
              'Weiter zur Kassa',
              icon('arrow')
            )
        ),
        ctx.isToday ? countdownEl() : null,
        standLine(day)
      )
    );
    if (animate) announce(`${won ? 'Treffer!' : 'Leider daneben.'} Der Preis ist ${formatEuro(price)}.`);
  }

  async function share() {
    const e = entry();
    const text = buildClassicShare({ number: ctx.number, guesses: e.g, price, won: e.won, url: pageUrl() });
    const result = await shareText(text);
    if (result === 'copied') toast('Ergebnis kopiert – jetzt einfügen & angeben!');
    else if (result === 'failed') toast('Kopieren hat leider nicht geklappt.');
  }
}
