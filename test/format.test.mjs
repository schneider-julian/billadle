import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatAmount, formatEuro, parsePriceInput } from '../site/js/format.js';

test('Preis-Eingabe: Komma und Punkt als Dezimaltrennzeichen', () => {
  assert.equal(parsePriceInput('3,49'), 349);
  assert.equal(parsePriceInput('3.49'), 349);
  assert.equal(parsePriceInput('3'), 300);
  assert.equal(parsePriceInput('3,5'), 350);
  assert.equal(parsePriceInput('3,'), 300);
  assert.equal(parsePriceInput(',5'), 50);
  assert.equal(parsePriceInput('0,49'), 49);
  assert.equal(parsePriceInput(' € 3,49 '), 349);
  assert.equal(parsePriceInput('3,49 €'), 349);
  assert.equal(parsePriceInput('1.234,50'), 123450);
  assert.equal(parsePriceInput('1,234.50'), 123450);
  assert.equal(parsePriceInput('12 Euro'), 1200);
});

test('Preis-Eingabe: ungültige Werte', () => {
  for (const bad of ['', '   ', 'abc', ',', '.', '3,499', '1,234', '3,4,5', '-2', '0', '0,00', '10000', null, undefined]) {
    assert.equal(parsePriceInput(bad), null, `„${bad}“ sollte ungültig sein`);
  }
});

test('Euro-Format österreichisch', () => {
  assert.equal(formatEuro(349), '€ 3,49');
  assert.equal(formatEuro(5), '€ 0,05');
  assert.equal(formatEuro(123450), '€ 1.234,50');
  assert.equal(formatEuro(-79), '−€ 0,79');
  assert.equal(formatAmount(1000), '10,00');
});
