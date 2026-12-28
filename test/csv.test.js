const test = require('node:test');
const assert = require('node:assert');
const { parse } = require('csv-parse/sync');
const parseCsv = require('../csv');

const slow = (s) => { try { return parse(Buffer.from(s), { columns: true, skip_empty_lines: true, trim: true }); } catch (e) { return e.code; } };
const fast = (s) => { try { return parseCsv(Buffer.from(s)); } catch (e) { return e.code; } };
const same = (s) => assert.deepStrictEqual(fast(s), slow(s), JSON.stringify(s));

test('plain GTFS rows come out as csv-parse gives them', () => {
  same('trip_id,arrival_time,stop_id,stop_sequence\nt1,08:00:00,3001,1\nt1,08:02:30,3002,2\n');
  same('trip_id,arrival_time\r\nt1, 25:10:00 \r\n\r\nt2,6:00:00\r\n'); // CRLF, padding, blank line, after-midnight time
});

test('edge cases match csv-parse, including its errors', () => {
  for (const s of [
    '﻿stop_id,stop_name\n1,Main\n', // BOM
    'a,b\n1, 2\n', // NBSP is trimmed too
    'a,b\n1,2\n   \n', // whitespace-only line skipped
    '\n\na,b\n1,2', // leading blank lines, no final newline
    'a,b\n , \n', // blank fields are a row, not a skipped line
    'a,a\n1,2\n', // duplicate column: the last one wins
    'a,b', '', '\n',
    'a,b\n1,2,3\n', 'a,b\n1\n', // ragged rows throw the same error
    'a,b\n"x, y",2\n', 'a,b\n"q""q",2\n', // quoted fields go to csv-parse
    'a,b\r1,2\r', 'a,b\r\n1,2\n3,4\r\n', // old Mac line endings, mixed endings
  ]) same(s);
});
