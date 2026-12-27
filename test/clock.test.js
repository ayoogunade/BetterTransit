const test = require('node:test');
const assert = require('node:assert');
const { TZ_OFFSET_SEC, toSecs, dayOf, parseDate, serviceDay, activeServices, realTime, clockAt, atLocal } = require('../clock');

const H = 3600;
const at = (iso) => Date.parse(iso) / 1000; // epoch seconds of a UTC timestamp
const MID = at('2026-10-22T06:00:00Z'); // local midnight starting Thursday 2026-10-22 in Saskatoon (UTC-6, no DST)

test('Saskatoon stays six hours behind UTC all year', () => {
  assert.strictEqual(TZ_OFFSET_SEC, -6 * H);
  assert.strictEqual(clockAt(at('2026-01-15T18:00:00Z')), '12:00 PM'); // winter
  assert.strictEqual(clockAt(at('2026-07-15T18:00:00Z')), '12:00 PM'); // summer: no daylight saving
});

test('GTFS times of day, including past midnight', () => {
  assert.strictEqual(toSecs('00:00:00'), 0);
  assert.strictEqual(toSecs('07:05:30'), 7 * H + 5 * 60 + 30);
  assert.strictEqual(toSecs('25:10:00'), 25 * H + 10 * 60);
});

test('the local date flips at local midnight, not UTC midnight', () => {
  assert.strictEqual(dayOf(MID - 1), '2026-10-21');
  assert.strictEqual(dayOf(MID), '2026-10-22');
  assert.strictEqual(dayOf(at('2026-10-23T05:59:59Z')), '2026-10-22'); // 11:59:59 PM local, already the 23rd in UTC
});

test('the service day turns over at 3 AM, so after-midnight buses stay on the day before', () => {
  const late = serviceDay(MID + 24 * H + 2 * H + 59 * 60); // 2:59 AM Friday
  assert.strictEqual(late.key, '2026-10-22');
  assert.strictEqual(late.mid, MID);
  assert.strictEqual(late.dow, 4); // Thursday
  assert.strictEqual(late.date.toISOString(), '2026-10-22T00:00:00.000Z');
  const early = serviceDay(MID + 24 * H + 3 * H); // 3:00 AM Friday
  assert.strictEqual(early.key, '2026-10-23');
  assert.strictEqual(early.mid, MID + 24 * H);
  assert.strictEqual(early.dow, 5);
  assert.strictEqual(serviceDay(at('2026-10-25T18:00:00Z')).dow, 0); // Sunday noon
});

test('dates: real YYYY-MM-DD only, leap days included', () => {
  assert.strictEqual(parseDate('2028-02-29').toISOString(), '2028-02-29T00:00:00.000Z');
  for (const bad of [undefined, null, '2027-02-29', '2026-04-31', '2026-00-10', '20261022', '2026-10-22 ']) assert.strictEqual(parseDate(bad), null, String(bad));
});

const calendar = [
  { service_id: 'wk', monday: '1', tuesday: '1', wednesday: '1', thursday: '1', friday: '1', saturday: '0', sunday: '0', start_date: '20260901', end_date: '20261231' },
  { service_id: 'sat', monday: '0', tuesday: '0', wednesday: '0', thursday: '0', friday: '0', saturday: '1', sunday: '0', start_date: '20260901', end_date: '20261231' },
  { service_id: 'old', monday: '1', tuesday: '1', wednesday: '1', thursday: '1', friday: '1', saturday: '0', sunday: '0', start_date: '20260101', end_date: '20260831' },
];
const day = (s) => parseDate(s);

test('services follow the weekday and the date range of calendar.txt', () => {
  assert.deepStrictEqual([...activeServices(calendar, [], day('2026-10-22'))], ['wk']);
  assert.deepStrictEqual([...activeServices(calendar, [], day('2026-10-24'))], ['sat']);
  assert.deepStrictEqual([...activeServices(calendar, [], day('2026-10-25'))], []); // Sunday: nothing
  assert.deepStrictEqual([...activeServices(calendar, [], day('2026-08-31'))], ['old']); // the range end is inclusive
  assert.deepStrictEqual([...activeServices(calendar, [], day('2026-09-01'))], ['wk']); // and so is the start
  assert.deepStrictEqual([...activeServices(calendar, [], day('2027-01-04'))], []); // past every range
});

test('calendar_dates exceptions add and remove services on single days', () => {
  const holiday = [
    { service_id: 'wk', date: '20261111', exception_type: '2' }, // Remembrance Day: no weekday service...
    { service_id: 'sat', date: '20261111', exception_type: '1' }, // ...Saturday service instead
    { service_id: 'wk', date: '20261112', exception_type: '1' }, // adding what already runs changes nothing
  ];
  assert.deepStrictEqual([...activeServices(calendar, holiday, day('2026-11-11'))], ['sat']);
  assert.deepStrictEqual([...activeServices(calendar, holiday, day('2026-11-12'))], ['wk']);
  assert.deepStrictEqual([...activeServices(calendar, holiday, day('2026-11-10'))], ['wk']);
});

test('activeServices reads the UTC date of what it is given (a UTC-midnight Date or a local-shifted one)', () => {
  const lateThursday = new Date((MID + 23 * H + TZ_OFFSET_SEC) * 1000); // 11 PM local Thursday, shifted the way planTrip does
  assert.deepStrictEqual([...activeServices(calendar, [], lateThursday)], ['wk']);
});

test('a scheduled time lands on the service day nearest the moment it is read', () => {
  assert.strictEqual(realTime(8 * H, MID + 7 * H), MID + 8 * H);
  assert.strictEqual(realTime(23 * H + 50 * 60, MID + 24 * H + 10 * 60), MID + 23 * H + 50 * 60); // 11:50 PM bus read at 12:10 AM: last night's
  assert.strictEqual(realTime(25 * H, MID + 24 * H + 30 * 60), MID + 25 * H); // a 25:00 GTFS time read at 12:30 AM is 1 AM today, not tomorrow
  assert.strictEqual(realTime(30 * 60, MID + 23 * H + 50 * 60), MID + 24 * H + 30 * 60); // a 00:30 time read at 11:50 PM is in 40 min
});

test('clock text is 12-hour Saskatoon time', () => {
  assert.strictEqual(clockAt(MID), '12:00 AM');
  assert.strictEqual(clockAt(MID + 9 * 60), '12:09 AM');
  assert.strictEqual(clockAt(MID + 11 * H + 59 * 60), '11:59 AM');
  assert.strictEqual(clockAt(MID + 12 * H), '12:00 PM');
  assert.strictEqual(clockAt(MID + 17 * H + 7 * 60 + 59), '5:07 PM'); // seconds are dropped, not rounded
});

test('chat times: HH:MM on a given date or today, in local time', () => {
  assert.strictEqual(atLocal('17:30', '2026-10-22'), MID + 17 * H + 30 * 60);
  assert.strictEqual(atLocal('0:05', '2026-10-22'), MID + 5 * 60);
  assert.strictEqual(atLocal('08:00', undefined, MID + 22 * H), MID + 8 * H); // today, read at 10 PM local
  assert.strictEqual(atLocal('08:00', undefined, MID - 1), MID - 16 * H); // at 11:59 PM the day before, "today" is still that day
});

test('chat times: bad times and dates are refused with a message the model can act on', () => {
  for (const bad of ['', '5pm', '17', '17:3', '24:00', '17:60', '99:99', '-1:00']) assert.throws(() => atLocal(bad, '2026-10-22'), /HH:MM/, bad);
  for (const bad of ['2026-02-30', 'tomorrow', '22/10/2026']) assert.throws(() => atLocal('08:00', bad), /YYYY-MM-DD/, bad);
});
