const { test, expect } = require('@playwright/test');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');
const pool = require('../../db');

// Mahsulot kirimi va Partiya narxlari IKKI valyutada saqlanadi: hujjatning o'z
// valyutasida va kompaniya valyutasida. Ikkinchisi hujjat sanasidagi kurs
// bo'yicha bir marta hisoblanib MUZLATILADI - kurs keyin o'zgarsa ham tarixiy
// tannarx o'zgarmasligi kerak. Aynan shu "muzlatish" eng oson buziladigan joy
// (hisoblab qo'yish vasvasasi katta), shuning uchun alohida tekshiriladi.
test.describe.configure({ mode: 'serial' });

const num = (v) => Number(v) || 0;

test.describe('Ikki valyutada tannarx (Mahsulot kirimi va Hayvon kirimi)', () => {
  let api;
  let registry;
  let tag;
  let baseCurrency;
  let foreignCurrency;
  let branchId;
  let regionId;
  let warehouseId;
  let partiyaWarehouseId;
  let supplierId;
  let productId;
  let unitId;
  const today = new Date().toISOString().slice(0, 10);
  const RATE = 12000; // 1 foreign = 12 000 base

  test.beforeAll(async ({ playwright, baseURL }) => {
    api = await loginContext(playwright, baseURL);
    registry = new Registry(api);
    tag = uniqueTag();

    const profile = (await (await api.get('/api/session')).json()).profile;
    const currencies = await (await api.get('/api/currencies')).json();
    // Kompaniyaning asosiy valyutasi belgilanmagan bo'lishi mumkin (eski
    // kompaniyalar) - u holda server dollarga qaytadi, test ham shunga tayanadi.
    baseCurrency =
      currencies.find((c) => String(c.id) === String(profile.base_currency_id)) ||
      currencies.find((c) => /\(USD\)/.test(c.name));
    foreignCurrency = currencies.find((c) => String(c.id) !== String(baseCurrency.id) && c.company_id == null);
    expect(baseCurrency && foreignCurrency, 'ikkita har xil valyuta kerak').toBeTruthy();

    const companies = await (await api.get('/api/companies')).json();
    branchId = registry.track(
      'branches',
      (await (await api.post('/api/branches', { data: { name: `${tag}_Br`, parentId: companies[0].id } })).json()).id
    );
    regionId = registry.track(
      'regions',
      (await (await api.post('/api/regions', { data: { name: `${tag}_Rg`, parentId: branchId } })).json()).id
    );
    // warehouseType majburiy (registerLookupResource extraFields) - "oddiy"
    // ombor mahsulot kirimi uchun, "partiya" ombori esa Partiya uchun.
    const whRes = await api.post('/api/warehouses', {
      data: { name: `${tag}_Wh`, parentId: regionId, warehouseType: 'tovar' },
    });
    expect(whRes.status(), await whRes.text()).toBe(201);
    warehouseId = registry.track('warehouses', (await whRes.json()).id);
    const partiyaRes = await api.post('/api/warehouses', {
      data: { name: `${tag}_Partiya`, parentId: regionId, warehouseType: 'partiya' },
    });
    partiyaWarehouseId = registry.track('warehouses', (await partiyaRes.json()).id);

    supplierId = registry.track(
      'suppliers',
      (await (await api.post('/api/suppliers', { data: { name: `${tag}_Sup`, regionId } })).json()).id
    );
    const units = await (await api.get('/api/units')).json();
    unitId = units[0]?.id ?? registry.track('units', (await (await api.post('/api/units', { data: { name: `${tag}_dona` } })).json()).id);
    const productRes = await api.post('/api/products', {
      data: { name: `${tag}_Mahsulot`, artikul: `${tag}_ART`, unitId },
    });
    expect(productRes.status(), await productRes.text()).toBe(201);
    productId = registry.track('products', (await productRes.json()).id);

    // "1 foreign = 12 000 base" kursi - hujjatlar shundan foydalanadi.
    const rateRes = await api.post('/api/currency-rates', {
      data: {
        name: `${tag}_rate`,
        currencyId: foreignCurrency.id,
        baseCurrencyId: baseCurrency.id,
        rateDate: today,
        rate: RATE,
      },
    });
    if (rateRes.status() === 201) registry.track('currency-rates', (await rateRes.json()).id);
  });

  test.afterAll(async () => {
    await registry.cleanup();
    await api.dispose();
  });

  test('Mahsulot kirimi narxlarni ikkala valyutada saqlaydi', async () => {
    const res = await api.post('/api/goods-receipts', {
      data: {
        transactionDate: today,
        branchId,
        regionId,
        warehouseId,
        supplierId,
        currencyId: foreignCurrency.id,
        exchangeRate: RATE,
        note: `${tag}_gr`,
        items: [{ productId, quantity: 10, purchasePrice: 5, markupPercent: 20 }],
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    const id = registry.track('goods-receipts', (await res.json()).id);

    const doc = (await (await api.get('/api/goods-receipts')).json()).find((r) => String(r.id) === String(id));
    expect(doc, 'yaratilgan hujjat ro‘yxatda topilmadi').toBeTruthy();

    // Hujjat valyutasida: 10 * 5 = 50; ustama 20% -> sotish narxi 6, summa 60.
    expect(num(doc.total_amount)).toBeCloseTo(50, 2);
    // Kompaniya valyutasida: o'sha qiymatlar * 12 000.
    expect(num(doc.total_amount_base)).toBeCloseTo(50 * RATE, 2);
    expect(String(doc.base_currency_id)).toBe(String(baseCurrency.id));

    const item = doc.items[0];
    expect(num(item.purchasePrice)).toBeCloseTo(5, 2);
    expect(num(item.purchasePriceBase)).toBeCloseTo(5 * RATE, 2);
    expect(num(item.purchaseAmountBase)).toBeCloseTo(50 * RATE, 2);
    expect(num(item.salePrice)).toBeCloseTo(6, 2);
    expect(num(item.salePriceBase)).toBeCloseTo(6 * RATE, 2);
    expect(num(item.saleAmountBase)).toBeCloseTo(60 * RATE, 2);
  });

  test('kurs keyin o‘zgarsa ham saqlangan tannarx o‘zgarmaydi', async () => {
    const res = await api.post('/api/goods-receipts', {
      data: {
        transactionDate: today,
        branchId,
        regionId,
        warehouseId,
        supplierId,
        currencyId: foreignCurrency.id,
        exchangeRate: RATE,
        note: `${tag}_frozen`,
        items: [{ productId, quantity: 1, purchasePrice: 100, markupPercent: 0 }],
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    const id = registry.track('goods-receipts', (await res.json()).id);

    // Kursni keskin o'zgartiramiz (ertangi sana bilan, hujjatga tegmasdan).
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const newRate = await api.post('/api/currency-rates', {
      data: {
        name: `${tag}_rate2`,
        currencyId: foreignCurrency.id,
        baseCurrencyId: baseCurrency.id,
        rateDate: tomorrow,
        rate: RATE * 2,
      },
    });
    if (newRate.status() === 201) registry.track('currency-rates', (await newRate.json()).id);

    const doc = (await (await api.get('/api/goods-receipts')).json()).find((r) => String(r.id) === String(id));
    // Hujjat o'z kursi bilan yozilgan - yangi kurs unga ta'sir qilmasligi kerak.
    expect(num(doc.total_amount_base)).toBeCloseTo(100 * RATE, 2);
  });

  test('valyuta kompaniyanikining o‘zi bo‘lsa kurs 1 bo‘ladi', async () => {
    const res = await api.post('/api/goods-receipts', {
      data: {
        transactionDate: today,
        branchId,
        regionId,
        warehouseId,
        supplierId,
        currencyId: baseCurrency.id,
        note: `${tag}_same`,
        items: [{ productId, quantity: 2, purchasePrice: 7, markupPercent: 0 }],
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    const id = registry.track('goods-receipts', (await res.json()).id);

    const doc = (await (await api.get('/api/goods-receipts')).json()).find((r) => String(r.id) === String(id));
    expect(num(doc.exchange_rate)).toBeCloseTo(1, 6);
    expect(num(doc.total_amount_base)).toBeCloseTo(num(doc.total_amount), 2);
  });

  // Partiya - guruh (valyutasi o'zida), narx Hayvon kirimida yoziladi.
  let batchId;

  async function receiptWithAnimals(prices, extra) {
    const lines = [];
    for (const price of prices) {
      const card = await api.post('/api/livestock-animals', { data: { name: `${tag}_qo'y`, sex: 'qoy' } });
      expect(card.status(), await card.text()).toBe(201);
      lines.push({ animalId: registry.track('livestock-animals', (await card.json()).id), price });
    }
    const res = await api.post('/api/livestock-receipts', {
      data: { transactionDate: today, livestockBatchId: batchId, supplierId, lines, ...extra },
    });
    expect(res.status(), await res.text()).toBe(201);
    const id = registry.track('livestock-receipts', (await res.json()).id);
    return (await (await api.get('/api/livestock-receipts')).json()).find((r) => String(r.id) === String(id));
  }

  test('Hayvon kirimi narxni ikkala valyutada saqlaydi', async () => {
    const batchRes = await api.post('/api/livestock-batches', {
      data: { animalName: `${tag}_qo'y`, warehouseId: partiyaWarehouseId, currencyId: foreignCurrency.id, batchType: 'yaylov' },
    });
    expect(batchRes.status(), await batchRes.text()).toBe(201);
    batchId = registry.track('livestock-batches', (await batchRes.json()).id);

    const receipt = await receiptWithAnimals([150, 50], { exchangeRate: RATE, note: `${tag}_batch` });
    expect(num(receipt.total_amount)).toBeCloseTo(200, 2);
    expect(num(receipt.total_amount_base)).toBeCloseTo(200 * RATE, 2);
    expect(String(receipt.base_currency_id)).toBe(String(baseCurrency.id));

    const batch = (await (await api.get('/api/livestock-batches')).json()).find((r) => r.id === batchId);
    expect(batch.head_count).toBe(2);
    expect(num(batch.purchase_amount)).toBeCloseTo(200, 2);
    expect(num(batch.purchase_price)).toBeCloseTo(100, 2);
    expect(num(batch.purchase_amount_base)).toBeCloseTo(200 * RATE, 2);
  });

  test('kurs yuborilmasa "Kurs" ro‘yxatidan o‘zi topiladi', async () => {
    const receipt = await receiptWithAnimals([10], { note: `${tag}_autorate` });
    expect(num(receipt.exchange_rate)).toBeCloseTo(RATE, 4);
    expect(num(receipt.total_amount_base)).toBeCloseTo(10 * RATE, 2);
  });

  test('bazada ham ikkala qiymat yotadi (hisobot uchun)', async () => {
    // API javobiga emas, bazaning o'ziga qaraymiz - hisobotlar shu ustunlardan
    // foydalanadi, ular bo'sh qolib ketmasligi kerak.
    const rows = await pool.query(
      `SELECT gri.purchase_price, gri.purchase_price_base, gri.purchase_amount, gri.purchase_amount_base
       FROM goods_receipt_items gri
       JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
       WHERE gr.note = $1`,
      [`${tag}_gr`]
    );
    expect(rows.rows.length).toBeGreaterThan(0);
    for (const r of rows.rows) {
      expect(num(r.purchase_price_base)).toBeGreaterThan(0);
      expect(num(r.purchase_amount_base)).toBeGreaterThan(num(r.purchase_amount));
    }
  });
});
