import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePrice, encodePrice, priceSalt } from '../site/js/codec.js';

test('Preis-Verschleierung: hin und zurück', () => {
  for (const cents of [0, 1, 49, 349, 5999, 123456]) {
    const salt = priceSalt('2026-12-02', '00-123456');
    const code = encodePrice(cents, salt);
    assert.equal(decodePrice(code, salt), cents);
    assert.notEqual(code, String(cents));
  }
});

test('Preis-Verschleierung: anderer Tag → anderer Code', () => {
  const a = encodePrice(349, priceSalt('2026-12-02', '00-1'));
  const b = encodePrice(349, priceSalt('2026-12-03', '00-1'));
  assert.notEqual(a, b);
  assert.throws(() => encodePrice(-1, 'x'));
  assert.throws(() => encodePrice(1.5, 'x'));
});
