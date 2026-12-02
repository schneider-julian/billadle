// Gemeinsame Testdaten (keine Tests in dieser Datei).
export const CFG = { minPriceCents: 49, maxPriceCents: 6000, blockedCategories: [] };

export const TOPS = [
  'Getränke',
  'Kühlwaren',
  'Vorratsschrank',
  'Tiefkühl',
  'Haustier',
  'Drogerie & Kosmetik',
  'Brot & Gebäck',
  'Obst & Gemüse',
];

export function product(i, overrides = {}) {
  return {
    sku: `00-${String(i).padStart(6, '0')}`,
    name: `Produkt ${i}`,
    brand: `Marke ${i % 13}`,
    size: '250 g',
    pack: 'Packung',
    image: `https://img/${i}-medium.jpg`,
    top: TOPS[i % TOPS.length],
    url: `https://shop.billa.at/produkte/p-${i}`,
    priceCents: 99 + ((i * 37) % 900),
    deposit: 0,
    promo: false,
    weight: false,
    medical: false,
    bundle: '',
    published: true,
    ...overrides,
  };
}
