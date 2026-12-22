// "5:12 PM" for an epoch second, in the local time of a zone tz seconds ahead of UTC (Saskatoon: -6 h, no DST)
module.exports = (t, tz) => { const d = new Date((t + tz) * 1000), h = d.getUTCHours(); return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
