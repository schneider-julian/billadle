# Billadle

Das tägliche Preis-Ratespiel mit echten Produkten aus dem BILLA Online-Shop – eine österreichische Variante von
[Costcodle](https://github.com/KermWasTaken/costcodle). Inoffizielles Fanprojekt, nicht mit der BILLA AG verbunden.

- **Klassik**: 1 Produkt, 6 Versuche. Treffer bei höchstens 5 % Abweichung (mindestens ±5 Cent), „nah“ bis 25 %, dazu ⬆/⬇.
- **Kassa**: 5 Produkte, je 1 Versuch. Gewertet wird, wie viele Euro man insgesamt daneben lag (6 Ränge, „Leberkässemmeln“).
- Statistik, Serien, Archiv, Teilen-Text – alles im `localStorage`, keine Cookies, kein Tracking.

## So funktioniert das tägliche Produkt

Wie bei Costcodle ist die Seite rein statisch: Das lokale Datum bestimmt die Spielnummer (`launchDate` = #1), und
für jeden Tag gibt es eine fertige Datei `site/data/days/JJJJ-MM-TT.json` mit 1 Klassik- und 5 Kassa-Produkten.

Costcodle pflegt seine Produktliste von Hand. Billadle erzeugt die Tage automatisch (`scripts/update.mjs`):

1. Lädt den ganzen Katalog über die öffentliche Shop-API (`/api/product-discovery/…`, ca. 12.000 Produkte).
2. Spielbar sind Produkte mit Bild und festem Packungspreis zwischen 0,49 und 60 €: keine Kilo-Ware, keine Aktion, keine Gebinde.
3. Hält immer **heute bis heute+7** (Datum Wien) bereit. Neue Tage werden mit geseedetem Zufall (Seed = Datum) gezogen:
   - Kein Produkt kommt zweimal dran.
   - Das Klassik-Produkt hat eine andere Marke und Hauptkategorie als am Vortag.
   - Die 5 Kassa-Produkte stammen aus 5 verschiedenen Hauptkategorien, keine Marke doppelt.
4. **Heute und morgen sind eingefroren**, damit alle dieselbe Lösung haben. Spätere Tage bekommen frische Preise. Verschwundene oder inzwischen reduzierte Produkte werden ersetzt.
5. Jedes Bild wird vorab geprüft (HEAD-Request).

Die Preise stehen leicht verschleiert in den Tagesdateien. Das schützt nicht vor Schummeln, aber vor zufälligem Spoilern.

## Lokal

Voraussetzung: Node.js 20 oder neuer (getestet mit 24). Keine Abhängigkeiten, kein Build-Schritt.

```sh
npm test               # Tests (node:test)
npm run serve          # Spiel unter http://localhost:5190
npm run update         # Katalog laden und Tagesdateien schreiben
npm run update:cache   # wie oben, Katalog aus .cache/ wiederverwenden (max. 12 h alt)
npm run update:dry     # nur anzeigen, nichts schreiben
```

Zum Testen anderer Tage, nur auf `localhost`: `http://localhost:5190/?datum=2026-12-05`

Einstellungen stehen in `billadle.config.json`:

| Feld | Bedeutung |
| --- | --- |
| `launchDate` | Tag #1 |
| `bufferDays` | so viele Tage im Voraus werden erzeugt |
| `freezeDays` | so viele Tage ab heute werden nicht mehr verändert |
| `minPriceCents` / `maxPriceCents` | Preisbereich |
| `blockedCategories` | Hauptkategorien, die nie vorkommen sollen (z. B. `"Getränke"`) |

Wenn du `launchDate` änderst, leere `site/data/days/` und führe `npm run update` aus.

## Veröffentlichen (GitHub Pages)

1. Repository auf GitHub anlegen und pushen.
2. *Settings → Pages → Build and deployment → Source:* **GitHub Actions**.
3. Unter *Actions* den Workflow **Tagesupdate** einmal per *Run workflow* starten.

Danach läuft der Workflow jeden Abend um 20:07 UTC: Katalog laden, Tagesplan fortschreiben, Daten committen,
Seite veröffentlichen. Ein Ausfall von bis zu 7 Tagen fällt den Spielern nicht auf. Falls der Shop die
GitHub-Server blockiert: `npm run update` lokal ausführen und `site/data` pushen.

**Vor dem Veröffentlichen** in `site/impressum.html` und `site/datenschutz.html` die Platzhalter
`[NAME]`, `[STRASSE NR.]`, `[PLZ ORT]` und `[E-MAIL]` ausfüllen.

## Aufbau

```
billadle.config.json     Einstellungen
scripts/update.mjs       Katalog laden + Tagesplan (CLI)
scripts/lib/billa.mjs    Shop-API: Abruf, Normalisierung, Kategorien
scripts/lib/pick.mjs     Eignung + geseedete Auswahl
scripts/lib/schedule.mjs Tagesplan: neu, eingefroren, aktualisieren
scripts/serve.mjs        kleiner statischer Server für die Entwicklung
site/                    die Seite (Vanilla-JS-Module, keine externen Abhängigkeiten)
site/data/               erzeugte Tagesdateien + index.json
test/                    Tests
```
