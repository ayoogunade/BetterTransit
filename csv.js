// GTFS text file -> one object per row keyed by the header, exactly what csv-parse gives with columns, skip_empty_lines and trim.
// stop_times.txt has hundreds of thousands of rows and csv-parse takes seconds on it, with the server frozen (on boot and whenever the
// city's schedule changes). A plain file (no quotes, one kind of line ending, every row as wide as the header) is split directly instead,
// many times faster; anything else goes to csv-parse, so its results and errors stay the same. JS trim() strips the same characters
// csv-parse's trim does (spaces, tabs, NBSP, BOM, Unicode spaces).
const { parse } = require('csv-parse/sync');

const OPTS = { columns: true, skip_empty_lines: true, trim: true };

module.exports = function parseCsv(buf) {
  const text = buf.toString();
  if (text.includes('"') || /\r(?!\n)/.test(text) || (text.includes('\r\n') && /(^|[^\r])\n/.test(text))) return parse(buf, OPTS);
  const lines = text.split('\n');
  let h = 0;
  while (h < lines.length && !lines[h].trim()) h++;
  if (h === lines.length) return [];
  const cols = lines[h].split(',').map((c) => c.trim()), out = [];
  for (let i = h + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const f = line.split(',');
    if (f.length !== cols.length) return parse(buf, OPTS); // ragged row: let csv-parse report it as it always has
    const row = {};
    for (let c = 0; c < cols.length; c++) row[cols[c]] = f[c].trim();
    out.push(row);
  }
  return out;
};
