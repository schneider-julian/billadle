// Euro-Beträge: Eingabe parsen und österreichisch formatieren. Alles in Cent (Integer).

export const MAX_GUESS_CENTS = 999999; // 9.999,99 €

/**
 * Liest einen Preis-Tipp. Akzeptiert „3,49“, „3.49“, „3“, „€ 3,49“, „1.234,50“, „,5“.
 * Gibt Cent zurück oder null, wenn die Eingabe kein gültiger positiver Preis ist.
 */
export function parsePriceInput(raw) {
  if (raw == null) return null;
  let s = String(raw)
    .trim()
    .replace(/€|eur(o)?/gi, '')
    .replace(/[\s  ']/g, '');
  if (!s) return null;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma !== -1 && lastDot !== -1) {
    // Beide Trennzeichen: das letzte ist das Dezimaltrennzeichen.
    const decimal = lastComma > lastDot ? ',' : '.';
    const thousands = decimal === ',' ? '.' : ',';
    s = s.split(thousands).join('').replace(decimal, '.');
  } else if (lastComma !== -1) {
    s = s.replace(',', '.');
  }

  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  if (!Number.isFinite(cents) || cents <= 0 || cents > MAX_GUESS_CENTS) return null;
  return cents;
}

/** 349 → „3,49“, 123450 → „1.234,50“ */
export function formatAmount(cents) {
  const c = Math.abs(Math.round(cents));
  const euros = String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const rest = String(c % 100).padStart(2, '0');
  return `${cents < 0 ? '−' : ''}${euros},${rest}`;
}

/** 349 → „€ 3,49“ (österreichische Schreibweise) */
export function formatEuro(cents) {
  const s = formatAmount(cents);
  return s.startsWith('−') ? `−€ ${s.slice(1)}` : `€ ${s}`;
}
