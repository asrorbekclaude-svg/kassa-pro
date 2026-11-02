const { test, expect } = require('@playwright/test');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// Har bir hayvon bo'yicha tannarx: rasxod shu sanada sotilmagan hayvonlarga
// teng bo'linadi, partiya summasi narxlardan yig'iladi, foyda hayvon bo'yicha.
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
  let animals;
  let saleId;
  const ids = {};
  const expenseIds = [];

  const list = async () => (await api.get(`/api/livestock-batches/${batchId}/animals`)).json();
  const byTag = (rows, value) => rows.find((r) => r.tag_number === `${tag}-${value}`);

  async function addAnimal(tagNumber, purchaseCost, sex = 'qoy') {
    const card = await api.post('/api/livestock-animals', {
      data: { name: `Nom ${tagNumber}`, tagNumber: `${tag}-${tagNumber}`, sex, breed: 'Hisori', color: 'Oq', arrivalDate: addDays(-20) },
    });
    expect(card.status(), await card.text()).toBe(201);
    const animalId = registry.track('livestock-animals', (await card.json()).id);
    return api.post(`/api/livestock-batches/${batchId}/animals`, { data: { animalId, purchaseCost } });
  }
  const batch = async () => (await (await api.get('/api/livestock-batches')).json()).find((b) => b.id === batchId);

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

    const batchRes = await api.post('/api/livestock-batches', {
      data: {
        transactionDate: addDays(-10),
        warehouseId: ids.warehouseId,
        regionId: ids.regionId,
        supplierId: ids.supplierId,
        currencyId: ids.currencyId,
        animalName: `${tag}_Qoy`,
        headCount: 3,
        purchaseAmount: 999,
        batchType: 'yaylov',
      },
    });
    expect(batchRes.status(), await batchRes.text()).toBe(201);
    batchId = (await batchRes.json()).id;
  });

  test.afterAll(async () => {
    if (saleId) await api.delete(`/api/livestock-sales/${saleId}`);
    for (const id of expenseIds) await api.delete(`/api/livestock-expenses/${id}`);
    await api.delete(`/api/livestock-batches/${batchId}`);
    await registry.cleanup();
    await api.dispose();
  });

  test('batch amount becomes the sum once every head is priced', async () => {
    await addAnimal('A1', 100);
    await addAnimal('A2', 200);
    expect(Number((await batch()).purchase_amount)).toBe(999);

    await addAnimal('A3', 300);
    expect(Number((await batch()).purchase_amount)).toBe(600);

    animals = await list();
    const res = await api.put(`/api/livestock-batches/${batchId}/animals/prices`, {
      data: { prices: [{ id: byTag(animals, 'A3').id, price: 330 }] },
    });
    expect(res.status(), await res.text()).toBe(200);
    expect(Number((await batch()).purchase_amount)).toBe(630);
  });

  test('expenses split among animals alive on the expense date; profit is per animal', async () => {
    await addExpense(addDays(-5), 300);

    const sold = byTag(animals, 'A1');
    const saleRes = await api.post('/api/livestock-sales', {
      data: {
        livestockBatchId: batchId,
        transactionDate: addDays(-3),
        regionId: ids.regionId,
        counterpartyType: 'customer',
        counterpartyId: ids.customerId,
        headCount: 1,
        saleAmount: 500,
        animals: [{ id: sold.id, price: 500 }],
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

  test('balance: stock is the unsold animals, profit is the sold ones', async () => {
    const res = await api.get('/api/reports/financial-balance');
    expect(res.status(), await res.text()).toBe(200);
    const body = await res.json();
    const stock = body.stockRows.find((r) => r.currency_id === ids.currencyId && r.source_type === 'partiya');
    const profit = body.profitRows.find((r) => r.currency_id === ids.currencyId);
    expect(Number(stock.stock)).toBeCloseTo(930, 2);
    expect(Number(profit.livestock_profit)).toBeCloseTo(300, 2);
  });

  test('batch amount cannot drift from the animal prices', async () => {
    const current = await batch();
    const res = await api.put(`/api/livestock-batches/${batchId}`, {
      data: {
        transactionDate: addDays(-10),
        warehouseId: ids.warehouseId,
        regionId: ids.regionId,
        supplierId: ids.supplierId,
        currencyId: ids.currencyId,
        animalName: current.animal_name,
        headCount: 3,
        purchaseAmount: 111,
        batchType: 'yaylov',
      },
    });
    expect(res.status()).toBe(400);
  });
});
