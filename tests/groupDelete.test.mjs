// Run with node --import tsx --test tests/groupDelete.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import groupRoute from '../api/entries/[id]/groups/[group].ts';
import itemRoute from '../api/entries/[id]/groups/[group]/items/[itemIndex].ts';
import { createEmptyBatchUsage } from '../src/lib/sheetSchema.ts';

const id = '10000000-0000-4000-8000-000000000001';
const medicine = '20000000-0000-4000-8000-000000000002';
const path = `/api/entries/${id}/groups/B1%26B3`;
const day = '2026-12-21';

function item(b1b3, b2b5, opening = 10) {
  return {
    medicineId: medicine, medicineName: 'Example', uom: 'kg', openingOverride: null,
    effectiveOpening: opening, expectedOpening: opening, fromGodown: 0,
    batches: { ...createEmptyBatchUsage(), b1b3, b2b5 },
    totalBatchUsage: b1b3 + b2b5, closingStock: opening - b1b3 - b2b5,
  };
}

function storage(t, rows) {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://mock.invalid';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'mock';
  const writes = [];
  t.mock.method(globalThis, 'fetch', async (url, init = {}) => {
    const { origin, pathname, searchParams } = new URL(url);
    assert.equal(origin, 'https://mock.invalid');
    const method = init.method || 'GET';
    const body = init.body && JSON.parse(init.body);
    if (method !== 'GET') writes.push({ pathname, method, body });
    if (pathname === '/rest/v1/inventory_entry_items') return new Response(null, {status: 204});
    assert.equal(pathname, '/rest/v1/inventory_entries');
    if (!searchParams.has('id')) {
      assert.equal(method, 'GET');
      return Response.json(rows);
    }
    assert.equal(searchParams.get('id'), 'eq.' + id);
    const index = rows.findIndex(row => row.id === id);
    if (index < 0) return Response.json([]);
    if (method === 'DELETE') return Response.json(rows.splice(index, 1));
    if (method === 'PATCH') Object.assign(rows[index], body);
    return Response.json([rows[index]]);
  });
  return writes;
}

async function request(handler, url, method = 'DELETE') {
  let body;
  const response = { statusCode: 200, setHeader() {}, end(text) { body = JSON.parse(text); } };
  await handler({ method, url }, response);
  return { status: response.statusCode, ...body };
}

test('B1&B3 only: restore usage and keep the later B2&B5 entry untouched', async t => {
  const other = { id: 'later', entry_date: day, completed_sets: ['B2&B5'], items: [item(0, 2, 8.75)] };
  const rows = [
    structuredClone(other),
    { id, entry_date: day, completed_sets: ['B1&B3'], items: [item(1.25, 0)] },
    { id: 'before', entry_date: '2026-12-20', entry_type: 'Opening Stock', items: [{ ...item(0, 0), openingOverride: 10 }] },
  ];
  const writes = storage(t, rows);
  const result = await request(groupRoute, path);
  assert.equal(result.ok, true);
  assert.deepEqual(rows[0], other);
  assert.deepEqual(writes.map(w => w.method), ['DELETE']);
  assert.deepEqual(result.updatedStock.completedSetsByDate[day], ['B2&B5']);
  assert.equal(result.updatedStock.stocks.find(m => m.name === 'Example').closingStock, 8);
});

test('shared entry: remove only one set, retaining godown stock and linked rows', async t => {
  const shared = item(1, 3);
  const transfer = { ...item(0, 0), medicineId: 'other', medicineName: 'Transfer', fromGodown: 5, closingStock: 15 };
  const row = { id, entry_date: day, completed_sets: ['B1&B3','B2&B5'], items: [shared, transfer] };
  const writes = storage(t, [row]);
  assert.equal((await request(groupRoute, path.replace('%26','&'))).ok, true);
  assert.deepEqual(row.completed_sets, ['B2&B5']);
  assert.deepEqual(row.items, [item(0, 3), transfer]);
  assert.deepEqual(writes.map(w => w.method), ['PATCH', 'POST']);
  assert.equal(writes[1].body[0].b1b3, 0);
  assert.equal(writes[1].body[0].b2b5, 3);
});

test('deleting a shared medicine keeps its usage in the other set', async t => {
  const other = { ...item(2, 0), medicineId: 'other', medicineName: 'Other' };
  const row = { id, entry_date: day, completed_sets: ['B1&B3', 'B2&B5'], items: [item(1, 3), other] };
  const writes = storage(t, [row]);
  assert.equal((await request(itemRoute, path + '/items/0')).ok, true);
  assert.deepEqual(row.items, [item(0, 3), other]);
  assert.deepEqual(row.completed_sets, ['B1&B3', 'B2&B5']);
  assert.deepEqual(writes.map(w => w.method), ['PATCH', 'POST']);
  assert.equal(writes[1].body[0].medicine_id, medicine);
  assert.equal(writes[1].body[0].b2b5, 3);
});

test('item route: keep set until its last medicine is removed', async t => {
  const other = { ...item(2, 0), medicineId: 'other', medicineName: 'Other' };
  const row = { id, entry_date: day, completed_sets: ['B1&B3'], items: [item(1, 0), other] };
  const rows = [row];
  storage(t, rows);
  assert.equal((await request(itemRoute, path + '/items/0')).ok, true);
  assert.deepEqual(row.items, [other]);
  assert.deepEqual(row.completed_sets, ['B1&B3']);
  assert.equal((await request(itemRoute, path + '/items/0')).ok, true);
  assert.deepEqual(rows, []);
});

test('invalid set, index, method or route shape never falls through to entry deletion', async t => {
  const writes = storage(t, [{ id, entry_date: day, items: [item(1, 0)] }]);
  for (const [route, url] of [
    [itemRoute, path], [groupRoute, path + '/items/0'], [itemRoute, path + '/items/NaN'],
    [itemRoute, path + '/items/10'], [groupRoute, path.replace('B1%26B3', 'B1')],
    [groupRoute, path.replace('B1%26B3', '%XX')], [groupRoute, path.replace('B1%26B3', 'G1%26G2')],
  ]) {
    assert.equal((await request(route, url)).ok, false);
  }
  assert.equal((await request(groupRoute, path, 'GET')).status, 405);
  assert.deepEqual(writes, []);
});
