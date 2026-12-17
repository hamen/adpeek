import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadMain } from './load-main.mjs';

test('ranges: the last n full days and the n days before them', () => {
  const { adpeek } = loadMain({ now: '2026-12-17T10:00:00' });
  const { cur, prev } = adpeek.ranges(28);
  assert.deepEqual([...cur], ['20261119', '20261216']);
  assert.deepEqual([...prev], ['20261022', '20261118']);
});

test('page requests for GBP are rewritten to EUR', () => {
  const { adpeek, sent, pageCall } = loadMain();
  pageCall('f.req=%7B%221%22%3A%22GBP%22%7D');
  assert.equal(sent[0].body, 'f.req=%7B%221%22%3A%22EUR%22%7D');
  assert.ok(adpeek.tpl.url.endsWith('GetReportData'));
});
