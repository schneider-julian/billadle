// Auswahl der Tagesprodukte – deterministisch (geseedeter Zufall) und ohne Seiteneffekte.
import { hash32 } from '../../site/js/codec.js';

/** Kleiner, schneller PRNG (mulberry32). Liefert Zahlen in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rngFor = (key) => mulberry32(hash32(key));

export function shuffle(list, rng) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Darf ein Produkt ins Spiel? (Bild, fester Packungspreis, keine Aktion, …) */
export function isEligible(p, cfg) {
  return Boolean(
    p &&
      p.sku &&
      p.name &&
      p.image &&
      p.url &&
      p.top &&
      p.published &&
      !p.weight &&
      !p.promo &&
      !p.medical &&
      !p.bundle &&
      Number.isInteger(p.priceCents) &&
      p.priceCents >= cfg.minPriceCents &&
      p.priceCents <= cfg.maxPriceCents &&
      !(cfg.blockedCategories ?? []).includes(p.top)
  );
}

/** Spielbare Produkte, stabil nach SKU sortiert (die API-Reihenfolge schwankt). */
export function buildPool(products, cfg) {
  return products
    .filter((p) => isEligible(p, cfg))
    .sort((a, b) => (a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0));
}

export const brandKey = (p) => (p?.brand ?? '').trim().toLowerCase();

// Erst streng (neue Hauptkategorie UND neue Marke), dann schrittweise lockern.
const LEVELS = [
  { cat: true, brand: true },
  { cat: false, brand: true },
  { cat: false, brand: false },
];

function takeNext(candidates, state) {
  for (const level of LEVELS) {
    for (const p of candidates) {
      if (state.taken.has(p.sku)) continue;
      if (level.cat && state.tops.has(p.top)) continue;
      const b = brandKey(p);
      if (level.brand && b && state.brands.has(b)) continue;
      return p;
    }
  }
  return null;
}

function remember(state, p) {
  state.taken.add(p.sku);
  state.tops.add(p.top);
  const b = brandKey(p);
  if (b) state.brands.add(b);
}

/**
 * Wählt die 6 Produkte eines Tages: 1× Klassik, 5× Kassa.
 * Klassik: möglichst andere Marke und Hauptkategorie als das Klassik-Produkt vom Vortag (`previous`).
 * Kassa: 5 verschiedene Hauptkategorien, keine Marke doppelt (auch nicht mit Klassik).
 * `excluded`: SKUs, die nicht vorkommen dürfen (schon gespielt, kaputtes Bild, …).
 */
export function pickDay(date, pool, excluded, { kassaItems = 5, previous = null } = {}) {
  const rng = rngFor(`billadle:${date}`);
  const candidates = shuffle(
    pool.filter((p) => !excluded.has(p.sku)),
    rng
  );
  if (candidates.length < kassaItems + 1) {
    throw new Error(`Zu wenige unverbrauchte Produkte im Pool (${candidates.length})`);
  }
  const prevBrand = brandKey(previous);
  const classic =
    (previous &&
      candidates.find((p) => p.top !== previous.top && (!prevBrand || brandKey(p) !== prevBrand))) ||
    candidates[0];
  const state = { taken: new Set([classic.sku]), tops: new Set(), brands: new Set() };
  if (brandKey(classic)) state.brands.add(brandKey(classic));

  const kassa = [];
  while (kassa.length < kassaItems) {
    const p = takeNext(candidates, state);
    if (!p) throw new Error('Keine passenden Kassa-Produkte gefunden');
    kassa.push(p);
    remember(state, p);
  }
  return { classic, kassa };
}

/**
 * Ein einzelnes Ersatzprodukt (z. B. wenn ein Produkt aus dem Shop verschwunden ist).
 * `avoid`: { taken, tops, brands } der übrigen Produkte des Tages.
 */
export function pickReplacement(seedKey, pool, excluded, { taken = [], tops = [], brands = [] } = {}) {
  const candidates = shuffle(
    pool.filter((p) => !excluded.has(p.sku)),
    rngFor(seedKey)
  );
  const state = {
    taken: new Set(taken),
    tops: new Set(tops),
    brands: new Set(brands.map((b) => b.trim().toLowerCase()).filter(Boolean)),
  };
  return takeNext(candidates, state);
}
