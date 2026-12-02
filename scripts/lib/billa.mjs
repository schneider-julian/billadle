// Client für die (inoffizielle) Produkt-API von shop.billa.at.
// Dieselben Endpunkte nutzt der Online-Shop selbst; kein Login, kein Key.

export const API = 'https://shop.billa.at/api/product-discovery';
export const SHOP = 'https://shop.billa.at';
const USER_AGENT = 'Mozilla/5.0 (compatible; Billadle/1.0)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function getJson(url, { retries = 3, timeoutMs = 30000 } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} für ${url}`);
      return await res.json();
    } catch (err) {
      lastError = err;
      if (attempt < retries) await sleep(1000 * 2 ** attempt);
    }
  }
  throw lastError;
}

/** Hauptkategorien laut Kategoriebaum des Shops. */
export async function fetchTopCategories() {
  const tree = await getJson(`${API}/categories/tree`);
  if (!Array.isArray(tree)) throw new Error('Kategoriebaum hat ein unerwartetes Format');
  return tree.map((c) => ({ slug: c.slug, name: c.name }));
}

export async function fetchCategoryProducts(slug, { pageSize = 500, delayMs = 400 } = {}) {
  const items = [];
  for (let page = 0; page < 200; page++) {
    const data = await getJson(`${API}/categories/${slug}/products?pageSize=${pageSize}&page=${page}`);
    const results = Array.isArray(data.results) ? data.results : [];
    items.push(...results);
    if (!results.length || items.length >= (data.total ?? 0)) break;
    await sleep(delayMs);
  }
  return items;
}

/** Alle Rohprodukte aller Hauptkategorien, nach SKU entdoppelt. */
export async function fetchCatalogRaw({ skip = [], delayMs = 400, log = () => {} } = {}) {
  const categories = (await fetchTopCategories()).filter((c) => !skip.some((s) => c.slug.startsWith(s)));
  const bySku = new Map();
  for (const cat of categories) {
    await sleep(delayMs);
    const items = await fetchCategoryProducts(cat.slug, { delayMs });
    let added = 0;
    for (const raw of items) {
      if (raw?.sku && !bySku.has(raw.sku)) {
        bySku.set(raw.sku, raw);
        added++;
      }
    }
    log(`  ${cat.name.padEnd(28)} ${String(items.length).padStart(5)} Produkte (${added} neu)`);
  }
  return [...bySku.values()];
}

/** Bild-URL des commercetools-CDN auf die mittlere Größe (~16 KB) umstellen. */
export function mediumImage(url) {
  if (typeof url !== 'string' || !url) return '';
  if (/-(thumb|small|medium|large|zoom)\.[a-z0-9]+$/i.test(url)) return url;
  return url.replace(/(\.[a-z0-9]+)$/i, '-medium$1');
}

const UNIT_LABELS = {
  liter: 'l',
  l: 'l',
  milliliter: 'ml',
  ml: 'ml',
  gramm: 'g',
  g: 'g',
  kilogramm: 'kg',
  kg: 'kg',
  stück: 'Stk.',
  stk: 'Stk.',
  'stk.': 'Stk.',
  m: 'm',
};

// Kategorien, die nur Sammelstellen sind – für die „Hauptkategorie“ eines Produkts ungeeignet.
const PSEUDO_TOP = /^(neu-im-online-shop|saisonales|treuepromotion|rein-pflanzlich)/;

// Produkte, die nur unter „Rein Pflanzlich“ stehen: Unterkategorie → echte Abteilung.
const PLANT_MAP = {
  'Rein Pflanzliche Vorräte': 'Vorratsschrank',
  Backwaren: 'Brot & Gebäck',
  Kühlregal: 'Kühlwaren',
  'Schnell & Rein Pflanzlich': 'Schnelle Küche',
  'Baby & Kleinkinder': 'Baby & Kleinkind',
};

// Steht ein Produkt nur in Sammelkategorien, gewinnt die aussagekräftigste.
const PSEUDO_ORDER = ['saisonales', 'neu-im-online-shop', 'treuepromotion'];
const pseudoRank = (path) => {
  const i = PSEUDO_ORDER.findIndex((s) => (path[0].slug ?? '').startsWith(s));
  return i < 0 ? PSEUDO_ORDER.length : i;
};

/** Hauptkategorie (Abteilung) eines Produkts aus seinen Kategoriepfaden. */
export function mainCategory(paths) {
  const real = paths.find((p) => p?.[0] && !PSEUDO_TOP.test(p[0].slug ?? ''));
  if (real) return real[0].name;
  const plant = paths.find((p) => /^rein-pflanzlich/.test(p?.[0]?.slug ?? ''));
  if (plant) return PLANT_MAP[plant[1]?.name] ?? plant[0].name;
  const best = paths.filter((p) => p?.[0]).sort((a, b) => pseudoRank(a) - pseudoRank(b))[0];
  return best?.[0]?.name ?? '';
}

/** „0.7“ + „liter“ → „0,7 l“ */
export function formatSize(amount, unit) {
  const a = String(amount ?? '').trim();
  const u = String(unit ?? '').trim();
  if (!a && !u) return '';
  const num = a.replace('.', ',');
  const label = UNIT_LABELS[u.toLowerCase()] ?? u;
  return [num, label].filter(Boolean).join(' ');
}

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Rohprodukt der API → internes Produkt. */
export function normalize(raw) {
  const price = raw.price ?? {};
  const regular = price.regular ?? {};
  const paths = Array.isArray(raw.parentCategories) ? raw.parentCategories : [];
  const bundle = String(raw.bundleInfo ?? '').trim();
  return {
    sku: raw.sku,
    name: clean(raw.name),
    brand: clean(raw.brand?.name),
    size: formatSize(raw.amount, raw.volumeLabelShort),
    bundle,
    pack: String(raw.packageLabel ?? '').trim(),
    image: mediumImage(raw.images?.[0]),
    top: mainCategory(paths),
    category: String(raw.category ?? '').trim(),
    url: raw.slug ? `${SHOP}/produkte/${raw.slug}` : '',
    // regular.value ist der Regalpreis ohne Pfand; bei Aktionen wäre es der Aktionspreis.
    priceCents: Number.isInteger(regular.value) ? regular.value : null,
    deposit: Number.isInteger(price.depositPrice) ? price.depositPrice : 0,
    // Jede Art von Aktion (Streichpreis, Mengenrabatt, …) zählt – solche Produkte spielen wir nicht.
    promo: Boolean(
      raw.inPromotion ||
        price.standard ||
        price.crossed != null ||
        regular.promotionValue != null ||
        regular.promotionType
    ),
    weight: Boolean(raw.weightArticle || raw.weightPieceArticle),
    medical: Boolean(raw.medical),
    published: raw.published !== false,
  };
}

/** Prüft, ob ein Produktbild erreichbar ist (HEAD, 200, image/*). */
export async function imageOk(url, { timeoutMs = 15000 } = {}) {
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res.ok && (res.headers.get('content-type') ?? '').startsWith('image/');
  } catch {
    return false;
  }
}
