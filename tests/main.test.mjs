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

// earnings: { yyyymmdd: amount }; returns the stats for the given "today".
async function month(now, earnings) {
  let payload;
  const { adpeek, pageCall } = loadMain({
    now,
    respond: (p) => {
      payload = p;
      return { 1: [{ 1: Object.entries(earnings).map(([d, v]) => ({ 1: [{ 1: d }], 2: [{ 2: v }] })) }] };
    },
  });
  pageCall('f.req=%7B%7D');
  return { stats: await adpeek.loadMonth(), payload };
}
const fill = (prefix, from, to, v) => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [prefix + String(from + i).padStart(2, '0'), v]));

test('month: compares full days only and projects with the 7-day average', async () => {
  const { stats, payload } = await month('2026-12-17T10:00:00', { ...fill('202611', 1, 16, 5), ...fill('202611', 17, 30, 99), ...fill('202612', 1, 9, 5), ...fill('202612', 10, 16, 10), 20261217: 3 });
  assert.equal(payload[1][1], 'EUR');
  assert.deepEqual(payload[2][0][3][0][2][2], { 1: '20261101', 2: '20261217' });
  assert.equal(stats.delta, (115 - 80) / 80); // 1-16 Dec vs 1-16 Nov
  assert.equal(stats.projection, 115 + 10 + 14 * 10); // today counts as an average day
});

test('month: a better-than-average day counts at its real value', async () => {
  const { stats } = await month('2026-12-17T10:00:00', { ...fill('202612', 1, 16, 10), 20261217: 25 });
  assert.equal(stats.projection, 160 + 25 + 140);
  assert.equal(stats.delta, null); // nothing earned last month
});

test('month: no data for the local date means the reporting day is still yesterday', async () => {
  const { stats } = await month('2026-12-17T01:00:00', { ...fill('202611', 1, 30, 10), ...fill('202612', 1, 15, 20), 20261216: 4 });
  assert.equal(stats.today.getDate(), 16);
  assert.equal(stats.delta, 1); // 1-15 Dec, the partial 16th is left out
});

test('month: first day has no delta, and still has a projection', async () => {
  const { stats, payload } = await month('2026-12-01T10:00:00', { ...fill('202611', 1, 30, 10), 20261201: 1 });
  assert.deepEqual(payload[2][0][3][0][2][2], { 1: '20261001', 2: '20261201' });
  assert.equal(stats.delta, null);
  assert.equal(stats.projection, 310);
});

test('month: a shorter previous month is compared in full', async () => {
  const { stats } = await month('2026-03-31T10:00:00', { ...fill('202602', 1, 28, 10), ...fill('202603', 1, 30, 10), 20260331: 10 });
  assert.equal(stats.prevDays, 28);
  assert.equal(stats.projection, 310);
});
