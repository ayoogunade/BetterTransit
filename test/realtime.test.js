const test = require('node:test');
const assert = require('node:assert');
const { updatesByIndex } = require('../realtime');

// A loop: starts and ends at the same hub stop
const loop = [{ stop: 'hub', t: 0, seq: 1 }, { stop: 'a', t: 300, seq: 2 }, { stop: 'b', t: 600, seq: 3 }, { stop: 'hub', t: 900, seq: 4 }];
const at = (m) => [...m].map(([i, u]) => [i, u.tag]);

test('a loop route keeps its first and last stop apart, matched by stop id', () => {
  const m = updatesByIndex(loop, [{ stopId: 'hub', tag: 'start' }, { stopId: 'b', tag: 'b' }, { stopId: 'hub', tag: 'end' }]);
  assert.deepStrictEqual(at(m), [[0, 'start'], [2, 'b'], [3, 'end']]);
});

test('once the bus is past the first stop, a lone hub update is for the end of the loop', () => {
  const m = updatesByIndex(loop, [{ stopId: 'a', tag: 'a' }, { stopId: 'hub', tag: 'end' }]);
  assert.deepStrictEqual(at(m), [[1, 'a'], [3, 'end']]);
});

test('stop_sequence wins when the update has one; unknown stops are skipped', () => {
  const m = updatesByIndex(loop, [{ stopId: 'hub', stopSequence: 4, tag: 'end' }, { stopId: 'zzz', tag: 'x' }, { stopSequence: 9, tag: 'y' }]);
  assert.deepStrictEqual(at(m), [[3, 'end']]);
  assert.strictEqual(updatesByIndex(loop, undefined).size, 0);
});
