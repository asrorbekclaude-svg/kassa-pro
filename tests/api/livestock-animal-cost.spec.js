const { test, expect } = require('@playwright/test');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');
const pool = require('../../db');

// Har bir hayvon bo'yicha tannarx: rasxod shu sanada partiyada bo'lgan
// (kirim qilingan, sotilmagan) hayvonlarga teng bo'linadi, partiya summasi
// kirimlardan yig'iladi, foyda hayvon bo'yicha. Eski partiyadan ko'chirilgan
// raqamsiz boshlar kirimda saqlanib turadi va olib tashlanguncha qarz ham,
// tannarx ham eskicha qoladi.
test.describe.configure({ mode: 'serial' });

function addDays(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

test.describe('Livestock per-animal cost', () => {
  let api;
  let registry;
  let tag;
  let batchId;
  let saleId;
  const ids = {};
  const cards = {};
  const receiptIds = [];
  const expenseIds = [];

  const list = async () => (await api.get(`/api/livestock-batches/${batchId}/animals`)).json();
  const byTag = (rows, value) => rows.find((r) => r.tag_number === `${tag}-${value}`);
  const batch = async () => (await (await api.get('/api/livestock-batches')).json()).find((b) => b.id === batchId);

  async function receipt(date, lines) {
    for (const [number] of lines) {
      if (cards[number]) continue;
      const card = await api.post('/api/livestock-animals', { data: { name: `Nom ${number}`, tagNumber: `${tag}-${number}`, sex: 'qoy' } });
      expect(card.status(), await card.text()).toBe(201);
      cards[number] = (await card.json()).id;
    }
    const res = await api.post('/api/livestock-receipts', {
      data: {
        transactionDate: date,
        livestockBatchId: batchId,
        supplierId: ids.supplierId,
        lines: lines.map(([number, price]) => ({ animalId: cards[number], price })),
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    receiptIds.push((await res.json()).id);
  }

  async function addExpense(date, amount) {
    const res = await api.post('/api/livestock-expenses', {
      data: {
        transactionDate: date,
        regionId: ids.regionId,
        expenseTypeId: ids.expenseTypeId,
        cashRegisterId: ids.cashRegisterId,
        totalAmount: amount,
        splitMethod: 'equal',
        batchIds: [batchId],
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    expenseIds.push((await res.json()).id);
  }

  test.beforeAll(async ({ playwright, baseURL }) => {
    api = await loginContext(playwright, baseURL);
    registry = new Registry(api);
    tag = uniqueTag();
    const users = await (await api.get('/api/users')).json();
    const adminUser = users.find((u) => u.login === 'admin');
    const create = async (route, data) => {
      const res = await api.post(`/api/${route}`, { data });
      expect(res.status(), await res.text()).toBe(201);
      return registry.track(route, (await res.json()).id);
    };
    ids.currencyId = await create('currencies', { name: `${tag}_UZS` });
    ids.branchId = await create('branches', { name: `${tag}_Branch`, parentId: adminUser.company_id });
    ids.regionId = await create('regions', { name: `${tag}_Region`, parentId: ids.branchId });
    ids.warehouseId = await create('warehouses', { name: `${tag}_W`, parentId: ids.regionId, warehouseType: 'partiya' });
    ids.supplierId = await create('suppliers', { name: `${tag}_S`, parentId: ids.regionId });
    ids.customerId = await create('customers', { name: `${tag}_C`, parentId: ids.regionId });
    ids.cashRegisterId = (await (await api.get('/api/cash-registers')).json())[0].id;
    ids.expenseTypeId = (await (await api.get('/api/expense-types')).json())[0].id;
    batchId = await create('livestock-batches', {
      animalName: `${tag}_Qoy`,
      warehouseId: ids.warehouseId,
      currencyId: ids.currencyId,
      batchType: 'yaylov',
    });
  });

  test.afterAll(async () => {
    if (saleId) await api.delete(`/api/livestock-sales/${saleId}`);
    for (const id of expenseIds) await api.delete(`/api/livestock-expenses/${id}`);
    for (const id of receiptIds.reverse()) await api.delete(`/api/livestock-receipts/${id}`);
    for (const id of Object.values(cards)) await api.delete(`/api/livestock-animals/${id}`);
    await registry.cleanup();
    await api.dispose();
  });

  test('batch amount and date come from the receipts', async () => {
    await receipt(addDays(-10), [['A1', 100], ['A2', 200]]);
    await receipt(addDays(-8), [['A3', 330]]);
    const row = await batch();
    expect(row.head_count).toBe(3);
    expect(Number(row.purchase_amount)).toBe(630);
    const date = await pool.query("SELECT to_char(transaction_date, 'YYYY-MM-DD') AS d FROM livestock_batches WHERE id = $1", [batchId]);
    expect(date.rows[0].d).toBe(addDays(-10));
  });

  test('expenses split among animals in the batch on the expense date; profit is per animal', async () => {
    await addExpense(addDays(-5), 300);

    const saleRes = await api.post('/api/livestock-sales', {
      data: {
        livestockBatchId: batchId,
        transactionDate: addDays(-3),
        regionId: ids.regionId,
        counterpartyType: 'customer',
        counterpartyId: ids.customerId,
        headCount: 1,
        saleAmount: 500,
        animals: [{ id: cards.A1, price: 500 }],
      },
    });
    expect(saleRes.status(), await saleRes.text()).toBe(201);
    saleId = (await saleRes.json()).id;

    await addExpense(addDays(-1), 200);

    const rows = await list();
    expect(Number(byTag(rows, 'A1').total_cost)).toBe(200);
    expect(Number(byTag(rows, 'A2').total_cost)).toBe(400);
    expect(Number(byTag(rows, 'A3').total_cost)).toBe(530);
    expect(Number(byTag(rows, 'A1').sale_price)).toBe(500);
  });

  test('an animal received after an expense does not share it', async () => {
    await receipt(addDays(0), [['A4', 70]]);
    const rows = await list();
    expect(Number(byTag(rows, 'A4').total_cost)).toBe(70);
    expect(Number(byTag(rows, 'A3').total_cost)).toBe(530);
  });

  test('balance: stock is the unsold animals, profit is the sold ones', async () => {
    const res = await api.get('/api/reports/financial-balance');
    expect(res.status(), await res.text()).toBe(200);
    const body = await res.json();
    const stock = body.stockRows.find((r) => r.currency_id === ids.currencyId && r.source_type === 'partiya');
    const profit = body.profitRows.find((r) => r.currency_id === ids.currencyId);
    expect(Number(stock.stock)).toBeCloseTo(1000, 2);
    expect(Number(profit.livestock_profit)).toBeCloseTo(300, 2);
  });

  test('animals report shows cost, sale and profit per animal', async () => {
    const res = await api.get('/api/reports/livestock-animals');
    expect(res.status(), await res.text()).toBe(200);
    const rows = (await res.json()).filter((r) => r.livestock_batch_id === batchId);
    const row = (value) => rows.find((r) => r.tag_number === `${tag}-${value}`);
    expect(rows).toHaveLength(4);
    expect(row('A1')).toMatchObject({ is_sold: true, birth_count: 0, lamb_count: 0 });
    expect(Number(row('A1').total_cost)).toBe(200);
    expect(Number(row('A1').profit)).toBe(300);
    expect(Number(row('A2').purchase_cost)).toBe(200);
    expect(Number(row('A2').expense_cost)).toBe(200);
    expect(row('A2').profit).toBeNull();
  });

  test('a lamb takes half of its mother cost; a death becomes a loss', async () => {
    const balance = async () => {
      const body = await (await api.get('/api/reports/financial-balance')).json();
      return {
        stock: Number(body.stockRows.find((r) => r.currency_id === ids.currencyId && r.source_type === 'partiya')?.stock || 0),
        profit: Number(body.profitRows.find((r) => r.currency_id === ids.currencyId)?.livestock_profit || 0),
      };
    };
    await receipt(addDays(0), [['R1', 50]]);
    await api.put(`/api/livestock-animals/${cards.R1}`, { data: { name: 'R1', tagNumber: `${tag}-R1`, sex: 'qochqor' } });
    expect(await balance()).toEqual({ stock: 1050, profit: 300 });

    const mate = await api.post(`/api/livestock-batches/${batchId}/matings`, {
      data: { eweIds: [cards.A2], ramId: cards.R1, matingDate: addDays(-1), expectedBirthDate: addDays(0) },
    });
    expect(mate.status(), await mate.text()).toBe(201);
    const matingId = (await (await api.get(`/api/livestock-batches/${batchId}/matings`)).json())[0].id;
    const birth = await api.put(`/api/livestock-matings/${matingId}/birth`, { data: { birthDate: addDays(0), lambs: [{ sex: 'qoy' }] } });
    expect(birth.status(), await birth.text()).toBe(200);
    let rows = await list();
    const lamb = rows.find((r) => r.is_lamb);
    expect(Number(lamb.total_cost)).toBe(100);
    expect(Number(byTag(rows, 'A2').total_cost)).toBe(300);
    expect(await balance()).toEqual({ stock: 1050, profit: 300 });

    const death = await api.put(`/api/livestock-batches/${batchId}/animals/death`, {
      data: { animalIds: [cards.A3], diedAt: addDays(0), note: 'kasal' },
    });
    expect(death.status(), await death.text()).toBe(200);
    expect(await balance()).toEqual({ stock: 520, profit: -230 });
    rows = await list();
    expect(byTag(rows, 'A3').died_at).toBe(addDays(0));
    expect((await batch()).remaining_head_count).toBe(4);
    const sale = await api.post('/api/livestock-sales', {
      data: {
        livestockBatchId: batchId,
        transactionDate: addDays(0),
        regionId: ids.regionId,
        counterpartyType: 'customer',
        counterpartyId: ids.customerId,
        headCount: 1,
        saleAmount: 1,
        animals: [{ id: cards.A3, price: 1 }],
      },
    });
    expect(sale.status()).toBe(400);

    expect((await api.delete(`/api/livestock-batches/${batchId}/animals/${cards.A3}/death`)).status()).toBe(200);
    expect(await balance()).toEqual({ stock: 1050, profit: 300 });
    expect((await api.delete(`/api/livestock-matings/${matingId}`)).status()).toBe(200);
    expect(Number(byTag(await list(), 'A2').total_cost)).toBe(400);
    expect((await batch()).head_count).toBe(5);
  });

  test('legacy heads keep the old amount until they are removed from the receipt', async () => {
    // Eski Partiya hujjatidan ko'chirilgan kirim: 2 bosh raqamsiz, 1000 summa.
    const legacy = await pool.query(
      `INSERT INTO livestock_receipts
         (transaction_date, livestock_batch_id, region_id, supplier_id, currency_id, total_amount, legacy_head_count, legacy_amount)
       VALUES ($1, $2, $3, $4, $5, 1000, 2, 1000) RETURNING id`,
      [addDays(-2), batchId, ids.regionId, ids.supplierId, ids.currencyId]
    );
    const legacyId = legacy.rows[0].id;
    receiptIds.push(legacyId);
    const body = (lines, keepLegacy) => ({
      transactionDate: addDays(-2),
      livestockBatchId: batchId,
      supplierId: ids.supplierId,
      lines: lines.map(([number, price]) => ({ animalId: cards[number], price })),
      keepLegacy,
    });

    let res = await api.put(`/api/livestock-receipts/${legacyId}`, { data: body([], true) });
    expect(res.status(), await res.text()).toBe(200);
    let row = await batch();
    expect(row.head_count).toBe(7);
    expect(Number(row.purchase_amount)).toBe(1750);
    expect(Number(row.remaining_head_count)).toBe(6);

    for (const number of ['L1', 'L2']) {
      const card = await api.post('/api/livestock-animals', { data: { name: number, tagNumber: `${tag}-${number}`, sex: 'qoy' } });
      cards[number] = (await card.json()).id;
    }
    res = await api.put(`/api/livestock-receipts/${legacyId}`, { data: body([['L1', 450], ['L2', 500]], false) });
    expect(res.status(), await res.text()).toBe(200);
    row = await batch();
    expect(row.head_count).toBe(7);
    expect(Number(row.purchase_amount)).toBe(1700);
    const receipt = (await (await api.get(`/api/livestock-receipts?batchId=${batchId}`)).json()).find((r) => r.id === legacyId);
    expect(receipt.legacy_head_count).toBe(0);
    expect(Number(receipt.total_amount)).toBe(950);
  });
});
