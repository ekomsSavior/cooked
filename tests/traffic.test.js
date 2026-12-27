const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/traffic.js');

const example = {
  start: '2026-01-01T00:00:00Z',
  end: '2026-01-02T00:00:00Z',
  rule: 'Unit test',
  rows: [{ id: 'USA', requests: 100, flagged: 0 }],
};
const countries = new Set(['USA', 'SGP', 'BRA']);
const parse = (text) => globalThis.parseTraffic(text, countries);
const importSnapshot = (changes) => parse(JSON.stringify({ ...example, ...changes }));
const row = { id: 'SGP', requests: 25, flagged: 1 };
const importRow = (changes) => importSnapshot({ rows: [{ ...row, ...changes }] });

test('validates aggregate input without modifying the source', () => {
  assert.deepEqual(importSnapshot({}), example);
  assert.equal(importRow({ requests: 0, flagged: 0 }).rows[0].requests, 0);
  assert.equal(importRow({ flagged: row.requests }).rows[0].flagged, row.requests);
});

test('requires a single valid UTC interval, including leap days and fractional seconds', () => {
  const start = '2024-02-29T00:00:00.1Z';
  const end = '2024-02-29T00:00:00.101Z';
  assert.equal(importSnapshot({ start, end }).start, start);
  for (const input of [
    '2025-02-29T00:00:00Z',
    '2025-02-28T24:00:00Z',
    '2025-01-01T00:00:00+01:00',
    '2025-01-01',
    null,
    [],
    example.end,
  ]) {
    assert.throws(() => importSnapshot({ start: input }));
  }
  assert.throws(() => importSnapshot({ start: end, end: start }));
});

test('rejects malformed, excessive, empty or ambiguous inputs', () => {
  for (const text of [null, '', '{', 'null', '[]', ' '.repeat(65537) + JSON.stringify(example)]) {
    assert.throws(() => parse(text));
  }
  for (const rows of [[], {}, [null], Array(4).fill(row), [row, row]]) {
    assert.throws(() => importSnapshot({ rows }));
  }
  const duplicate = JSON.stringify(example).replace('"requests":100', '"requests":33,"requests":100');
  assert.throws(() => parse(duplicate));
});

test('rejects new fields, missing fields, identifying details and unrecognized codes', () => {
  assert.throws(() => importSnapshot({ events: [] }));
  assert.throws(() => importSnapshot({ rule: undefined }));
  assert.throws(() => importRow({ host: 'example.invalid' }));
  assert.throws(() => importRow({ flagged: undefined }));
  for (const id of ['ZZZ', 'usa', 'USA ', 'US', [], null]) {
    assert.throws(() => importRow({ id }));
  }
  for (const rule of ['example.invalid', 'a'.repeat(49), ' ', '<tag>', ['abc'], 'a\nb']) {
    assert.throws(() => importSnapshot({ rule }));
  }
});

test('rejects fractions, unsafe values, inconsistent counts and sum overflow', () => {
  for (const input of [-1, 1.5, null, '1', true, {}, [], Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => importRow({ requests: input }));
    assert.throws(() => importRow({ flagged: input }));
  }
  assert.throws(() => importRow({ flagged: 26 }));
  assert.throws(() =>
    importSnapshot({ rows: [row, { ...row, id: 'USA', requests: Number.MAX_SAFE_INTEGER }] }),
  );
  assert.throws(() => parse(JSON.stringify(example).replace(':100', ':100.0000000000000000001')));
});
