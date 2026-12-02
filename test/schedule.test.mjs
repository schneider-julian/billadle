import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromPublicDay, toPublicDay, updateSchedule } from '../scripts/lib/schedule.mjs';
import { buildPool } from '../scripts/lib/pick.mjs';
import { product } from './fixtures.mjs';

const CFG = {
  launchDate: '2026-12-02',
  bufferDays: 7,
  freezeDays: 2,
  minPriceCents: 49,
  maxPriceCents: 6000,
  blockedCategories: [],
};
const catalog = Array.from({ length: 200 }, (_, i) => product(i));
const ok = async () => true;

async function run({ today, existing = new Map(), cat = catalog, checkImage = ok, now = 'T' }) {
  return updateSchedule({ cfg: CFG, today, existing, catalog: cat, pool: buildPool(cat, CFG), checkImage, now });
}
const toExisting = (days) => new Map([...days].map(([d, { day }]) => [d, day]));
const skusOf = (day) => [day.classic, ...day.kassa].map((p) => p.sku);

test('Erster Lauf: Starttag bis heute+7, keine Wiederholungen', async () => {
  const { days } = await run({ today: '2026-12-02' });
  assert.deepEqual([...days.keys()][0], '2026-12-02');
  assert.equal(days.size, 8);
  const all = [...days.values()].flatMap(({ day }) => skusOf(day));
  assert.equal(new Set(all).size, all.length);
  // Klassik wechselt jeden Tag Marke und Hauptkategorie
  const classics = [...days.values()].map(({ day }) => day.classic);
  for (let i = 1; i < classics.length; i++) {
    assert.notEqual(classics[i].top, classics[i - 1].top);
    assert.notEqual(classics[i].brand, classics[i - 1].brand);
  }
});

test('Zweiter Lauf: eingefrorene Tage bleiben exakt gleich, neue Tage kommen dazu', async () => {
  const first = await run({ today: '2026-12-02', now: 'erster' });
  const second = await run({ today: '2026-12-03', existing: toExisting(first.days), now: 'zweiter' });
  // heute (3.12.) und morgen (4.12.) eingefroren
  for (const d of ['2026-12-03', '2026-12-04']) {
    assert.equal(second.days.get(d).action, 'eingefroren');
    assert.deepEqual(second.days.get(d).day, first.days.get(d).day);
  }
  assert.equal(second.days.get('2026-12-05').action, 'aktualisiert');
  assert.equal(second.days.get('2026-12-05').day.checked, 'zweiter');
  assert.equal(second.days.get('2026-12-10').action, 'neu');
});

test('Zukünftige Tage: Preisänderung wird übernommen, verschwundenes Produkt ersetzt', async () => {
  const first = await run({ today: '2026-12-02' });
  const future = first.days.get('2026-12-08').day;
  const changedSku = future.kassa[0].sku;
  const goneSku = future.kassa[1].sku;
  const cat2 = catalog
    .filter((p) => p.sku !== goneSku)
    .map((p) => (p.sku === changedSku ? { ...p, priceCents: p.priceCents + 10 } : p));
  const second = await run({ today: '2026-12-03', existing: toExisting(first.days), cat: cat2 });
  const day = second.days.get('2026-12-08').day;
  assert.equal(day.kassa[0].sku, changedSku);
  assert.equal(day.kassa[0].priceCents, future.kassa[0].priceCents + 10);
  assert.notEqual(day.kassa[1].sku, goneSku);
  assert.equal(new Set(day.kassa.map((p) => p.top)).size, 5);
  // eingefrorener Tag behält das Produkt, selbst wenn es aus dem Shop verschwunden wäre
  const frozen = first.days.get('2026-12-04').day;
  const cat3 = catalog.filter((p) => p.sku !== frozen.classic.sku);
  const third = await run({ today: '2026-12-03', existing: toExisting(first.days), cat: cat3 });
  assert.deepEqual(third.days.get('2026-12-04').day, frozen);
});

test('Produkte mit kaputtem Bild werden übersprungen', async () => {
  const broken = new Set(catalog.slice(0, 100).map((p) => p.image));
  const { days } = await run({ today: '2026-12-02', checkImage: async (url) => !broken.has(url) });
  for (const { day } of days.values()) {
    assert.ok([day.classic, ...day.kassa].every((p) => !broken.has(p.image)));
  }
});

test('Tagesdatei: öffentliches Format hin und zurück', async () => {
  const { days } = await run({ today: '2026-12-02' });
  const day = days.get('2026-12-02').day;
  const pub = toPublicDay(day);
  assert.equal(typeof pub.classic.p, 'string');
  assert.equal(pub.classic.priceCents, undefined);
  assert.deepEqual(fromPublicDay(JSON.parse(JSON.stringify(pub))), day);
});
