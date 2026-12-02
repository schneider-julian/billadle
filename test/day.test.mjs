import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  dayNumber,
  daysBetween,
  formatCountdown,
  formatDateDE,
  isValidISODate,
  isoInTimeZone,
  localISODate,
  msUntilLocalMidnight,
} from '../site/js/day.js';

test('Spielnummer ab Starttag', () => {
  assert.equal(dayNumber('2026-12-02', '2026-12-02'), 1);
  assert.equal(dayNumber('2026-12-02', '2026-12-03'), 2);
  assert.equal(dayNumber('2026-12-02', '2027-12-02'), 366);
  // Sommerzeit-Umstellung ändert nichts (Rechnung in UTC-Kalendertagen)
  assert.equal(daysBetween('2027-03-27', '2027-03-29'), 2);
  assert.equal(daysBetween('2027-10-30', '2027-11-01'), 2);
});

test('Datumsrechnung', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2026-12-02', -2), '2026-11-30');
  assert.equal(isValidISODate('2026-02-30'), false);
  assert.equal(isValidISODate('2026-12-02'), true);
  assert.equal(isValidISODate('2.12.2026'), false);
});

test('Lokales Datum und Zeitzone Wien', () => {
  assert.equal(localISODate(new Date(2026, 11, 2, 23, 59)), '2026-12-02');
  assert.equal(localISODate(new Date(2026, 11, 3, 0, 0)), '2026-12-03');
  // 23:30 UTC am 2.12. ist in Wien schon der 3.12.
  assert.equal(isoInTimeZone(new Date(Date.UTC(2026, 11, 2, 23, 30)), 'Europe/Vienna'), '2026-12-03');
  assert.equal(isoInTimeZone(new Date(Date.UTC(2026, 11, 2, 22, 30)), 'Europe/Vienna'), '2026-12-02');
});

test('Anzeige und Countdown', () => {
  assert.equal(formatDateDE('2026-12-02'), 'Mi, 02.12.2026');
  assert.equal(formatDateDE('2026-12-02', { weekday: 'long', year: false }), 'Mittwoch, 02.12.');
  assert.equal(formatCountdown(3723000), '01:02:03');
  assert.equal(msUntilLocalMidnight(new Date(2026, 11, 2, 23, 0, 0)), 3600000);
});
