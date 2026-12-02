// Spielregeln – nachgebaut nach Costcodle, angepasst an BILLA-Preise.

// ---------- Klassik ----------
export const CLASSIC_MAX_GUESSES = 6;
export const WIN_PERCENT = 5; // Treffer: höchstens 5 % daneben …
export const MIN_TOLERANCE_CENTS = 5; // … aber mindestens ±5 Cent (BILLA-Artikel sind oft billig)
export const NEAR_PERCENT = 25; // „nah“: höchstens 25 % daneben

/**
 * Bewertet einen Tipp (Cent) gegen den Preis (Cent).
 * result: 'win' | 'near' | 'far'
 * dir: 'ok' | 'up' (Preis ist höher) | 'down' (Preis ist niedriger)
 */
export function evaluateGuess(guess, price) {
  const diff = guess - price;
  const abs = Math.abs(diff);
  // Ganzzahl-Vergleiche statt Prozent-Fließkomma: abs/price ≤ p/100 ⇔ abs·100 ≤ price·p
  const win = abs * 100 <= price * WIN_PERCENT || abs <= MIN_TOLERANCE_CENTS;
  const near = !win && abs * 100 <= price * NEAR_PERCENT;
  return {
    guess,
    diff,
    abs,
    result: win ? 'win' : near ? 'near' : 'far',
    dir: win ? 'ok' : diff < 0 ? 'up' : 'down',
  };
}

/** Zustand einer Klassik-Runde aus den bisherigen Tipps. */
export function classicStatus(guesses, price) {
  const evals = guesses.map((g) => evaluateGuess(g, price));
  const won = evals.some((e) => e.result === 'win');
  const done = won || guesses.length >= CLASSIC_MAX_GUESSES;
  return { evals, won, done, tries: guesses.length };
}

// ---------- Kassa ----------
export const KASSA_ITEMS = 5;

export const KASSA_RANKS = [
  { max: 100, title: 'KASSA-LEGENDE', emoji: '👑' },
  { max: 250, title: 'PREISFUCHS', emoji: '🦊' },
  { max: 500, title: 'STAMMKUNDSCHAFT', emoji: '🛒' },
  { max: 1000, title: 'SCHNÄPPCHENJÄGER', emoji: '🏷️' },
  { max: 2500, title: 'VERIRRT IM KÜHLREGAL', emoji: '🧊' },
  { max: Infinity, title: 'BANKOMATKARTE VERGESSEN', emoji: '💳' },
];

export function kassaRankIndex(totalCents) {
  return KASSA_RANKS.findIndex((r) => totalCents <= r.max);
}

export function kassaRank(totalCents) {
  return KASSA_RANKS[kassaRankIndex(totalCents)];
}

/** Summe der Abweichungen aller Kassa-Tipps in Cent („daneben gesamt“). */
export function kassaTotal(guesses, prices) {
  return guesses.reduce((sum, g, i) => sum + Math.abs(g - prices[i]), 0);
}

export const LEBERKAESSEMMEL_CENTS = 300;

export function leberkaesText(totalCents) {
  const n = Math.floor(totalCents / LEBERKAESSEMMEL_CENTS);
  if (n === 0) return 'Nicht einmal eine Leberkässemmel daneben!';
  if (n === 1) return 'Das ist 1 Leberkässemmel daneben.';
  return `Das sind ${n.toLocaleString('de-AT')} Leberkässemmeln daneben.`;
}

export const RESULT_EMOJI = { win: '🟩', near: '🟨', far: '🟥' };
export const DIR_EMOJI = { up: '⬆️', down: '⬇️', ok: '✅' };
