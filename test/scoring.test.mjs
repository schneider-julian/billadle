import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLASSIC_MAX_GUESSES,
  classicStatus,
  evaluateGuess,
  kassaRank,
  kassaTotal,
  leberkaesText,
} from '../site/js/scoring.js';

test('Klassik: Treffer innerhalb von 5 %', () => {
  assert.equal(evaluateGuess(1000, 1000).result, 'win');
  assert.equal(evaluateGuess(1050, 1000).result, 'win'); // genau +5 %
  assert.equal(evaluateGuess(950, 1000).result, 'win'); // genau −5 %
  assert.equal(evaluateGuess(1051, 1000).result, 'near');
  assert.equal(evaluateGuess(1050, 1000).dir, 'ok');
});

test('Klassik: Mindesttoleranz ±5 Cent bei billigen Artikeln', () => {
  assert.equal(evaluateGuess(54, 49).result, 'win');
  assert.equal(evaluateGuess(44, 49).result, 'win');
  assert.equal(evaluateGuess(55, 49).result, 'near');
  assert.equal(evaluateGuess(43, 49).result, 'near');
});

test('Klassik: nah (≤ 25 %), weit und Richtung', () => {
  assert.deepEqual(
    [evaluateGuess(750, 1000).result, evaluateGuess(749, 1000).result, evaluateGuess(1250, 1000).result, evaluateGuess(1251, 1000).result],
    ['near', 'far', 'near', 'far']
  );
  assert.equal(evaluateGuess(500, 1000).dir, 'up'); // Preis ist höher
  assert.equal(evaluateGuess(2000, 1000).dir, 'down'); // Preis ist niedriger
});

test('Klassik: Spielstand aus Tipps', () => {
  const price = 349;
  assert.deepEqual(
    (({ won, done, tries }) => ({ won, done, tries }))(classicStatus([100, 200], price)),
    { won: false, done: false, tries: 2 }
  );
  assert.equal(classicStatus([100, 340], price).won, true);
  assert.equal(classicStatus([100, 340], price).done, true);
  const lost = classicStatus(Array(CLASSIC_MAX_GUESSES).fill(100), price);
  assert.equal(lost.done, true);
  assert.equal(lost.won, false);
});

test('Kassa: Summe und Ränge', () => {
  assert.equal(kassaTotal([100, 250, 300], [120, 200, 300]), 70);
  assert.equal(kassaRank(0).title, 'KASSA-LEGENDE');
  assert.equal(kassaRank(100).title, 'KASSA-LEGENDE');
  assert.equal(kassaRank(101).title, 'PREISFUCHS');
  assert.equal(kassaRank(500).title, 'STAMMKUNDSCHAFT');
  assert.equal(kassaRank(1000).title, 'SCHNÄPPCHENJÄGER');
  assert.equal(kassaRank(2500).title, 'VERIRRT IM KÜHLREGAL');
  assert.equal(kassaRank(99999).title, 'BANKOMATKARTE VERGESSEN');
});

test('Kassa: Leberkässemmel-Umrechnung', () => {
  assert.equal(leberkaesText(299), 'Nicht einmal eine Leberkässemmel daneben!');
  assert.equal(leberkaesText(300), 'Das ist 1 Leberkässemmel daneben.');
  assert.equal(leberkaesText(950), 'Das sind 3 Leberkässemmeln daneben.');
});
