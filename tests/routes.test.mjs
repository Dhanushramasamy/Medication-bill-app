// node --import tsx --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { createApp } from '../server.ts';
import { MASTER_MEDICINES } from '../src/data/medicines.ts';

const day = '2026-12-21';
const httpFetch = globalThis.fetch;

// HTTP requests run the real handlers. All database calls stay in this test process.
function mockStorage(t) {
  const url = 'https://mock.invalid';
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'fake',
    SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: 'fake',
  });
  const db = {
    medicines: MASTER_MEDICINES.map(m => ({ ...m, id: randomUUID(), is_active: true })),
    inventory_entries: [], inventory_entry_items: [], material_catalog: [],
    material_loads: [], material_load_items: [], material_grinding_entries: [], material_grinding_items: [],
  };
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    const { origin, pathname, searchParams } = new URL(input);
    assert.equal(origin, url);
    const table = pathname.split('/').pop();
    const rows = db[table];
    assert.ok(rows, table);
    const method = init.method ?? 'GET';
    const body = init.body && JSON.parse(init.body);
    const matched = rows.filter(row => Array.from(searchParams).every(([k, v]) => {
      if (v.startsWith('eq.')) return String(row[k]) === v.slice(3);
      if (v.startsWith('in.(')) return v.slice(4, -1).split(',').includes(row[k]);
      return true;
    }));
    if (method === 'POST') {
      const conflict = searchParams.get('on_conflict')?.split(',');
      const created = [body].flat().map(value => {
        const old = conflict && rows.find(row => conflict.every(key => row[key] === value[key]));
        if (old) return Object.assign(old, value);
        const row = { id: randomUUID(), ...value };
        rows.unshift(row);
        return row;
      });
      return Response.json(created, { status: 201 });
    }
    if (method === 'PATCH') matched.forEach(row => Object.assign(row, body));
    if (method === 'DELETE') {
      db[table] = rows.filter(row => !matched.includes(row));
      if (table === 'inventory_entries') {
        db.inventory_entry_items = db.inventory_entry_items.filter(i => !matched.some(r => r.id === i.entry_id));
      }
    }
    return Response.json(matched);
  });
  return db;
}

async function start(t, local) {
  const db = mockStorage(t);
  const localApp = local && createApp();
  // Exercise the exact function file for each path, including nested dynamic URL segments.
  const server = createServer(localApp || (async (req, res) => {
    const file = req.url.split('?')[0]
      .replace(/\/[a-f0-9-]{36}(?=\/|$)/, '/[id]')
      .replace(/\/groups\/[^/]+/, '/groups/[group]')
      .replace(/\/items\/\d+$/, '/items/[itemIndex]')
      .replace(/\/materials\/(catalog|loads|grinding)$/, '/materials/[action]');
    const { default: handler } = await import('..' + file + '.ts');
    await handler(req, res);
  }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  async function api(path, method = 'GET', data, status = 200) {
    const res = await httpFetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    });
    assert.match(res.headers.get('content-type') || '', /application\/json/, path);
    const result = await res.json();
    assert.equal(res.status, status, method + ' ' + path + ' ' + (result.error ?? ''));
    return result;
  }
  return { db, api };
}

for (const local of [true, false]) {
  const mode = local ? 'Local Express' : 'Vercel functions';
  test(mode + ' – material catalog, lorry, grinding and history', async t => {
    const { api } = await start(t, local);
    const path = 'materials/catalog';
    const { material: [added] } = await api(path, 'POST', { name: 'Test' });
    const id = added.id;
    await api(path + '/' + id, 'PATCH', { name: 'Feed' });
    const load = { loadDate: day, lotNumber: 'L1', vehicleNumber: 'V1', items: [{ materialId: id, weightKg: 150 }] };
    const received = await api('materials/loads', 'POST', load);
    assert.equal(received.loads[0].vehicle_number, 'V1');
    assert.equal(received.balance[0].balance, 150);
    const grinding = { date: day, batchGroup: 'B1&B3', tons: 10, items: [{ materialId: id, kgPerTon: 2 }] };
    const used = await api('materials/grinding', 'POST', grinding);
    assert.equal(used.grindingItems[0].total_kg, 20);
    assert.equal(used.balance[0].balance, 130);
    await api(path + '/' + id, 'DELETE');
    const history = await api('materials');
    assert.deepEqual(history.materials, []);
    assert.equal(history.balance[0].name, 'Feed');
    assert.equal(history.balance[0].balance, 130);
    await api('materials/loads', 'POST', load, 400);
    assert.equal((await api('materials')).loads.length, 1);
  });

  test(mode + ' – edits preserve medicine IDs, units and remaining balances', async t => {
    const { api } = await start(t, local);
    const initial = (await api('medicines')).medicines.find(m => m.name === 'DLM');
    const rename = await api('medicines', 'POST', { oldName: 'DLM', name: 'Example oil', uom: 'lit' });
    assert.equal(rename.medicines.find(m => m.name === 'Example oil').id, initial.id);
    assert.ok(!rename.medicines.some(m => m.name === 'DLM'));
    const submit = (item, extra) => api('submit', 'POST', {
      entryType: "Today's Entry", entryDate: day, items: [{ medicineName: 'Example oil', ...item }], ...extra,
    });
    await submit({ openingOverride: 10 }, { entryType: 'Opening Stock' });
    const batch = await submit({ batches: { g1g2: 8 } });
    assert.equal(batch.submission.items[0].uom, 'lit');
    const edit = await submit({ batches: { g1g2: 9 } }, { editId: batch.submission.id });
    assert.equal(edit.submission.items[0].closingStock, 1);
    const returned = await submit({ fromGodown: -1 }, { transferDirection: 'out' });
    assert.equal(returned.updatedStock.kpis.totalClosingStock, 0);
    await api('medicines/' + initial.id, 'DELETE');
    const history = await api('summary?date=' + day);
    assert.equal(history.recentSubmissions.length, 3);
    assert.equal(history.stocks[0].uom, 'lit');
  });

  test(mode + ' – medicine list, stock, date, edits, set and entry deletes', async t => {
    const { db, api } = await start(t, local);
    const medicineName = 'Example';
    const catalog = await api('medicines', 'POST', { name: medicineName, uom: 'kg' });
    const medicine = catalog.medicines.find(m => m.name === medicineName);
    assert.ok(medicine?.id);
    const submit = (items, extra = {}) => api('submit', 'POST', {
      entryType: "Today's Entry", entryDate: day, items, ...extra,
    });
    const report = () => api('summary?date=' + day);
    await submit([{ medicineName, fromGodown: 10 }, { medicineName: 'DLM', fromGodown: 5 }], { transferDirection: 'in' });
    const transfer = (await report()).recentSubmissions[0];
    await submit([{ medicineName, batches: { b1b3: 2, b2b5: 1 } }], { completedSets: ['B1&B3', 'B2&B5'], markGrindingComplete: true });
    const batch = (await report()).recentSubmissions[0];
    const path = 'entries/' + batch.id + '/groups/';
    assert.equal((await api('stock')).kpis.totalClosingStock, 12);
    await submit([{ medicineName, batches: { b1b3: 3, b2b5: 1 } }], { completedSets: batch.completedSets, editId: batch.id });
    const edited = await report();
    assert.equal(edited.kpis.totalClosingStock, 11);
    assert.deepEqual(edited.completedSetsByDate[day], batch.completedSets);
    assert.equal(edited.recentSubmissions.length, 2);
    if (local) assert.equal((await api('export/medication')).entries.length, 2);
    await api(path + 'B1%26B3/items/0', 'DELETE');
    assert.equal((await report()).kpis.totalBatchUsage, 1);
    await api(path + 'B2%26B5', 'DELETE');
    await api('entries/' + transfer.id + '/items/1', 'DELETE');
    assert.equal((await report()).kpis.totalFromGodown, 10);
    assert.equal(db.inventory_entry_items.length, 1);
    await api('entries/' + transfer.id, 'DELETE');
    assert.equal((await api('stock')).kpis.totalClosingStock, 0);
    await api('medicines/' + medicine.id, 'DELETE');
    assert.ok(!(await api('medicines')).medicines.some(m => m.id === medicine.id));
  });
}

test('a late receipt affects each later balance but only the receipt day shows a transfer', async t => {
  const { api, db } = await start(t, false);
  const submit = (date, values, options) => api('submit', 'POST', {
    entryDate: '2026-12-' + date, entryType: 'Missed / Past Date Entry',
    items: [{ medicineName: 'DCP', ...values }], ...options,
  });
  const report = date => api('summary?date=2026-12-' + date);
  const dcp = result => result.stocks.find(s => s.name === 'DCP');
  await submit(11, { openingOverride: 2560 }, { entryType: 'Opening Stock' });
  await submit(12, { batches: { b2b5: 262 } });
  await submit(13, { batches: { g1g2: 96, b4b6: 64 } });
  for (const [date, quantity] of [[14,216], [15,120], [16,186], [17,198], [18,226], [19,230], [20,166], [21,276]]) {
    await submit(date, { batches: { b1b3: quantity } });
  }
  // Some older snapshots still include usage that was removed.
  db.inventory_entries[0].items[0].closingStock = 440;
  const receipt = await submit(13, { fromGodown: 6040 }, { transferDirection: 'in' });
  assert.equal(receipt.submission.items[0].expectedOpening, 2138);
  assert.equal(receipt.submission.items[0].closingStock, 8178);
  assert.equal(dcp(receipt.updatedStock).closingStock, 6560);
  assert.equal(dcp(await report(12)).closingStock, 2298);
  assert.equal(dcp(await report(13)).fromGodown, 6040);
  assert.equal(dcp(await report(14)).openingStock, 8178);
  assert.equal(dcp(await report(21)).closingStock, 6560);
  const quiet = await report(22);
  assert.equal(dcp(quiet).openingStock, 6560);
  assert.equal(dcp(quiet).closingStock, 6560);
  assert.equal(quiet.kpis.totalFromGodown, 0);
  assert.equal(quiet.kpis.totalBatchUsage, 0);
  assert.equal(quiet.recentSubmissions.length, 0);
  assert.match(quiet.whatsappSummaryText, /DCP: \*6560 kg\*/);
  await submit(13, { fromGodown: 6000 }, { transferDirection: 'in', editId: receipt.submission.id });
  assert.equal(dcp(await report(22)).closingStock, 6520);
  await api('entries/' + receipt.submission.id, 'DELETE');
  assert.equal(dcp(await report(22)).closingStock, 520);
});

test('carried stock, returns and a new opening count stay separate from daily activity', async t => {
  const { api } = await start(t, true);
  const save = (date, items, extra = {}) => api('submit', 'POST', {
    entryDate: date, entryType: "Today's Entry", items, ...extra,
  });
  await save('2026-12-11', [{ medicineName: 'Livin H', openingOverride: 19 }, { medicineName: 'DCP', openingOverride: 100 }], { entryType: 'Opening Stock' });
  await save('2026-12-14', [{ medicineName: 'Livin H', batches: { c1c2: 8 } }]);
  const used = await api('summary?date=2026-12-14');
  assert.equal(used.stocks.find(m => m.name === 'DCP').closingStock, 100);
  assert.equal(used.recentSubmissions.length, 1);
  await save('2026-12-16', [{ medicineName: 'DCP', fromGodown: -5 }], { transferDirection: 'out' });
  const returned = await api('summary?date=2026-12-16');
  assert.equal(returned.kpis.totalFromGodown, -5);
  assert.equal(returned.stocks.find(m => m.name === 'DCP').closingStock, 95);
  await save('2026-12-17', [{ medicineName: 'DCP', openingOverride: 0 }], { entryType: 'Opening Stock' });
  const next = await api('summary?date=2026-12-18');
  assert.equal(next.stocks.find(m => m.name === 'DCP').closingStock, 0);
  assert.equal(next.stocks.find(m => m.name === 'Livin H').closingStock, 11);
  assert.equal(next.kpis.totalFromGodown, 0);
});
