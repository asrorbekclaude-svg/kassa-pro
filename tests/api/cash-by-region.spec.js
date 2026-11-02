const { test, expect } = require('@playwright/test');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// Dashboarddagi "Kassalar qoldig'i" ilgari faqat KOMPANIYA bo'yicha bitta jami
// raqam edi, holbuki pul aslida turli filial/hududlarda yotadi. /api/reports/
// cash-by-region shu jamini Filial -> Hudud -> kassa kesimida ochib beradi.
//
// Eng muhim shart - IKKI RAQAM BIR-BIRIGA MOS KELISHI: hududlar bo'yicha
// yig'indi umumiy "Jami" bilan bir xil bo'lishi kerak. Kassa registrining o'z
// `opening_balance` ustuni hech qanday hududga bog'lanmagani uchun u ataylab
// "hududsiz" (region_id = NULL) guruhga qo'shiladi - aynan shu joy oson
// unutiladi va dashboardda bir-biriga to'g'ri kelmaydigan ikkita raqam
// paydo bo'ladi, shuning uchun alohida tekshiriladi.
test.describe.configure({ mode: 'serial' });

const num = (value) => Number(value) || 0;

test.describe("Kassa qoldig'i hudud bo'yicha", () => {
  let api;
  let registry;
  let tag;
  let branchId;
  let fromRegionId;
  let toRegionId;
  let investorId;
  let registers;
  const today = new Date().toISOString().slice(0, 10);

  async function breakdown() {
    const res = await api.get('/api/reports/cash-by-region');
    expect(res.status(), await res.text()).toBe(200);
    return await res.json();
  }

  // Bitta hudud + valyuta kesimidagi qoldiq (barcha kassalar bo'yicha).
  function regionBalance(rows, regionId, currencyId) {
    return rows
      .filter((r) => String(r.region_id) === String(regionId) && String(r.currency_id) === String(currencyId))
      .reduce((sum, r) => sum + num(r.balance), 0);
  }

  test.beforeAll(async ({ playwright, baseURL }) => {
    api = await loginContext(playwright, baseURL);
    registry = new Registry(api);
    tag = uniqueTag();

    const companies = await (await api.get('/api/companies')).json();
    const branchRes = await api.post('/api/branches', { data: { name: `${tag}_Branch`, parentId: companies[0].id } });
    expect(branchRes.status(), await branchRes.text()).toBe(201);
    branchId = registry.track('branches', (await branchRes.json()).id);

    for (const suffix of ['From', 'To']) {
      const res = await api.post('/api/regions', { data: { name: `${tag}_${suffix}`, parentId: branchId } });
      expect(res.status(), await res.text()).toBe(201);
      const id = registry.track('regions', (await res.json()).id);
      if (suffix === 'From') fromRegionId = id;
      else toRegionId = id;
    }

    const investorRes = await api.post('/api/investors', {
      data: { name: `${tag}_investor`, sharePercent: 5, regionId: fromRegionId },
    });
    expect(investorRes.status(), await investorRes.text()).toBe(201);
    investorId = registry.track('investors', (await investorRes.json()).id);

    // Ichki o'tkazma uchun bir xil valyutadagi ikkita kassa kerak.
    const cashRegisters = await (await api.get('/api/cash-registers')).json();
    const byCurrency = new Map();
    cashRegisters.forEach((c) => {
      if (!byCurrency.has(String(c.currency_id))) byCurrency.set(String(c.currency_id), []);
      byCurrency.get(String(c.currency_id)).push(c);
    });
    const pair = [...byCurrency.values()].find((list) => list.length >= 2);
    expect(pair, 'bir xil valyutadagi kamida ikkita kassa kerak').toBeTruthy();
    registers = pair.slice(0, 2);
  });

  test.afterAll(async () => {
    await registry.cleanup();
    await api.dispose();
  });

  test("hududlar yig'indisi umumiy kassa qoldig'i bilan bir xil", async () => {
    const [rows, cashRegisters] = await Promise.all([
      breakdown(),
      (await api.get('/api/cash-registers')).json(),
    ]);

    const byCurrency = new Map();
    rows.forEach((r) => {
      const key = String(r.currency_id);
      byCurrency.set(key, (byCurrency.get(key) || 0) + num(r.balance));
    });

    cashRegisters.forEach((reg) => {
      const key = String(reg.currency_id);
      byCurrency.set(key, (byCurrency.get(key) || 0) - num(reg.current_balance));
    });

    for (const [currencyId, diff] of byCurrency) {
      expect(diff, `${currencyId} valyutasida hududlar yig'indisi Jami bilan mos kelmadi`).toBeCloseTo(0, 2);
    }
  });

  test('hududda yozilgan kirim faqat o‘sha hudud qoldig‘ini oshiradi', async () => {
    const currencyId = registers[0].currency_id;
    const before = await breakdown();
    const fromBefore = regionBalance(before, fromRegionId, currencyId);
    const toBefore = regionBalance(before, toRegionId, currencyId);

    const res = await api.post('/api/cash-transactions', {
      data: {
        docType: 'kirim',
        transactionDate: today,
        cashRegisterId: registers[0].id,
        regionId: fromRegionId,
        amount: 5000,
        incomeCategory: 'daromad',
        note: `${tag}_kirim`,
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    registry.track('cash-transactions', (await res.json()).id);

    const after = await breakdown();
    expect(regionBalance(after, fromRegionId, currencyId) - fromBefore).toBeCloseTo(5000, 2);
    expect(regionBalance(after, toRegionId, currencyId)).toBeCloseTo(toBefore, 2);
  });

  test('Ichki o‘tkazma pulni bir hududdan ikkinchisiga ko‘chiradi, jami o‘zgarmaydi', async () => {
    const currencyId = registers[0].currency_id;
    const before = await breakdown();
    const fromBefore = regionBalance(before, fromRegionId, currencyId);
    const toBefore = regionBalance(before, toRegionId, currencyId);
    const totalBefore = before
      .filter((r) => String(r.currency_id) === String(currencyId))
      .reduce((sum, r) => sum + num(r.balance), 0);

    const res = await api.post('/api/region-transfers', {
      data: {
        transactionDate: today,
        fromRegionId,
        toRegionId,
        fromCashRegisterId: registers[0].id,
        toCashRegisterId: registers[1].id,
        investorId,
        amount: 1200,
        note: `${tag}_transfer`,
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    registry.track('region-transfers', (await res.json()).id);

    const after = await breakdown();
    expect(regionBalance(after, fromRegionId, currencyId) - fromBefore).toBeCloseTo(-1200, 2);
    expect(regionBalance(after, toRegionId, currencyId) - toBefore).toBeCloseTo(1200, 2);
    // Pul kompaniyadan chiqib ketmadi - faqat joyini o'zgartirdi.
    const totalAfter = after
      .filter((r) => String(r.currency_id) === String(currencyId))
      .reduce((sum, r) => sum + num(r.balance), 0);
    expect(totalAfter).toBeCloseTo(totalBefore, 2);
  });

  test('har bir qator Filial, Hudud va kassa nomini olib yuradi', async () => {
    const rows = await breakdown();
    const row = rows.find((r) => String(r.region_id) === String(fromRegionId));
    expect(row, 'yangi hudud qatori topilmadi').toBeTruthy();
    expect(row.branch_id).toBe(branchId);
    expect(row.branch_name).toBe(`${tag}_Branch`);
    expect(row.region_name).toBe(`${tag}_From`);
    expect(row.cash_register_name).toBeTruthy();
    expect(row.currency_name).toBeTruthy();
    expect(row.company_name).toBeTruthy();
  });
});
