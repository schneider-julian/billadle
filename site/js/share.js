// Teilen-Text (spoilerfrei, wie bei Wordle/Costcodle) und Teilen/Kopieren.
import { formatEuro } from './format.js';
import {
  CLASSIC_MAX_GUESSES,
  DIR_EMOJI,
  RESULT_EMOJI,
  evaluateGuess,
  kassaRank,
  kassaTotal,
} from './scoring.js';

export function buildClassicShare({ number, guesses, price, won, url }) {
  const rows = guesses.map((g) => {
    const e = evaluateGuess(g, price);
    return e.result === 'win' ? DIR_EMOJI.ok : DIR_EMOJI[e.dir] + RESULT_EMOJI[e.result];
  });
  const score = `${won ? guesses.length : 'X'}/${CLASSIC_MAX_GUESSES}`;
  return [`Billadle #${number} · Klassik ${score}`, ...rows, '', url].join('\n');
}

export function buildKassaShare({ number, guesses, prices, url }) {
  const total = kassaTotal(guesses, prices);
  const rank = kassaRank(total);
  const squares = guesses.map((g, i) => RESULT_EMOJI[evaluateGuess(g, prices[i]).result]).join('');
  return [
    `Billadle #${number} · Kassa 🧾`,
    squares,
    `${formatEuro(total)} daneben · ${rank.emoji} ${rank.title}`,
    '',
    url,
  ].join('\n');
}

export function pageUrl() {
  return location.origin + location.pathname;
}

function copySync(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  Object.assign(ta.style, { position: 'fixed', top: '0', left: '-9999px', opacity: '0' });
  document.body.append(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

/**
 * Am Handy: Teilen-Menü. Sonst: in die Zwischenablage (synchron zuerst, damit es
 * noch innerhalb des Klicks passiert). Ergebnis: 'shared' | 'copied' | 'aborted' | 'failed'
 */
export async function shareText(text) {
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.share) {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'aborted';
    }
  }
  if (copySync(text)) return 'copied';
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
