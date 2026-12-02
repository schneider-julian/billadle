// Statistik – wird immer frisch aus den gespeicherten Spielen berechnet.
// Es zählen nur Spiele, die am eigentlichen Spieltag begonnen wurden (live).
import { addDays, daysBetween } from './day.js';
import { CLASSIC_MAX_GUESSES, KASSA_RANKS, kassaRankIndex } from './scoring.js';

function streaks(map, today, ok) {
  // Aktuelle Serie: endet heute – oder gestern, wenn heute noch offen ist.
  let day = map[today]?.done ? today : addDays(today, -1);
  let current = 0;
  while (ok(map[day])) {
    current++;
    day = addDays(day, -1);
  }
  let best = 0;
  let run = 0;
  let prev = null;
  for (const date of Object.keys(map).sort()) {
    if (!ok(map[date])) {
      run = 0;
      prev = null;
      continue;
    }
    run = prev && daysBetween(prev, date) === 1 ? run + 1 : 1;
    prev = date;
    best = Math.max(best, run);
  }
  return { current, best: Math.max(best, current) };
}

export function classicStats(store, today) {
  const map = store.classic;
  const games = Object.values(map).filter((e) => e?.live && e.done);
  const wins = games.filter((e) => e.won).length;
  const dist = Array(CLASSIC_MAX_GUESSES + 1).fill(0); // [1, 2, …, 6, verloren]
  for (const e of games) dist[e.won ? Math.min(e.g.length, CLASSIC_MAX_GUESSES) - 1 : CLASSIC_MAX_GUESSES]++;
  const { current, best } = streaks(map, today, (e) => Boolean(e?.live && e.done && e.won));
  return {
    played: games.length,
    winPct: games.length ? Math.round((wins / games.length) * 100) : 0,
    current,
    best,
    dist,
  };
}

export function kassaStats(store, today) {
  const map = store.kassa;
  const totals = Object.values(map)
    .filter((e) => e?.live && e.done && Number.isFinite(e.total))
    .map((e) => e.total);
  const dist = Array(KASSA_RANKS.length).fill(0);
  for (const t of totals) dist[kassaRankIndex(t)]++;
  const { current, best } = streaks(map, today, (e) => Boolean(e?.live && e.done));
  return {
    played: totals.length,
    avg: totals.length ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length) : null,
    bestTotal: totals.length ? Math.min(...totals) : null,
    current,
    best,
    dist,
  };
}
