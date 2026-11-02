const { test, expect } = require('@playwright/test');
const { loginContext, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// "Ichki o'tkazma" - bitta hududning kassasidagi pul boshqa hudud ehtiyoji
// uchun ishlatilganda yoziladigan hujjat. U ikkita bog'langan cash_transactions
// yozuvidan iborat va ular ATAYIN oddiy kirim/chiqim emas, balki KAPITAL
// harakati sifatida yoziladi (chiqim - "Investor to'lovi (kapital)", kirim -
// "Kapital kirim"). Shu sababli pul bilan birga investorning kapitali ham
// ko'chadi va HAR BIR HUDUDDA Aktiv ham, Passiv ham baravar siljiydi - aks
// holda Balansni hudud bo'yicha filtrlaganda ±summa farq qolardi.
//
// Shuning uchun bu yerda to'rt xil xatti-harakat tekshiriladi:
//   1) hudud kesimidagi kassa oqimi to'g'ri o'zgaradi;
//   2) kapital manba hududdan maqsad hududga ko'chadi, JAMI kapital esa
//      o'zgarmaydi;
//   3) oyoqlar Kirim/Xarajat/Kapital ro'yxatlarida mustaqil hujjat bo'lib
//      ko'rinmaydi;
//   4) qarzdorlik va foyda umuman qimirlamaydi.
test.describe.configure({ mode: 'serial' });

const num = (value) => Number(value) || 0;

test.describe("Ichki o'tkazma (hududlararo)", () => {
  let api;
  let registry;
  let tag;
  let fromRegionId;
  let toRegionId;
  let investorId;
  let uzsRegisters;
  let otherCurrencyRegister;
  const today = new Date().toISOString().slice(0, 10);

  async function regionFlow(regionId, currencyId) {
    const res = await api.get('/api/reports/region-cashflow');
    expect(res.status(), await res.text()).toBe(200);
    const row = (await res.json()).find(
      (r) => String(r.region_id) === String(regionId) && String(r.currency_id) === String(currencyId)
    );
    return { kirim: num(row?.kirim_total), chiqim: num(row?.chiqim_total) };
  }

  // regionId berilmasa - investorning JAMI kapitali; berilsa - faqat o'sha
  // hududdagi qismi. O'tkazma birinchisiga tegmasligi, ikkinchisini esa
  // ko'chirishi kerak.
  async function capital(currencyId, regionId) {
    const qs = regionId ? `&regionId=${regionId}` : '';
    const res = await api.get(`/api/counterparty-balance?type=investor&id=${investorId}${qs}`);
    expect(res.status(), await res.text()).toBe(200);
    const body = await res.json();
    return {
      capital: num((body.capital || []).find((r) => String(r.currency_id) === String(currencyId))?.balance),
      debt: num((body.debts || []).find((r) => String(r.currency_id) === String(currencyId))?.balance),
    };
  }

  async function profitTotal(currencyId) {
    const res = await api.get('/api/reports/financial-balance');
    expect(res.status(), await res.text()).toBe(200);
    const { profitRows } = await res.json();
    return num((profitRows || []).find((r) => String(r.currency_id) === String(currencyId))?.amount);
  }

  async function createTransfer(data, expectedStatus = 201) {
    const res = await api.post('/api/region-transfers', {
      data: {
        transactionDate: today,
        fromRegionId,
        toRegionId,
        fromCashRegisterId: uzsRegisters[0].id,
        toCashRegisterId: uzsRegisters[1].id,
        investorId,
        amount: 1000,
        note: `${tag} ichki o'tkazma`,
        ...data,
      },
    });
    expect(res.status(), await res.text()).toBe(expectedStatus);
    if (expectedStatus !== 201) return null;
    return registry.track('region-transfers', (await res.json()).id);
  }

  test.beforeAll(async ({ playwright, baseURL }) => {
    api = await loginContext(playwright, baseURL);
    registry = new Registry(api);
    tag = uniqueTag();

    const companies = await (await api.get('/api/companies')).json();
    const branchRes = await api.post('/api/branches', { data: { name: `${tag}_Branch`, parentId: companies[0].id } });
    expect(branchRes.status(), await branchRes.text()).toBe(201);
    const branchId = registry.track('branches', (await branchRes.json()).id);

    for (const suffix of ['From', 'To']) {
      const res = await api.post('/api/regions', { data: { name: `${tag}_${suffix}`, parentId: branchId } });
      expect(res.status(), await res.text()).toBe(201);
      const id = registry.track('regions', (await res.json()).id);
      if (suffix === 'From') fromRegionId = id;
      else toRegionId = id;
    }

    // Kapital harakati o'lchanadigan bo'lgani uchun investor ham yangi
    // yaratiladi - mavjud investorlarning qoldig'iga suyanib bo'lmaydi.
    const investorRes = await api.post('/api/investors', {
      data: { name: `${tag}_investor`, sharePercent: 5, regionId: fromRegionId },
    });
    expect(investorRes.status(), await investorRes.text()).toBe(201);
    investorId = registry.track('investors', (await investorRes.json()).id);

    const cashRegisters = await (await api.get('/api/cash-registers')).json();
    const byCurrency = new Map();
    cashRegisters.forEach((c) => {
      if (!byCurrency.has(String(c.currency_id))) byCurrency.set(String(c.currency_id), []);
      byCurrency.get(String(c.currency_id)).push(c);
    });
    const pair = [...byCurrency.values()].find((list) => list.length >= 2);
    expect(pair, 'bir xil valyutadagi kamida ikkita kassa kerak').toBeTruthy();
    uzsRegisters = pair.slice(0, 2);
    otherCurrencyRegister = cashRegisters.find((c) => String(c.currency_id) !== String(uzsRegisters[0].currency_id));
  });

  test.afterAll(async () => {
    await registry.cleanup();
    await api.dispose();
  });

  test('manba hududda chiqim, maqsad hududda kirim hosil qiladi', async () => {
    const currencyId = uzsRegisters[0].currency_id;
    const fromBefore = await regionFlow(fromRegionId, currencyId);
    const toBefore = await regionFlow(toRegionId, currencyId);

    await createTransfer({ amount: 1500 });

    const fromAfter = await regionFlow(fromRegionId, currencyId);
    const toAfter = await regionFlow(toRegionId, currencyId);
    expect(fromAfter.chiqim - fromBefore.chiqim).toBeCloseTo(1500, 2);
    expect(fromAfter.kirim).toBeCloseTo(fromBefore.kirim, 2);
    expect(toAfter.kirim - toBefore.kirim).toBeCloseTo(1500, 2);
    expect(toAfter.chiqim).toBeCloseTo(toBefore.chiqim, 2);
  });

  test('kapital manba hududdan maqsad hududga ko‘chadi, jami kapital o‘zgarmaydi', async () => {
    const currencyId = uzsRegisters[0].currency_id;
    const totalBefore = await capital(currencyId);
    const fromBefore = await capital(currencyId, fromRegionId);
    const toBefore = await capital(currencyId, toRegionId);

    await createTransfer({ amount: 2000 });

    const totalAfter = await capital(currencyId);
    const fromAfter = await capital(currencyId, fromRegionId);
    const toAfter = await capital(currencyId, toRegionId);

    expect(fromAfter.capital - fromBefore.capital).toBeCloseTo(-2000, 2);
    expect(toAfter.capital - toBefore.capital).toBeCloseTo(2000, 2);
    // Eng muhimi: kompaniya bo'yicha jami kapital qimirlamaydi - o'tkazma
    // kapital kiritish ham, qaytarish ham emas, faqat ko'chirish.
    expect(totalAfter.capital).toBeCloseTo(totalBefore.capital, 2);
    // Kapital to'lovi qarzga hech qachon tegmaydi.
    expect(totalAfter.debt).toBeCloseTo(totalBefore.debt, 2);
  });

  test("oyoqlari Kirim/Xarajat/Kapital ro'yxatlariga mustaqil hujjat bo'lib tushmaydi", async () => {
    const transferId = await createTransfer({ amount: 777, note: `${tag}_leak_probe` });
    expect(transferId).toBeTruthy();

    // Oyoqlar endi kapital ustunlarini olib yuradi, shuning uchun ular
    // "Kapital kirim" va "Investor to'lovi" ro'yxatlariga ham sizib
    // chiqmasligini alohida tekshirish kerak.
    const queries = ['?type=chiqim', '?type=kirim', '?type=kirim&incomeCategory=kapital', '?counterpartyType=investor', ''];
    for (const query of queries) {
      const rows = await (await api.get(`/api/cash-transactions${query}`)).json();
      const leaked = rows.filter((r) => (r.note || '').includes(`${tag}_leak_probe`));
      expect(leaked, `/api/cash-transactions${query} da o'tkazma oyog'i ko'rinib qoldi`).toHaveLength(0);
    }

    const transfers = await (await api.get('/api/region-transfers')).json();
    expect(transfers.some((r) => String(r.id) === String(transferId))).toBe(true);
  });

  test('foydaga (Taqsimlanmagan foyda) umuman ta’sir qilmaydi', async () => {
    const currencyId = uzsRegisters[0].currency_id;
    const before = await profitTotal(currencyId);

    await createTransfer({ amount: 2500 });

    expect(await profitTotal(currencyId)).toBeCloseTo(before, 2);
  });

  test('bitta kassa ichida ham hududni almashtira oladi', async () => {
    const currencyId = uzsRegisters[0].currency_id;
    const fromBefore = await regionFlow(fromRegionId, currencyId);
    const toBefore = await regionFlow(toRegionId, currencyId);

    await createTransfer({
      amount: 300,
      fromCashRegisterId: uzsRegisters[0].id,
      toCashRegisterId: uzsRegisters[0].id,
    });

    const fromAfter = await regionFlow(fromRegionId, currencyId);
    const toAfter = await regionFlow(toRegionId, currencyId);
    expect(fromAfter.chiqim - fromBefore.chiqim).toBeCloseTo(300, 2);
    expect(toAfter.kirim - toBefore.kirim).toBeCloseTo(300, 2);
  });

  test('Investor tanlanmasa rad etiladi', async () => {
    await createTransfer({ investorId: null }, 400);
  });

  test('bir xil hududdan o‘ziga o‘tkazma rad etiladi', async () => {
    await createTransfer({ toRegionId: fromRegionId }, 400);
  });

  test('har xil valyutadagi kassalar orasida rad etiladi', async () => {
    test.skip(!otherCurrencyRegister, 'bazada boshqa valyutali kassa yo‘q');
    await createTransfer({ toCashRegisterId: otherCurrencyRegister.id }, 400);
  });

  test('tahrirlash oyoqlarni ham, kapitalni ham qaytadan to‘g‘rilaydi', async () => {
    const currencyId = uzsRegisters[0].currency_id;
    const id = await createTransfer({ amount: 500 });
    const fromBefore = await capital(currencyId, fromRegionId);
    const toBefore = await capital(currencyId, toRegionId);

    const res = await api.put(`/api/region-transfers/${id}`, {
      data: {
        transactionDate: today,
        fromRegionId,
        toRegionId,
        fromCashRegisterId: uzsRegisters[0].id,
        toCashRegisterId: uzsRegisters[1].id,
        investorId,
        amount: 800,
        note: `${tag} tahrirlandi`,
      },
    });
    expect(res.status(), await res.text()).toBe(200);

    const fromAfter = await capital(currencyId, fromRegionId);
    const toAfter = await capital(currencyId, toRegionId);
    expect(fromAfter.capital - fromBefore.capital).toBeCloseTo(-300, 2);
    expect(toAfter.capital - toBefore.capital).toBeCloseTo(300, 2);
  });

  test('o‘chirilganda ikkala oyog‘i ham, kapital harakati ham yo‘qoladi', async () => {
    const currencyId = uzsRegisters[0].currency_id;
    const fromBefore = await capital(currencyId, fromRegionId);
    const toBefore = await capital(currencyId, toRegionId);
    const flowBefore = await regionFlow(fromRegionId, currencyId);

    const res = await api.post('/api/region-transfers', {
      data: {
        transactionDate: today,
        fromRegionId,
        toRegionId,
        fromCashRegisterId: uzsRegisters[0].id,
        toCashRegisterId: uzsRegisters[1].id,
        investorId,
        amount: 999,
        note: `${tag} o'chiriladigan`,
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    const id = (await res.json()).id;

    const del = await api.delete(`/api/region-transfers/${id}`);
    expect(del.status(), await del.text()).toBe(200);

    expect((await capital(currencyId, fromRegionId)).capital).toBeCloseTo(fromBefore.capital, 2);
    expect((await capital(currencyId, toRegionId)).capital).toBeCloseTo(toBefore.capital, 2);
    expect((await regionFlow(fromRegionId, currencyId)).chiqim).toBeCloseTo(flowBefore.chiqim, 2);
  });
});
