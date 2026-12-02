import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatSize, mainCategory, mediumImage, normalize } from '../scripts/lib/billa.mjs';

const RAW = {
  sku: '00-272273',
  name: 'Tasty Cashews Black Truffle',
  brand: { name: 'Tasty', slug: 'tasty' },
  amount: '150',
  volumeLabelShort: 'g',
  packageLabel: 'Beutel',
  bundleInfo: '',
  category: 'Nüsse',
  images: ['https://images.cdn.example/abc/00-272273-XYZ.jpg'],
  parentCategories: [
    [{ name: 'Neu im Online Shop', slug: 'neu-im-online-shop-14506' }],
    [{ name: 'Süßes & Salziges', slug: 'suesses-und-salziges-15809' }, { name: 'Nüsse', slug: 'nuesse-1' }],
  ],
  price: { regular: { value: 499, tags: [] } },
  inPromotion: false,
  slug: 'tasty-cashews-black-truffle-00272273',
  published: true,
  medical: false,
  weightArticle: false,
  weightPieceArticle: false,
};

test('normalize: Felder, Hauptkategorie ohne Sammelkategorie, Shop-Link', () => {
  const p = normalize(RAW);
  assert.equal(p.sku, '00-272273');
  assert.equal(p.brand, 'Tasty');
  assert.equal(p.size, '150 g');
  assert.equal(p.top, 'Süßes & Salziges');
  assert.equal(p.priceCents, 499);
  assert.equal(p.promo, false);
  assert.equal(p.deposit, 0);
  assert.equal(p.image, 'https://images.cdn.example/abc/00-272273-XYZ-medium.jpg');
  assert.equal(p.url, 'https://shop.billa.at/produkte/tasty-cashews-black-truffle-00272273');
});

test('normalize: Aktionen jeder Art und Pfand', () => {
  const promo = normalize({ ...RAW, inPromotion: true, price: { standard: { value: 499 }, regular: { value: 249 } } });
  assert.equal(promo.promo, true);
  const mengenrabatt = normalize({ ...RAW, price: { regular: { value: 199, promotionType: 'X', promotionValue: 149 } } });
  assert.equal(mengenrabatt.promo, true);
  const dose = normalize({ ...RAW, price: { depositPrice: 25, regular: { value: 133 } } });
  assert.equal(dose.deposit, 25);
  assert.equal(dose.priceCents, 133);
});

test('Hauptkategorie: Sammelkategorien überspringen, „Rein Pflanzlich“ zuordnen', () => {
  const plant = (sub) => [{ name: 'Rein Pflanzlich', slug: 'rein-pflanzlich-15207' }, { name: sub, slug: 'x' }];
  assert.equal(mainCategory([plant('Kühlregal'), [{ name: 'Kühlwaren', slug: 'kuehlwaren-15416' }]]), 'Kühlwaren');
  assert.equal(mainCategory([plant('Rein Pflanzliche Vorräte')]), 'Vorratsschrank');
  assert.equal(mainCategory([plant('Fleisch, Wurst & Fisch Ersatz')]), 'Rein Pflanzlich');
  assert.equal(mainCategory([[{ name: 'Saisonales', slug: 'saisonales-14194' }]]), 'Saisonales');
  // nur Sammelkategorien: „Saisonales“ sagt mehr als „Neu im Online Shop“
  const neu = [{ name: 'Neu im Online Shop', slug: 'neu-im-online-shop-15100' }];
  const saison = [{ name: 'Saisonales', slug: 'saisonales-14194' }, { name: 'Weihnachten', slug: 'weihnachten-1' }];
  assert.equal(mainCategory([neu, saison]), 'Saisonales');
  assert.equal(mainCategory([neu]), 'Neu im Online Shop');
  assert.equal(mainCategory([]), '');
});

test('Mengen und Bildgrößen', () => {
  assert.equal(formatSize('0.7', 'liter'), '0,7 l');
  assert.equal(formatSize('6', 'stk'), '6 Stk.');
  assert.equal(formatSize('', ''), '');
  assert.equal(mediumImage('https://x/a-b.png'), 'https://x/a-b-medium.png');
  assert.equal(mediumImage('https://x/a-b-large.jpg'), 'https://x/a-b-large.jpg');
});
