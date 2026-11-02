const { test, expect } = require('@playwright/test');
const { ADMIN_CREDENTIALS, Registry } = require('../support/apiHelpers');
const { uniqueTag } = require('../support/testTag');

// GET /api/cash-transactions?type=chiqim&expenseOnly=1 - "Xarajat" ro'yxati
// (mobil ilovada) faqat haqiqiy xarajat hujjatlarini ko'rsatishi kerak,
// kontragentga (yuk beruvchi/mijoz) to'lovlarni va konvertatsiya oyoqlarini
// emas - ular o'zining alohida ro'yxatida bor.
test.describe('Cash-transactions: expenseOnly filter', () => {
  let registry;
  let regionId;
  let cashRegisterAId;
  let cashRegisterBId;
  let expenseTypeId;
  let supplierId;
  // Registry faqat to'g'ridan-to'g'ri /api/<route>/<id> DELETE qiladi, lekin
  // konvertatsiyaning ikkita cash_transactions oyog'ining ID'si javobda
  // qaytmaydi - shuning uchun konvertatsiyaning O'ZINI shu yerda alohida
  // kuzatib, afterEach'da tozalaymiz (test tanasi ichida emas - assertion
  // muvaffaqiyatsiz bo'lsa ham, hali ham ishga tushishi kerak).
  let conversionId;

  test.beforeEach(async ({ request }) => {
    const res = await request.post('/api/login', { data: ADMIN_CREDENTIALS });
    expect(res.ok()).toBeTruthy();
    registry = new Registry(request);
    conversionId = null;

    if (!regionId) {
      const regions = await (await request.get('/api/regions')).json();
      const cashRegisters = await (await request.get('/api/cash-registers')).json();
      const expenseTypes = await (await request.get('/api/expense-types')).json();
      const suppliers = await (await request.get('/api/suppliers')).json();
      expect(regions.length).toBeGreaterThan(0);
      expect(cashRegisters.length).toBeGreaterThan(1);
      expect(expenseTypes.length).toBeGreaterThan(0);
      expect(suppliers.length).toBeGreaterThan(0);
      regionId = regions[0].id;
      cashRegisterAId = cashRegisters[0].id;
      cashRegisterBId = cashRegisters[1].id;
      expenseTypeId = expenseTypes[0].id;
      supplierId = suppliers[0].id;
    }
  });

  test.afterEach(async ({ request }) => {
    if (conversionId) {
      try {
        await request.delete(`/api/cash-conversions/${conversionId}`);
      } catch {
        // best-effort only
      }
    }
    await registry.cleanup();
  });

  test('excludes counterparty payments and conversion legs, keeps real expenses', async ({ request }) => {
    const tag = uniqueTag();
    const TODAY = new Date().toISOString().slice(0, 10);

    const expenseRes = await request.post('/api/cash-transactions', {
      data: {
        docType: 'chiqim',
        transactionDate: TODAY,
        cashRegisterId: cashRegisterAId,
        regionId,
        amount: 1000,
        expenseTypeId,
        note: `${tag}_real_expense`,
      },
    });
    expect(expenseRes.status(), await expenseRes.text()).toBe(201);
    registry.track('cash-transactions', (await expenseRes.json()).id);

    const supplierCurrencies = await (await request.get('/api/currencies')).json();
    const currencyId = supplierCurrencies[0].id;
    const paymentRes = await request.post('/api/cash-transactions', {
      data: {
        docType: 'chiqim',
        transactionDate: TODAY,
        cashRegisterId: cashRegisterAId,
        regionId,
        amount: 2000,
        counterpartyType: 'supplier',
        counterpartyId: supplierId,
        currencyId,
        debtAmount: 2000,
        note: `${tag}_supplier_payment`,
      },
    });
    expect(paymentRes.status(), await paymentRes.text()).toBe(201);
    registry.track('cash-transactions', (await paymentRes.json()).id);

    const conversionRes = await request.post('/api/cash-conversions', {
      data: {
        transactionDate: TODAY,
        regionId,
        fromCashRegisterId: cashRegisterAId,
        toCashRegisterId: cashRegisterBId,
        fromAmount: 3000,
        toAmount: 3000,
        note: `${tag}_conversion`,
      },
    });
    expect(conversionRes.status(), await conversionRes.text()).toBe(201);
    conversionId = (await conversionRes.json()).id;

    const unfiltered = await (await request.get('/api/cash-transactions?type=chiqim')).json();
    const unfilteredNotes = unfiltered.map((r) => r.note);
    expect(unfilteredNotes).toContain(`${tag}_real_expense`);
    expect(unfilteredNotes).toContain(`${tag}_supplier_payment`);
    expect(unfilteredNotes).toContain(`${tag}_conversion`);

    const filtered = await (await request.get('/api/cash-transactions?type=chiqim&expenseOnly=1')).json();
    const filteredNotes = filtered.map((r) => r.note);
    expect(filteredNotes).toContain(`${tag}_real_expense`);
    expect(filteredNotes).not.toContain(`${tag}_supplier_payment`);
    expect(filteredNotes).not.toContain(`${tag}_conversion`);
  });
});
