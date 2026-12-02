#!/usr/bin/env node
// Holt den aktuellen BILLA-Katalog und bringt die Tagesdateien in site/data auf Stand.
//
//   node scripts/update.mjs                 normaler Lauf (so läuft er auch in der GitHub Action)
//   node scripts/update.mjs --dry-run       nur anzeigen, nichts schreiben
//   node scripts/update.mjs --cache         Katalog aus .cache/ nehmen, wenn jünger als 12 h
//   node scripts/update.mjs --today=2026-12-24   „heute“ überschreiben (zum Testen)
//   node scripts/update.mjs --no-image-check     Bild-URLs nicht prüfen
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isValidISODate, isoInTimeZone } from '../site/js/day.js';
import { fetchCatalogRaw, imageOk, normalize } from './lib/billa.mjs';
import { buildPool } from './lib/pick.mjs';
import { fromPublicDay, toPublicDay, updateSchedule } from './lib/schedule.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DAYS_DIR = join(ROOT, 'site', 'data', 'days');
const INDEX_FILE = join(ROOT, 'site', 'data', 'index.json');
const CACHE_FILE = join(ROOT, '.cache', 'catalog-raw.json');

function parseArgs(argv) {
  const args = { dryRun: false, cache: false, imageCheck: true, today: null, cacheHours: 12 };
  for (const a of argv) {
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--cache') args.cache = true;
    else if (a === '--no-image-check') args.imageCheck = false;
    else if (a.startsWith('--today=')) args.today = a.slice(8);
    else if (a.startsWith('--cache-hours=')) args.cacheHours = Number(a.slice(14));
    else throw new Error(`Unbekannte Option: ${a}`);
  }
  if (args.today && !isValidISODate(args.today)) throw new Error(`--today braucht JJJJ-MM-TT, nicht „${args.today}“`);
  return args;
}

async function loadCatalogRaw(cfg, args) {
  if (args.cache) {
    try {
      const info = await stat(CACHE_FILE);
      if (Date.now() - info.mtimeMs < args.cacheHours * 3600000) {
        const { items } = JSON.parse(await readFile(CACHE_FILE, 'utf8'));
        console.log(`Katalog aus Cache (${items.length} Produkte)`);
        return items;
      }
    } catch {
      /* kein Cache → neu laden */
    }
  }
  console.log('Lade BILLA-Katalog …');
  const items = await fetchCatalogRaw({
    skip: cfg.skipCrawlCategories,
    delayMs: cfg.requestDelayMs,
    log: console.log,
  });
  if (args.cache) {
    await mkdir(dirname(CACHE_FILE), { recursive: true });
    await writeFile(CACHE_FILE, JSON.stringify({ fetchedAt: new Date().toISOString(), items }));
  }
  return items;
}

async function loadExistingDays() {
  const days = new Map();
  let files = [];
  try {
    files = (await readdir(DAYS_DIR)).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f));
  } catch {
    return days;
  }
  for (const f of files) {
    const json = JSON.parse(await readFile(join(DAYS_DIR, f), 'utf8'));
    days.set(json.date, fromPublicDay(json));
  }
  return days;
}

/** Schreibt nur, wenn sich der Inhalt wirklich ändert. */
async function writeJsonIfChanged(file, data) {
  const text = JSON.stringify(data, null, 2) + '\n';
  try {
    if ((await readFile(file, 'utf8')) === text) return false;
  } catch {
    /* Datei existiert noch nicht */
  }
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, text);
  return true;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cfg = JSON.parse(await readFile(join(ROOT, 'billadle.config.json'), 'utf8'));
  const today = args.today ?? isoInTimeZone(new Date(), cfg.timeZone);
  const now = new Date().toISOString();

  const raw = await loadCatalogRaw(cfg, args);
  if (raw.length < cfg.minCatalogSize) {
    throw new Error(`Nur ${raw.length} Produkte geladen (erwartet ≥ ${cfg.minCatalogSize}) – hat sich die BILLA-API geändert?`);
  }
  const catalog = raw.map(normalize);
  const pool = buildPool(catalog, cfg);
  console.log(`Katalog: ${catalog.length} Produkte, davon spielbar: ${pool.length}`);
  if (pool.length < 500) throw new Error('Zu wenige spielbare Produkte – Abbruch.');

  const existing = await loadExistingDays();
  const checkImage = args.imageCheck ? imageOk : async () => true;
  const { days, last, log } = await updateSchedule({ cfg, today, existing, catalog, pool, checkImage, now });

  console.log(`\nHeute (${cfg.timeZone}): ${today}`);
  log.forEach((line) => console.log('  ' + line));

  if (args.dryRun) {
    console.log('\n--dry-run: nichts geschrieben.');
    return;
  }

  let written = 0;
  for (const [date, { day }] of days) {
    if (await writeJsonIfChanged(join(DAYS_DIR, `${date}.json`), toPublicDay(day))) written++;
  }
  const allDates = [...new Set([...existing.keys(), ...days.keys()])].sort();
  const lastDate = allDates.filter((d) => d <= last).at(-1) ?? last;
  await writeJsonIfChanged(INDEX_FILE, { v: 1, launch: cfg.launchDate, last: lastDate, updated: now });
  console.log(`\n${written} Tagesdatei(en) geschrieben, letzter Spieltag: ${lastDate}`);
}

main().catch((err) => {
  console.error(`\nFEHLER: ${err.message}`);
  process.exit(1);
});
