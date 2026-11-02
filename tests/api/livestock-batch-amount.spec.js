const { test, expect } = require('@playwright/test');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// Partiyada "Bosh narxi" va "Summasi" bir-biriga bog'liq maydonlar: formada
// biri yozilsa ikkinchisi hisoblanadi, serverga esa ikkalasidan biri kelishi
// yetarli. Bu to'plam serverning qaysi qiymatni asosiy deb olishini
// tekshiradi: Summa kelgan bo'lsa - u aynan saqlanadi (bosh narxi undan
// hisoblanadi), aks holda eski yo'l - Summa = bosh soni * bosh narxi.
test.describe.configure({ mode: 'serial' });

test.describe('Livestock batch: price <-> amount', () => {
  let api;
  let registry;
  let tag;
  const ids = {};

  async function findBatch(id) {
    const rows = await (await api.get('/api/livestock-batches')).json();
    return rows.find((r) => r.id === id);
  }

  test.beforeAll(async ({ playwright, baseURL }) => {
    api = await loginContext(playwright, baseURL);
    registry = new Registry(api);
    tag = uniqueTag();

    const users = await (await api.get('/api/users')).json();
    const adminUser = users.find((u) => u.login === 'admin');

    const currencyRes = await api.post('/api/currencies', { data: { name: `${tag}_UZS` } });
    expect(currencyRes.status(), await currencyRes.text()).toBe(201);
    ids.currencyId = registry.track('currencies', (await currencyRes.json()).id);

    const branchRes = await api.post('/api/branches', { data: { name: `${tag}_Branch`, parentId: adminUser.company_id } });
    expect(branchRes.status(), await branchRes.text()).toBe(201);
    ids.branchId = registry.track('branches', (await branchRes.json()).id);

    const regionRes = await api.post('/api/regions', { data: { name: `${tag}_Region`, parentId: ids.branchId } });
    expect(regionRes.status(), await regionRes.text()).toBe(201);
    ids.regionId = registry.track('regions', (await regionRes.json()).id);

    const warehouseRes = await api.post('/api/warehouses', {
      data: { name: `${tag}_PartiyaOmbor`, parentId: ids.regionId, warehouseType: 'partiya' },
    });
    expect(warehouseRes.status(), await warehouseRes.text()).toBe(201);
    ids.warehouseId = registry.track('warehouses', (await warehouseRes.json()).id);

    const supplierRes = await api.post('/api/suppliers', { data: { name: `${tag}_Supplier`, parentId: ids.regionId } });
    expect(supplierRes.status(), await supplierRes.text()).toBe(201);
    ids.supplierId = registry.track('suppliers', (await supplierRes.json()).id);
  });

  test.afterAll(async () => {
    await registry.cleanup();
    await api.dispose();
  });

  function batchPayload(extra) {
    return {
      transactionDate: new Date().toISOString().slice(0, 10),
      warehouseId: ids.warehouseId,
      regionId: ids.regionId,
      supplierId: ids.supplierId,
      currencyId: ids.currencyId,
      animalName: `${tag}_Qoy`,
      batchType: 'yaylov',
      ...extra,
    };
  }

  test('only Bosh narxi given: Summa = bosh soni * narx', async () => {
    const res = await api.post('/api/livestock-batches', {
      data: batchPayload({ headCount: 10, purchasePrice: 250000 }),
    });
    expect(res.status(), await res.text()).toBe(201);
    const id = registry.track('livestock-batches', (await res.json()).id);

    const batch = await findBatch(id);
    expect(Number(batch.purchase_price)).toBe(250000);
    expect(Number(batch.purchase_amount)).toBe(2500000);
  });

  test('Summa given: stored exactly, Bosh narxi derived from it', async () => {
    // 10 000 000 / 3 - butun songa bo'linmaydi: bosh narxi yaxlitlanadi,
    // lekin Summa foydalanuvchi yozgan qiymatning aynan o'zi bo'lib qolishi
    // kerak (aks holda hisobotdagi tannarx tiyinga farq qilib ketadi).
    const res = await api.post('/api/livestock-batches', {
      data: batchPayload({ headCount: 3, purchaseAmount: 10000000 }),
    });
    expect(res.status(), await res.text()).toBe(201);
    const id = registry.track('livestock-batches', (await res.json()).id);

    const batch = await findBatch(id);
    expect(Number(batch.purchase_amount)).toBe(10000000);
    expect(Number(batch.purchase_price)).toBe(3333333.33);
  });

  test('Summa wins over a stale Bosh narxi on update', async () => {
    const createRes = await api.post('/api/livestock-batches', {
      data: batchPayload({ headCount: 5, purchasePrice: 100000 }),
    });
    expect(createRes.status(), await createRes.text()).toBe(201);
    const id = registry.track('livestock-batches', (await createRes.json()).id);

    const updateRes = await api.put(`/api/livestock-batches/${id}`, {
      data: batchPayload({ headCount: 5, purchasePrice: 100000, purchaseAmount: 750000 }),
    });
    expect(updateRes.status(), await updateRes.text()).toBe(200);

    const batch = await findBatch(id);
    expect(Number(batch.purchase_amount)).toBe(750000);
    expect(Number(batch.purchase_price)).toBe(150000);
  });

  test('neither Bosh narxi nor Summa: rejected', async () => {
    const res = await api.post('/api/livestock-batches', { data: batchPayload({ headCount: 4 }) });
    expect(res.status()).toBe(400);
  });
});
