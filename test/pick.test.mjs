import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPool, isEligible, pickDay, pickReplacement } from '../scripts/lib/pick.mjs';
import { CFG, product } from './fixtures.mjs';

const POOL = buildPool(
  Array.from({ length: 120 }, (_, i) => product(i)),
  CFG
);

test('Eignung: Kilo-Ware, Aktion, Medizin, Gebinde, Preisgrenzen, Sperrliste', () => {
  assert.equal(isEligible(product(1), CFG), true);
  assert.equal(isEligible(product(1, { weight: true }), CFG), false);
  assert.equal(isEligible(product(1, { promo: true }), CFG), false);
  assert.equal(isEligible(product(1, { medical: true }), CFG), false);
  assert.equal(isEligible(product(1, { bundle: '12er Kiste' }), CFG), false);
  assert.equal(isEligible(product(1, { image: '' }), CFG), false);
  assert.equal(isEligible(product(1, { priceCents: 48 }), CFG), false);
  assert.equal(isEligible(product(1, { priceCents: 6001 }), CFG), false);
  assert.equal(isEligible(product(1, { priceCents: null }), CFG), false);
  assert.equal(isEligible(product(1), { ...CFG, blockedCategories: ['Kühlwaren'] }), false);
});

test('Tagesauswahl ist reproduzierbar und je Datum verschieden', () => {
  const a = pickDay('2026-12-02', POOL, new Set());
  const b = pickDay('2026-12-02', POOL, new Set());
  const c = pickDay('2026-12-03', POOL, new Set());
  const skus = (d) => [d.classic, ...d.kassa].map((p) => p.sku).join(',');
  assert.equal(skus(a), skus(b));
  assert.notEqual(skus(a), skus(c));
});

test('Kassa: 5 Produkte, 5 Hauptkategorien, keine Marke doppelt, keine gesperrten SKUs', () => {
  const used = new Set(POOL.slice(0, 40).map((p) => p.sku));
  const { classic, kassa } = pickDay('2026-12-05', POOL, used);
  const all = [classic, ...kassa];
  assert.equal(kassa.length, 5);
  assert.equal(new Set(all.map((p) => p.sku)).size, 6);
  assert.equal(new Set(kassa.map((p) => p.top)).size, 5);
  assert.equal(new Set(all.map((p) => p.brand)).size, 6);
  assert.ok(all.every((p) => !used.has(p.sku)));
});

test('Klassik: andere Marke und Hauptkategorie als am Vortag', () => {
  for (let d = 10; d < 30; d++) {
    const date = `2026-12-${d}`;
    const free = pickDay(date, POOL, new Set()).classic;
    // Vortag mit genau dieser Marke/Kategorie → es muss ausgewichen werden
    const previous = { ...free, sku: 'x' };
    const { classic } = pickDay(date, POOL, new Set(), { previous });
    assert.notEqual(classic.top, previous.top, date);
    assert.notEqual(classic.brand, previous.brand, date);
  }
  // Ohne Alternative bleibt es beim ersten Kandidaten
  const mono = buildPool(
    Array.from({ length: 12 }, (_, i) => product(i, { top: 'Getränke', brand: 'Eine Marke' })),
    CFG
  );
  const { classic } = pickDay('2026-12-02', mono, new Set(), { previous: mono[0] });
  assert.equal(classic.top, 'Getränke');
});

test('Lockerung, wenn es zu wenige Kategorien gibt', () => {
  const small = buildPool(
    Array.from({ length: 30 }, (_, i) => product(i, { top: i % 2 ? 'Getränke' : 'Kühlwaren' })),
    CFG
  );
  const { kassa } = pickDay('2026-12-02', small, new Set());
  assert.equal(kassa.length, 5);
});

test('Zu kleiner Pool wirft einen Fehler', () => {
  assert.throws(() => pickDay('2026-12-02', POOL.slice(0, 5), new Set()), /Zu wenige/);
});

test('Ersatzprodukt beachtet vergebene SKUs, Kategorien und Marken', () => {
  const others = POOL.slice(0, 4);
  const rep = pickReplacement('seed', POOL, new Set(others.map((p) => p.sku)), {
    taken: others.map((p) => p.sku),
    tops: others.map((p) => p.top),
    brands: others.map((p) => p.brand),
  });
  assert.ok(rep);
  assert.ok(!others.some((o) => o.sku === rep.sku || o.top === rep.top || o.brand === rep.brand));
});
