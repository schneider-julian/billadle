// Leichte Verschleierung der Preise in den Tagesdateien. Das ist KEIN Schutz gegen
// Schummeln (der Schlüssel steht ja hier im Code) – es verhindert nur, dass die
// Lösung im Klartext im Netzwerk-Tab steht. Costcodle verzichtet ganz darauf.

/** FNV-1a, 32 Bit. Wird auch für den geseedeten Zufall der Produktauswahl genutzt. */
export function hash32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const MAX = 0xfffff; // 20 Bit → bis 10.485,75 €
const keyFor = (salt) => hash32(`billadle|${salt}`) & MAX;

export const priceSalt = (date, sku) => `${date}|${sku}`;

export function encodePrice(cents, salt) {
  if (!Number.isInteger(cents) || cents < 0 || cents > MAX) {
    throw new RangeError(`Ungültiger Preis: ${cents}`);
  }
  return ((cents ^ keyFor(salt)) >>> 0).toString(36);
}

export function decodePrice(code, salt) {
  const n = parseInt(code, 36);
  if (!Number.isFinite(n)) return NaN;
  return (n ^ keyFor(salt)) >>> 0;
}
