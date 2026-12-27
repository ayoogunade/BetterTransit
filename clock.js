// Saskatoon clock and service-day math, shared by the server and its tests. Times are epoch seconds unless noted; GTFS times of day
// are seconds since the service day's local midnight (and run past 24:00 for buses after midnight).
const TZ_OFFSET_SEC = -6 * 3600; // Saskatchewan: CST year-round, no DST

// "25:10:00" -> seconds since the service day's midnight
const toSecs = (t) => { const [h, m, s] = t.split(':').map(Number); return h * 3600 + m * 60 + s; };
// local calendar date of a moment, "YYYY-MM-DD"
const dayOf = (t) => new Date((t + TZ_OFFSET_SEC) * 1000).toISOString().slice(0, 10);
// a real YYYY-MM-DD as a UTC-midnight Date, else null (rejects 2026-02-30)
const parseDate = (s) => {
  if (!/^\d{4}-\d\d-\d\d$/.test(s || '')) return null;
  const d = new Date(s + 'T00:00:00Z');
  return isNaN(d) || d.toISOString().slice(0, 10) !== s ? null : d;
};

// The service day a moment belongs to: buses running after midnight still belong to the day before, so it turns over at 3 AM.
// date: that day as a UTC-midnight Date (what activeServices takes), mid: its local midnight (epoch), dow: 0 = Sunday.
function serviceDay(now) {
  const key = dayOf(now - 3 * 3600), date = new Date(key + 'T00:00:00Z');
  return { key, date, mid: date.getTime() / 1000 - TZ_OFFSET_SEC, dow: date.getUTCDay() };
}

// The GTFS service ids running on a date (its UTC date and weekday are read): calendar.txt rows for that weekday and date range,
// then calendar_dates.txt exceptions (1 = added, 2 = removed)
function activeServices(calendar, calDates, date) {
  const ymd = Number(date.toISOString().slice(0, 10).replace(/-/g, ''));
  const dow = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][date.getUTCDay()];
  const on = new Set(calendar.filter((c) => c[dow] === '1' && +c.start_date <= ymd && ymd <= +c.end_date).map((c) => c.service_id));
  for (const d of calDates) if (+d.date === ymd) d.exception_type === '1' ? on.add(d.service_id) : on.delete(d.service_id);
  return on;
}

// scheduled time-of-day -> absolute epoch on the same service day as `near`
const realTime = (t, near) => {
  const mid = Math.floor((near + TZ_OFFSET_SEC) / 86400) * 86400 - TZ_OFFSET_SEC;
  return [mid + t, mid + t - 86400, mid + t + 86400].sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0];
};

// epoch -> "5:07 PM" in Saskatoon time
const clockAt = (t) => { const d = new Date((t + TZ_OFFSET_SEC) * 1000), h = d.getUTCHours(); return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
// "17:30" (+ "2026-10-22", default today) -> epoch
const atLocal = (hhmm, date, now = Date.now() / 1000) => {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hhmm || ''); if (!m) throw new Error('times must be HH:MM');
  const day = date ? parseDate(date) : new Date(dayOf(now) + 'T00:00:00Z'); if (!day) throw new Error('dates must be YYYY-MM-DD');
  return day.getTime() / 1000 - TZ_OFFSET_SEC + +m[1] * 3600 + +m[2] * 60;
};

module.exports = { TZ_OFFSET_SEC, toSecs, dayOf, parseDate, serviceDay, activeServices, realTime, clockAt, atLocal };
