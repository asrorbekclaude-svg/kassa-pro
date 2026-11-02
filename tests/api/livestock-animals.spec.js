const { test, expect } = require('@playwright/test');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// Partiyadagi raqamli hayvonlar: raqam qo'shish, yaylovga chiqarish, qo'chqorga
// qo'yish, tug'ish va ogohlantirish, raqam bilan sotish.
test.describe.configure({ mode: 'serial' });

function addDays(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

test.describe('Livestock animals', () => {
  let api;
  let registry;
  let tag;
  let batchId;
  let ewes;
  let ram;
  let matingId;
  const ids = {};

  const animals = async () => (await api.get(`/api/livestock-batches/${batchId}/animals`)).json();

  async function addAnimal(tagNumber, purchaseCost, sex = 'qoy') {
    const card = await api.post('/api/livestock-animals', {
      data: { name: `Nom ${tagNumber}`, tagNumber: `${tag}-${tagNumber}`, sex, breed: 'Hisori', color: 'Oq', arrivalDate: addDays(-20) },
    });
    expect(card.status(), await card.text()).toBe(201);
    const animalId = registry.track('livestock-animals', (await card.json()).id);
    return api.post(`/api/livestock-batches/${batchId}/animals`, { data: { animalId, purchaseCost } });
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

    const warehouseRes = await api.post('/api/warehouses', { data: { name: `${tag}_W`, parentId: ids.regionId, warehouseType: 'partiya' } });
    expect(warehouseRes.status(), await warehouseRes.text()).toBe(201);
    ids.warehouseId = registry.track('warehouses', (await warehouseRes.json()).id);

    const supplierRes = await api.post('/api/suppliers', { data: { name: `${tag}_S`, parentId: ids.regionId } });
    expect(supplierRes.status(), await supplierRes.text()).toBe(201);
    ids.supplierId = registry.track('suppliers', (await supplierRes.json()).id);

    const customerRes = await api.post('/api/customers', { data: { name: `${tag}_C`, parentId: ids.regionId } });
    expect(customerRes.status(), await customerRes.text()).toBe(201);
    ids.customerId = registry.track('customers', (await customerRes.json()).id);

    const batchRes = await api.post('/api/livestock-batches', {
      data: {
        transactionDate: addDays(0),
        warehouseId: ids.warehouseId,
        regionId: ids.regionId,
        supplierId: ids.supplierId,
        currencyId: ids.currencyId,
        animalName: `${tag}_Qoy`,
        headCount: 5,
        purchaseAmount: 500,
        batchType: 'yaylov',
      },
    });
    expect(batchRes.status(), await batchRes.text()).toBe(201);
    batchId = (await batchRes.json()).id;
  });

  test.afterAll(async () => {
    const sales = await (await api.get(`/api/livestock-sales?batchId=${batchId}`)).json();
    for (const sale of sales) await api.delete(`/api/livestock-sales/${sale.id}`);
    await api.delete(`/api/livestock-batches/${batchId}`);
    await registry.cleanup();
    await api.dispose();
  });

  test('cards live outside a batch; a batch picks them and rejects too many', async () => {
    for (const number of ['1001', '1002', '1003']) expect((await addAnimal(number, 100)).status()).toBe(201);
    expect((await addAnimal('R7', 100, 'qochqor')).status()).toBe(201);

    const duplicate = await api.post('/api/livestock-animals', { data: { name: 'x', tagNumber: `${tag}-1001`, sex: 'qoy' } });
    expect(duplicate.status()).toBe(409);

    const free = await api.post('/api/livestock-animals', { data: { name: 'Bo‘sh', tagNumber: `${tag}-FREE`, sex: 'qoy' } });
    expect(free.status(), await free.text()).toBe(201);
    const freeId = registry.track('livestock-animals', (await free.json()).id);
    const available = await (await api.get('/api/livestock-animals-available')).json();
    expect(available.map((a) => a.id)).toContain(freeId);

    const noPrice = await api.post(`/api/livestock-batches/${batchId}/animals`, { data: { animalId: freeId } });
    expect(noPrice.status()).toBe(400);

    const rows = await animals();
    expect(rows).toHaveLength(4);
    expect(rows[0].breed).toBe('Hisori');
    ewes = rows.filter((r) => r.sex === 'qoy');
    ram = rows.find((r) => r.sex === 'qochqor');

    // Partiyada 5 bosh: 5-chi sig'adi, 6-chi sig'maydi.
    expect((await api.post(`/api/livestock-batches/${batchId}/animals`, { data: { animalId: freeId, purchaseCost: 100 } })).status()).toBe(201);
    expect((await addAnimal('OVER', 100)).status()).toBe(400);

    // Partiyadan olinsa karta o'chmaydi. Hozircha 4 tasi bilan davom etiladi.
    expect((await api.delete(`/api/livestock-batches/${batchId}/animals/${freeId}`)).status()).toBe(200);
    expect((await api.get('/api/livestock-animals')).status()).toBe(200);
    const cards = await (await api.get('/api/livestock-animals')).json();
    expect(cards.find((c) => c.id === freeId).tag_number).toBe(`${tag}-FREE`);
  });

  test('a card inside a batch cannot be deleted', async () => {
    expect((await api.delete(`/api/livestock-animals/${ewes[2].id}`)).status()).toBe(400);
  });

  test('releases to pasture and back', async () => {
    const res = await api.put(`/api/livestock-batches/${batchId}/animals/pasture`, {
      data: { animalIds: [ewes[0].id, ewes[1].id], releaseDate: addDays(0), pastureName: 'Togoldi', herderName: 'Ali' },
    });
    expect(res.status(), await res.text()).toBe(200);
    let row = (await animals()).find((r) => r.id === ewes[0].id);
    expect(row.on_pasture).toBe(true);
    expect(row.pasture_released_at).toBe(addDays(0));
    expect(row.pasture_name).toBe('Togoldi');

    await api.put(`/api/livestock-batches/${batchId}/animals/pasture`, { data: { animalIds: [ewes[1].id], onPasture: false } });
    row = (await animals()).find((r) => r.id === ewes[1].id);
    expect(row.on_pasture).toBe(false);
    expect(row.pasture_released_at).toBeNull();
  });

  test('mates ewes and warns only near the due date', async () => {
    const res = await api.post(`/api/livestock-batches/${batchId}/matings`, {
      data: { eweIds: [ewes[0].id], ramId: ram.id, matingDate: addDays(-145), expectedBirthDate: addDays(5) },
    });
    expect(res.status(), await res.text()).toBe(201);
    const far = await api.post(`/api/livestock-batches/${batchId}/matings`, {
      data: { eweIds: [ewes[1].id], ramId: ram.id, matingDate: addDays(0), expectedBirthDate: addDays(150) },
    });
    expect(far.status(), await far.text()).toBe(201);

    const again = await api.post(`/api/livestock-batches/${batchId}/matings`, {
      data: { eweIds: [ewes[0].id], ramId: ram.id, matingDate: addDays(0), expectedBirthDate: addDays(150) },
    });
    expect(again.status()).toBe(400);
    const notRam = await api.post(`/api/livestock-batches/${batchId}/matings`, {
      data: { eweIds: [ewes[2].id], ramId: ewes[1].id, matingDate: addDays(0), expectedBirthDate: addDays(150) },
    });
    expect(notRam.status()).toBe(400);

    const alerts = (await (await api.get('/api/livestock-birth-alerts')).json()).filter((a) => a.livestock_batch_id === batchId);
    expect(alerts.map((a) => a.ewe_tag)).toEqual([`${tag}-1001`]);
    expect(alerts[0].days_left).toBe(5);
    expect(alerts[0].ram_tag).toBe(`${tag}-R7`);
    matingId = alerts[0].id;
  });

  test('birth records lambs separately and clears the alert', async () => {
    const res = await api.put(`/api/livestock-matings/${matingId}/birth`, {
      data: { birthDate: addDays(0), maleTagsText: '5001', femaleTagsText: '5002' },
    });
    expect(res.status(), await res.text()).toBe(200);

    const matings = await (await api.get(`/api/livestock-batches/${batchId}/matings`)).json();
    const mating = matings.find((m) => m.id === matingId);
    expect(mating.status).toBe('born');
    expect(mating.lambs).toEqual([
      { tag_number: '5001', sex: 'qochqor' },
      { tag_number: '5002', sex: 'qoy' },
    ]);

    const alerts = await (await api.get('/api/livestock-birth-alerts')).json();
    expect(alerts.filter((a) => a.livestock_batch_id === batchId)).toEqual([]);
    const batches = await (await api.get('/api/livestock-batches')).json();
    expect(batches.find((b) => b.id === batchId).head_count).toBe(5);
  });

  test('sale picks numbered animals; deleting the sale returns them', async () => {
    const sale = (extra) => ({
      livestockBatchId: batchId,
      transactionDate: addDays(0),
      regionId: ids.regionId,
      counterpartyType: 'customer',
      counterpartyId: ids.customerId,
      saleAmount: 100,
      ...extra,
    });

    // 5 boshdan 4 tasi tanlangan: 2 tasini raqamsiz sotib bo'lmaydi.
    expect((await api.post('/api/livestock-sales', { data: sale({ headCount: 2 }) })).status()).toBe(400);

    const res = await api.post('/api/livestock-sales', { data: sale({ headCount: 1, animals: [{ id: ewes[2].id, price: 150 }] }) });
    expect(res.status(), await res.text()).toBe(201);
    const saleId = (await res.json()).id;

    const row = (await animals()).find((r) => r.id === ewes[2].id);
    expect(row.livestock_sale_id).toBe(saleId);
    const sales = await (await api.get(`/api/livestock-sales?batchId=${batchId}`)).json();
    expect(sales[0].animal_tags).toEqual([`${tag}-1003`]);
    expect(Number(sales[0].sale_amount)).toBe(150);

    expect((await api.post('/api/livestock-sales', { data: sale({ headCount: 1, animals: [{ id: ewes[2].id, price: 150 }] }) })).status()).toBe(400);

    expect((await api.delete(`/api/livestock-sales/${saleId}`)).status()).toBe(200);
    expect((await animals()).find((r) => r.id === ewes[2].id).livestock_sale_id).toBeNull();
  });
});
