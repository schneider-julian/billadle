// Tagesplan: legt fehlende Spieltage an und hält zukünftige Tage aktuell.
// Ohne Datei- und Netzwerkzugriffe (die kommen von außen herein) → testbar.
import { addDays, daysBetween } from '../../site/js/day.js';
import { decodePrice, encodePrice, priceSalt } from '../../site/js/codec.js';
import { brandKey, isEligible, pickDay, pickReplacement } from './pick.mjs';

export const DAY_FILE_VERSION = 1;

// ---------- Format der Tagesdateien ----------

/** Internes Produkt → Eintrag in der öffentlichen Tagesdatei (Preis verschleiert). */
export function toPublicProduct(p, date) {
  const out = {
    sku: p.sku,
    name: p.name,
    brand: p.brand,
    size: p.size,
    pack: p.pack,
    cat: p.top,
    img: p.image,
    url: p.url,
  };
  if (p.deposit) out.pfand = p.deposit;
  out.p = encodePrice(p.priceCents, priceSalt(date, p.sku));
  return out;
}

export function fromPublicProduct(o, date) {
  return {
    sku: o.sku,
    name: o.name,
    brand: o.brand ?? '',
    size: o.size ?? '',
    pack: o.pack ?? '',
    top: o.cat ?? '',
    image: o.img,
    url: o.url,
    deposit: o.pfand ?? 0,
    priceCents: decodePrice(o.p, priceSalt(date, o.sku)),
  };
}

export function toPublicDay(day) {
  return {
    v: DAY_FILE_VERSION,
    date: day.date,
    checked: day.checked,
    classic: toPublicProduct(day.classic, day.date),
    kassa: day.kassa.map((p) => toPublicProduct(p, day.date)),
  };
}

export function fromPublicDay(json) {
  return {
    date: json.date,
    checked: json.checked,
    classic: fromPublicProduct(json.classic, json.date),
    kassa: json.kassa.map((p) => fromPublicProduct(p, json.date)),
  };
}

// ---------- Planung ----------

const FIELDS = ['name', 'brand', 'size', 'pack', 'top', 'image', 'url', 'deposit', 'priceCents'];

/** Nur die Felder, die in der Tagesdatei landen. */
export function slim(p) {
  const out = { sku: p.sku };
  for (const f of FIELDS) out[f] = f === 'deposit' ? p.deposit ?? 0 : p[f];
  return out;
}

const sameProduct = (a, b) => a.sku === b.sku && FIELDS.every((f) => (a[f] ?? 0) === (b[f] ?? 0));

/**
 * Bringt den Tagesplan auf Stand.
 * - Fehlende Tage zwischen launchDate und heute+bufferDays werden neu ausgelost.
 * - Tage ab heute+freezeDays werden mit frischen Shop-Daten aktualisiert
 *   (verschwundene oder jetzt in Aktion befindliche Produkte werden ersetzt).
 * - Heute und die Tage bis heute+freezeDays−1 bleiben unverändert (eingefroren).
 *
 * @param existing Map<datum, internerTag>
 * @param checkImage async (url) => boolean
 * @returns { days: Map<datum, {day, action}>, last, log: string[] }
 */
export async function updateSchedule({ cfg, today, existing, catalog, pool, checkImage, now }) {
  const bySku = new Map(catalog.map((p) => [p.sku, p]));
  const used = new Set();
  for (const day of existing.values()) {
    used.add(day.classic.sku);
    day.kassa.forEach((p) => used.add(p.sku));
  }
  const badImages = new Set();
  const excluded = () => new Set([...used, ...badImages]);
  const log = [];
  const result = new Map();

  async function imagesOk(products) {
    let ok = true;
    for (const p of products) {
      if (!(await checkImage(p.image))) {
        badImages.add(p.sku);
        ok = false;
      }
    }
    return ok;
  }

  async function createDay(date) {
    // Klassik vom Vortag (Tage werden der Reihe nach abgearbeitet)
    const previous = result.get(addDays(date, -1))?.day.classic ?? null;
    for (let attempt = 0; attempt < 25; attempt++) {
      const { classic, kassa } = pickDay(date, pool, excluded(), { previous });
      if (await imagesOk([classic, ...kassa])) {
        return { date, checked: now, classic: slim(classic), kassa: kassa.map(slim) };
      }
    }
    throw new Error(`${date}: zu viele Produkte ohne erreichbares Bild`);
  }

  async function replacement(date, slotKey, others, isKassa) {
    for (let attempt = 0; attempt < 25; attempt++) {
      const p = pickReplacement(`billadle:${date}:ersatz:${slotKey}:${attempt}`, pool, excluded(), {
        taken: others.map((o) => o.sku),
        tops: isKassa ? others.filter((o) => o.isKassa).map((o) => o.top) : [],
        brands: others.map(brandKey),
      });
      if (!p) throw new Error(`${date}: kein Ersatzprodukt gefunden`);
      if (await imagesOk([p])) return slim(p);
    }
    throw new Error(`${date}: kein Ersatzprodukt mit Bild gefunden`);
  }

  async function refreshDay(day) {
    const next = { ...day, checked: now, kassa: day.kassa.slice() };
    const notes = [];
    const slots = [{ key: 'klassik', get: () => next.classic, set: (p) => (next.classic = p), isKassa: false }];
    next.kassa.forEach((_, i) =>
      slots.push({ key: `kassa${i + 1}`, get: () => next.kassa[i], set: (p) => (next.kassa[i] = p), isKassa: true })
    );

    for (const slot of slots) {
      const current = slot.get();
      const fresh = bySku.get(current.sku);
      if (fresh && isEligible(fresh, cfg)) {
        const updated = slim(fresh);
        if (!sameProduct(updated, current)) {
          if (updated.priceCents !== current.priceCents) notes.push(`${slot.key}: Preis ${current.priceCents}→${updated.priceCents}`);
          slot.set(updated);
        }
        continue;
      }
      const others = slots
        .filter((s) => s !== slot)
        .map((s) => ({ ...s.get(), isKassa: s.isKassa }));
      const rep = await replacement(day.date, slot.key, others, slot.isKassa);
      used.add(rep.sku);
      notes.push(`${slot.key}: ${current.sku} ersetzt durch ${rep.sku} (${fresh ? 'nicht mehr spielbar' : 'nicht mehr im Shop'})`);
      slot.set(rep);
    }
    return { day: next, notes };
  }

  const end = addDays(today, cfg.bufferDays);
  for (let date = cfg.launchDate; date <= end; date = addDays(date, 1)) {
    const day = existing.get(date);
    const frozen = daysBetween(today, date) < cfg.freezeDays;
    if (!day) {
      const created = await createDay(date);
      used.add(created.classic.sku);
      created.kassa.forEach((p) => used.add(p.sku));
      result.set(date, { day: created, action: 'neu' });
      log.push(`${date}: neu ausgelost`);
    } else if (frozen) {
      result.set(date, { day, action: 'eingefroren' });
    } else {
      const { day: refreshed, notes } = await refreshDay(day);
      result.set(date, { day: refreshed, action: 'aktualisiert' });
      log.push(`${date}: geprüft${notes.length ? ' – ' + notes.join('; ') : ''}`);
    }
  }
  return { days: result, last: end, log };
}
