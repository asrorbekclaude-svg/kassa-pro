const { test, expect } = require('@playwright/test');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// Raqamli hayvonlar: karta -> Hayvon kirimi bilan partiyaga, kirimni
// tahrirlash, yaylovga chiqarish, qo'chqorga qo'yish, tug'ish va
// ogohlantirish, raqam bilan sotish, kirimni o'chirish.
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
  let receiptId;
  let ewes;
  let ram;
  let matingId;
  const ids = {};
  const cards = {};

  const animals = async () => (await api.get(`/api/livestock-batches/${batchId}/animals`)).json();
  const batch = async () => (await (await api.get('/api/livestock-batches')).json()).find((b) => b.id === batchId);
  const supplierBalance = async () => {
    const { debts } = await (await api.get(`/api/counterparty-balance?type=supplier&id=${ids.supplierId}`)).json();
    return Number(debts.find((r) => r.currency_id === ids.currencyId)?.balance || 0);
  };

  async function addCard(number, sex = 'qoy') {
    const res = await api.post('/api/livestock-animals', {
      data: { name: `Nom ${number}`, tagNumber: `${tag}-${number}`, sex, breed: 'Hisori', color: 'Oq', arrivalDate: addDays(-20) },
    });
    expect(res.status(), await res.text()).toBe(201);
    cards[number] = (await res.json()).id;
    return cards[number];
  }

  const receiptBody = (lines, extra = {}) => ({
    transactionDate: addDays(-1),
    livestockBatchId: batchId,
    supplierId: ids.supplierId,
    lines: lines.map(([number, price]) => ({ animalId: cards[number], price })),
    ...extra,
  });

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
    batchId = await create('livestock-batches', {
      animalName: `${tag}_Qoy`,
      warehouseId: ids.warehouseId,
      currencyId: ids.currencyId,
      batchType: 'yaylov',
    });
  });

  test.afterAll(async () => {
    const sales = await (await api.get(`/api/livestock-sales?batchId=${batchId}`)).json();
    for (const sale of sales) await api.delete(`/api/livestock-sales/${sale.id}`);
    const matings = await (await api.get(`/api/livestock-batches/${batchId}/matings`)).json();
    for (const mating of matings) await api.delete(`/api/livestock-matings/${mating.id}`);
    if (receiptId) await api.delete(`/api/livestock-receipts/${receiptId}`);
    for (const id of Object.values(cards)) await api.delete(`/api/livestock-animals/${id}`);
    await registry.cleanup();
    await api.dispose();
  });

  test('a new batch is an empty group', async () => {
    const row = await batch();
    expect(row.head_count).toBe(0);
    expect(Number(row.purchase_amount)).toBe(0);
    expect(row.name).toBe(`${tag}_Qoy`);
  });

  test('a card without a tag gets the next number', async () => {
    const res = await api.post('/api/livestock-animals', { data: { name: `${tag} avto`, sex: 'qoy' } });
    expect(res.status(), await res.text()).toBe(201);
    const id = (await res.json()).id;
    cards.auto = id;
    const card = (await (await api.get('/api/livestock-animals')).json()).find((c) => c.id === id);
    expect(card.tag_number).toMatch(/\d+$/);
    const next = (await (await api.get('/api/livestock-animals-next-tag')).json()).tagNumber;
    expect(next).not.toBe(card.tag_number);
  });

  test('a receipt puts animals into the batch; totals and supplier debt come from it', async () => {
    for (const number of ['1001', '1002', '1003']) await addCard(number);
    await addCard('R7', 'qochqor');
    const balanceBefore = await supplierBalance();

    expect((await api.post('/api/livestock-receipts', { data: receiptBody([]) })).status()).toBe(400);
    expect((await api.post('/api/livestock-receipts', { data: receiptBody([['1001', 0]]) })).status()).toBe(400);

    const res = await api.post('/api/livestock-receipts', {
      data: receiptBody([['1001', 100], ['1002', 100], ['1003', 100], ['R7', 300]]),
    });
    expect(res.status(), await res.text()).toBe(201);
    receiptId = (await res.json()).id;

    const row = await batch();
    expect(row.head_count).toBe(4);
    expect(Number(row.purchase_amount)).toBe(600);
    expect(row.supplier_name).toBe(`${tag}_S`);
    expect(await supplierBalance()).toBe(balanceBefore - 600);

    const again = await api.post('/api/livestock-receipts', { data: receiptBody([['1001', 50]]) });
    expect(again.status()).toBe(400);

    const receipt = (await (await api.get(`/api/livestock-receipts?batchId=${batchId}`)).json())[0];
    expect(receipt.head_count).toBe(4);
    expect(receipt.lines.map((l) => l.tag_number)).toEqual([`${tag}-R7`, `${tag}-1001`, `${tag}-1002`, `${tag}-1003`]);

    const rows = await animals();
    expect(rows[0].breed).toBe('Hisori');
    ewes = rows.filter((r) => r.sex === 'qoy');
    ram = rows.find((r) => r.sex === 'qochqor');
  });

  test('editing the receipt reprices and removes lines; removed cards stay', async () => {
    await addCard('1004');
    let res = await api.put(`/api/livestock-receipts/${receiptId}`, {
      data: receiptBody([['1001', 100], ['1002', 150], ['1003', 100], ['R7', 300], ['1004', 50]]),
    });
    expect(res.status(), await res.text()).toBe(200);
    expect(Number((await batch()).purchase_amount)).toBe(700);

    res = await api.put(`/api/livestock-receipts/${receiptId}`, {
      data: receiptBody([['1001', 100], ['1002', 150], ['1003', 100], ['R7', 300]]),
    });
    expect(res.status(), await res.text()).toBe(200);
    const row = await batch();
    expect(row.head_count).toBe(4);
    expect(Number(row.purchase_amount)).toBe(650);
    const available = await (await api.get('/api/livestock-animals-available')).json();
    expect(available.map((a) => a.id)).toContain(cards['1004']);
  });

  test('a card inside a receipt cannot be deleted', async () => {
    expect((await api.delete(`/api/livestock-animals/${cards['1003']}`)).status()).toBe(400);
  });

  test('a batch with receipts cannot be deleted or change currency', async () => {
    expect((await api.delete(`/api/livestock-batches/${batchId}`)).status()).toBe(400);
    const other = await api.post('/api/currencies', { data: { name: `${tag}_USD` } });
    const otherId = registry.track('currencies', (await other.json()).id);
    const res = await api.put(`/api/livestock-batches/${batchId}`, {
      data: { animalName: `${tag}_Qoy`, warehouseId: ids.warehouseId, currencyId: otherId, batchType: 'yaylov' },
    });
    expect(res.status()).toBe(400);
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

  test('a mated animal cannot be taken out of the receipt', async () => {
    const res = await api.put(`/api/livestock-receipts/${receiptId}`, {
      data: receiptBody([['1002', 150], ['1003', 100], ['R7', 300]]),
    });
    expect(res.status()).toBe(400);
  });

  test('birth adds lambs as animals that take a share of the mother cost', async () => {
    const res = await api.put(`/api/livestock-matings/${matingId}/birth`, {
      data: {
        birthDate: addDays(0),
        lambs: [
          { tagNumber: `${tag}-L1`, sex: 'qochqor', weight: '3.5', note: 'sog‘lom' },
          { sex: 'qoy' },
        ],
      },
    });
    expect(res.status(), await res.text()).toBe(200);

    const matings = await (await api.get(`/api/livestock-batches/${batchId}/matings`)).json();
    const mating = matings.find((m) => m.id === matingId);
    expect(mating.status).toBe('born');
    expect(mating.lambs).toHaveLength(2);
    expect(mating.lambs[0]).toMatchObject({ tag_number: `${tag}-L1`, sex: 'qochqor' });
    expect(mating.lambs[1].tag_number).toMatch(/\d+$/);

    const rows = await animals();
    const mother = rows.find((r) => r.id === ewes[0].id);
    const lambs = rows.filter((r) => r.is_lamb);
    expect(lambs).toHaveLength(2);
    expect(lambs.find((l) => l.tag_number === `${tag}-L1`)).toMatchObject({ mother_tag: `${tag}-1001`, father_tag: `${tag}-R7` });
    expect(Number(lambs[0].purchase_cost)).toBe(33.33);
    expect(Number(mother.purchase_cost)).toBe(33.34);

    const alerts = await (await api.get('/api/livestock-birth-alerts')).json();
    expect(alerts.filter((a) => a.livestock_batch_id === batchId)).toEqual([]);
    const row = await batch();
    expect(row.head_count).toBe(6);
    expect(Number(row.purchase_amount)).toBe(650);
  });

  test('sale picks numbered animals one by one; deleting the sale returns them', async () => {
    const sale = (extra) => ({
      livestockBatchId: batchId,
      transactionDate: addDays(0),
      regionId: ids.regionId,
      counterpartyType: 'customer',
      counterpartyId: ids.customerId,
      saleAmount: 100,
      ...extra,
    });

    // Hamma bosh raqamlangan: raqamsiz sotib bo'lmaydi.
    expect((await api.post('/api/livestock-sales', { data: sale({ headCount: 1 }) })).status()).toBe(400);

    const res = await api.post('/api/livestock-sales', { data: sale({ headCount: 1, animals: [{ id: ewes[2].id, price: 150 }] }) });
    expect(res.status(), await res.text()).toBe(201);
    const saleId = (await res.json()).id;

    const row = (await animals()).find((r) => r.id === ewes[2].id);
    expect(row.livestock_sale_id).toBe(saleId);
    const sales = await (await api.get(`/api/livestock-sales?batchId=${batchId}`)).json();
    expect(sales[0].animal_tags).toEqual([`${tag}-1003`]);
    expect(Number(sales[0].sale_amount)).toBe(150);

    // Sotilgan hayvon kirimdan olinmaydi, kirim ham o'chmaydi.
    expect((await api.delete(`/api/livestock-receipts/${receiptId}`)).status()).toBe(400);

    expect((await api.delete(`/api/livestock-sales/${saleId}`)).status()).toBe(200);
    expect((await animals()).find((r) => r.id === ewes[2].id).livestock_sale_id).toBeNull();
  });

  test('deleting a birth removes the lambs and restores the mother cost', async () => {
    expect((await api.delete(`/api/livestock-matings/${matingId}`)).status()).toBe(200);
    const rows = await animals();
    expect(rows.filter((r) => r.is_lamb)).toEqual([]);
    expect(Number(rows.find((r) => r.id === ewes[0].id).purchase_cost)).toBe(100);
    expect((await batch()).head_count).toBe(4);
  });

  test('deleting the receipt frees the cards and empties the batch', async () => {
    const matings = await (await api.get(`/api/livestock-batches/${batchId}/matings`)).json();
    for (const mating of matings) await api.delete(`/api/livestock-matings/${mating.id}`);
    const balanceBefore = await supplierBalance();

    expect((await api.delete(`/api/livestock-receipts/${receiptId}`)).status()).toBe(200);
    receiptId = null;
    const row = await batch();
    expect(row.head_count).toBe(0);
    expect(Number(row.purchase_amount)).toBe(0);
    expect(await supplierBalance()).toBe(balanceBefore + 650);
    const available = (await (await api.get('/api/livestock-animals-available')).json()).map((a) => a.id);
    expect(available).toEqual(expect.arrayContaining([cards['1001'], cards.R7]));
  });
});
